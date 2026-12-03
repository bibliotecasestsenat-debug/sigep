import { exigirSessao, EQUIPE } from '@/lib/sessao'
import FrequenciaClient from './FrequenciaClient'

export default async function FrequenciaPage() {
  const { supabase, usuario } = await exigirSessao(EQUIPE)

  const [turmasRes, salasRes] = await Promise.all([
    supabase.from('turmas')
      .select('id, codigo_sigop, nome, turno, dias_semana, data_inicio, data_termino, sala_id, sala:salas(id, nome), curso:cursos(id, nome)')
      .order('nome'),
    supabase.from('salas').select('id, nome').order('nome'),
  ])

  return <FrequenciaClient turmas={(turmasRes.data ?? []) as never} salas={salasRes.data ?? []} usuario={usuario} />
}
