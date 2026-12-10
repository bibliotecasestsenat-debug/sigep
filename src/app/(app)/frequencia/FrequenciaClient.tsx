'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { Usuario, StatusFrequencia } from '@/types/database'
import { ui, AZUL } from '@/components/ui/estilos'
import { IcAlerta, IcBuscar, IcCalendario, IcCheck, IcSalvar, IcSetaDireita, IcFechar, IconeCurso } from '@/components/ui/Icones'
import {
  TURNO_LABEL, agoraSP, chaveDias, fmtData, padroesDeDias, rotuloDiaSemana, rotuloDias,
  somarDias, ultimasAulas, validarDataChamada,
} from '@/lib/turmas'

type Sala = { id: string; nome: string }
type Turma = {
  id: string; codigo_sigop: string; nome: string; turno: string; dias_semana: string[]
  data_inicio: string; data_termino: string; sala_id: string | null
  sala?: Sala | null; curso?: { id: string; nome: string } | null
}
type Aluno = { id: string; nome: string; matricula: string; turma_id: string }
type RegistroFreq = { aluno_id: string; status: StatusFrequencia; justificativa?: string }
type FreqBanco = { aluno_id: string; status: StatusFrequencia; justificativa?: string | null }

interface Props {
  turmas: Turma[]; salas: Sala[]; usuario: Usuario
  ativosPorTurma: Record<string, number>
  inicial: { turma: string | null; data: string | null }
}

// Mesmos códigos da planilha da unidade
const STATUS_OPCOES: { valor: StatusFrequencia; sigla: string; label: string; fundo: string }[] = [
  { valor: 'presente',    sigla: 'P',  label: 'Presente',          fundo: '#15803d' },
  { valor: 'falta',       sigla: 'F',  label: 'Falta',             fundo: '#b91c1c' },
  { valor: 'justificada', sigla: 'J',  label: 'Falta justificada', fundo: '#b45309' },
  { valor: 'empresa',     sigla: 'E',  label: 'Na empresa',        fundo: '#1d4ed8' },
  { valor: 'greve',       sigla: 'GR', label: 'Greve',             fundo: '#475569' },
  { valor: 'suspenso',    sigla: 'S',  label: 'Suspenso',          fundo: '#6d28d9' },
]
const CONTA_PRESENCA: StatusFrequencia[] = ['presente', 'empresa']
const PEDE_MOTIVO: StatusFrequencia[] = ['falta', 'justificada', 'suspenso']

function montarRegistros(alunos: Aluno[], freqs: FreqBanco[] | null): Record<string, RegistroFreq> {
  const map: Record<string, RegistroFreq> = {}
  alunos.forEach(a => { map[a.id] = { aluno_id: a.id, status: 'presente' } })
  ;(freqs ?? []).forEach(f => { map[f.aluno_id] = { aluno_id: f.aluno_id, status: f.status, justificativa: f.justificativa ?? undefined } })
  return map
}

export default function FrequenciaClient({ turmas, salas, usuario, ativosPorTurma, inicial }: Props) {
  const supabase = createClient()
  const gestao = usuario.perfil === 'adm' || usuario.perfil === 'coordenacao'

  // Filtros mostram só turmas em andamento com pelo menos um aluno ativo
  // (a turma encerra junto com os alunos). ADM/coordenação ainda abrem uma turma
  // encerrada pelo código SIGOP, para correções.
  const hoje = agoraSP().data
  const nAtivos = (id: string) => ativosPorTurma[id] ?? 0
  const disponiveis = useMemo(
    () => turmas.filter(t => t.data_inicio <= hoje && t.data_termino >= hoje && (ativosPorTurma[t.id] ?? 0) > 0),
    [turmas, hoje, ativosPorTurma],
  )
  const padroes = useMemo(() => padroesDeDias(disponiveis), [disponiveis])
  const salasUsadas = useMemo(() => salas.filter(s => disponiveis.some(t => t.sala_id === s.id)), [salas, disponiveis])
  const temSemSala = disponiveis.some(t => !t.sala_id)
  const cursos = useMemo(() => {
    const m = new Map<string, string>()
    disponiveis.forEach(t => { if (t.curso) m.set(t.curso.id, t.curso.nome) })
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]))
  }, [disponiveis])

  // ── Passo 1: turma ────────────────────────────────────────────────────────
  const [codigo, setCodigo] = useState('')
  const [fDias, setFDias] = useState('')
  const [fTurno, setFTurno] = useState('')
  const [fSala, setFSala] = useState('')
  const [fCurso, setFCurso] = useState('')
  const [marcadas, setMarcadas] = useState<string[]>([])
  const [selecionadas, setSelecionadas] = useState<Turma[]>([])
  const [erroBusca, setErroBusca] = useState('')

  const filtrosCompletos = !!(fDias && fTurno && fSala)
  const candidatas = useMemo(() => !filtrosCompletos ? [] : disponiveis.filter(t =>
    chaveDias(t.dias_semana) === fDias && t.turno === fTurno &&
    (fSala === 'sem' ? !t.sala_id : t.sala_id === fSala) && (!fCurso || t.curso?.id === fCurso),
  ), [filtrosCompletos, disponiveis, fDias, fTurno, fSala, fCurso])

  useEffect(() => { setMarcadas(candidatas.length === 1 ? [candidatas[0].id] : []) }, [candidatas])

  function abrirPorCodigo(e?: React.FormEvent) {
    e?.preventDefault()
    const c = codigo.trim().toUpperCase()
    if (!c) return
    const t = turmas.find(x => x.codigo_sigop.toUpperCase() === c)
      ?? disponiveis.find(x => x.nome.toUpperCase() === c)
    if (!t) { setErroBusca(`Nenhuma turma com o código ${c}.`); return }
    if (!gestao && !disponiveis.some(x => x.id === t.id)) {
      setErroBusca(`A turma ${t.nome} (${t.codigo_sigop}) está encerrada: não tem aluno ativo ou já passou do término. Só a coordenação corrige chamadas dela.`); return
    }
    setErroBusca(''); escolherTurmas([t])
  }

  // ── Passo 2: data ─────────────────────────────────────────────────────────
  const [data, setData] = useState('')
  const atalhos = useMemo(() => selecionadas.length ? ultimasAulas(selecionadas, 6, gestao) : [], [selecionadas, gestao])
  const problemaData = selecionadas.length ? validarDataChamada(data, selecionadas, gestao) : null

  function escolherTurmas(ts: Turma[]) {
    setSelecionadas(ts)
    setMsg(null)
    const sugestoes = ultimasAulas(ts, 1, gestao)
    setData(sugestoes[0] ?? hoje)
  }

  // Vindo das pendências do Início: abre direto na turma e no dia
  useEffect(() => {
    if (!inicial.turma) return
    const t = turmas.find(x => x.id === inicial.turma)
    if (!t) return
    setSelecionadas([t])
    setData(inicial.data ?? (ultimasAulas([t], 1, gestao)[0] ?? hoje))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function trocarTurma() {
    setSelecionadas([]); setAlunos([]); setRegistros({}); setMsg(null)
  }

  // ── Passo 3: chamada ──────────────────────────────────────────────────────
  const [alunos, setAlunos] = useState<Aluno[]>([])
  const [registros, setRegistros] = useState<Record<string, RegistroFreq>>({})
  const [jaRegistrada, setJaRegistrada] = useState(false)
  const [carregando, setCarregando] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null)
  const consulta = useRef(0)

  useEffect(() => {
    if (!selecionadas.length || problemaData) { setAlunos([]); return }
    const minha = ++consulta.current
    setCarregando(true); setMsg(null)
    ;(async () => {
      const ids = selecionadas.map(t => t.id)
      const [{ data: als }, { data: freqs }, { data: susp }] = await Promise.all([
        // Turma em andamento: alunos ativos. Turma encerrada (correção pela coordenação):
        // os alunos cujo contrato cobria a data escolhida.
        selecionadas.every(t => nAtivos(t.id) === 0)
          ? supabase.from('alunos').select('id, nome, matricula, turma_id').in('turma_id', ids)
              .lte('data_inicio_contrato', data).gte('data_termino_contrato', data).order('nome')
          : supabase.from('alunos').select('id, nome, matricula, turma_id').in('turma_id', ids).eq('status', 'ativo').order('nome'),
        supabase.from('frequencias').select('aluno_id, status, justificativa').in('turma_id', ids).eq('data', data),
        // Alunos suspensos neste dia: ficam travados como "Suspenso"
        supabase.from('suspensoes').select('aluno_id, data_emissao').in('turma_id', ids).is('anulada_em', null).eq('origem', 'sigep').contains('dias', [data]),
      ])
      if (minha !== consulta.current) return
      const lista = (als ?? []) as Aluno[]
      const mapaSusp: Record<string, string> = {}
      ;((susp ?? []) as { aluno_id: string; data_emissao: string }[]).forEach(x => { mapaSusp[x.aluno_id] = x.data_emissao })
      setSuspensos(mapaSusp)
      setAlunos(lista)
      setJaRegistrada((freqs ?? []).length > 0)
      const regs = montarRegistros(lista, freqs as FreqBanco[] | null)
      Object.entries(mapaSusp).forEach(([id, em]) => {
        if (regs[id]) regs[id] = { aluno_id: id, status: 'suspenso', justificativa: regs[id].status === 'suspenso' && regs[id].justificativa ? regs[id].justificativa : `Suspensão (termo de ${fmtData(em)})` }
      })
      setRegistros(regs)
      setCarregando(false)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selecionadas, data, problemaData])

  const [suspensos, setSuspensos] = useState<Record<string, string>>({})
  function marcar(alunoId: string, status: StatusFrequencia) {
    if (suspensos[alunoId]) return
    setRegistros(r => ({ ...r, [alunoId]: { ...r[alunoId], aluno_id: alunoId, status } }))
  }
  function marcarTodos(status: StatusFrequencia) {
    setRegistros(r => { const n = { ...r }; alunos.forEach(a => { if (!suspensos[a.id]) n[a.id] = { ...n[a.id], aluno_id: a.id, status } }); return n })
  }

  async function salvar() {
    if (!alunos.length || problemaData) return
    setSalvando(true); setMsg(null)
    const payload = alunos.map(a => {
      const status = registros[a.id]?.status ?? 'presente'
      return {
        aluno_id: a.id, turma_id: a.turma_id, data, status,
        presente: CONTA_PRESENCA.includes(status),
        justificativa: PEDE_MOTIVO.includes(status) ? (registros[a.id]?.justificativa || null) : null,
        registrado_por: usuario.id,
      }
    })
    const { error } = await supabase.from('frequencias').upsert(payload, { onConflict: 'aluno_id,data' })
    setSalvando(false)
    if (error) { setMsg({ tipo: 'erro', texto: error.message }); return }
    setJaRegistrada(true)
    setMsg({ tipo: 'ok', texto: `Chamada de ${fmtData(data)} salva.` })
  }

  const contagem = useMemo(() => {
    const c: Record<string, number> = {}
    alunos.forEach(a => { const s = registros[a.id]?.status ?? 'presente'; c[s] = (c[s] ?? 0) + 1 })
    return c
  }, [alunos, registros])

  const turmaUnica = selecionadas.length === 1 ? selecionadas[0] : null

  return (
    <div className="pagina" style={ui.pagina}>
      <div style={ui.cabecalho}>
        <div>
          <h1 style={ui.titulo}>Chamada</h1>
          <p style={ui.subtitulo}>Escolha a turma, confirme a data da aula e registre a frequência.</p>
        </div>
      </div>

      {/* ── 1. Turma ─────────────────────────────────────────────────────── */}
      <section style={{ ...ui.card, marginBottom: '16px' }} aria-labelledby="passo1">
        <div style={st.passoTopo}>
          <span style={st.numero}>1</span>
          <h2 id="passo1" style={st.passoTitulo}>Turma</h2>
          {selecionadas.length > 0 && <button style={{ ...ui.btnTexto, marginLeft: 'auto' }} onClick={trocarTurma}><IcFechar tamanho={14} /> Trocar turma</button>}
        </div>

        {selecionadas.length > 0 ? (
          <div style={{ padding: '0 20px 18px' }}>
            {selecionadas.map(t => (
              <div key={t.id} style={st.turmaEscolhida}>
                <span style={{ color: AZUL }}><IconeCurso nome={t.curso?.nome ?? ''} tamanho={20} /></span>
                <div>
                  <div style={{ fontWeight: 700, color: '#0f172a' }}>{t.nome} <code style={{ ...ui.codigo, marginLeft: '6px' }}>{t.codigo_sigop}</code></div>
                  <div style={{ fontSize: '13px', color: '#475569', marginTop: '2px' }}>
                    {t.curso?.nome ?? 'Curso não informado'} · {TURNO_LABEL[t.turno]} · {rotuloDias(t.dias_semana)} · {t.sala?.nome ?? 'sem sala'}
                  </div>
                </div>
                <span style={{ ...st.contador, color: nAtivos(t.id) ? '#334155' : '#b45309' }}>
                  {nAtivos(t.id) ? `${nAtivos(t.id)} aluno${nAtivos(t.id) !== 1 ? 's' : ''} ativo${nAtivos(t.id) !== 1 ? 's' : ''}` : 'Turma encerrada · nenhum aluno ativo'}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div style={st.passoCorpo}>
            <form onSubmit={abrirPorCodigo} style={{ maxWidth: '420px' }}>
              <label style={ui.rotulo} htmlFor="f-codigo">Código SIGOP</label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input id="f-codigo" style={ui.campo} value={codigo} onChange={e => setCodigo(e.target.value)} placeholder="Ex.: 696481" inputMode="numeric" />
                <button type="submit" style={ui.btnPrimario}><IcBuscar tamanho={16} /> Abrir</button>
              </div>
              {erroBusca && <div style={{ ...ui.erro, marginTop: '8px' }} role="alert">{erroBusca}</div>}
            </form>

            <div style={st.separador}><span>ou encontre a turma pelos filtros</span></div>

            <div style={{ display: 'grid', gap: '16px' }}>
              <Grupo rotulo="Dias de aula" obrigatorio>
                {padroes.map(p => <Chip key={p.chave} ativo={fDias === p.chave} onClick={() => setFDias(fDias === p.chave ? '' : p.chave)}>{p.rotulo}</Chip>)}
              </Grupo>
              <Grupo rotulo="Turno" obrigatorio>
                {Object.entries(TURNO_LABEL).filter(([k]) => disponiveis.some(t => t.turno === k)).map(([k, v]) => (
                  <Chip key={k} ativo={fTurno === k} onClick={() => setFTurno(fTurno === k ? '' : k)}>{v}</Chip>
                ))}
              </Grupo>
              <Grupo rotulo="Sala" obrigatorio>
                {salasUsadas.map(s => (
                  <Chip key={s.id} ativo={fSala === s.id} onClick={() => setFSala(fSala === s.id ? '' : s.id)}>
                    {s.nome === 'CRJ' ? 'CRJ (Centro de Ref. da Juventude)' : s.nome}
                  </Chip>
                ))}
                {temSemSala && <Chip ativo={fSala === 'sem'} onClick={() => setFSala(fSala === 'sem' ? '' : 'sem')}>Sem sala cadastrada</Chip>}
              </Grupo>
              <div style={{ maxWidth: '420px' }}>
                <label style={ui.rotulo} htmlFor="f-curso">Curso <span style={{ fontWeight: 400, color: '#64748b' }}>(opcional)</span></label>
                <select id="f-curso" style={ui.campo} value={fCurso} onChange={e => setFCurso(e.target.value)}>
                  <option value="">Todos os cursos</option>
                  {cursos.map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}
                </select>
              </div>
            </div>

            {!filtrosCompletos ? (
              <p style={st.dica}>Escolha os dias, o turno e a sala para ver as turmas.</p>
            ) : candidatas.length === 0 ? (
              <p style={st.dica}>Nenhuma turma em andamento com esses filtros.</p>
            ) : (
              <div style={{ marginTop: '18px' }}>
                <div style={{ ...ui.rotulo, marginBottom: '8px' }}>{candidatas.length === 1 ? 'Turma encontrada' : `${candidatas.length} turmas encontradas. Marque as que vão fazer a chamada juntas`}</div>
                <div style={{ display: 'grid', gap: '6px' }}>
                  {candidatas.map(t => {
                    const on = marcadas.includes(t.id)
                    return (
                      <label key={t.id} style={{ ...st.opcaoTurma, borderColor: on ? AZUL : '#e2e8f0', background: on ? '#f5f8fc' : '#fff' }}>
                        <input type="checkbox" checked={on} onChange={() => setMarcadas(m => on ? m.filter(x => x !== t.id) : [...m, t.id])} />
                        <span style={{ color: AZUL }}><IconeCurso nome={t.curso?.nome ?? ''} tamanho={18} /></span>
                        <span style={{ fontWeight: 600, color: '#0f172a' }}>{t.nome}</span>
                        <code style={ui.codigo}>{t.codigo_sigop}</code>
                        <span style={{ fontSize: '13px', color: '#475569' }}>{t.curso?.nome ?? '—'}</span>
                        <span style={st.contador}>{nAtivos(t.id)} aluno{nAtivos(t.id) !== 1 ? 's' : ''} ativo{nAtivos(t.id) !== 1 ? 's' : ''}</span>
                      </label>
                    )
                  })}
                </div>
                <button style={{ ...ui.btnPrimario, marginTop: '12px', opacity: marcadas.length ? 1 : 0.5 }} disabled={!marcadas.length}
                  onClick={() => escolherTurmas(candidatas.filter(t => marcadas.includes(t.id)))}>
                  Continuar <IcSetaDireita tamanho={16} />
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* ── 2. Data da aula ──────────────────────────────────────────────── */}
      {selecionadas.length > 0 && (
        <section style={{ ...ui.card, marginBottom: '16px' }} aria-labelledby="passo2">
          <div style={st.passoTopo}>
            <span style={st.numero}>2</span>
            <h2 id="passo2" style={st.passoTitulo}>Data da aula</h2>
          </div>
          <div style={st.passoCorpo}>
            <div style={{ display: 'flex', gap: '20px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
              <div>
                <label style={ui.rotulo} htmlFor="f-data">Data</label>
                <div style={{ position: 'relative' }}>
                  <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: AZUL, display: 'flex', pointerEvents: 'none' }}><IcCalendario tamanho={18} /></span>
                  <input id="f-data" type="date" required max={hoje} value={data} onChange={e => setData(e.target.value)}
                    style={{ ...ui.campo, width: '220px', fontSize: '16px', fontWeight: 600, padding: '11px 12px 11px 40px' }} />
                </div>
              </div>
              {atalhos.length > 0 && (
                <div>
                  <span style={ui.rotulo}>Últimas aulas</span>
                  <div style={ui.grupoFiltros}>
                    {atalhos.map(d => (
                      <Chip key={d} ativo={d === data} onClick={() => setData(d)}>
                        {d === hoje ? 'Hoje' : rotuloDiaSemana(d).slice(0, 3)} {fmtData(d).slice(0, 5)}
                      </Chip>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div style={{ marginTop: '14px' }} aria-live="polite">
              {problemaData ? (
                <div style={ui.aviso} role="alert"><IcAlerta tamanho={18} style={{ marginTop: '1px' }} /><span>{problemaData}</span></div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', color: '#15803d' }}>
                  <IcCheck tamanho={18} />
                  <span><strong style={{ textTransform: 'capitalize' }}>{rotuloDiaSemana(data)}</strong>, {fmtData(data)} · {jaRegistrada ? 'chamada já registrada; você pode corrigir abaixo' : 'chamada aberta'}</span>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* ── 3. Chamada ───────────────────────────────────────────────────── */}
      {selecionadas.length > 0 && !problemaData && (
        <section style={{ ...ui.card, overflow: 'hidden' }} aria-labelledby="passo3">
          <div style={{ ...st.passoTopo, flexWrap: 'wrap' }}>
            <span style={st.numero}>3</span>
            <h2 id="passo3" style={st.passoTitulo}>
              Chamada {turmaUnica ? `· ${turmaUnica.nome}` : `· ${selecionadas.length} turmas`}
            </h2>
            <div className="chamada-acoes" style={{ marginLeft: 'auto', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <button style={ui.btnSecundario} onClick={() => marcarTodos('presente')}>Todos presentes</button>
              <button style={ui.btnSecundario} onClick={() => marcarTodos('greve')}>Greve (todos)</button>
            </div>
          </div>

          <div style={st.legenda}>
            {STATUS_OPCOES.map(o => (
              <span key={o.valor} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ ...st.sigla, background: o.fundo, color: '#fff' }}>{o.sigla}</span>{o.label}
                {contagem[o.valor] ? <strong style={{ color: '#0f172a' }}>{contagem[o.valor]}</strong> : null}
              </span>
            ))}
          </div>

          {carregando ? (
            <div style={{ padding: '20px' }}><div className="skeleton" style={{ height: '200px' }} /></div>
          ) : alunos.length === 0 ? (
            <div style={ui.vazio}>Nenhum aluno ativo nesta turma.</div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="tabela-chamada" style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ ...ui.th, width: '44px' }}>Nº</th>
                    <th style={ui.th}>Aluno</th>
                    <th style={{ ...ui.th, textAlign: 'center' }}>Registro</th>
                    <th style={ui.th}>Motivo / justificativa</th>
                  </tr>
                </thead>
                <tbody>
                  {alunos.map((a, i) => {
                    const status = registros[a.id]?.status ?? 'presente'
                    const travado = !!suspensos[a.id]
                    return (
                      <tr key={a.id} className="linha-tabela">
                        <td style={{ ...ui.td, color: '#94a3b8' }}>{i + 1}</td>
                        <td style={ui.td}>
                          <div style={{ fontWeight: 600, color: '#0f172a' }}>{a.nome}</div>
                          <div style={{ fontSize: '12px', color: '#64748b' }}>{a.matricula}{!turmaUnica && ` · ${selecionadas.find(t => t.id === a.turma_id)?.nome ?? ''}`}</div>
                        </td>
                        <td style={{ ...ui.td, textAlign: 'center' }}>
                          <div role="radiogroup" aria-label={`Registro de ${a.nome}`} aria-disabled={travado} style={{ display: 'inline-flex', gap: '4px' }}>
                            {STATUS_OPCOES.map(o => {
                              const on = status === o.valor
                              return (
                                <button key={o.valor} type="button" role="radio" aria-checked={on} disabled={travado && !on}
                                  title={travado ? `Aluno suspenso neste dia (termo de ${fmtData(suspensos[a.id])})` : o.label} onClick={() => marcar(a.id, o.valor)}
                                  style={{ ...st.sigla, width: '36px', height: '32px', cursor: travado ? 'not-allowed' : 'pointer', opacity: travado && !on ? 0.35 : 1, border: `1px solid ${on ? o.fundo : '#cbd5e1'}`, background: on ? o.fundo : '#fff', color: on ? '#fff' : '#475569' }}>
                                  {o.sigla}
                                </button>
                              )
                            })}
                          </div>
                        </td>
                        <td style={ui.td}>
                          {travado ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px', color: '#6d28d9', fontWeight: 600 }}>
                              <IcAlerta tamanho={15} /> Suspenso neste dia · termo de {fmtData(suspensos[a.id])}
                            </span>
                          ) : PEDE_MOTIVO.includes(status) && (
                            <input style={{ ...ui.campo, padding: '7px 10px', fontSize: '13px' }} aria-label={`Motivo de ${a.nome}`}
                              placeholder={status === 'falta' ? 'Motivo (opcional)' : 'Atestado, declaração ou motivo'}
                              value={registros[a.id]?.justificativa ?? ''}
                              onChange={e => setRegistros(r => ({ ...r, [a.id]: { ...r[a.id], justificativa: e.target.value } }))} />
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="chamada-rodape" style={st.rodape}>
            <div aria-live="polite" style={{ flex: 1 }}>
              {msg && <div style={msg.tipo === 'ok' ? ui.ok : ui.erro} role={msg.tipo === 'erro' ? 'alert' : 'status'}>{msg.texto}</div>}
            </div>
            <button style={{ ...ui.btnPrimario, padding: '11px 22px', opacity: salvando || !alunos.length ? 0.6 : 1 }} onClick={salvar} disabled={salvando || !alunos.length}>
              <IcSalvar tamanho={16} /> {salvando ? 'Salvando…' : 'Salvar chamada'}
            </button>
          </div>
        </section>
      )}
    </div>
  )
}

function Grupo({ rotulo, obrigatorio, children }: { rotulo: string; obrigatorio?: boolean; children: React.ReactNode }) {
  return (
    <div>
      <span style={ui.rotulo}>{rotulo}{obrigatorio && <span style={{ color: '#b91c1c' }} aria-hidden> *</span>}</span>
      <div style={ui.grupoFiltros} role="group" aria-label={rotulo}>{children}</div>
    </div>
  )
}

function Chip({ ativo, onClick, children }: { ativo: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" className="chip" aria-pressed={ativo} onClick={onClick}>{children}</button>
}

const st: Record<string, React.CSSProperties> = {
  passoTopo: { display: 'flex', alignItems: 'center', gap: '10px', padding: '16px 20px' },
  numero: { width: '24px', height: '24px', borderRadius: '50%', background: AZUL, color: '#fff', fontSize: '12px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  passoTitulo: { fontSize: '15px', fontWeight: 700, color: '#0f172a' },
  passoCorpo: { padding: '0 20px 20px' },
  separador: { display: 'flex', alignItems: 'center', gap: '10px', margin: '20px 0 16px', fontSize: '12px', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.5px' },
  dica: { marginTop: '16px', fontSize: '13px', color: '#64748b' },
  opcaoTurma: { display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', border: '1px solid', borderRadius: '8px', cursor: 'pointer', flexWrap: 'wrap' },
  contador: { marginLeft: 'auto', fontSize: '13px', fontWeight: 600, color: '#334155', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' },
  turmaEscolhida: { display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 14px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', marginBottom: '6px' },
  legenda: { display: 'flex', flexWrap: 'wrap', gap: '8px 18px', padding: '10px 20px', borderTop: '1px solid #f1f5f9', borderBottom: '1px solid #e2e8f0', background: '#f8fafc', fontSize: '12px', color: '#475569' },
  sigla: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: '22px', height: '20px', padding: '0 4px', borderRadius: '4px', fontSize: '11px', fontWeight: 700 },
  rodape: { display: 'flex', gap: '12px', alignItems: 'center', justifyContent: 'flex-end', padding: '14px 20px', borderTop: '1px solid #e2e8f0', background: '#fff', position: 'sticky', bottom: 0 },
}
