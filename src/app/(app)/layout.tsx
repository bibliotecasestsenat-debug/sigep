import { redirect } from 'next/navigation'
import Sidebar from '@/components/layout/Sidebar'
import { getSessao } from '@/lib/sessao'
import RotularTabelas from '@/components/layout/RotularTabelas'

// Layout único de todas as telas internas: o menu lateral fica montado
// entre uma tela e outra, e só o conteúdo é recarregado.
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { supabase, usuario } = await getSessao()
  if (!usuario) redirect('/login')
  if (usuario.troca_obrigatoria) redirect('/primeiro-acesso')

  // Chamadas em aberto (o banco devolve só as que o perfil pode ver)
  let pendencias = 0
  let pendenciasDocs = 0
  let pendenciasSaude = 0
  if (usuario.perfil !== 'empresa') {
    const [ch, dc, sa] = await Promise.all([
      supabase.rpc('chamadas_pendentes' as never),
      supabase.rpc('pendencias_disciplinares' as never),
      supabase.rpc('pendencias_termos_saude' as never),
    ])
    pendencias = Array.isArray(ch.data) ? ch.data.length : 0
    pendenciasDocs = Array.isArray(dc.data) ? dc.data.length : 0
    pendenciasSaude = Array.isArray(sa.data) ? sa.data.length : 0
  }

  return (
    <div className="app-shell">
      <Sidebar usuario={usuario} pendencias={pendencias} pendenciasDocs={pendenciasDocs} pendenciasSaude={pendenciasSaude} />
      <main className="app-main">
        <RotularTabelas />
        {children}
      </main>
    </div>
  )
}
