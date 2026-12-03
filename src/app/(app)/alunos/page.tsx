import { exigirSessao, EQUIPE } from '@/lib/sessao'
import AlunosClient from './AlunosClient'

// A lista de alunos não é carregada aqui: a busca é feita sob demanda pelos filtros.
export default async function AlunosPage() {
  const { supabase, usuario } = await exigirSessao(EQUIPE)

  const [turmasRes, cursosRes, totalRes, ativosRes] = await Promise.all([
    supabase.from('turmas').select('id, codigo_sigop, nome, turno, dias_semana, data_inicio, data_termino, curso_id, curso:cursos(nome)').order('nome'),
    supabase.from('cursos').select('id, nome').order('nome'),
    supabase.from('alunos').select('id', { count: 'exact', head: true }),
    supabase.from('alunos').select('id', { count: 'exact', head: true }).eq('status', 'ativo'),
  ])

  return (
    <AlunosClient
      turmas={(turmasRes.data ?? []) as never}
      cursos={cursosRes.data ?? []}
      total={totalRes.count ?? 0}
      ativos={ativosRes.count ?? 0}
      usuario={usuario}
    />
  )
}
