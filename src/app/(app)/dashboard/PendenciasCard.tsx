'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { ui, AZUL } from '@/components/ui/estilos'
import { IcAlerta, IcCheck, IcChamada } from '@/components/ui/Icones'
import { TURNO_LABEL, fmtData, rotuloDiaSemana } from '@/lib/turmas'

export type Pendencia = {
  turma_id: string; turma: string; codigo_sigop: string; turno: string; data: string; nivel: 'pendente' | 'atrasada'
}

const NIVEL = {
  pendente: { rotulo: 'Pendente', cor: '#b45309', fundo: '#fffbeb', borda: '#fde68a', dica: 'O professor ainda pode lançar' },
  atrasada: { rotulo: 'Atrasada', cor: '#b91c1c', fundo: '#fef2f2', borda: '#fecaca', dica: 'Mais de 7 dias: só a coordenação lança' },
}

export default function PendenciasCard({ pendencias, gestao, usuarioId }: { pendencias: Pendencia[]; gestao: boolean; usuarioId: string }) {
  const router = useRouter()
  const [semAula, setSemAula] = useState<string | null>(null) // chave da linha aberta
  const [motivo, setMotivo] = useState('')
  const [todas, setTodas] = useState(false)
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  const atrasadas = pendencias.filter(p => p.nivel === 'atrasada').length

  async function registrarSemAula(p: Pendencia) {
    if (!motivo.trim()) { setErro('Informe o motivo (ex.: feriado, recesso).'); return }
    setSalvando(true); setErro('')
    const { error } = await createClient().from('dias_sem_aula').insert({
      data: p.data, turma_id: todas ? null : p.turma_id, motivo: motivo.trim(), criado_por: usuarioId,
    } as never)
    setSalvando(false)
    if (error) { setErro(error.message); return }
    setSemAula(null); setMotivo(''); setTodas(false)
    router.refresh()
  }

  return (
    <section style={{ ...ui.card, marginBottom: '16px', overflow: 'hidden' }} aria-labelledby="pend-titulo">
      <div style={st.topo}>
        <div>
          <h2 id="pend-titulo" style={st.titulo}>Chamadas pendentes</h2>
          <p style={st.sub}>
            {pendencias.length === 0
              ? 'Nenhuma chamada em aberto.'
              : `${pendencias.length} chamada${pendencias.length !== 1 ? 's' : ''} sem registro${atrasadas ? ` · ${atrasadas} atrasada${atrasadas !== 1 ? 's' : ''}` : ''}`}
          </p>
        </div>
        {pendencias.length === 0 && <span style={{ color: '#15803d', display: 'flex' }}><IcCheck tamanho={22} /></span>}
      </div>

      {pendencias.length > 0 && (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, maxHeight: '360px', overflowY: 'auto' }}>
          {pendencias.map(p => {
            const chave = `${p.turma_id}-${p.data}`
            const n = NIVEL[p.nivel]
            return (
              <li key={chave} style={st.item}>
                <div style={st.linha}>
                  <div style={{ minWidth: '92px' }}>
                    <div style={{ fontWeight: 700, color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>{fmtData(p.data).slice(0, 5)}</div>
                    <div style={{ fontSize: '12px', color: '#64748b', textTransform: 'capitalize' }}>{rotuloDiaSemana(p.data)}</div>
                  </div>
                  <div style={{ flex: 1, minWidth: '140px' }}>
                    <div style={{ fontWeight: 600, color: '#0f172a' }}>{p.turma} <code style={{ ...ui.codigo, marginLeft: '4px' }}>{p.codigo_sigop}</code></div>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>{TURNO_LABEL[p.turno] ?? p.turno}</div>
                  </div>
                  <span title={n.dica} style={{ ...ui.etiqueta, color: n.cor, background: n.fundo, borderColor: n.borda, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    {p.nivel === 'atrasada' && <IcAlerta tamanho={12} />}{n.rotulo}
                  </span>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    {gestao && (
                      <button type="button" style={{ ...ui.btnTexto, color: '#475569' }} onClick={() => { setSemAula(semAula === chave ? null : chave); setErro('') }}>
                        Não houve aula
                      </button>
                    )}
                    <Link href={`/frequencia?turma=${p.turma_id}&data=${p.data}`} style={{ ...ui.btnPrimario, padding: '7px 12px', fontSize: '13px', textDecoration: 'none' }}>
                      <IcChamada tamanho={15} /> Fazer chamada
                    </Link>
                  </div>
                </div>

                {semAula === chave && (
                  <form style={st.semAula} onSubmit={e => { e.preventDefault(); registrarSemAula(p) }}>
                    <label style={{ ...ui.rotulo, marginBottom: 0 }} htmlFor={`m-${chave}`}>Motivo</label>
                    <input id={`m-${chave}`} style={{ ...ui.campo, maxWidth: '280px', padding: '7px 10px' }} value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Feriado, recesso, evento…" autoFocus />
                    <label style={{ display: 'flex', gap: '6px', alignItems: 'center', fontSize: '13px', color: '#334155' }}>
                      <input type="checkbox" checked={todas} onChange={e => setTodas(e.target.checked)} /> Vale para todas as turmas em {fmtData(p.data).slice(0, 5)}
                    </label>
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
  semAula: { display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginTop: '10px', padding: '10px 12px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px' },
}
