'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ui } from '@/components/ui/estilos'
import { IcBuscar, IcDownload, IcPlanilha, IcSetaEsquerda } from '@/components/ui/Icones'
import { resumoMotivos } from '@/lib/termos'
import { fmtData } from '@/lib/turmas'

export type Anulado = {
  id: string; tipo: 'advertencia' | 'suspensao'; data: string; dias: string[]
  texto: string | null; observacoes: string | null; motivos: string[] | null; origem: string | null
  aluno: string; matricula: string; empresa: string; turma: string; sigop: string
  emitidoPor: string; emitidoEm: string; anuladaEm: string; anuladaPor: string; motivoAnulacao: string
}

type Tipo = '' | 'advertencia' | 'suspensao'
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const dataHora = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })
const diaLocal = (iso: string) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }) // AAAA-MM-DD
const nomeTipo = (t: Anulado['tipo']) => t === 'advertencia' ? 'Advertência' : 'Suspensão'
const motivoDoc = (d: Anulado) => resumoMotivos(d.tipo, d.motivos, d.observacoes) || d.texto || ''

export default function AnulacoesClient({ itens }: { itens: Anulado[] }) {
  const [busca, setBusca] = useState('')
  const [tipo, setTipo] = useState<Tipo>('')
  const [de, setDe] = useState('')
  const [ate, setAte] = useState('')
  const [gerando, setGerando] = useState('')

  const lista = useMemo(() => {
    const q = norm(busca.trim())
    return itens.filter(d => {
      if (tipo && d.tipo !== tipo) return false
      const dia = diaLocal(d.anuladaEm)
      if (de && dia < de) return false
      if (ate && dia > ate) return false
      if (q && !norm(`${d.aluno} ${d.matricula} ${d.turma} ${d.sigop} ${d.motivoAnulacao} ${d.anuladaPor}`).includes(q)) return false
      return true
    })
  }, [itens, busca, tipo, de, ate])

  const nAdv = lista.filter(d => d.tipo === 'advertencia').length
  const periodo = de || ate ? `${de ? fmtData(de) : 'início'} a ${ate ? fmtData(ate) : 'hoje'}` : 'todo o período'

  async function excel() {
    setGerando('xlsx')
    try {
      const XLSX = await import('xlsx')
      const linhas = lista.map(d => ({
        'Anulado em': dataHora(d.anuladaEm), 'Anulado por': d.anuladaPor, 'Motivo da anulação': d.motivoAnulacao,
        'Documento': nomeTipo(d.tipo), 'Data do documento': fmtData(d.data), 'Dias de suspensão': d.dias.map(fmtData).join(', '),
        'Aluno': d.aluno, 'Matrícula': d.matricula, 'Turma': d.turma, 'SIGOP': d.sigop, 'Empresa': d.empresa,
        'Motivo do documento': motivoDoc(d), 'Emitido por': d.emitidoPor, 'Origem': d.origem === 'planilha' ? 'Planilha' : 'SIGEP',
      }))
      const ws = XLSX.utils.aoa_to_sheet([[`Documentos anulados · SEST SENAT Serra (DN122) · ${periodo}`], []])
      XLSX.utils.sheet_add_json(ws, linhas.length ? linhas : [{ 'Anulado em': 'Nenhum documento anulado neste filtro' }], { origin: 'A3' })
      ws['!cols'] = [17, 24, 50, 12, 12, 30, 34, 14, 10, 10, 28, 50, 24, 9].map(w => ({ wch: w }))
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'Anulados')
      XLSX.writeFile(wb, `Documentos anulados - ${periodo.replace(/\//g, '-')}.xlsx`)
    } finally { setGerando('') }
  }

  async function pdf() {
    setGerando('pdf')
    try {
      const [{ jsPDF }, mod] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
      const autoTable = (mod as unknown as { default: (d: unknown, o: unknown) => void }).default
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
      try {
        const r = await fetch('/logo-sest-senat.png'); const b = await r.blob()
        const url = await new Promise<string>(ok => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result)); fr.readAsDataURL(b) })
        doc.addImage(url, 'PNG', 14, 9, 52, 52 * 318 / 2400)
      } catch { /* sem logo */ }
      doc.setFontSize(14); doc.setTextColor(0, 41, 105); doc.text('Documentos anulados', 283, 13, { align: 'right' })
      doc.setFontSize(9); doc.setTextColor(90); doc.text(`SEST SENAT Serra (DN122) · ${periodo} · ${lista.length} documento(s)`, 283, 18, { align: 'right' })
      autoTable(doc, {
        startY: 24,
        head: [['Anulado em', 'Por', 'Documento', 'Aluno', 'Turma', 'Motivo da anulação']],
        body: lista.map(d => [dataHora(d.anuladaEm), d.anuladaPor, `${nomeTipo(d.tipo)} de ${fmtData(d.data)}`, `${d.aluno}\n${d.matricula}`, `${d.turma} · ${d.sigop}`, d.motivoAnulacao]),
        styles: { fontSize: 8, cellPadding: 1.8, valign: 'top' },
        headStyles: { fillColor: [0, 41, 105], textColor: 255 },
        columnStyles: { 0: { cellWidth: 28 }, 1: { cellWidth: 34 }, 2: { cellWidth: 34 }, 3: { cellWidth: 58 }, 4: { cellWidth: 30 } },
        margin: { left: 14, right: 14 },
      })
      doc.save(`Documentos anulados - ${periodo.replace(/\//g, '-')}.pdf`)
    } finally { setGerando('') }
  }

  return (
    <div className="pagina" style={ui.pagina}>
      <div style={ui.cabecalho}>
        <div>
          <Link href="/admin" style={{ ...ui.btnTexto, padding: 0, textDecoration: 'none', marginBottom: '6px' }}><IcSetaEsquerda tamanho={15} /> Administração</Link>
          <h1 style={ui.titulo}>Documentos anulados</h1>
          <p style={ui.subtitulo}>Advertências e suspensões anuladas pela coordenação ou ADM. Elas não aparecem no histórico do aluno nem para a empresa, e não contam na regra das 2 advertências.</p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" style={ui.btnSecundario} onClick={excel} disabled={!!gerando}><IcPlanilha tamanho={16} /> {gerando === 'xlsx' ? 'Gerando…' : 'Excel'}</button>
          <button type="button" style={ui.btnSecundario} onClick={pdf} disabled={!!gerando}><IcDownload tamanho={16} /> {gerando === 'pdf' ? 'Gerando…' : 'PDF'}</button>
        </div>
      </div>

      <div style={{ ...ui.card, padding: '14px 16px', marginBottom: '14px', display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div style={{ flex: '2 1 240px' }}>
          <label style={ui.rotulo} htmlFor="an-busca">Buscar</label>
          <div style={{ position: 'relative' }}>
            <span style={{ position: 'absolute', left: 10, top: 10, color: '#94a3b8' }}><IcBuscar tamanho={16} /></span>
            <input id="an-busca" style={{ ...ui.campo, paddingLeft: '34px' }} placeholder="Aluno, matrícula, turma ou motivo" value={busca} onChange={e => setBusca(e.target.value)} />
          </div>
        </div>
        <div style={{ flex: '1 1 150px' }}>
          <label style={ui.rotulo} htmlFor="an-de">Anulados de</label>
          <input id="an-de" type="date" style={ui.campo} value={de} onChange={e => setDe(e.target.value)} />
        </div>
        <div style={{ flex: '1 1 150px' }}>
          <label style={ui.rotulo} htmlFor="an-ate">até</label>
          <input id="an-ate" type="date" style={ui.campo} value={ate} onChange={e => setAte(e.target.value)} />
        </div>
        <div>
          <span style={ui.rotulo}>Documento</span>
          <div style={ui.grupoFiltros} role="group" aria-label="Documento">
            {([['', 'Todos'], ['advertencia', 'Advertências'], ['suspensao', 'Suspensões']] as [Tipo, string][]).map(([v, r]) => (
              <button key={v || 'todos'} type="button" className="chip" aria-pressed={tipo === v} onClick={() => setTipo(v)}>{r}</button>
            ))}
          </div>
        </div>
      </div>

      <p style={{ fontSize: '13px', color: '#64748b', margin: '0 0 8px' }}>
        {lista.length} documento{lista.length !== 1 ? 's' : ''} anulado{lista.length !== 1 ? 's' : ''} · {nAdv} advertência{nAdv !== 1 ? 's' : ''} e {lista.length - nAdv} suspens{lista.length - nAdv !== 1 ? 'ões' : 'ão'} · {periodo}
      </p>

      <div style={{ ...ui.card, overflowX: 'auto' }}>
        {lista.length === 0 ? <div style={ui.vazio}>Nenhum documento anulado neste filtro.</div> : (
          <table className="tabela-cartoes" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead><tr>
              <th style={ui.th} data-cartao="titulo">Aluno</th>
              <th style={ui.th}>Documento</th>
              <th style={ui.th}>Anulado em</th>
              <th style={ui.th}>Por</th>
              <th style={ui.th}>Motivo da anulação</th>
            </tr></thead>
            <tbody>
              {lista.map(d => (
                <tr key={d.tipo + d.id} className="linha-tabela">
                  <td style={ui.td}>
                    <div style={{ fontWeight: 600, color: '#0f172a' }}>{d.aluno}</div>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>{d.matricula} · {d.turma} {d.sigop && `· ${d.sigop}`}</div>
                  </td>
                  <td style={{ ...ui.td, whiteSpace: 'nowrap' }}>
                    <span style={{ ...ui.etiqueta, ...(d.tipo === 'suspensao' ? { color: '#991b1b', background: '#fef2f2', borderColor: '#fecaca' } : { color: '#92400e', background: '#fffbeb', borderColor: '#fde68a' }) }}>{nomeTipo(d.tipo)}</span>
                    <div style={{ fontSize: '12px', color: '#64748b', marginTop: '3px' }}>de {fmtData(d.data)}{d.origem === 'planilha' ? ' · planilha' : ''}</div>
                  </td>
                  <td style={{ ...ui.td, whiteSpace: 'nowrap' }}>{dataHora(d.anuladaEm)}</td>
                  <td style={ui.td}>{d.anuladaPor || '—'}</td>
                  <td style={{ ...ui.td, maxWidth: '420px' }}>{d.motivoAnulacao}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
