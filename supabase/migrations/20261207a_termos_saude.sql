-- Termos de saúde: autorização (responsável, ou o próprio aluno maior de idade)
-- para Fisioterapia, Odontologia, Nutrição e Psicologia.
-- Só a equipe (ADM, coordenação, professores) vê e marca; a empresa não vê.

-- Quem da equipe pode ver/editar o aluno (prof. CNPJ: só alunos das próprias turmas)
create or replace function public.equipe_acessa_aluno(p_aluno uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when public.is_adm_ou_coord() or public.is_prof_efetivo() then true
    when public.get_meu_perfil() = 'prof_cnpj' then exists (
      select 1 from alunos a join turmas t on t.id = a.turma_id
      where a.id = p_aluno and t.professor_id = auth.uid())
    else false end
$$;

create table if not exists public.termos_saude (
  aluno_id      uuid primary key references public.alunos(id) on delete cascade,
  fisioterapia  boolean not null default false,
  odontologia   boolean not null default false,
  nutricao      boolean not null default false,
  psicologia    boolean not null default false,
  observacao    text,
  origem        text not null default 'sigep',          -- 'planilha' na importação inicial
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid default auth.uid()
);

create table if not exists public.termos_saude_arquivos (
  id          uuid primary key default gen_random_uuid(),
  aluno_id    uuid not null references public.alunos(id) on delete cascade,
  path        text not null,
  enviado_em  timestamptz not null default now(),
  enviado_por uuid default auth.uid()
);
create index if not exists termos_saude_arquivos_aluno on public.termos_saude_arquivos(aluno_id);

create or replace function public.termos_saude_carimbo() returns trigger language plpgsql as $$
begin new.atualizado_em := now(); new.atualizado_por := auth.uid(); return new; end $$;
drop trigger if exists trg_termos_saude_carimbo on public.termos_saude;
create trigger trg_termos_saude_carimbo before update on public.termos_saude
  for each row execute function public.termos_saude_carimbo();

alter table public.termos_saude enable row level security;
alter table public.termos_saude_arquivos enable row level security;

create policy equipe_ver_termos_saude on public.termos_saude for select
  using ((select public.equipe_acessa_aluno(aluno_id)));
create policy equipe_inserir_termos_saude on public.termos_saude for insert
  with check ((select public.equipe_acessa_aluno(aluno_id)));
create policy equipe_editar_termos_saude on public.termos_saude for update
  using ((select public.equipe_acessa_aluno(aluno_id))) with check ((select public.equipe_acessa_aluno(aluno_id)));
create policy gestao_apagar_termos_saude on public.termos_saude for delete
  using ((select public.is_adm_ou_coord()));

create policy equipe_ver_arquivos_saude on public.termos_saude_arquivos for select
  using ((select public.equipe_acessa_aluno(aluno_id)));
create policy equipe_enviar_arquivos_saude on public.termos_saude_arquivos for insert
  with check ((select public.equipe_acessa_aluno(aluno_id)) and path like 'saude/' || aluno_id::text || '/%');
create policy gestao_apagar_arquivos_saude on public.termos_saude_arquivos for delete
  using ((select public.is_adm_ou_coord()));

-- Arquivos ficam em documentos/saude/<aluno_id>/...; a regra da empresa olha a 1ª pasta
-- (id do aluno), então "saude/" nunca aparece para ela.

-- Alunos ativos com termo incompleto (o banco devolve só os que o perfil pode ver)
create or replace function public.pendencias_termos_saude()
returns table(aluno_id uuid, nome text, turma_id uuid, turma text, codigo_sigop text,
              fisioterapia boolean, odontologia boolean, nutricao boolean, psicologia boolean, anexos int)
language sql stable set search_path = public as $$
  select a.id, a.nome, t.id, t.nome, t.codigo_sigop,
         coalesce(s.fisioterapia,false), coalesce(s.odontologia,false), coalesce(s.nutricao,false), coalesce(s.psicologia,false),
         (select count(*)::int from termos_saude_arquivos f where f.aluno_id = a.id)
  from alunos a join turmas t on t.id = a.turma_id
  left join termos_saude s on s.aluno_id = a.id
  where a.status = 'ativo'
    and not (coalesce(s.fisioterapia,false) and coalesce(s.odontologia,false) and coalesce(s.nutricao,false) and coalesce(s.psicologia,false))
  order by t.nome, a.nome
$$;
