import { exigirSessao, GESTAO } from '@/lib/sessao'
import CursosClient from './CursosClient'

export default async function CursosPage() {
  const { supabase, usuario } = await exigirSessao(GESTAO)

  const [{ data: cursos }, { data: turmas }, { data: alunos }] = await Promise.all([
    supabase.from('cursos').select('*').order('nome'),
    supabase.from('turmas').select('id, curso_id, data_inicio, data_termino'),
    supabase.from('alunos').select('turma_id').eq('status', 'ativo'),
  ])

  // Turmas em andamento e alunos ativos por curso
  const hoje = new Date().toISOString().slice(0, 10)
  const cursoDaTurma = new Map((turmas ?? []).map(t => [t.id, t.curso_id]))
  const resumo: Record<string, { turmas: number; andamento: number; ativos: number }> = {}
  ;(turmas ?? []).forEach(t => {
    const r = (resumo[t.curso_id] ??= { turmas: 0, andamento: 0, ativos: 0 })
    r.turmas++
    if (t.data_inicio <= hoje && t.data_termino >= hoje) r.andamento++
  })
  ;(alunos ?? []).forEach(a => {
    const c = cursoDaTurma.get(a.turma_id)
    if (c) (resumo[c] ??= { turmas: 0, andamento: 0, ativos: 0 }).ativos++
  })

  return <CursosClient cursosIniciais={cursos ?? []} resumo={resumo} usuario={usuario} />
}
