-- Documentos disciplinares: termo assinado anexado, anulação pela gestão
-- e pendências de advertência/suspensão por falta sem justificativa.
-- Regras definidas pelo responsável em 03/12/2026:
--   * falta sem justificativa vira pendência 3 dias depois, se ninguém justificar;
--   * uma advertência cobre todas as faltas em aberto do aluno até a data dela;
--   * com 2 advertências (desde a última suspensão), a próxima medida é suspensão;
--   * a pendência só some quando o termo assinado é anexado;
--   * coordenação e ADM podem dispensar a pendência ou anular um termo.
-- Vale para faltas a partir de 03/12/2026 (início do controle no SIGEP).

-- ── Dados impressos nos termos (a ADM pode alterar) ─────────────────────────
CREATE TABLE IF NOT EXISTS public.configuracoes (
  chave text PRIMARY KEY,
  valor text NOT NULL DEFAULT '',
  atualizado_em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.configuracoes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS equipe_ver_configuracoes ON public.configuracoes;
CREATE POLICY equipe_ver_configuracoes ON public.configuracoes FOR SELECT
  USING (public.get_meu_perfil()::text IN ('adm','coordenacao','prof_efetivo','prof_cnpj'));
DROP POLICY IF EXISTS adm_editar_configuracoes ON public.configuracoes;
CREATE POLICY adm_editar_configuracoes ON public.configuracoes FOR ALL
  USING (public.get_meu_perfil()::text = 'adm') WITH CHECK (public.get_meu_perfil()::text = 'adm');
INSERT INTO public.configuracoes (chave, valor) VALUES
  ('tecnico_nome', 'Victor Hugo Alves de Souza'),
  ('tecnico_cargo', 'Técnico de Formação Profissional Pedagógico'),
  ('cnap', '')
ON CONFLICT (chave) DO NOTHING;

-- ── Advertências e suspensões ───────────────────────────────────────────────
ALTER TABLE public.advertencias
  ADD COLUMN IF NOT EXISTS motivos text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS observacoes text,
  ADD COLUMN IF NOT EXISTS arquivo_path text,
  ADD COLUMN IF NOT EXISTS arquivo_enviado_em timestamptz,
  ADD COLUMN IF NOT EXISTS arquivo_enviado_por uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS anulada_em timestamptz,
  ADD COLUMN IF NOT EXISTS anulada_por uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS motivo_anulacao text;

ALTER TABLE public.suspensoes
  ADD COLUMN IF NOT EXISTS data_emissao date,
  ADD COLUMN IF NOT EXISTS dias date[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS motivos text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS observacoes text,
  ADD COLUMN IF NOT EXISTS arquivo_path text,
  ADD COLUMN IF NOT EXISTS arquivo_enviado_em timestamptz,
  ADD COLUMN IF NOT EXISTS arquivo_enviado_por uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS anulada_em timestamptz,
  ADD COLUMN IF NOT EXISTS anulada_por uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS motivo_anulacao text;
UPDATE public.suspensoes SET data_emissao = (created_at AT TIME ZONE 'America/Sao_Paulo')::date WHERE data_emissao IS NULL;
ALTER TABLE public.suspensoes
  ALTER COLUMN data_emissao SET DEFAULT ((now() AT TIME ZONE 'America/Sao_Paulo')::date),
  ALTER COLUMN data_emissao SET NOT NULL;

-- ── Dispensa de pendência (casos atípicos, só gestão) ───────────────────────
CREATE TABLE IF NOT EXISTS public.pendencias_dispensadas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  aluno_id uuid NOT NULL REFERENCES public.alunos(id) ON DELETE CASCADE,
  ate_data date NOT NULL,
  motivo text NOT NULL,
  criado_por uuid DEFAULT auth.uid() REFERENCES public.usuarios(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pendencias_dispensadas_aluno ON public.pendencias_dispensadas (aluno_id);
ALTER TABLE public.pendencias_dispensadas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS equipe_ver_dispensas ON public.pendencias_dispensadas;
CREATE POLICY equipe_ver_dispensas ON public.pendencias_dispensadas FOR SELECT
  USING (public.get_meu_perfil()::text IN ('adm','coordenacao','prof_efetivo','prof_cnpj'));
DROP POLICY IF EXISTS gestao_gerenciar_dispensas ON public.pendencias_dispensadas;
CREATE POLICY gestao_gerenciar_dispensas ON public.pendencias_dispensadas FOR ALL
  USING (public.is_adm_ou_coord()) WITH CHECK (public.is_adm_ou_coord());

CREATE INDEX IF NOT EXISTS frequencias_falta_data ON public.frequencias (aluno_id, data) WHERE status = 'falta';
CREATE INDEX IF NOT EXISTS advertencias_aluno ON public.advertencias (aluno_id);
CREATE INDEX IF NOT EXISTS suspensoes_aluno ON public.suspensoes (aluno_id);

-- ── Regra: com 2 advertências, a próxima medida é suspensão ─────────────────
CREATE OR REPLACE FUNCTION public.advertencias_desde_ultima_suspensao(p_aluno uuid)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT count(*)::int FROM advertencias ad
  WHERE ad.aluno_id = p_aluno AND ad.anulada_em IS NULL
    AND ad.data > coalesce((SELECT max(s.data_emissao) FROM suspensoes s
                            WHERE s.aluno_id = p_aluno AND s.anulada_em IS NULL), DATE '1900-01-01')
$$;

CREATE OR REPLACE FUNCTION public.validar_advertencia()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF public.advertencias_desde_ultima_suspensao(NEW.aluno_id) >= 2 AND NOT public.is_adm_ou_coord() THEN
    RAISE EXCEPTION 'Este aluno já tem 2 advertências. A próxima medida é a suspensão.';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_validar_advertencia ON public.advertencias;
CREATE TRIGGER trg_validar_advertencia BEFORE INSERT ON public.advertencias
  FOR EACH ROW EXECUTE FUNCTION public.validar_advertencia();

-- ── Anexar o termo assinado (professor da turma, efetivo ou gestão) ─────────
CREATE OR REPLACE FUNCTION public.anexar_documento(p_tipo text, p_id uuid, p_path text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_perfil text := public.get_meu_perfil()::text;
  v_turma uuid;
BEGIN
  IF v_perfil NOT IN ('adm','coordenacao','prof_efetivo','prof_cnpj') THEN
    RAISE EXCEPTION 'Sem permissão para anexar documentos.';
  END IF;
  IF p_tipo = 'advertencia' THEN
    SELECT turma_id INTO v_turma FROM advertencias WHERE id = p_id;
  ELSIF p_tipo = 'suspensao' THEN
    SELECT turma_id INTO v_turma FROM suspensoes WHERE id = p_id;
  ELSE
    RAISE EXCEPTION 'Tipo de documento inválido.';
  END IF;
  IF v_turma IS NULL THEN RAISE EXCEPTION 'Documento não encontrado.'; END IF;
  IF v_perfil = 'prof_cnpj' AND NOT EXISTS (SELECT 1 FROM turmas WHERE id = v_turma AND professor_id = auth.uid()) THEN
    RAISE EXCEPTION 'Só o professor da turma pode anexar este documento.';
  END IF;
  IF p_tipo = 'advertencia' THEN
    UPDATE advertencias SET arquivo_path = p_path, arquivo_enviado_em = now(), arquivo_enviado_por = auth.uid() WHERE id = p_id;
  ELSE
    UPDATE suspensoes SET arquivo_path = p_path, arquivo_enviado_em = now(), arquivo_enviado_por = auth.uid() WHERE id = p_id;
  END IF;
END $$;

-- ── Pendências disciplinares (o banco devolve só o que o perfil pode ver) ───
-- tipo: 'advertencia' | 'suspensao'   → falta sem justificativa sem medida
--       'anexar_advertencia' | 'anexar_suspensao' → termo emitido sem o arquivo assinado
CREATE OR REPLACE FUNCTION public.pendencias_disciplinares()
RETURNS TABLE(aluno_id uuid, aluno text, matricula text, turma_id uuid, codigo_sigop text, turma text,
              professor_id uuid, tipo text, faltas integer, primeira date, ultima date,
              advertencias integer, documento_id uuid, data_documento date)
LANGUAGE sql STABLE SET search_path = public AS $$
  WITH hoje AS (SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date AS d),
  cob AS (
    SELECT a.id, a.nome, a.matricula, a.turma_id,
      greatest(
        DATE '2026-12-02',
        (SELECT max(ad.data) FROM advertencias ad WHERE ad.aluno_id = a.id AND ad.anulada_em IS NULL),
        (SELECT max(s.data_emissao) FROM suspensoes s WHERE s.aluno_id = a.id AND s.anulada_em IS NULL),
        (SELECT max(p.ate_data) FROM pendencias_dispensadas p WHERE p.aluno_id = a.id)
      ) AS ate
    FROM alunos a WHERE a.status = 'ativo'
  ),
  falt AS (
    SELECT c.id, count(*)::int AS n, min(f.data) AS primeira, max(f.data) AS ultima
    FROM cob c JOIN frequencias f ON f.aluno_id = c.id, hoje
    WHERE f.status = 'falta' AND f.data > c.ate AND f.data <= hoje.d - 3
    GROUP BY c.id
  ),
  medida AS (
    SELECT c.id AS aluno_id, c.nome, c.matricula, c.turma_id,
      CASE WHEN public.advertencias_desde_ultima_suspensao(c.id) >= 2 THEN 'suspensao' ELSE 'advertencia' END AS tipo,
      fa.n, fa.primeira, fa.ultima, public.advertencias_desde_ultima_suspensao(c.id) AS adv,
      NULL::uuid AS doc, NULL::date AS data_doc
    FROM cob c JOIN falt fa ON fa.id = c.id
  ),
  anexo AS (
    SELECT ad.aluno_id, 'anexar_advertencia'::text AS tipo, ad.id AS doc, ad.data AS data_doc
    FROM advertencias ad
    WHERE ad.arquivo_path IS NULL AND ad.anulada_em IS NULL AND ad.created_at >= TIMESTAMPTZ '2026-12-03 00:00-03'
    UNION ALL
    SELECT s.aluno_id, 'anexar_suspensao', s.id, s.data_emissao
    FROM suspensoes s
    WHERE s.arquivo_path IS NULL AND s.anulada_em IS NULL AND s.created_at >= TIMESTAMPTZ '2026-12-03 00:00-03'
  ),
  tudo AS (
    SELECT m.aluno_id, m.nome, m.matricula, m.turma_id, m.tipo, m.n, m.primeira, m.ultima, m.adv, m.doc, m.data_doc FROM medida m
    UNION ALL
    SELECT x.aluno_id, a.nome, a.matricula, a.turma_id, x.tipo, 0, NULL, NULL,
           public.advertencias_desde_ultima_suspensao(x.aluno_id), x.doc, x.data_doc
    FROM anexo x JOIN alunos a ON a.id = x.aluno_id
  )
  SELECT t.aluno_id, t.nome, t.matricula, t.turma_id, tu.codigo_sigop, tu.nome, tu.professor_id,
         t.tipo, t.n, t.primeira, t.ultima, t.adv, t.doc, t.data_doc
  FROM tudo t JOIN turmas tu ON tu.id = t.turma_id
  ORDER BY CASE t.tipo WHEN 'suspensao' THEN 0 WHEN 'advertencia' THEN 1 ELSE 2 END, t.primeira NULLS LAST, t.nome
$$;

-- ── Arquivos assinados (bucket privado) ─────────────────────────────────────
-- Caminho: <aluno_id>/<tipo>-<documento_id>-<momento>.<ext>
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('documentos', 'documentos', false, 10485760, ARRAY['image/jpeg','image/png','image/webp','application/pdf'])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS documentos_equipe_envia ON storage.objects;
CREATE POLICY documentos_equipe_envia ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'documentos' AND public.get_meu_perfil()::text IN ('adm','coordenacao','prof_efetivo','prof_cnpj'));
DROP POLICY IF EXISTS documentos_ver ON storage.objects;
CREATE POLICY documentos_ver ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'documentos' AND (
    public.get_meu_perfil()::text IN ('adm','coordenacao','prof_efetivo','prof_cnpj')
    OR (public.get_meu_perfil()::text = 'empresa'
        AND (storage.foldername(name))[1] IN (SELECT x::text FROM public.alunos_da_empresa() x))
  ));
DROP POLICY IF EXISTS documentos_gestao_apaga ON storage.objects;
CREATE POLICY documentos_gestao_apaga ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'documentos' AND public.is_adm_ou_coord());
