import { exigirSessao, EQUIPE } from '@/lib/sessao'
import FrequenciaClient from './FrequenciaClient'

export default async function FrequenciaPage({ searchParams }: { searchParams: Promise<{ turma?: string; data?: string }> }) {
  const { supabase, usuario } = await exigirSessao(EQUIPE)
  const sp = await searchParams

  const [turmasRes, salasRes, ativosRes] = await Promise.all([
    supabase.from('turmas')
      .select('id, codigo_sigop, nome, turno, dias_semana, data_inicio, data_termino, sala_id, sala:salas(id, nome), curso:cursos(id, nome)')
      .order('nome'),
    supabase.from('salas').select('id, nome').order('nome'),
    supabase.from('alunos').select('turma_id').eq('status', 'ativo').limit(5000),
  ])
  // Alunos ativos por turma
  const ativosPorTurma: Record<string, number> = {}
  ;(ativosRes.data ?? []).forEach(a => { ativosPorTurma[a.turma_id] = (ativosPorTurma[a.turma_id] ?? 0) + 1 })

  return (
    <FrequenciaClient
      turmas={(turmasRes.data ?? []) as never}
      salas={salasRes.data ?? []}
      ativosPorTurma={ativosPorTurma}
      inicial={{ turma: sp.turma ?? null, data: /^\d{4}-\d{2}-\d{2}$/.test(sp.data ?? '') ? sp.data! : null }}
      usuario={usuario}
    />
  )
}
