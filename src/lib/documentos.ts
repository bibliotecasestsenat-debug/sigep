'use client'

// Arquivo do termo assinado: envio (foto ou arquivo) e visualização.
// Fica no bucket privado "documentos", em <aluno_id>/<tipo>-<documento_id>-<momento>.<ext>.
import { createClient } from '@/lib/supabase/client'

export type TipoDoc = 'advertencia' | 'suspensao'

/** Foto do celular: reduz para no máximo 2000 px e converte em JPEG (fica leve e abre em qualquer lugar). */
async function prepararImagem(arquivo: File): Promise<Blob> {
  const url = URL.createObjectURL(arquivo)
  try {
    const img = await new Promise<HTMLImageElement>((ok, falha) => {
      const i = new Image(); i.onload = () => ok(i); i.onerror = () => falha(new Error('Não foi possível ler a imagem. Tire a foto de novo ou envie em JPG/PNG/PDF.')); i.src = url
    })
    const max = 2000
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
    const c = document.createElement('canvas')
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k)
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height)
    ctx.drawImage(img, 0, 0, c.width, c.height)
    return await new Promise<Blob>((ok, falha) => c.toBlob(b => b ? ok(b) : falha(new Error('Falha ao preparar a imagem.')), 'image/jpeg', 0.85))
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function enviarTermoAssinado(tipo: TipoDoc, documentoId: string, alunoId: string, arquivo: File) {
  const supabase = createClient()
  const ehPdf = arquivo.type === 'application/pdf' || /\.pdf$/i.test(arquivo.name)
  if (!ehPdf && !arquivo.type.startsWith('image/')) throw new Error('Envie uma foto ou um arquivo PDF.')
  const corpo: Blob = ehPdf ? arquivo : await prepararImagem(arquivo)
  if (corpo.size > 10 * 1024 * 1024) throw new Error('O arquivo passa de 10 MB. Envie um PDF menor ou uma foto.')
  const caminho = `${alunoId}/${tipo}-${documentoId}-${Date.now()}.${ehPdf ? 'pdf' : 'jpg'}`
  const up = await supabase.storage.from('documentos').upload(caminho, corpo, { contentType: ehPdf ? 'application/pdf' : 'image/jpeg', upsert: false })
  if (up.error) throw new Error(up.error.message)
  const { error } = await supabase.rpc('anexar_documento' as never, { p_tipo: tipo, p_id: documentoId, p_path: caminho } as never)
  if (error) throw new Error(error.message)
  return caminho
}

/** Abre o arquivo assinado numa nova aba (link temporário de 10 min). */
export async function abrirTermoAssinado(caminho: string) {
  const janela = window.open('', '_blank')
  const { data, error } = await createClient().storage.from('documentos').createSignedUrl(caminho, 600)
  if (error || !data) { janela?.close(); throw new Error(error?.message ?? 'Arquivo não encontrado.') }
  if (janela) janela.location.href = data.signedUrl; else window.location.href = data.signedUrl
}
