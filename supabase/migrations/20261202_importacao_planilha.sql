-- ============================================================
-- SIGEP - Migration: suporte à importação da planilha de frequência
-- (FREQUÊNCIA APRENDIZES SEST SENAT SERRA.xlsx)
-- ============================================================

-- 1) Status da chamada: P / F / J / E / GR / Suspenso
DO $$ BEGIN
  CREATE TYPE status_frequencia AS ENUM ('presente','falta','justificada','empresa','greve','suspenso');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE frequencias ADD COLUMN IF NOT EXISTS status status_frequencia;

UPDATE frequencias SET status = CASE
  WHEN presente THEN 'presente'::status_frequencia
  WHEN coalesce(trim(justificativa),'') <> '' THEN 'justificada'::status_frequencia
  ELSE 'falta'::status_frequencia END
WHERE status IS NULL;

ALTER TABLE frequencias ALTER COLUMN status SET NOT NULL;
ALTER TABLE frequencias ALTER COLUMN status SET DEFAULT 'falta';

-- Mantém "presente" coerente com "status" (telas antigas ainda leem presente).
-- Presente = presente ou na empresa (aula prática).
CREATE OR REPLACE FUNCTION sync_frequencia_status() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.status IS NOT DISTINCT FROM OLD.status
     AND NEW.presente IS DISTINCT FROM OLD.presente THEN
    -- cliente antigo mudou só "presente"
    NEW.status := CASE WHEN NEW.presente THEN 'presente'::status_frequencia
                       WHEN coalesce(trim(NEW.justificativa),'') <> '' THEN 'justificada'::status_frequencia
                       ELSE 'falta'::status_frequencia END;
  ELSIF NEW.status IS NULL THEN
    NEW.status := CASE WHEN NEW.presente THEN 'presente'::status_frequencia
                       WHEN coalesce(trim(NEW.justificativa),'') <> '' THEN 'justificada'::status_frequencia
                       ELSE 'falta'::status_frequencia END;
  END IF;
  NEW.presente := NEW.status IN ('presente','empresa');
  RETURN NEW;
END $$ LANGUAGE plpgsql SET search_path = public;

DROP TRIGGER IF EXISTS trg_sync_frequencia_status ON frequencias;
CREATE TRIGGER trg_sync_frequencia_status BEFORE INSERT OR UPDATE ON frequencias
  FOR EACH ROW EXECUTE FUNCTION sync_frequencia_status();

CREATE INDEX IF NOT EXISTS idx_frequencias_status ON frequencias(status);

-- 2) Status do aluno: desistente e transferido
ALTER TYPE status_aluno ADD VALUE IF NOT EXISTS 'desistente';
ALTER TYPE status_aluno ADD VALUE IF NOT EXISTS 'transferido';

-- 3) Matrícula provisória (alunos anteriores a 2026 não têm matrícula na planilha)
ALTER TABLE alunos ADD COLUMN IF NOT EXISTS matricula_provisoria BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS idx_alunos_cnpj ON alunos(cnpj_contratante);

-- 4) Justificativas mensais da planilha (texto livre por aluno e mês)
CREATE TABLE IF NOT EXISTS justificativas_mensais (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  aluno_id UUID NOT NULL REFERENCES alunos(id) ON DELETE CASCADE,
  turma_id UUID REFERENCES turmas(id),
  mes DATE NOT NULL,            -- primeiro dia do mês de referência
  texto TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (aluno_id, mes, texto)
);
CREATE INDEX IF NOT EXISTS idx_justif_mensais_aluno ON justificativas_mensais(aluno_id);
ALTER TABLE justificativas_mensais ENABLE ROW LEVEL SECURITY;

CREATE POLICY "adm_coord_gerenciar_justif_mensais" ON justificativas_mensais
  FOR ALL USING (is_adm_ou_coord()) WITH CHECK (is_adm_ou_coord());
CREATE POLICY "prof_efetivo_ver_justif_mensais" ON justificativas_mensais
  FOR SELECT USING (is_prof_efetivo());
CREATE POLICY "prof_cnpj_ver_justif_mensais" ON justificativas_mensais
  FOR SELECT USING (get_meu_perfil() = 'prof_cnpj'
    AND turma_id IN (SELECT id FROM turmas WHERE professor_id = auth.uid()));
CREATE POLICY "empresa_ver_justif_mensais" ON justificativas_mensais
  FOR SELECT USING (get_meu_perfil() = 'empresa'
    AND aluno_id IN (SELECT id FROM alunos WHERE cnpj_contratante =
      (SELECT cnpj FROM usuarios WHERE id = auth.uid())));

-- 5) Segurança: políticas de empresa liberavam tudo para qualquer perfil
--    que não fosse "empresa" (inclusive prof_cnpj). Restringe ao perfil empresa.
DROP POLICY IF EXISTS "empresa_ve_seus_alunos" ON alunos;
CREATE POLICY "empresa_ve_seus_alunos" ON alunos FOR SELECT USING (
  get_meu_perfil() = 'empresa'
  AND cnpj_contratante = (SELECT cnpj FROM usuarios WHERE id = auth.uid()));

DROP POLICY IF EXISTS "empresa_ve_frequencias_seus_alunos" ON frequencias;
CREATE POLICY "empresa_ve_frequencias_seus_alunos" ON frequencias FOR SELECT USING (
  get_meu_perfil() = 'empresa'
  AND aluno_id IN (SELECT id FROM alunos WHERE cnpj_contratante =
    (SELECT cnpj FROM usuarios WHERE id = auth.uid())));

DROP POLICY IF EXISTS "empresa_ve_advertencias_seus_alunos" ON advertencias;
CREATE POLICY "empresa_ve_advertencias_seus_alunos" ON advertencias FOR SELECT USING (
  get_meu_perfil() = 'empresa'
  AND aluno_id IN (SELECT id FROM alunos WHERE cnpj_contratante =
    (SELECT cnpj FROM usuarios WHERE id = auth.uid())));

DROP POLICY IF EXISTS "empresa_ve_suspensoes_seus_alunos" ON suspensoes;
CREATE POLICY "empresa_ve_suspensoes_seus_alunos" ON suspensoes FOR SELECT USING (
  get_meu_perfil() = 'empresa'
  AND aluno_id IN (SELECT id FROM alunos WHERE cnpj_contratante =
    (SELECT cnpj FROM usuarios WHERE id = auth.uid())));

-- 6) Segurança: liga RLS na tabela usuarios (as políticas já existiam)
ALTER TABLE usuarios ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- Salas (cadastro próprio, ligado à turma) e nomes completos dos cursos
-- ============================================================
CREATE TABLE IF NOT EXISTS salas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL UNIQUE,
  descricao TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE salas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "todos_ver_salas" ON salas FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "adm_coord_gerenciar_salas" ON salas FOR ALL USING (is_adm_ou_coord()) WITH CHECK (is_adm_ou_coord());

INSERT INTO salas (nome, descricao) VALUES
  ('Auditório', NULL), ('Sala 01', NULL), ('Sala 02', NULL), ('Sala 03', NULL), ('Sala 04', NULL),
  ('Laboratório de Informática', NULL), ('CRJ', 'Centro de Referência da Juventude')
ON CONFLICT (nome) DO NOTHING;

ALTER TABLE turmas ADD COLUMN IF NOT EXISTS sala_id UUID REFERENCES salas(id);
CREATE INDEX IF NOT EXISTS idx_turmas_sala ON turmas(sala_id);
CREATE UNIQUE INDEX IF NOT EXISTS cursos_nome_key ON cursos (nome);
UPDATE cursos SET nome = 'Assistente em Logística' WHERE nome = 'Assistente me Logística';
