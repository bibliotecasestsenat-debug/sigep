-- ============================================================
-- SIGEP - Pendências de chamada, dias sem aula e rotina diária
-- ============================================================

-- Dias sem aula (feriado, recesso): turma_id nulo = vale para todas as turmas
CREATE TABLE IF NOT EXISTS dias_sem_aula (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  data DATE NOT NULL,
  turma_id UUID REFERENCES turmas(id) ON DELETE CASCADE,
  motivo TEXT NOT NULL,
  criado_por UUID REFERENCES usuarios(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS dias_sem_aula_unico ON dias_sem_aula (data, coalesce(turma_id, '00000000-0000-0000-0000-000000000000'::uuid));
ALTER TABLE dias_sem_aula ENABLE ROW LEVEL SECURITY;
CREATE POLICY "equipe_ver_dias_sem_aula" ON dias_sem_aula FOR SELECT USING (get_meu_perfil() IN ('adm','coordenacao','prof_efetivo','prof_cnpj'));
CREATE POLICY "adm_coord_gerenciar_dias_sem_aula" ON dias_sem_aula FOR ALL USING (is_adm_ou_coord()) WITH CHECK (is_adm_ou_coord());

-- Chamadas pendentes a partir de 03/12/2026 (início da chamada no SIGEP).
-- SECURITY INVOKER: cada perfil recebe só as turmas que pode ver.
-- Turma conta se está no período e tem aluno ativo. No próprio dia, fica pendente
-- depois do fim do turno (manhã 12h, tarde 18h, noite 22h).
-- "pendente" até 7 dias (professor ainda lança); "atrasada" depois (só coordenação).
CREATE OR REPLACE FUNCTION chamadas_pendentes()
RETURNS TABLE (turma_id uuid, turma text, codigo_sigop text, turno turno, data date, nivel text, professor_id uuid)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  WITH agora AS (
    SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date AS d, (now() AT TIME ZONE 'America/Sao_Paulo')::time AS h
  ),
  tur AS (
    SELECT t.* FROM turmas t, agora
    WHERE t.data_inicio <= agora.d AND t.data_termino >= agora.d
      AND EXISTS (SELECT 1 FROM alunos a WHERE a.turma_id = t.id AND a.status = 'ativo')
  ),
  dias AS (
    SELECT t.id, t.nome, t.codigo_sigop, t.turno, t.professor_id, g::date AS dia
    FROM tur t, agora, generate_series(greatest(t.data_inicio, DATE '2026-12-03'), agora.d, INTERVAL '1 day') g
    WHERE (ARRAY['domingo','segunda','terca','quarta','quinta','sexta','sabado'])[extract(dow FROM g)::int + 1] = ANY (t.dias_semana::text[])
  )
  SELECT d.id, d.nome, d.codigo_sigop, d.turno, d.dia,
         CASE WHEN d.dia < a.d - 7 THEN 'atrasada' ELSE 'pendente' END,
         d.professor_id
  FROM dias d, agora a
  WHERE NOT EXISTS (SELECT 1 FROM frequencias f WHERE f.turma_id = d.id AND f.data = d.dia)
    AND NOT EXISTS (SELECT 1 FROM dias_sem_aula s WHERE s.data = d.dia AND (s.turma_id IS NULL OR s.turma_id = d.id))
    AND NOT (d.dia = a.d AND a.h < CASE d.turno WHEN 'manha' THEN TIME '12:00' WHEN 'tarde' THEN TIME '18:00' ELSE TIME '22:00' END)
  ORDER BY d.dia, d.turno, d.nome
$$;
GRANT EXECUTE ON FUNCTION chamadas_pendentes() TO authenticated;

-- Rotina diária (00h05 de Brasília): aluno ativo com contrato vencido vira concluído.
-- A turma sem aluno ativo deixa a chamada, as pendências e a lista do professor,
-- e segue disponível para consulta em Turmas > Encerradas.
CREATE OR REPLACE FUNCTION rotina_diaria() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer;
BEGIN
  UPDATE alunos SET status = 'concluido', updated_at = now()
  WHERE status = 'ativo' AND data_termino_contrato IS NOT NULL
    AND data_termino_contrato < (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;
REVOKE EXECUTE ON FUNCTION rotina_diaria() FROM PUBLIC, anon, authenticated;

CREATE EXTENSION IF NOT EXISTS pg_cron;
SELECT cron.schedule('sigep-rotina-diaria', '5 3 * * *', 'SELECT public.rotina_diaria()');

-- Correção feita em 03/12/2026: turmas falsas criadas pela importação (pedaços de
-- nome no lugar do SIGOP) e já encerradas: "lly" (JM52) e "ROLINE" (JV56).
-- As chamadas foram para as turmas verdadeiras (582307 e 609702) e as falsas, apagadas.
-- Pendentes de autorização (turmas ativas): "DRO CAROLINO" (JV62) e "GABRI" (JV66).
