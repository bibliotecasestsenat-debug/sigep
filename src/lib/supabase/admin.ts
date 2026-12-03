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

// Regras compartilhadas com as telas
export { emailValido, problemaSenha } from '@/lib/conta'
