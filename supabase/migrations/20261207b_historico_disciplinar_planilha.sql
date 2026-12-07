-- Histórico disciplinar vindo dos comentários da planilha de frequência (2024–2026).
-- origem = 'planilha': registro histórico, sem termo para anexar e sem mexer nas chamadas.
-- conta_regra = false: advertência verbal ou aplicada pela empresa (não entra na regra 2 advertências → suspensão).

alter table public.advertencias add column if not exists origem text not null default 'sigep';
alter table public.advertencias add column if not exists conta_regra boolean not null default true;
alter table public.suspensoes  add column if not exists origem text not null default 'sigep';
alter table public.suspensoes  add column if not exists conta_regra boolean not null default true;

create or replace function public.advertencias_desde_ultima_suspensao(p_aluno uuid)
returns integer language sql stable security definer set search_path = public as $$
  select count(*)::int from advertencias ad
  where ad.aluno_id = p_aluno and ad.anulada_em is null and ad.conta_regra
    and ad.data > coalesce((select max(s.data_emissao) from suspensoes s
                            where s.aluno_id = p_aluno and s.anulada_em is null and s.conta_regra), date '1900-01-01')
$$;

-- Registro histórico não passa pela trava de "3ª advertência"
create or replace function public.validar_advertencia() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.origem = 'sigep' and public.advertencias_desde_ultima_suspensao(new.aluno_id) >= 2 and not public.is_adm_ou_coord() then
    raise exception 'Este aluno já tem 2 advertências. A próxima medida é a suspensão.';
  end if;
  return new;
end $$;

-- Suspensão histórica não reescreve a frequência que veio da planilha
create or replace function public.suspensao_atualiza_chamadas() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.anulada_em is null and new.origem = 'sigep' and cardinality(new.dias) > 0 then
    perform set_config('sigep.aplicando_suspensao', '1', true);
    update frequencias set status = 'suspenso'
    where aluno_id = new.aluno_id and data = any (new.dias) and status <> 'suspenso';
    perform set_config('sigep.aplicando_suspensao', '', true);
  end if;
  return null;
end $$;

create or replace function public.aplicar_suspensao_na_chamada() returns trigger
language plpgsql security definer set search_path = public as $$
declare s record;
begin
  select data_emissao into s from suspensoes
  where aluno_id = new.aluno_id and anulada_em is null and origem = 'sigep' and new.data = any (dias)
  order by data_emissao desc limit 1;
  if found then
    new.status := 'suspenso';
    new.presente := false;
    if coalesce(trim(new.justificativa), '') = '' then
      new.justificativa := 'Suspensão (termo de ' || to_char(s.data_emissao, 'DD/MM/YYYY') || ')';
    end if;
  end if;
  return new;
end $$;

-- Pendência de "anexar o termo" só para documentos emitidos no SIGEP
create or replace function public.pendencias_disciplinares()
returns table(aluno_id uuid, aluno text, matricula text, turma_id uuid, codigo_sigop text, turma text, professor_id uuid, tipo text, faltas integer, primeira date, ultima date, advertencias integer, documento_id uuid, data_documento date)
language sql stable set search_path = public as $$
  with hoje as (select (now() at time zone 'America/Sao_Paulo')::date as d),
  cob as (
    select a.id, a.nome, a.matricula, a.turma_id,
      greatest(
        date '2026-12-02',
        (select max(ad.data) from advertencias ad where ad.aluno_id = a.id and ad.anulada_em is null),
        (select max(s.data_emissao) from suspensoes s where s.aluno_id = a.id and s.anulada_em is null),
        (select max(p.ate_data) from pendencias_dispensadas p where p.aluno_id = a.id)
      ) as ate
    from alunos a where a.status = 'ativo'
  ),
  falt as (
    select c.id, count(*)::int as n, min(f.data) as primeira, max(f.data) as ultima
    from cob c join frequencias f on f.aluno_id = c.id, hoje
    where f.status = 'falta' and f.data > c.ate and f.data <= hoje.d - 3
    group by c.id
  ),
  medida as (
    select c.id as aluno_id, c.nome, c.matricula, c.turma_id,
      case when public.advertencias_desde_ultima_suspensao(c.id) >= 2 then 'suspensao' else 'advertencia' end as tipo,
      fa.n, fa.primeira, fa.ultima, public.advertencias_desde_ultima_suspensao(c.id) as adv,
      null::uuid as doc, null::date as data_doc
    from cob c join falt fa on fa.id = c.id
  ),
  anexo as (
    select ad.aluno_id, 'anexar_advertencia'::text as tipo, ad.id as doc, ad.data as data_doc
    from advertencias ad
    where ad.arquivo_path is null and ad.anulada_em is null and ad.origem = 'sigep' and ad.created_at >= timestamptz '2026-12-03 00:00-03'
    union all
    select s.aluno_id, 'anexar_suspensao', s.id, s.data_emissao
    from suspensoes s
    where s.arquivo_path is null and s.anulada_em is null and s.origem = 'sigep' and s.created_at >= timestamptz '2026-12-03 00:00-03'
  ),
  tudo as (
    select m.aluno_id, m.nome, m.matricula, m.turma_id, m.tipo, m.n, m.primeira, m.ultima, m.adv, m.doc, m.data_doc from medida m
    union all
    select x.aluno_id, a.nome, a.matricula, a.turma_id, x.tipo, 0, null, null,
           public.advertencias_desde_ultima_suspensao(x.aluno_id), x.doc, x.data_doc
    from anexo x join alunos a on a.id = x.aluno_id
  )
  select t.aluno_id, t.nome, t.matricula, t.turma_id, tu.codigo_sigop, tu.nome, tu.professor_id,
         t.tipo, t.n, t.primeira, t.ultima, t.adv, t.doc, t.data_doc
  from tudo t join turmas tu on tu.id = t.turma_id
  order by case t.tipo when 'suspensao' then 0 when 'advertencia' then 1 else 2 end, t.primeira nulls last, t.nome
$$;
