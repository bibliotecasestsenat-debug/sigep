import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import TurmasClient from './TurmasClient'

export default async function TurmasPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // Buscar dados em paralelo para reduzir latência
  const [usuarioRes, turmasRes, cursosRes, professoresRes, salasRes] = await Promise.all([
    supabase.from('usuarios').select('*').eq('id', user.id).single(),
    supabase.from('turmas').select(`*, curso:cursos(id, nome), professor:usuarios(id, nome, perfil), sala:salas(id, nome)`).order('created_at', { ascending: false }),
    supabase.from('cursos').select('id, nome').order('nome'),
    supabase.from('usuarios').select('id, nome, perfil').in('perfil', ['prof_efetivo', 'prof_cnpj']).order('nome'),
    supabase.from('salas').select('id, nome').order('nome'),
  ])

  if (!usuarioRes.data) redirect('/login')

  return (
    <TurmasClient
      turmasIniciais={turmasRes.data ?? []}
      cursos={cursosRes.data ?? []}
      professores={professoresRes.data ?? []}
      salas={salasRes.data ?? []}
      usuario={usuarioRes.data}
    />
  )
}
