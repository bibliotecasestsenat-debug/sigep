'use client'

import { useMemo, useState } from 'react'
import type { Usuario } from '@/types/database'
import { ui, AZUL } from '@/components/ui/estilos'
import { IcBuscar, IcDownload, IcFechar, IcPlanilha, IcUsuario } from '@/components/ui/Icones'
import { TURNO_LABEL, ORDEM_DIAS, fmtData, rotuloDias, rotuloDiaSemana } from '@/lib/turmas'
import { etapaDocumento, listarDias, resumoMotivos } from '@/lib/termos'
import { VerTermoAssinado } from '@/components/termos/AnexarTermo'

type Turma = {
  id: string; codigo_sigop: string; nome: string; turno: string; dias_semana: string[]
  data_inicio: string; data_termino: string; curso: { nome: string } | null
}
type Aluno = {
  id: string; nome: string; matricula: string; status: string; empresa: string | null; cnpj_contratante: string | null
  data_inicio_contrato: string | null; data_termino_contrato: string | null; turma: Turma | null
}
type Frequencia = { id: string; aluno_id: string; turma_id: string; data: string; presente: boolean; status?: string; justificativa: string | null }
type Advertencia = { id: string; aluno_id: string; descricao: string; data: string; motivos?: string[] | null; observacoes?: string | null; arquivo_path?: string | null; anulada_em?: string | null; origem?: string | null }
type Suspensao = {
  id: string; aluno_id: string; motivo: string; data_inicio: string; data_termino: string; data_emissao?: string | null
  dias?: string[] | null; motivos?: string[] | null; observacoes?: string | null; arquivo_path?: string | null; anulada_em?: string | null; origem?: string | null
}

interface Props {
  usuario: Usuario & { cnpj?: string | null }
  alunos: Aluno[]; frequencias: Frequencia[]; advertencias: Advertencia[]; suspensoes: Suspensao[]
}

const STATUS_FREQ: Record<string, { rotulo: string; cor: string; fundo: string }> = {
  presente:    { rotulo: 'Presente',          cor: '#15803d', fundo: '#f0fdf4' },
  falta:       { rotulo: 'Falta',             cor: '#b91c1c', fundo: '#fef2f2' },
  justificada: { rotulo: 'Falta justificada', cor: '#b45309', fundo: '#fffbeb' },
  empresa:     { rotulo: 'Na empresa',        cor: '#1d4ed8', fundo: '#eff6ff' },
  greve:       { rotulo: 'Greve',             cor: '#475569', fundo: '#f1f5f9' },
  suspenso:    { rotulo: 'Suspenso',          cor: '#6d28d9', fundo: '#f5f3ff' },
}
const statusDe = (f: Frequencia) => STATUS_FREQ[f.status ?? ''] ?? STATUS_FREQ[f.presente ? 'presente' : 'falta']
const CURTO: Record<string, string> = { segunda: 'Seg', terca: 'Ter', quarta: 'Qua', quinta: 'Qui', sexta: 'Sex', sabado: 'Sáb' }

type Situacao = '' | 'abaixo75' | 'semjust' | 'advertencia' | 'suspensao'
const SITUACOES: { v: Situacao; rotulo: string }[] = [
  { v: '', rotulo: 'Todos' },
  { v: 'abaixo75', rotulo: 'Frequência abaixo de 75%' },
  { v: 'semjust', rotulo: 'Com falta sem justificativa' },
  { v: 'advertencia', rotulo: 'Com advertência' },
  { v: 'suspensao', rotulo: 'Com suspensão' },
]

function formatarCNPJ(c: string) {
  const n = c.replace(/\D/g, '')
  return n.length === 14 ? `${n.slice(0, 2)}.${n.slice(2, 5)}.${n.slice(5, 8)}/${n.slice(8, 12)}-${n.slice(12)}` : c
}
function nomeMes(m: string) {
  const [y, mon] = m.split('-')
  const n = new Date(Number(y), Number(mon) - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
  return n.charAt(0).toUpperCase() + n.slice(1)
}

function estatisticas(fs: Frequencia[]) {
  const aulas = fs.filter(f => f.status !== 'greve') // greve não conta como aula dada
  const presencas = aulas.filter(f => f.presente).length
  const semJust = aulas.filter(f => (f.status ?? (f.presente ? 'presente' : 'falta')) === 'falta').length
  const justificadas = aulas.filter(f => f.status === 'justificada').length
  const suspenso = aulas.filter(f => f.status === 'suspenso').length
  const pct = aulas.length ? Math.round((presencas / aulas.length) * 100) : null
  return { aulas: aulas.length, presencas, faltas: aulas.length - presencas, semJust, justificadas, suspenso, pct }
}
function corPct(p: number | null) { return p === null ? '#94a3b8' : p >= 75 ? '#15803d' : p >= 60 ? '#b45309' : '#b91c1c' }

export default function EmpresaClient({ usuario, alunos, frequencias, advertencias, suspensoes }: Props) {
  const cnpj = usuario.cnpj ? formatarCNPJ(usuario.cnpj) : ''
  const nomeEmpresa = alunos[0]?.empresa || usuario.nome

  // ── Filtros ──────────────────────────────────────────────────────────────
  const [busca, setBusca] = useState('')
  const [fTurma, setFTurma] = useState('')
  const [fDia, setFDia] = useState('')
  const [mes, setMes] = useState('')
  const [situacao, setSituacao] = useState<Situacao>('')
  const [visao, setVisao] = useState<'aprendiz' | 'tabela'>('aprendiz')
  const [sel, setSel] = useState<string | null>(null)
  const [aba, setAba] = useState<'frequencia' | 'documentos'>('frequencia')
  const [exportando, setExportando] = useState('')

  const turmas = useMemo(() => {
    const m = new Map<string, Turma>()
    alunos.forEach(a => { if (a.turma) m.set(a.turma.id, a.turma) })
    return [...m.values()].sort((a, b) => a.nome.localeCompare(b.nome))
  }, [alunos])
  const diasExistentes = useMemo(() => ORDEM_DIAS.filter(d => turmas.some(t => (t.dias_semana ?? []).includes(d))), [turmas])
  const meses = useMemo(() => [...new Set(frequencias.map(f => f.data.slice(0, 7)))].sort().reverse(), [frequencias])

  const freqPeriodo = useMemo(() => mes ? frequencias.filter(f => f.data.startsWith(mes)) : frequencias, [frequencias, mes])
  const freqPorAluno = useMemo(() => {
    const m = new Map<string, Frequencia[]>()
    freqPeriodo.forEach(f => { const l = m.get(f.aluno_id); if (l) l.push(f); else m.set(f.aluno_id, [f]) })
    m.forEach(l => l.sort((a, b) => b.data.localeCompare(a.data)))
    return m
  }, [freqPeriodo])
  const advPorAluno = useMemo(() => agrupar(advertencias.filter(a => !a.anulada_em)), [advertencias])
  const suspPorAluno = useMemo(() => agrupar(suspensoes.filter(s => !s.anulada_em)), [suspensoes])

  const linhas = useMemo(() => alunos.map(a => ({
    a, st: estatisticas(freqPorAluno.get(a.id) ?? []),
    adv: advPorAluno.get(a.id) ?? [], susp: suspPorAluno.get(a.id) ?? [],
  })), [alunos, freqPorAluno, advPorAluno, suspPorAluno])

  const filtradas = useMemo(() => {
    const q = busca.trim().toLowerCase()
    return linhas.filter(({ a, st, adv, susp }) =>
      (!q || a.nome.toLowerCase().includes(q) || a.matricula.toLowerCase().includes(q)) &&
      (!fTurma || a.turma?.id === fTurma) &&
      (!fDia || (a.turma?.dias_semana ?? []).includes(fDia)) &&
      (situacao !== 'abaixo75' || (st.pct !== null && st.pct < 75)) &&
      (situacao !== 'semjust' || st.semJust > 0) &&
      (situacao !== 'advertencia' || adv.length > 0) &&
      (situacao !== 'suspensao' || susp.length > 0))
  }, [linhas, busca, fTurma, fDia, situacao])

  const resumo = useMemo(() => {
    const comPct = filtradas.filter(l => l.st.pct !== null)
    return {
      total: filtradas.length,
      media: comPct.length ? Math.round(comPct.reduce((s, l) => s + (l.st.pct ?? 0), 0) / comPct.length) : null,
      abaixo: comPct.filter(l => (l.st.pct ?? 0) < 75).length,
      semJust: filtradas.reduce((s, l) => s + l.st.semJust, 0),
      docs: filtradas.reduce((s, l) => s + l.adv.length + l.susp.length, 0),
    }
  }, [filtradas])

  const filtrosAtivos = !!(busca || fTurma || fDia || mes || situacao)
  const limpar = () => { setBusca(''); setFTurma(''); setFDia(''); setMes(''); setSituacao('') }
  const atual = sel ? linhas.find(l => l.a.id === sel) ?? null : null
  const periodoTxt = mes ? nomeMes(mes) : 'Todo o período'

  // ── Exportação ───────────────────────────────────────────────────────────
  const ctx = { nomeEmpresa, cnpj, periodoTxt }
  async function exportar(tipo: 'xlsx' | 'pdf', individual: boolean) {
    setExportando(tipo + (individual ? '-1' : ''))
    try {
      const alvo = individual && atual ? [atual] : filtradas
      if (tipo === 'xlsx') await exportarExcel(alvo, freqPorAluno, ctx)
      else await exportarPdf(alvo, freqPorAluno, ctx, individual)
    } finally { setExportando('') }
  }

  return (
    <div className="pagina" style={ui.pagina}>
      <div style={{ ...ui.cabecalho, alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={st.iconeEmpresa}><IcUsuario tamanho={20} /></div>
          <div>
            <h1 style={ui.titulo}>{nomeEmpresa}</h1>
            <p style={{ ...ui.subtitulo, marginTop: '2px' }}>{cnpj && <span style={{ fontFamily: 'ui-monospace, monospace' }}>{cnpj} · </span>}Portal de Frequência — Jovem Aprendiz</p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" style={ui.btnSecundario} onClick={() => exportar('xlsx', false)} disabled={!!exportando || !filtradas.length}>
            <IcPlanilha tamanho={16} /> {exportando === 'xlsx' ? 'Gerando…' : 'Excel'}
          </button>
          <button type="button" style={ui.btnSecundario} onClick={() => exportar('pdf', false)} disabled={!!exportando || !filtradas.length}>
            <IcDownload tamanho={16} /> {exportando === 'pdf' ? 'Gerando…' : 'PDF'}
          </button>
        </div>
      </div>

      {/* Indicadores do recorte */}
      <div style={st.cards}>
        <Card rotulo="Aprendizes" valor={resumo.total} sub={filtrosAtivos ? `de ${alunos.length} ativos` : 'ativos'} />
        <Card rotulo="Frequência média" valor={resumo.media === null ? '—' : `${resumo.media}%`} cor={corPct(resumo.media)} />
        <Card rotulo="Abaixo de 75%" valor={resumo.abaixo === 0 ? 'Nenhum' : resumo.abaixo} cor={resumo.abaixo ? '#b91c1c' : '#15803d'} destaque={resumo.abaixo > 0 ? 'alerta' : 'ok'} />
        <Card rotulo="Faltas sem justificativa" valor={resumo.semJust} cor={resumo.semJust ? '#b91c1c' : undefined} />
        <Card rotulo="Advertências e suspensões" valor={resumo.docs} />
      </div>

      {/* Filtros */}
      <section style={{ ...ui.card, padding: '16px 18px', marginBottom: '16px' }} aria-label="Filtros">
        <div style={st.filtros}>
          <div style={{ flex: '2 1 240px' }}>
            <label style={ui.rotulo} htmlFor="e-busca">Aprendiz</label>
            <div style={{ position: 'relative' }}>
              <span style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: '#64748b', display: 'flex' }}><IcBuscar tamanho={16} /></span>
              <input id="e-busca" style={{ ...ui.campo, paddingLeft: '34px' }} value={busca} onChange={e => setBusca(e.target.value)} placeholder="Nome ou matrícula" />
            </div>
          </div>
          <div style={{ flex: '2 1 240px' }}>
            <label style={ui.rotulo} htmlFor="e-turma">Turma</label>
            <select id="e-turma" style={ui.campo} value={fTurma} onChange={e => setFTurma(e.target.value)}>
              <option value="">Todas as turmas ({turmas.length})</option>
              {turmas.map(t => <option key={t.id} value={t.id}>{t.nome} · {t.codigo_sigop} · {rotuloDias(t.dias_semana)}, {TURNO_LABEL[t.turno]?.toLowerCase()}</option>)}
            </select>
          </div>
          <div style={{ flex: '1 1 180px' }}>
            <label style={ui.rotulo} htmlFor="e-mes">Período</label>
            <select id="e-mes" style={ui.campo} value={mes} onChange={e => setMes(e.target.value)}>
              <option value="">Todo o período</option>
              {meses.map(m => <option key={m} value={m}>{nomeMes(m)}</option>)}
            </select>
          </div>
        </div>
        <div style={{ ...st.filtros, marginTop: '12px' }}>
          <div>
            <span style={ui.rotulo}>Dia em que vai ao SEST SENAT</span>
            <div style={ui.grupoFiltros} role="group" aria-label="Dia de aula">
              {diasExistentes.map(d => <button key={d} type="button" className="chip" aria-pressed={fDia === d} onClick={() => setFDia(fDia === d ? '' : d)}>{CURTO[d]}</button>)}
            </div>
          </div>
          <div>
            <span style={ui.rotulo}>Situação</span>
            <div style={ui.grupoFiltros} role="group" aria-label="Situação">
              {SITUACOES.map(s => <button key={s.v} type="button" className="chip" aria-pressed={situacao === s.v} onClick={() => setSituacao(s.v)}>{s.rotulo}</button>)}
            </div>
          </div>
          {filtrosAtivos && <button type="button" style={{ ...ui.btnTexto, alignSelf: 'flex-end' }} onClick={limpar}><IcFechar tamanho={14} /> Limpar filtros</button>}
        </div>
      </section>

      {/* Visão */}
      <div style={st.abasVisao} role="tablist" aria-label="Visão">
        <button role="tab" aria-selected={visao === 'aprendiz'} style={{ ...st.abaVisao, ...(visao === 'aprendiz' ? st.abaVisaoOn : {}) }} onClick={() => setVisao('aprendiz')}>Por aprendiz</button>
        <button role="tab" aria-selected={visao === 'tabela'} style={{ ...st.abaVisao, ...(visao === 'tabela' ? st.abaVisaoOn : {}) }} onClick={() => setVisao('tabela')}>Tabela geral</button>
        <span style={{ marginLeft: 'auto', fontSize: '13px', color: '#64748b', alignSelf: 'center' }}>{filtradas.length} aprendiz{filtradas.length !== 1 ? 'es' : ''} · {periodoTxt}</span>
      </div>

      {visao === 'tabela' ? (
        <div style={{ ...ui.card, overflowX: 'auto' }}>
          {filtradas.length === 0 ? <div style={ui.vazio}>Nenhum aprendiz com esses filtros.</div> : (
            <table className="tabela-cartoes" style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead><tr>
                <th style={ui.th} data-cartao="titulo">Aprendiz</th><th style={ui.th}>Turma</th><th style={ui.th}>Dias</th>
                <th style={{ ...ui.th, textAlign: 'right' }}>Freq.</th><th style={{ ...ui.th, textAlign: 'right' }}>Aulas</th><th style={{ ...ui.th, textAlign: 'right' }}>Presenças</th>
                <th style={{ ...ui.th, textAlign: 'right' }}>Faltas s/ just.</th><th style={{ ...ui.th, textAlign: 'right' }}>Justificadas</th>
                <th style={{ ...ui.th, textAlign: 'right' }}>Advert.</th><th style={{ ...ui.th, textAlign: 'right' }}>Susp.</th>
              </tr></thead>
              <tbody>
                {filtradas.map(({ a, st: s, adv, susp }) => (
                  <tr key={a.id} className="linha-tabela" style={{ cursor: 'pointer' }} onClick={() => { setSel(a.id); setVisao('aprendiz'); setAba('frequencia'); irParaDetalhe() }}>
                    <td style={ui.td}><div style={{ fontWeight: 600, color: '#0f172a' }}>{a.nome}</div><div style={{ fontSize: '12px', color: '#64748b' }}>{a.matricula}</div></td>
                    <td style={ui.td}>{a.turma?.nome} <span style={{ color: '#64748b' }}>· {a.turma?.codigo_sigop}</span></td>
                    <td style={{ ...ui.td, whiteSpace: 'nowrap' }}>{rotuloDias(a.turma?.dias_semana)} · {TURNO_LABEL[a.turma?.turno ?? '']}</td>
                    <td style={{ ...ui.td, textAlign: 'right', fontWeight: 700, color: corPct(s.pct) }}>{s.pct === null ? '—' : `${s.pct}%`}</td>
                    <td style={st.num}>{s.aulas}</td><td style={st.num}>{s.presencas}</td>
                    <td style={{ ...st.num, color: s.semJust ? '#b91c1c' : undefined, fontWeight: s.semJust ? 700 : 400 }}>{s.semJust}</td>
                    <td style={st.num}>{s.justificadas}</td>
                    <td style={{ ...st.num, color: adv.length ? '#b45309' : undefined }}>{adv.length}</td>
                    <td style={{ ...st.num, color: susp.length ? '#b91c1c' : undefined }}>{susp.length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        <div style={st.layout}>
          {/* Lista */}
          <div className="empresa-lista" style={st.lista}>
            {filtradas.length === 0 ? <div style={{ ...ui.vazio, padding: '32px 16px' }}>Nenhum aprendiz com esses filtros.</div> : (
              <div className="empresa-rolagem" style={{ maxHeight: '640px', overflowY: 'auto' }}>
                {filtradas.map(({ a, st: s, adv, susp }) => {
                  const on = sel === a.id
                  return (
                    <button key={a.id} type="button" style={{ ...st.itemAluno, background: on ? '#eff6ff' : '#fff', borderLeftColor: on ? AZUL : 'transparent' }}
                      onClick={() => { setSel(on ? null : a.id); setAba('frequencia'); if (!on) irParaDetalhe() }} aria-pressed={on}>
                      <div style={{ flex: 1, textAlign: 'left', minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: '13px', color: '#1e293b' }}>{a.nome}</div>
                        <div style={{ fontSize: '11px', color: '#64748b', marginTop: '1px' }}>{a.matricula} · {a.turma?.codigo_sigop} · {rotuloDias(a.turma?.dias_semana)}</div>
                        {(adv.length > 0 || susp.length > 0) && (
                          <div style={{ display: 'flex', gap: '4px', marginTop: '4px' }}>
                            {adv.length > 0 && <span style={{ ...ui.etiqueta, ...st.tagAdv, fontSize: '10px', padding: '1px 5px' }}>{adv.length} advert.</span>}
                            {susp.length > 0 && <span style={{ ...ui.etiqueta, ...st.tagSusp, fontSize: '10px', padding: '1px 5px' }}>{susp.length} susp.</span>}
                          </div>
                        )}
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '15px', fontWeight: 700, color: corPct(s.pct) }}>{s.pct === null ? '—' : `${s.pct}%`}</div>
                        <div style={{ fontSize: '10px', color: '#64748b' }}>{s.semJust} falta{s.semJust !== 1 ? 's' : ''} s/ just.</div>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {/* Detalhe */}
          <div id="empresa-detalhe" className="empresa-detalhe" style={st.detalhe}>
            {!atual ? (
              <div style={{ ...ui.vazio, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', padding: '80px 24px' }}>
                <span style={{ color: '#cbd5e1' }}><IcUsuario tamanho={44} /></span>
                Selecione um aprendiz para ver a frequência, as faltas e os documentos.
              </div>
            ) : (
              <Detalhe linha={atual} freqs={freqPorAluno.get(atual.a.id) ?? []} aba={aba} setAba={setAba} periodoTxt={periodoTxt}
                exportando={exportando} onExportar={t => exportar(t, true)} />
            )}
          </div>
        </div>
      )}
    </div>
  )
}

/** No celular/tablet a lista fica em cima do detalhe: ao escolher o aprendiz, rola até o detalhe. */
function irParaDetalhe() {
  if (typeof window === 'undefined' || window.innerWidth >= 1024) return
  setTimeout(() => document.getElementById('empresa-detalhe')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
}

type Linha = { a: Aluno; st: ReturnType<typeof estatisticas>; adv: Advertencia[]; susp: Suspensao[] }

function Detalhe({ linha, freqs, aba, setAba, periodoTxt, exportando, onExportar }: {
  linha: Linha; freqs: Frequencia[]; aba: 'frequencia' | 'documentos'; setAba: (a: 'frequencia' | 'documentos') => void
  periodoTxt: string; exportando: string; onExportar: (t: 'xlsx' | 'pdf') => void
}) {
  const { a, st: s, adv, susp } = linha
  const docs = [
    ...adv.map(d => ({ id: d.id, tipo: 'advertencia' as const, data: d.data, texto: resumoMotivos('advertencia', d.motivos, d.observacoes) || d.descricao, dias: '', arquivo: d.arquivo_path, etapa: etapaDocumento(d) })),
    ...susp.map(d => ({ id: d.id, tipo: 'suspensao' as const, data: d.data_emissao ?? d.data_inicio, texto: resumoMotivos('suspensao', d.motivos, d.observacoes) || d.motivo, dias: listarDias((d.dias ?? []).length ? d.dias! : [d.data_inicio, d.data_termino]), arquivo: d.arquivo_path, etapa: etapaDocumento(d) })),
  ].sort((x, y) => y.data.localeCompare(x.data))

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <div>
          <h2 style={{ fontSize: '18px', fontWeight: 700, color: '#0f172a' }}>{a.nome}</h2>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '6px' }}>
            <span style={st.chip}>{a.matricula}</span>
            {a.turma && <span style={st.chip}>{a.turma.codigo_sigop} — {a.turma.nome}</span>}
            {a.turma?.curso && <span style={st.chip}>{a.turma.curso.nome}</span>}
            {a.turma && <span style={st.chip}>Vai ao SEST SENAT: {rotuloDias(a.turma.dias_semana)}, {TURNO_LABEL[a.turma.turno]?.toLowerCase()}</span>}
            {a.data_inicio_contrato && <span style={st.chip}>Contrato: {fmtData(a.data_inicio_contrato)}{a.data_termino_contrato ? ` → ${fmtData(a.data_termino_contrato)}` : ''}</span>}
          </div>
        </div>
        <div style={{ display: 'flex', gap: '6px' }}>
          <button type="button" style={st.btnPeq} onClick={() => onExportar('xlsx')} disabled={!!exportando}><IcPlanilha tamanho={15} /> {exportando === 'xlsx-1' ? 'Gerando…' : 'Excel'}</button>
          <button type="button" style={st.btnPeq} onClick={() => onExportar('pdf')} disabled={!!exportando}><IcDownload tamanho={15} /> {exportando === 'pdf-1' ? 'Gerando…' : 'PDF'}</button>
        </div>
      </div>

      <div style={st.stats}>
        <Mini valor={s.pct === null ? '—' : `${s.pct}%`} rotulo="Frequência" cor={corPct(s.pct)} />
        <Mini valor={s.presencas} rotulo="Presenças" />
        <Mini valor={s.semJust} rotulo="Faltas sem justificativa" cor={s.semJust ? '#b91c1c' : undefined} />
        <Mini valor={s.justificadas} rotulo="Faltas justificadas" cor={s.justificadas ? '#b45309' : undefined} />
        <Mini valor={adv.length} rotulo="Advertências" cor={adv.length ? '#b45309' : undefined} />
        <Mini valor={susp.length} rotulo="Suspensões" cor={susp.length ? '#b91c1c' : undefined} />
      </div>
      <p style={{ fontSize: '12px', color: '#64748b', margin: '0 0 12px' }}>Período: {periodoTxt}. Greve não conta como aula.</p>

      <div style={st.abas}>
        <button style={{ ...st.aba, ...(aba === 'frequencia' ? st.abaOn : {}) }} onClick={() => setAba('frequencia')}>Frequência ({freqs.length})</button>
        <button style={{ ...st.aba, ...(aba === 'documentos' ? st.abaOn : {}) }} onClick={() => setAba('documentos')}>Advertências e suspensões ({docs.length})</button>
      </div>

      {aba === 'frequencia' ? (
        freqs.length === 0 ? <div style={ui.vazio}>Nenhum registro de frequência neste período.</div> : (
          <div style={{ overflowX: 'auto' }}>
            <table className="tabela-cartoes" style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead><tr><th style={ui.th} data-cartao="titulo">Data</th><th style={ui.th}>Dia</th><th style={{ ...ui.th, textAlign: 'center' }}>Situação</th><th style={ui.th}>Justificativa</th></tr></thead>
              <tbody>
                {freqs.map(f => {
                  const sf = statusDe(f)
                  return (
                    <tr key={f.id} className="linha-tabela">
                      <td style={ui.td}>{fmtData(f.data)}</td>
                      <td style={{ ...ui.td, color: '#64748b', textTransform: 'capitalize' }}>{rotuloDiaSemana(f.data)}</td>
                      <td style={{ ...ui.td, textAlign: 'center' }}><span style={{ ...st.pill, background: sf.fundo, color: sf.cor }}>{sf.rotulo}</span></td>
                      <td style={{ ...ui.td, fontSize: '12px', color: '#64748b', fontStyle: f.justificativa ? 'normal' : 'italic' }}>
                        {f.justificativa || (f.status === 'falta' ? 'Sem justificativa' : '')}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )
      ) : docs.length === 0 ? <div style={ui.vazio}>Nenhuma advertência ou suspensão.</div> : (
        <div style={{ display: 'grid', gap: '10px' }}>
          {docs.map(d => (
            <div key={d.id} style={st.doc}>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={{ ...ui.etiqueta, ...(d.tipo === 'suspensao' ? st.tagSusp : st.tagAdv) }}>{d.tipo === 'advertencia' ? 'Advertência' : 'Suspensão'}</span>
                <strong style={{ fontSize: '14px', color: '#0f172a' }}>{fmtData(d.data)}</strong>
                <span style={{ ...ui.etiqueta, color: d.etapa.cor, background: d.etapa.fundo, borderColor: d.etapa.borda }}>{d.etapa.rotulo}</span>
                <span style={{ marginLeft: 'auto' }}>{d.arquivo ? <VerTermoAssinado caminho={d.arquivo} rotulo="Ver e imprimir o termo assinado" /> : <span style={{ fontSize: '12px', color: '#64748b' }}>O termo assinado aparece aqui quando for anexado.</span>}</span>
              </div>
              {d.dias && <div style={{ fontSize: '13px', color: '#334155', marginTop: '6px' }}>Dias de suspensão: {d.dias}</div>}
              <div style={{ fontSize: '13px', color: '#475569', marginTop: '4px' }}>{d.texto}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function agrupar<T extends { aluno_id: string }>(l: T[]) {
  const m = new Map<string, T[]>()
  l.forEach(x => { const a = m.get(x.aluno_id); if (a) a.push(x); else m.set(x.aluno_id, [x]) })
  return m
}

function Card({ rotulo, valor, sub, cor, destaque }: { rotulo: string; valor: number | string; sub?: string; cor?: string; destaque?: 'alerta' | 'ok' }) {
  const bg = destaque === 'alerta' ? { background: '#fff7ed', borderColor: '#fed7aa' } : destaque === 'ok' ? { background: '#f0fdf4', borderColor: '#bbf7d0' } : {}
  return (
    <div style={{ ...ui.card, padding: '14px 18px', ...bg }}>
      <div style={{ fontSize: '11px', fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '6px' }}>{rotulo}</div>
      <div style={{ fontSize: '26px', fontWeight: 700, color: cor ?? '#0f172a', fontVariantNumeric: 'tabular-nums' }}>{valor}</div>
      {sub && <div style={{ fontSize: '12px', color: '#64748b' }}>{sub}</div>}
    </div>
  )
}
function Mini({ valor, rotulo, cor }: { valor: number | string; rotulo: string; cor?: string }) {
  return (
    <div style={{ background: '#f8fafc', borderRadius: '8px', padding: '10px 14px', textAlign: 'center', minWidth: '92px' }}>
      <div style={{ fontSize: '20px', fontWeight: 700, color: cor ?? '#0f172a', fontVariantNumeric: 'tabular-nums' }}>{valor}</div>
      <div style={{ fontSize: '11px', color: '#64748b' }}>{rotulo}</div>
    </div>
  )
}

// ── Exportação ─────────────────────────────────────────────────────────────
type Ctx = { nomeEmpresa: string; cnpj: string; periodoTxt: string }
const arquivoBase = (c: Ctx, sufixo: string) => `Frequencia ${sufixo} - ${c.nomeEmpresa} - ${c.periodoTxt}`.replace(/[\\/:*?"<>|]/g, '')

async function exportarExcel(linhas: Linha[], freqs: Map<string, Frequencia[]>, c: Ctx) {
  const XLSX = await import('xlsx')
  const resumo = linhas.map(({ a, st: s, adv, susp }) => ({
    'Aprendiz': a.nome, 'Matrícula': a.matricula, 'Turma': a.turma?.nome ?? '', 'Código SIGOP': a.turma?.codigo_sigop ?? '',
    'Curso': a.turma?.curso?.nome ?? '', 'Dias no SEST SENAT': rotuloDias(a.turma?.dias_semana), 'Turno': TURNO_LABEL[a.turma?.turno ?? ''] ?? '',
    'Início do contrato': fmtData(a.data_inicio_contrato), 'Término do contrato': fmtData(a.data_termino_contrato),
    'Aulas': s.aulas, 'Presenças': s.presencas, 'Faltas sem justificativa': s.semJust, 'Faltas justificadas': s.justificadas,
    'Frequência (%)': s.pct ?? '', 'Advertências': adv.length, 'Suspensões': susp.length,
  }))
  const diario = linhas.flatMap(({ a }) => (freqs.get(a.id) ?? []).slice().sort((x, y) => x.data.localeCompare(y.data)).map(f => ({
    'Aprendiz': a.nome, 'Matrícula': a.matricula, 'Turma': a.turma?.codigo_sigop ?? '', 'Data': fmtData(f.data),
    'Dia': rotuloDiaSemana(f.data), 'Situação': statusDe(f).rotulo, 'Justificativa': f.justificativa ?? (f.status === 'falta' ? 'Sem justificativa' : ''),
  })))
  const docs = linhas.flatMap(({ a, adv, susp }) => [
    ...adv.map(d => ({ 'Aprendiz': a.nome, 'Matrícula': a.matricula, 'Documento': 'Advertência', 'Data': fmtData(d.data), 'Dias de suspensão': '', 'Motivo': resumoMotivos('advertencia', d.motivos, d.observacoes) || d.descricao, 'Situação': etapaDocumento(d).rotulo })),
    ...susp.map(d => ({ 'Aprendiz': a.nome, 'Matrícula': a.matricula, 'Documento': 'Suspensão', 'Data': fmtData(d.data_emissao ?? d.data_inicio), 'Dias de suspensão': ((d.dias ?? []).length ? d.dias! : [d.data_inicio, d.data_termino]).map(fmtData).join(', '), 'Motivo': resumoMotivos('suspensao', d.motivos, d.observacoes) || d.motivo, 'Situação': etapaDocumento(d).rotulo })),
  ])
  const wb = XLSX.utils.book_new()
  const cab = [[`${c.nomeEmpresa}${c.cnpj ? ` — CNPJ ${c.cnpj}` : ''}`], [`Frequência Jovem Aprendiz · SEST SENAT Serra (DN122) · ${c.periodoTxt}`], []]
  const ws1 = XLSX.utils.aoa_to_sheet(cab)
  XLSX.utils.sheet_add_json(ws1, resumo, { origin: 'A4' })
  ws1['!cols'] = [34, 12, 12, 12, 40, 16, 8, 12, 12, 7, 10, 12, 11, 11, 11, 10].map(w => ({ wch: w }))
  XLSX.utils.book_append_sheet(wb, ws1, 'Resumo')
  const ws2 = XLSX.utils.json_to_sheet(diario.length ? diario : [{ 'Aprendiz': 'Sem registros no período' }])
  ws2['!cols'] = [34, 12, 10, 11, 9, 18, 40].map(w => ({ wch: w }))
  XLSX.utils.book_append_sheet(wb, ws2, 'Frequência diária')
  if (docs.length) {
    const ws3 = XLSX.utils.json_to_sheet(docs)
    ws3['!cols'] = [34, 12, 12, 11, 30, 60, 20].map(w => ({ wch: w }))
    XLSX.utils.book_append_sheet(wb, ws3, 'Advertências e suspensões')
  }
  XLSX.writeFile(wb, `${arquivoBase(c, linhas.length === 1 ? `- ${linhas[0].a.nome}` : '')}.xlsx`)
}

async function carregarImagem(src: string) {
  const r = await fetch(src); const b = await r.blob()
  const url = await new Promise<string>(ok => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result)); fr.readAsDataURL(b) })
  const dim = await new Promise<{ w: number; h: number }>(ok => { const i = new Image(); i.onload = () => ok({ w: i.naturalWidth, h: i.naturalHeight }); i.src = url })
  return { url, ...dim }
}

async function exportarPdf(linhas: Linha[], freqs: Map<string, Frequencia[]>, c: Ctx, individual: boolean) {
  const [{ jsPDF }, autoTableMod] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const autoTable = (autoTableMod as unknown as { default: (d: unknown, o: unknown) => void }).default
  const doc = new jsPDF({ orientation: individual ? 'portrait' : 'landscape', unit: 'mm', format: 'a4' })
  const W = doc.internal.pageSize.getWidth()
  const logo = await carregarImagem('/logo-sest-senat.png').catch(() => null)
  const azul: [number, number, number] = [0, 41, 105]

  function cabecalho(titulo: string) {
    if (logo) doc.addImage(logo.url, 'PNG', 14, 10, 48, 48 * logo.h / logo.w)
    doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(...azul)
    doc.text(titulo, W - 14, 14, { align: 'right' })
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(60)
    doc.text(`${c.nomeEmpresa}${c.cnpj ? ` · CNPJ ${c.cnpj}` : ''}`, W - 14, 19.5, { align: 'right' })
    doc.text(`Período: ${c.periodoTxt} · Emitido em ${new Date().toLocaleDateString('pt-BR')}`, W - 14, 24, { align: 'right' })
    doc.setDrawColor(...azul); doc.setLineWidth(0.4); doc.line(14, 28, W - 14, 28)
  }
  function rodape() {
    const n = doc.getNumberOfPages()
    for (let i = 1; i <= n; i++) {
      doc.setPage(i); doc.setFontSize(7.5); doc.setTextColor(110)
      doc.text('SEST SENAT · Unidade Operacional Floriano Rangel Peixoto – DN122 · Serra/ES · Programa Jovem Aprendiz', 14, doc.internal.pageSize.getHeight() - 8)
      doc.text(`Página ${i} de ${n}`, W - 14, doc.internal.pageSize.getHeight() - 8, { align: 'right' })
    }
  }
  const tema = { headStyles: { fillColor: azul, textColor: 255, fontStyle: 'bold', fontSize: 8 }, styles: { fontSize: 8, cellPadding: 1.6 }, alternateRowStyles: { fillColor: [245, 247, 250] }, margin: { left: 14, right: 14 } }

  if (individual && linhas.length === 1) {
    const { a, st: s, adv, susp } = linhas[0]
    cabecalho('Relatório individual de frequência')
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(15)
    doc.text(a.nome, 14, 36)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(60)
    doc.text(`Matrícula ${a.matricula} · Turma ${a.turma?.nome ?? ''} (${a.turma?.codigo_sigop ?? ''}) · ${a.turma?.curso?.nome ?? ''}`, 14, 41)
    doc.text(`Vai ao SEST SENAT: ${rotuloDias(a.turma?.dias_semana)}, ${TURNO_LABEL[a.turma?.turno ?? '']?.toLowerCase() ?? ''} · Contrato ${fmtData(a.data_inicio_contrato)} a ${fmtData(a.data_termino_contrato)}`, 14, 45.5)
    autoTable(doc, {
      ...tema, startY: 50,
      head: [['Frequência', 'Aulas', 'Presenças', 'Faltas sem justificativa', 'Faltas justificadas', 'Advertências', 'Suspensões']],
      body: [[s.pct === null ? '—' : `${s.pct}%`, s.aulas, s.presencas, s.semJust, s.justificadas, adv.length, susp.length]],
      styles: { ...tema.styles, halign: 'center', fontSize: 9 },
    })
    const lista = (freqs.get(a.id) ?? []).slice().sort((x, y) => x.data.localeCompare(y.data))
    autoTable(doc, {
      ...tema, startY: (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6,
      head: [['Data', 'Dia', 'Situação', 'Justificativa']],
      body: lista.map(f => [fmtData(f.data), rotuloDiaSemana(f.data), statusDe(f).rotulo, f.justificativa ?? (f.status === 'falta' ? 'Sem justificativa' : '')]),
      columnStyles: { 0: { cellWidth: 24 }, 1: { cellWidth: 22 }, 2: { cellWidth: 32 } },
    })
    const docs = [
      ...adv.map(d => ['Advertência', fmtData(d.data), resumoMotivos('advertencia', d.motivos, d.observacoes) || d.descricao, etapaDocumento(d).rotulo]),
      ...susp.map(d => ['Suspensão', fmtData(d.data_emissao ?? d.data_inicio), `Dias: ${((d.dias ?? []).length ? d.dias! : [d.data_inicio, d.data_termino]).map(fmtData).join(', ')}. ${resumoMotivos('suspensao', d.motivos, d.observacoes) || d.motivo}`, etapaDocumento(d).rotulo]),
    ]
    if (docs.length) autoTable(doc, {
      ...tema, startY: (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6,
      head: [['Documento', 'Data', 'Motivo', 'Situação']], body: docs, columnStyles: { 0: { cellWidth: 24 }, 1: { cellWidth: 22 }, 3: { cellWidth: 34 } },
    })
    rodape()
    doc.save(`${arquivoBase(c, `- ${a.nome}`)}.pdf`)
    return
  }

  cabecalho('Relatório de frequência — Jovem Aprendiz')
  const comPct = linhas.filter(l => l.st.pct !== null)
  doc.setFontSize(9); doc.setTextColor(60)
  doc.text(`${linhas.length} aprendiz(es) · Frequência média ${comPct.length ? Math.round(comPct.reduce((x, l) => x + (l.st.pct ?? 0), 0) / comPct.length) + '%' : '—'} · ${comPct.filter(l => (l.st.pct ?? 0) < 75).length} abaixo de 75%`, 14, 34)
  autoTable(doc, {
    ...tema, startY: 38,
    head: [['Aprendiz', 'Matrícula', 'Turma', 'Dias / turno', 'Freq.', 'Aulas', 'Pres.', 'Faltas s/ just.', 'Just.', 'Advert.', 'Susp.']],
    body: linhas.map(({ a, st: s, adv, susp }) => [
      a.nome, a.matricula, `${a.turma?.nome ?? ''} (${a.turma?.codigo_sigop ?? ''})`, `${rotuloDias(a.turma?.dias_semana)} · ${TURNO_LABEL[a.turma?.turno ?? ''] ?? ''}`,
      s.pct === null ? '—' : `${s.pct}%`, s.aulas, s.presencas, s.semJust, s.justificadas, adv.length, susp.length,
    ]),
    columnStyles: { 4: { halign: 'right', fontStyle: 'bold' }, 5: { halign: 'right' }, 6: { halign: 'right' }, 7: { halign: 'right' }, 8: { halign: 'right' }, 9: { halign: 'right' }, 10: { halign: 'right' } },
    didParseCell: (h: { section: string; column: { index: number }; cell: { raw: unknown; styles: { textColor: unknown } } }) => {
      if (h.section === 'body' && h.column.index === 4) {
        const v = parseInt(String(h.cell.raw)); if (!isNaN(v)) h.cell.styles.textColor = v >= 75 ? [21, 128, 61] : v >= 60 ? [180, 83, 9] : [185, 28, 28]
      }
    },
  })
  rodape()
  doc.save(`${arquivoBase(c, '')}.pdf`)
}

const st: Record<string, React.CSSProperties> = {
  iconeEmpresa: { width: '40px', height: '40px', borderRadius: '10px', background: AZUL, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  cards: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px', marginBottom: '16px' },
  filtros: { display: 'flex', gap: '14px 18px', flexWrap: 'wrap', alignItems: 'flex-start' },
  abasVisao: { display: 'flex', gap: '4px', marginBottom: '12px', flexWrap: 'wrap' },
  abaVisao: { padding: '7px 14px', fontSize: '13px', fontWeight: 600, color: '#475569', background: '#fff', border: '1px solid #e2e8f0', borderRadius: '6px', cursor: 'pointer' },
  abaVisaoOn: { color: '#fff', background: AZUL, borderColor: AZUL },
  layout: { display: 'flex', gap: '16px', alignItems: 'flex-start', flexWrap: 'wrap' },
  lista: { flex: '0 1 300px', minWidth: '260px', background: '#fff', borderRadius: '10px', border: '1px solid #e2e8f0', overflow: 'hidden' },
  itemAluno: { width: '100%', padding: '11px 14px', display: 'flex', alignItems: 'center', gap: '8px', border: 'none', borderBottom: '1px solid #f1f5f9', borderLeft: '3px solid transparent', cursor: 'pointer' },
  detalhe: { flex: '1 1 520px', minWidth: 0, background: '#fff', borderRadius: '10px', border: '1px solid #e2e8f0', padding: '22px', minHeight: '400px' },
  chip: { display: 'inline-block', padding: '3px 10px', background: '#f1f5f9', borderRadius: '20px', fontSize: '11px', color: '#475569', fontWeight: 500 },
  stats: { display: 'flex', gap: '10px', flexWrap: 'wrap', margin: '16px 0 8px' },
  abas: { display: 'flex', borderBottom: '2px solid #e2e8f0', marginBottom: '14px', overflowX: 'auto' },
  aba: { padding: '8px 14px', fontSize: '13px', fontWeight: 500, color: '#64748b', background: 'none', border: 'none', borderBottom: '2px solid transparent', cursor: 'pointer', marginBottom: '-2px' },
  abaOn: { color: AZUL, borderBottom: `2px solid ${AZUL}`, fontWeight: 700 },
  pill: { display: 'inline-block', padding: '3px 10px', borderRadius: '20px', fontSize: '11px', fontWeight: 700 },
  num: { ...{ padding: '11px 14px', fontSize: '13px', color: '#334155', borderBottom: '1px solid #f1f5f9', textAlign: 'right', fontVariantNumeric: 'tabular-nums' } },
  doc: { border: '1px solid #e2e8f0', borderRadius: '8px', padding: '12px 14px' },
  tagAdv: { color: '#92400e', background: '#fffbeb', borderColor: '#fde68a' },
  tagSusp: { color: '#991b1b', background: '#fef2f2', borderColor: '#fecaca' },
  btnPeq: { display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 10px', background: '#fff', color: '#334155', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '13px', fontWeight: 600, cursor: 'pointer' },
}

