'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { ui, AZUL } from '@/components/ui/estilos'
import { IcAlerta, IcCheck, IcDesfazer, IcDocumento } from '@/components/ui/Icones'
import { fmtData } from '@/lib/turmas'

export type PendenciaDisciplinar = {
  aluno_id: string; aluno: string; matricula: string; turma_id: string; codigo_sigop: string; turma: string
  tipo: 'advertencia' | 'suspensao' | 'anexar_advertencia' | 'anexar_suspensao'
  faltas: number; primeira: string | null; ultima: string | null; advertencias: number
  documento_id: string | null; data_documento: string | null
}

const TIPO = {
  suspensao:          { rotulo: 'Suspensão obrigatória', cor: '#b91c1c', fundo: '#fef2f2', borda: '#fecaca', acao: 'Emitir suspensão' },
  advertencia:        { rotulo: 'Advertência',           cor: '#b45309', fundo: '#fffbeb', borda: '#fde68a', acao: 'Emitir advertência' },
  anexar_advertencia: { rotulo: 'Falta o termo assinado', cor: '#1d4ed8', fundo: '#eff6ff', borda: '#bfdbfe', acao: 'Anexar assinado' },
  anexar_suspensao:   { rotulo: 'Falta o termo assinado', cor: '#1d4ed8', fundo: '#eff6ff', borda: '#bfdbfe', acao: 'Anexar assinado' },
}

export default function PendenciasDisciplinaresCard({ itens, gestao, usuarioId }: { itens: PendenciaDisciplinar[]; gestao: boolean; usuarioId: string }) {
  const router = useRouter()
  const [aberto, setAberto] = useState<string | null>(null)
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  async function dispensar(p: PendenciaDisciplinar) {
    if (!motivo.trim()) { setErro('Informe o motivo.'); return }
    if ((p.tipo === 'anexar_advertencia' || p.tipo === 'anexar_suspensao') && motivo.trim().length < 10) { setErro('Escreva o motivo da anulação (pelo menos 10 letras). Ele vai para o relatório da ADM.'); return }
    setSalvando(true); setErro('')
    const supabase = createClient()
    const r = p.tipo === 'advertencia' || p.tipo === 'suspensao'
      ? await supabase.from('pendencias_dispensadas').insert({ aluno_id: p.aluno_id, ate_data: p.ultima, motivo: motivo.trim(), criado_por: usuarioId } as never)
      : await supabase.from(p.tipo === 'anexar_advertencia' ? 'advertencias' : 'suspensoes')
          .update({ anulada_em: new Date().toISOString(), anulada_por: usuarioId, motivo_anulacao: motivo.trim() } as never).eq('id', p.documento_id!)
    setSalvando(false)
    if (r.error) { setErro(r.error.message); return }
    setAberto(null); setMotivo(''); router.refresh()
  }

  const medidas = itens.filter(i => i.tipo === 'advertencia' || i.tipo === 'suspensao').length
  return (
    <section style={{ ...ui.card, marginBottom: '16px', overflow: 'hidden' }} aria-labelledby="pd-titulo">
      <div style={st.topo}>
        <div>
          <h2 id="pd-titulo" style={st.titulo}>Pendências disciplinares</h2>
          <p style={st.sub}>
            {itens.length === 0 ? 'Nenhuma falta sem justificativa aguardando advertência.' :
              `${medidas} aluno${medidas !== 1 ? 's' : ''} com falta sem justificativa${itens.length - medidas ? ` · ${itens.length - medidas} termo${itens.length - medidas !== 1 ? 's' : ''} sem o arquivo assinado` : ''}`}
          </p>
        </div>
        {itens.length === 0 && <span style={{ color: '#15803d', display: 'flex' }}><IcCheck tamanho={22} /></span>}
      </div>
      {itens.length > 0 && (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, maxHeight: '360px', overflowY: 'auto' }}>
          {itens.map(p => {
            const chave = `${p.tipo}-${p.aluno_id}-${p.documento_id ?? ''}`
            const t = TIPO[p.tipo]
            const href = p.tipo === 'advertencia' || p.tipo === 'suspensao' ? `/documentos?aluno=${p.aluno_id}&tipo=${p.tipo}` : `/documentos?aluno=${p.aluno_id}`
            return (
              <li key={chave} style={st.item}>
                <div style={st.linha}>
                  <div style={{ flex: 1, minWidth: '180px' }}>
                    <div style={{ fontWeight: 600, color: '#0f172a' }}>{p.aluno}</div>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>
                      {p.turma} · {p.codigo_sigop} ·{' '}
                      {p.faltas > 0
                        ? `${p.faltas} falta${p.faltas !== 1 ? 's' : ''} sem justificativa (${fmtData(p.primeira).slice(0, 5)}${p.ultima !== p.primeira ? ` a ${fmtData(p.ultima).slice(0, 5)}` : ''})`
                        : `termo de ${fmtData(p.data_documento)}`}
                      {p.tipo === 'suspensao' && ` · já tem ${p.advertencias} advertências`}
                    </div>
                  </div>
                  <span style={{ ...ui.etiqueta, color: t.cor, background: t.fundo, borderColor: t.borda, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    {p.tipo === 'suspensao' && <IcAlerta tamanho={12} />}{t.rotulo}
                  </span>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    {gestao && (
                      <button type="button" style={{ ...ui.btnTexto, color: '#475569' }} onClick={() => { setAberto(aberto === chave ? null : chave); setErro(''); setMotivo('') }}>
                        <IcDesfazer tamanho={14} /> {p.tipo === 'advertencia' || p.tipo === 'suspensao' ? 'Dispensar' : 'Anular termo'}
                      </button>
                    )}
                    <Link href={href} style={{ ...ui.btnPrimario, padding: '7px 12px', fontSize: '13px', textDecoration: 'none' }}>
                      <IcDocumento tamanho={15} /> {t.acao}
                    </Link>
                  </div>
                </div>
                {aberto === chave && (
                  <form style={st.form} onSubmit={e => { e.preventDefault(); dispensar(p) }}>
                    <label style={{ ...ui.rotulo, marginBottom: 0 }} htmlFor={`d-${chave}`}>Motivo</label>
                    <input id={`d-${chave}`} style={{ ...ui.campo, maxWidth: '320px', padding: '7px 10px' }} value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Caso atípico, justificativa entregue…" autoFocus />
                    <button type="submit" style={{ ...ui.btnSecundario, padding: '7px 12px', fontSize: '13px' }} disabled={salvando}>{salvando ? 'Salvando…' : 'Confirmar'}</button>
                    {erro && <span style={{ color: '#b91c1c', fontSize: '13px' }} role="alert">{erro}</span>}
                  </form>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

const st: Record<string, React.CSSProperties> = {
  topo: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '18px 20px 14px', borderBottom: '1px solid #f1f5f9' },
  titulo: { fontSize: '15px', fontWeight: 700, color: AZUL },
  sub: { fontSize: '12px', color: '#64748b', marginTop: '2px' },
  item: { borderBottom: '1px solid #f1f5f9', padding: '12px 20px' },
  linha: { display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' },
  form: { display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginTop: '10px', padding: '10px 12px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px' },
}
