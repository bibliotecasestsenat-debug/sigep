-- Anulação de advertência/suspensão: o motivo é obrigatório (também no banco).
-- Documentos anulados saem do histórico do aluno e do portal da empresa; a ADM vê em Administração › Documentos anulados.
alter table public.advertencias drop constraint if exists advertencias_motivo_anulacao_obrigatorio;
alter table public.advertencias add constraint advertencias_motivo_anulacao_obrigatorio
  check (anulada_em is null or char_length(btrim(coalesce(motivo_anulacao, ''))) >= 3);
alter table public.suspensoes drop constraint if exists suspensoes_motivo_anulacao_obrigatorio;
alter table public.suspensoes add constraint suspensoes_motivo_anulacao_obrigatorio
  check (anulada_em is null or char_length(btrim(coalesce(motivo_anulacao, ''))) >= 3);
