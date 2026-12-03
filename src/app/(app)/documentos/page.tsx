import { exigirSessao, EQUIPE } from '@/lib/sessao'
import DocumentosClient from './DocumentosClient'

export default async function DocumentosPage() {
  const { supabase, usuario } = await exigirSessao(EQUIPE)

  const { data: turmas } = await supabase
    .from('turmas')
    .select('id, codigo_sigop, nome, turno, dias_semana, curso:cursos(nome)')
    .order('codigo_sigop')

  return <DocumentosClient turmas={turmas ?? []} usuario={usuario} />
}
