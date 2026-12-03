import { exigirSessao } from '@/lib/sessao'
import AdminClient from './AdminClient'

export default async function AdminPage() {
  const { supabase } = await exigirSessao(['adm'])
  const { data: usuarios } = await supabase.from('usuarios').select('*').order('nome')
  return <AdminClient usuariosIniciais={usuarios ?? []} />
}
