import { cache } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import type { Perfil, Usuario } from '@/types/database'

/**
 * Usuário logado + cliente Supabase, uma vez por requisição.
 * O layout e a página chamam esta função; o `cache` evita repetir
 * a consulta de autenticação e de perfil na mesma navegação.
 */
export const getSessao = cache(async () => {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { supabase, usuario: null as Usuario | null }
  const { data: usuario } = await supabase.from('usuarios').select('*').eq('id', user.id).single()
  return { supabase, usuario: (usuario ?? null) as Usuario | null }
})

/** Exige login (e, se informado, um dos perfis). Empresa vai para o portal dela. */
export async function exigirSessao(perfis?: Perfil[]) {
  const { supabase, usuario } = await getSessao()
  if (!usuario) redirect('/login')
  if (perfis && !perfis.includes(usuario.perfil)) {
    redirect(usuario.perfil === 'empresa' ? '/empresa' : '/dashboard')
  }
  return { supabase, usuario }
}

export const EQUIPE: Perfil[] = ['adm', 'coordenacao', 'prof_efetivo', 'prof_cnpj']
export const GESTAO: Perfil[] = ['adm', 'coordenacao']
