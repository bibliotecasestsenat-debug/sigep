import { exigirSessao } from '@/lib/sessao'
import ImportarClient from './ImportarClient'

export default async function ImportarPage() {
  const { usuario } = await exigirSessao(['adm'])
  return <ImportarClient usuarioId={usuario.id} />
}
