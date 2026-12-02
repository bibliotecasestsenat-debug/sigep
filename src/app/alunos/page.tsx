import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import AlunosClient from './AlunosClient'

export default async function AlunosPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // Buscar dados em paralelo para reduzir latência
  const [usuarioRes, alunosRes, turmasRes, cursosRes] = await Promise.all([
    supabase.from('usuarios').select('*').eq('id', user.id).single(),
    // A API devolve no máximo 1.000 linhas por consulta: busca em páginas
    (async () => {
      const todos: unknown[] = []
      for (let de = 0; ; de += 1000) {
        const { data } = await supabase.from('alunos').select(`*, turma:turmas(id, codigo_sigop, nome, turno, dias_semana, curso:cursos(id, nome))`).order('nome').order('id').range(de, de + 999)
        todos.push(...(data ?? []))
        if (!data || data.length < 1000) break
      }
      return { data: todos }
    })(),
    supabase.from('turmas').select('id, codigo_sigop, nome, turno, curso:cursos(nome)').order('codigo_sigop'),
    supabase.from('cursos').select('id, nome').order('nome'),
  ])

  if (!usuarioRes.data) redirect('/login')

  return (
    <AlunosClient
      alunosIniciais={(alunosRes.data ?? []) as never}
      turmas={turmasRes.data ?? []}
      cursos={cursosRes.data ?? []}
      usuario={usuarioRes.data}
    />
  )
}
