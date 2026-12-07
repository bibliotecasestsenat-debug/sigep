'use client'

import { useRef, useState } from 'react'
import { ui } from '@/components/ui/estilos'
import { IcAnexo, IcCamera, IcOlho } from '@/components/ui/Icones'
import { abrirTermoAssinado, enviarTermoAssinado, type TipoDoc } from '@/lib/documentos'

/** Envio do termo assinado: foto (câmera do celular) ou arquivo (PDF/imagem). */
export function AnexarTermo({ tipo, documentoId, alunoId, onEnviado, compacto, enviarArquivo }: {
  tipo?: TipoDoc; documentoId?: string; alunoId: string; onEnviado: (caminho: string) => void; compacto?: boolean
  /** Envio próprio (ex.: termo de saúde). Sem ele, anexa ao termo disciplinar `tipo`/`documentoId`. */
  enviarArquivo?: (f: File) => Promise<string>
}) {
  const foto = useRef<HTMLInputElement>(null)
  const arq = useRef<HTMLInputElement>(null)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')

  async function enviar(f?: File | null) {
    if (!f) return
    setEnviando(true); setErro('')
    try { onEnviado(await (enviarArquivo ? enviarArquivo(f) : enviarTermoAssinado(tipo!, documentoId!, alunoId, f))) }
    catch (e) { setErro((e as Error).message) }
    finally { setEnviando(false); if (foto.current) foto.current.value = ''; if (arq.current) arq.current.value = '' }
  }

  const btn = compacto ? { ...ui.btnSecundario, padding: '6px 10px', fontSize: '13px' } : ui.btnSecundario
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
        <input ref={foto} type="file" accept="image/*" capture="environment" hidden onChange={e => enviar(e.target.files?.[0])} />
        <input ref={arq} type="file" accept="application/pdf,image/*" hidden onChange={e => enviar(e.target.files?.[0])} />
        <button type="button" style={{ ...btn, opacity: enviando ? 0.6 : 1 }} disabled={enviando} onClick={() => foto.current?.click()}>
          <IcCamera tamanho={16} /> Tirar foto
        </button>
        <button type="button" style={{ ...btn, opacity: enviando ? 0.6 : 1 }} disabled={enviando} onClick={() => arq.current?.click()}>
          <IcAnexo tamanho={16} /> {enviando ? 'Enviando…' : 'Enviar arquivo'}
        </button>
      </div>
      {erro && <div style={{ ...ui.erro, padding: '6px 10px' }} role="alert">{erro}</div>}
    </div>
  )
}

export function VerTermoAssinado({ caminho, rotulo = 'Ver assinado' }: { caminho: string; rotulo?: string }) {
  const [erro, setErro] = useState('')
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
      <button type="button" style={ui.btnTexto} onClick={() => abrirTermoAssinado(caminho).catch(e => setErro((e as Error).message))}>
        <IcOlho tamanho={15} /> {rotulo}
      </button>
      {erro && <span style={{ color: '#b91c1c', fontSize: '12px' }} role="alert">{erro}</span>}
    </span>
  )
}
