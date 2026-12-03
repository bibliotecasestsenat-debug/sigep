import { redirect } from 'next/navigation'
import Sidebar from '@/components/layout/Sidebar'
import { getSessao } from '@/lib/sessao'

// Layout único de todas as telas internas: o menu lateral fica montado
// entre uma tela e outra, e só o conteúdo é recarregado.
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { usuario } = await getSessao()
  if (!usuario) redirect('/login')
  if (usuario.troca_obrigatoria) redirect('/primeiro-acesso')

  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <Sidebar usuario={usuario} />
      <main style={{ flex: 1, minWidth: 0, background: '#f0f4f8' }}>
        <div style={{ width: '100%', maxWidth: '1320px', margin: '0 auto' }}>
          {children}
        </div>
      </main>
    </div>
  )
}
