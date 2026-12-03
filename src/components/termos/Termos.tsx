'use client'

// Termos de advertência e de suspensão em folha A4, reproduzindo os modelos
// oficiais da unidade (SEST SENAT - Termo de Advertência - IS Aprendizagem
// Profissional.docx e Suspensão.docm). Medidas em pt tiradas dos PDFs oficiais.
// Logos e selo: arquivos oficiais extraídos dos próprios modelos (public/termos).
import type { CSSProperties } from 'react'
import { MOTIVOS_ADV, MOTIVOS_SUSP, dataPorExtenso, listarDias, type DadosTermo } from '@/lib/termos'
import { fmtData } from '@/lib/turmas'

const folha: CSSProperties = {
  position: 'relative', width: '210mm', height: '297mm', background: '#fff', color: '#000',
  overflow: 'hidden', boxSizing: 'border-box', margin: 0, textAlign: 'left',
}
const FONTE_ADV = 'Aptos, "Segoe UI", Arial, "Liberation Sans", sans-serif'
const FONTE_SUSP = 'Arial, "Liberation Sans", Helvetica, sans-serif'
const CAIXA = '"MS Gothic", "Segoe UI Symbol", "DejaVu Sans", sans-serif'

// Bloco em fluxo: cada linha com a distância (em pt) do topo da linha anterior.
const linha = (gap: number, lh = 14.7): CSSProperties => ({ marginTop: `${gap - lh}pt`, lineHeight: `${lh}pt` })

export function TermoAdvertencia({ d }: { d: DadosTermo }) {
  return (
    <div className="folha-a4" style={{ ...folha, fontFamily: FONTE_ADV, fontSize: '11pt' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/termos/advertencia-topo.png" alt="SEST SENAT" style={{ position: 'absolute', top: 0, left: 0, width: '210mm', height: 'auto', display: 'block' }} />

      <div style={{ position: 'absolute', top: '73pt', left: '35.5pt', width: '503.5pt', textAlign: 'center', fontWeight: 700, fontSize: '15pt', lineHeight: '19.5pt' }}>
        ADVERTÊNCIA DISCIPLINAR
      </div>

      {/* Caixa da unidade */}
      <div style={{ position: 'absolute', top: '107pt', left: '55pt', width: '235pt', height: '169pt', background: '#f2f2f2', boxSizing: 'border-box', padding: '16pt 7.5pt 0', fontSize: '10pt', lineHeight: '13.4pt' }}>
        <div style={{ textAlign: 'center', fontWeight: 700 }}>SEST SENAT</div>
        <div style={{ marginTop: '13.6pt' }}><strong>Unidade Operacional</strong> Floriano Rangel Peixoto – DN122</div>
        <div>Endereço: Rua Francisco Sousa dos Santos, 1025, Jardim Limoeiro, Serra/ES</div>
        <div>CEP: 29.164-153</div>
        <div>CNPJ: 73.471.963/0031-62</div>
        <div>Nº da declaração de habilitação no CNAP: {d.config.cnap ? d.config.cnap : '________________'}</div>
      </div>

      {/* Identificação do aprendiz */}
      <div style={{ position: 'absolute', top: '133pt', left: '311pt', width: '228pt', fontSize: '10pt', lineHeight: '13.4pt', fontWeight: 700 }}>
        <div>NOME: {d.aluno.nome.toUpperCase()}</div>
        <div style={{ marginTop: '10.1pt' }}>Matrícula: {d.aluno.matricula}</div>
        <div style={{ marginTop: '9.9pt' }}>Turma: {d.turma.codigo_sigop}</div>
        <div style={{ marginTop: '10.1pt' }}>Curso: {d.turma.curso ?? ''}</div>
      </div>

      {/* Corpo */}
      <div style={{ position: 'absolute', top: '285pt', left: '35.5pt', width: '503.5pt' }}>
        <div style={{ lineHeight: '14.7pt' }}>
          Este documento informa que o aprendiz identificado recebeu uma <strong>advertência disciplinar</strong>, conforme as regras do regulamento interno da instituição.
        </div>
        <div style={{ marginTop: '16pt', borderTop: '0.75pt solid #000' }} />
        <div style={{ ...linha(23.6), marginTop: '8pt', fontWeight: 700, color: '#00b0f0' }}>Motivos da Advertência:</div>
        <div style={{ marginTop: '6.9pt' }}>
          {MOTIVOS_ADV.map(m => (
            <div key={m.key} style={{ lineHeight: '15.5pt' }}>
              <span style={{ fontFamily: CAIXA, display: 'inline-block', width: '15pt', height: '15.5pt', lineHeight: '15.5pt', verticalAlign: 'top', fontSize: '11pt' }}>{d.motivos.includes(m.key) ? '☒' : '☐'}</span>{m.label}
            </div>
          ))}
        </div>
        <div style={{ ...linha(41.3 - 15.5 + 14.7), whiteSpace: 'pre-wrap' }}>Obs.: {d.observacoes}</div>
        <div style={{ ...linha(26.8), textAlign: 'center' }}>{fmtData(d.data)}</div>
        <div style={{ ...linha(26.5), textAlign: 'center' }}>Serra, Espírito Santo.</div>
        <div style={{ ...linha(44), textAlign: 'center' }}>_________________________________________</div>
        <div style={{ ...linha(14.5), textAlign: 'center' }}>{d.config.tecnico_nome}</div>
        <div style={{ ...linha(14.8), textAlign: 'center' }}>{d.config.tecnico_cargo}</div>
        <div style={{ ...linha(44), fontWeight: 700 }}>Recebido e assinado pelo aluno</div>
        <div style={linha(29.3)}>Assinatura: __________________________________</div>
        <div style={linha(14.5)}>Data: __ /__/______</div>
      </div>

      <div style={{ position: 'absolute', top: '814pt', left: '20pt', fontSize: '7pt', lineHeight: '9.6pt' }}>
        Este documento foi classificado como informação interna e não deve ser compartilhado com pessoas de fora da Organização.
      </div>
    </div>
  )
}

export function TermoSuspensao({ d }: { d: DadosTermo }) {
  const dias = d.dias ?? []
  const n = String(dias.length || 3).padStart(2, '0')
  const marcado = (k: string) => d.motivos.includes(k)
  const assinaturas = ['Técnico de Formação Profissional', 'Instrutor (a)', 'Responsável pelo Jovem', 'Nome do aluno e assinatura', 'Responsável na empresa']
  return (
    <div className="folha-a4" style={{ ...folha, fontFamily: FONTE_SUSP, fontSize: '12pt' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/termos/logo-sest-senat-horizontal.png" alt="SEST SENAT" style={{ position: 'absolute', top: '28pt', left: '58pt', width: '192pt', height: 'auto' }} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/termos/selo-jovem-aprendiz.png" alt="Jovem Aprendiz SEST SENAT" style={{ position: 'absolute', top: '11pt', left: '472pt', width: '102pt', height: 'auto' }} />

      <div style={{ position: 'absolute', top: '83pt', left: '42.5pt', width: '510pt', textAlign: 'center', fontWeight: 700, fontSize: '16pt', lineHeight: '18pt' }}>SUSPENSÃO</div>

      <div style={{ position: 'absolute', top: '113pt', left: '42.5pt', width: '510.5pt' }}>
        <p style={{ margin: 0, lineHeight: '20.6pt', textAlign: 'justify' }}>
          A coordenação pedagógica do programa Jovem Aprendiz, com base na Lei nº. 10.097 de 19/12/2000 e Decreto nº. 5598 de 01/12/2005,
          Capítulo V, Seção VIII, Artigo 28, inciso II, vem aplicar uma suspensão de {n} dias {listarDias(dias)} a(o) aluna(o) {d.aluno.nome.toUpperCase()} do
          Programa de Aprendizagem, em virtude do seguinte fato:
        </p>
        <div style={{ marginTop: '20.6pt' }}>
          {MOTIVOS_SUSP.map(m => (
            <div key={m.key} style={{ lineHeight: '20.5pt', display: 'flex' }}>
              <span style={{ width: '17pt', display: 'inline-flex', justifyContent: 'space-between' }}>
                <span>(</span><span style={{ fontWeight: 700 }}>{marcado(m.key) ? 'X' : ''}</span><span />
              </span>
              <span>) {m.label}</span>
            </div>
          ))}
        </div>
        <p style={{ margin: '12.3pt 0 0', lineHeight: '13.75pt', textAlign: 'justify', whiteSpace: 'pre-wrap' }}>
          <strong>Outros:</strong> {d.observacoes}
        </p>
        <div style={{ marginTop: '38pt', textAlign: 'right', lineHeight: '13.4pt' }}>Serra /ES, {dataPorExtenso(d.data)}.</div>
        <div style={{ marginTop: '30pt' }}>
          {assinaturas.map(r => (
            <div key={r} style={{ marginTop: '41.8pt', width: '260pt' }}>
              <div style={{ borderTop: '0.9pt solid #000' }} />
              <div style={{ lineHeight: '13.4pt', marginTop: '1pt' }}>{r}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Rodapé */}
      <div style={{ position: 'absolute', top: '797pt', left: '102.5pt', width: '390pt', borderTop: '1.5pt solid #002060' }} />
      <div style={{ position: 'absolute', top: '802pt', left: 0, width: '210mm', textAlign: 'center', fontFamily: 'Verdana, "DejaVu Sans", sans-serif', fontSize: '8pt', lineHeight: '11pt' }}>
        <div style={{ color: '#002060' }}>SEST SENAT - UNIDADE DN122</div>
        <div style={{ color: '#003366', fontSize: '7.5pt' }}>Rua Francisco Sousa dos Santos, 1025, Jardim Limoeiro, Serra/ES - Cep: 29.164-153 – Tel.: (27) 3205-1050</div>
      </div>
    </div>
  )
}

export function Termo({ d }: { d: DadosTermo }) {
  return d.tipo === 'advertencia' ? <TermoAdvertencia d={d} /> : <TermoSuspensao d={d} />
}

/** Nome de arquivo: "Advertencia - NOME - 2026-12-03.pdf" */
export function nomeArquivo(d: DadosTermo, ext = 'pdf') {
  const t = d.tipo === 'advertencia' ? 'Advertencia' : 'Suspensao'
  return `${t} - ${d.aluno.nome} - ${d.data}.${ext}`.replace(/[\\/:*?"<>|]/g, '')
}

function esperarImagens(doc: Document) {
  return Promise.all(Array.from(doc.images).map(img => img.complete ? Promise.resolve() : new Promise<void>(r => { img.onload = () => r(); img.onerror = () => r() })))
}

/**
 * Imprime só a folha, em A4 inteiro e sem margens.
 * Usa a própria janela: põe a folha num bloco no fim da página e, na impressão,
 * esconde todo o resto (num quadro oculto o Chrome reduzia a folha pela metade).
 */
export async function imprimirFolha(el: HTMLElement | null, titulo = 'Documento') {
  if (!el) return
  document.getElementById('area-impressao')?.remove()
  document.getElementById('estilo-impressao')?.remove()
  const area = document.createElement('div')
  area.id = 'area-impressao'
  area.innerHTML = el.outerHTML
  const estilo = document.createElement('style')
  estilo.id = 'estilo-impressao'
  estilo.textContent = `
#area-impressao{display:none}
@media print{
  @page{size:A4 portrait;margin:0}
  html,body{margin:0!important;padding:0!important;background:#fff!important;width:210mm!important;min-width:0!important;height:auto!important;overflow:visible!important}
  body>*:not(#area-impressao){display:none!important}
  #area-impressao{display:block!important;position:static!important;margin:0!important;padding:0!important;width:210mm}
  #area-impressao .folha-a4{width:210mm!important;height:296.5mm!important;margin:0!important;transform:none!important;break-after:avoid;page-break-after:avoid}
  *{-webkit-print-color-adjust:exact;print-color-adjust:exact}
}`
  document.head.appendChild(estilo)
  document.body.appendChild(area)
  await esperarImagens(document)
  await (document as Document & { fonts?: { ready: Promise<unknown> } }).fonts?.ready
  const tituloAntes = document.title
  document.title = titulo.replace(/\.$/, '') || tituloAntes // nome sugerido ao salvar como PDF
  const limpar = () => { area.remove(); estilo.remove(); document.title = tituloAntes; window.removeEventListener('afterprint', limpar) }
  window.addEventListener('afterprint', limpar)
  window.print()
}

/** Gera o PDF da folha (A4) e baixa. */
export async function baixarPdfFolha(el: HTMLElement | null, nome: string) {
  if (!el) return
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')])
  // Cópia fora da tela, em tamanho real (a prévia pode estar reduzida)
  const caixa = document.createElement('div')
  Object.assign(caixa.style, { position: 'fixed', left: '-10000px', top: '0', width: '210mm', background: '#fff', zIndex: '-1' })
  caixa.innerHTML = el.outerHTML
  document.body.appendChild(caixa)
  try {
    await esperarImagens(document)
    const alvo = caixa.firstElementChild as HTMLElement
    const canvas = await html2canvas(alvo, { scale: 2.5, backgroundColor: '#ffffff', useCORS: true, logging: false })
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 210, 297)
    pdf.save(nome)
  } finally {
    caixa.remove()
  }
}
