import { exigirSessao, EQUIPE } from '@/lib/sessao'
import TurmasClient from './TurmasClient'

export default async function TurmasPage() {
  const { supabase, usuario } = await exigirSessao(EQUIPE)

  const [turmasRes, cursosRes, professoresRes, salasRes, ativosRes] = await Promise.all([
    supabase.from('turmas').select(`*, curso:cursos(id, nome), professor:usuarios(id, nome, perfil), sala:salas(id, nome)`).order('data_inicio', { ascending: false }),
    supabase.from('cursos').select('id, nome').order('nome'),
    supabase.from('usuarios').select('id, nome, perfil').in('perfil', ['prof_efetivo', 'prof_cnpj']).order('nome'),
    supabase.from('salas').select('id, nome').order('nome'),
    // A API devolve no máximo 1.000 linhas por consulta: busca em páginas
    (async () => {
      const todos: { turma_id: string; status: string }[] = []
      for (let de = 0; de < 20000; de += 1000) {
        const { data } = await supabase.from('alunos').select('turma_id, status').order('id').range(de, de + 999)
        todos.push(...((data ?? []) as { turma_id: string; status: string }[]))
        if (!data || data.length < 1000) break
      }
      return { data: todos }
    })(),
  ])
  // Alunos por turma: ativos e total
  const contagem: Record<string, { ativos: number; total: number }> = {}
  ;(ativosRes.data ?? []).forEach(a => {
    const c = (contagem[a.turma_id] ??= { ativos: 0, total: 0 })
    c.total++
    if (a.status === 'ativo') c.ativos++
  })

  return (
    <TurmasClient
      turmasIniciais={turmasRes.data ?? []}
      cursos={cursosRes.data ?? []}
      professores={professoresRes.data ?? []}
      salas={salasRes.data ?? []}
      contagem={contagem}
      usuario={usuario}
    />
  )
}
