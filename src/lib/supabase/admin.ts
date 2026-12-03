// Somente no servidor (rotas de API): usa a chave de serviço do Supabase.
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import { createClient } from '@/lib/supabase/server'

/** E-mail provisório das empresas até o primeiro acesso (domínio reservado, não recebe e-mail). */
export const DOMINIO_PROVISORIO = 'empresa.sigep.invalid'

/** Cliente com a chave de serviço. SOMENTE no servidor (rotas de API). */
export function clienteServico() {
  return createSupabaseClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )
}

/** Usuário logado (pela sessão) com o perfil dele, ou null. */
export async function usuarioDaSessao() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data } = await supabase.from('usuarios').select('id, perfil, troca_obrigatoria').eq('id', user.id).single()
  return data
}

export function emailValido(e: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)
}

/** Senha: 8+ caracteres, com letra e número. Devolve o problema ou null. */
export function problemaSenha(s: string) {
  if (!s || s.length < 8) return 'A senha precisa ter pelo menos 8 caracteres.'
  if (!/[A-Za-z]/.test(s) || !/\d/.test(s)) return 'A senha precisa ter letras e números.'
  return null
}
