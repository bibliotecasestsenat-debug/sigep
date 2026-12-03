-- ============================================================
-- SIGEP - Acesso das empresas e regras da chamada
-- ============================================================

-- 1) Primeiro acesso: troca obrigatória de senha e e-mail
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS troca_obrigatoria BOOLEAN NOT NULL DEFAULT false;

-- 2) CNPJ comparado só pelos dígitos (a planilha grava com pontuação)
CREATE OR REPLACE FUNCTION so_digitos(t TEXT) RETURNS TEXT
  LANGUAGE sql IMMUTABLE AS $$ SELECT regexp_replace(coalesce(t, ''), '\D', '', 'g') $$;

CREATE OR REPLACE FUNCTION meu_cnpj() RETURNS TEXT
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT so_digitos(cnpj) FROM usuarios WHERE id = auth.uid() AND perfil = 'empresa'
$$;

CREATE INDEX IF NOT EXISTS idx_alunos_cnpj_digitos ON alunos (so_digitos(cnpj_contratante));

DROP POLICY IF EXISTS "empresa_ve_seus_alunos" ON alunos;
CREATE POLICY "empresa_ve_seus_alunos" ON alunos FOR SELECT USING (
  meu_cnpj() <> '' AND so_digitos(cnpj_contratante) = meu_cnpj());

DROP POLICY IF EXISTS "empresa_ve_frequencias_seus_alunos" ON frequencias;
CREATE POLICY "empresa_ve_frequencias_seus_alunos" ON frequencias FOR SELECT USING (
  meu_cnpj() <> '' AND aluno_id IN (SELECT id FROM alunos WHERE so_digitos(cnpj_contratante) = meu_cnpj()));

DROP POLICY IF EXISTS "empresa_ve_advertencias_seus_alunos" ON advertencias;
CREATE POLICY "empresa_ve_advertencias_seus_alunos" ON advertencias FOR SELECT USING (
  meu_cnpj() <> '' AND aluno_id IN (SELECT id FROM alunos WHERE so_digitos(cnpj_contratante) = meu_cnpj()));

DROP POLICY IF EXISTS "empresa_ve_suspensoes_seus_alunos" ON suspensoes;
CREATE POLICY "empresa_ve_suspensoes_seus_alunos" ON suspensoes FOR SELECT USING (
  meu_cnpj() <> '' AND aluno_id IN (SELECT id FROM alunos WHERE so_digitos(cnpj_contratante) = meu_cnpj()));

DROP POLICY IF EXISTS "empresa_ver_justif_mensais" ON justificativas_mensais;
CREATE POLICY "empresa_ver_justif_mensais" ON justificativas_mensais FOR SELECT USING (
  meu_cnpj() <> '' AND aluno_id IN (SELECT id FROM alunos WHERE so_digitos(cnpj_contratante) = meu_cnpj()));

-- A empresa vê as turmas dos seus aprendizes (curso, turno, dias)
DROP POLICY IF EXISTS "empresa_ve_turmas_seus_alunos" ON turmas;
CREATE POLICY "empresa_ve_turmas_seus_alunos" ON turmas FOR SELECT USING (
  meu_cnpj() <> '' AND id IN (SELECT turma_id FROM alunos WHERE so_digitos(cnpj_contratante) = meu_cnpj()));

-- 3) Regras da chamada (valem para qualquer tela ou integração)
--    - ninguém registra chamada de dia que ainda não chegou;
--    - professor: só nos dias da turma, a partir do início do turno
--      (manhã 7h30, tarde 13h30, noite 18h30) e até 7 dias para trás;
--    - ADM e coordenação corrigem datas passadas sem essas travas.
CREATE OR REPLACE FUNCTION validar_chamada() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  agora  TIMESTAMP := now() AT TIME ZONE 'America/Sao_Paulo';
  hoje   DATE := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  p      perfil;
  t      RECORD;
  dia    TEXT;
  abre   TIME;
BEGIN
  IF NEW.data > hoje THEN
    RAISE EXCEPTION 'Não é possível registrar chamada de %, um dia que ainda não chegou.', to_char(NEW.data, 'DD/MM/YYYY');
  END IF;

  SELECT perfil INTO p FROM usuarios WHERE id = auth.uid();
  IF p IS NULL OR p IN ('adm', 'coordenacao') THEN
    RETURN NEW;
  END IF;

  IF NEW.data < hoje - 7 THEN
    RAISE EXCEPTION 'Chamadas com mais de 7 dias só podem ser feitas ou corrigidas pela coordenação ou administração.';
  END IF;

  SELECT turno, dias_semana, nome INTO t FROM turmas WHERE id = NEW.turma_id;
  dia := (ARRAY['domingo','segunda','terca','quarta','quinta','sexta','sabado'])[extract(dow FROM NEW.data)::int + 1];
  IF coalesce(array_length(t.dias_semana, 1), 0) > 0 AND NOT (dia = ANY (t.dias_semana::text[])) THEN
    RAISE EXCEPTION 'A turma % não tem aula neste dia da semana (%).', t.nome, to_char(NEW.data, 'DD/MM/YYYY');
  END IF;

  abre := CASE t.turno WHEN 'manha' THEN TIME '07:30' WHEN 'tarde' THEN TIME '13:30' ELSE TIME '18:30' END;
  IF NEW.data = hoje AND agora::time < abre THEN
    RAISE EXCEPTION 'A chamada deste turno abre às %.', to_char(abre, 'HH24"h"MI');
  END IF;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_validar_chamada ON frequencias;
CREATE TRIGGER trg_validar_chamada BEFORE INSERT OR UPDATE ON frequencias
  FOR EACH ROW EXECUTE FUNCTION validar_chamada();

-- 4) Correção: a política de turmas consultava alunos e a de alunos consultava
--    turmas (recursão infinita). As listas da empresa passam por funções
--    SECURITY DEFINER, que não reaplicam as políticas.
CREATE OR REPLACE FUNCTION alunos_da_empresa() RETURNS SETOF uuid
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id FROM alunos WHERE meu_cnpj() <> '' AND so_digitos(cnpj_contratante) = meu_cnpj()
$$;
CREATE OR REPLACE FUNCTION turmas_da_empresa() RETURNS SETOF uuid
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT DISTINCT turma_id FROM alunos WHERE meu_cnpj() <> '' AND so_digitos(cnpj_contratante) = meu_cnpj()
$$;
DROP POLICY IF EXISTS "empresa_ve_turmas_seus_alunos" ON turmas;
CREATE POLICY "empresa_ve_turmas_seus_alunos" ON turmas FOR SELECT USING (id IN (SELECT turmas_da_empresa()));
DROP POLICY IF EXISTS "empresa_ve_frequencias_seus_alunos" ON frequencias;
CREATE POLICY "empresa_ve_frequencias_seus_alunos" ON frequencias FOR SELECT USING (aluno_id IN (SELECT alunos_da_empresa()));
DROP POLICY IF EXISTS "empresa_ve_advertencias_seus_alunos" ON advertencias;
CREATE POLICY "empresa_ve_advertencias_seus_alunos" ON advertencias FOR SELECT USING (aluno_id IN (SELECT alunos_da_empresa()));
DROP POLICY IF EXISTS "empresa_ve_suspensoes_seus_alunos" ON suspensoes;
CREATE POLICY "empresa_ve_suspensoes_seus_alunos" ON suspensoes FOR SELECT USING (aluno_id IN (SELECT alunos_da_empresa()));
DROP POLICY IF EXISTS "empresa_ver_justif_mensais" ON justificativas_mensais;
CREATE POLICY "empresa_ver_justif_mensais" ON justificativas_mensais FOR SELECT USING (aluno_id IN (SELECT alunos_da_empresa()));

-- 5) Correção: o gatilho que cria o usuário em public.usuarios usava o tipo
--    "perfil" sem schema; rodando pelo serviço de autenticação, o tipo não era
--    encontrado ("Database error creating new user").
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $function$
BEGIN
  INSERT INTO public.usuarios (id, nome, email, perfil)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'nome', split_part(NEW.email, '@', 1)),
    NEW.email,
    COALESCE((NEW.raw_user_meta_data->>'perfil')::public.perfil, 'prof_cnpj'::public.perfil)
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$function$;
