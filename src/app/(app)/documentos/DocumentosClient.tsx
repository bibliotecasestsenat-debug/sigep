'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import type { Usuario } from '@/types/database'
import { ui, AZUL } from '@/components/ui/estilos'
import {
  IcAlerta, IcBuscar, IcCheck, IcDesfazer, IcDocumento, IcDownload, IcFechar, IcImprimir, IcSetaDireita, IconeCurso,
} from '@/components/ui/Icones'
import { TURNO_LABEL, agoraSP, chaveDias, fmtData, padroesDeDias, rotuloDias, somarDias } from '@/lib/turmas'
import {
  LIMITE_ADVERTENCIAS, MOTIVOS_ADV, MOTIVOS_SUSP, diasDeAulaAPartir, etapaDocumento, listarDias, resumoMotivos,
  type ConfigTermos, type DadosTermo,
} from '@/lib/termos'
import { Termo, baixarPdfFolha, imprimirFolha, nomeArquivo } from '@/components/termos/Termos'
import { AnexarTermo, VerTermoAssinado } from '@/components/termos/AnexarTermo'

type Sala = { id: string; nome: string }
type Turma = {
  id: string; codigo_sigop: string; nome: string; turno: string; dias_semana: string[]
  data_inicio: string; data_termino: string; sala_id: string | null
  sala?: Sala | null; curso?: { id: string; nome: string } | null
}
type Aluno = { id: string; nome: string; matricula: string; turma_id: string; empresa?: string | null }
type Tipo = 'advertencia' | 'suspensao'
type Doc = {
  id: string; tipo: Tipo; aluno_id: string; turma_id: string
  data_doc: string; data_inicio?: string; data_termino?: string; dias?: string[] | null
  motivos?: string[] | null; observacoes?: string | null; descricao?: string | null; motivo?: string | null
  arquivo_path?: string | null; arquivo_enviado_em?: string | null
  anulada_em?: string | null; motivo_anulacao?: string | null; created_at?: string
  origem?: string | null; conta_regra?: boolean | null
}
type Aguardando = Doc & {
  aluno: { id: string; nome: string; matricula: string } | null
  turma: { codigo_sigop: string; nome: string; curso?: { nome: string } | null } | null
}

interface Props {
  turmas: Turma[]; salas: Sala[]; ativosPorTurma: Record<string, number>
  config: ConfigTermos; aguardando: Aguardando[]
  inicial: { aluno: string | null; tipo: Tipo | null }
  usuario: Usuario
}

const INICIO_CONTROLE = '2026-12-03' // pendências contam a partir daqui

function paraDoc(tipo: Tipo, r: Record<string, unknown>): Doc {
  return { ...(r as Doc), tipo, data_doc: String(tipo === 'advertencia' ? r.data : (r.data_emissao ?? r.data_inicio)) }
}

function dadosDoDoc(doc: Doc, aluno: { nome: string; matricula: string }, turma: { codigo_sigop: string; nome?: string; curso?: { nome: string } | null } | null, config: ConfigTermos): DadosTermo {
  // Termos antigos guardavam só o texto: vai inteiro para "Obs."/"Outros"
  const temMotivos = (doc.motivos ?? []).length > 0 || !!doc.observacoes
  return {
    tipo: doc.tipo, aluno, config,
    turma: { codigo_sigop: turma?.codigo_sigop ?? '', nome: turma?.nome, curso: turma?.curso?.nome ?? null },
    motivos: doc.motivos ?? [],
    observacoes: temMotivos ? (doc.observacoes ?? '') : (doc.descricao ?? doc.motivo ?? ''),
    data: doc.data_doc,
    dias: doc.tipo === 'suspensao' ? ((doc.dias ?? []).length ? doc.dias! : [doc.data_inicio, doc.data_termino].filter(Boolean) as string[]) : undefined,
  }
}

export default function DocumentosClient({ turmas, salas, ativosPorTurma, config: configInicial, aguardando: aguardandoInicial, inicial, usuario }: Props) {
  const supabase = createClient()
  const router = useRouter()
  const gestao = usuario.perfil === 'adm' || usuario.perfil === 'coordenacao'
  const hoje = agoraSP().data
  const [config, setConfig] = useState(configInicial)
  const turmaPorId = useMemo(() => new Map(turmas.map(t => [t.id, t])), [turmas])
  const nAtivos = (id: string) => ativosPorTurma[id] ?? 0

  // ── Impressão / PDF de qualquer termo (folha oculta em tamanho real) ─────
  const folhaOculta = useRef<HTMLDivElement>(null)
  const [oculto, setOculto] = useState<{ d: DadosTermo; modo: 'imprimir' | 'pdf' } | null>(null)
  useEffect(() => {
    if (!oculto) return
    const el = folhaOculta.current?.querySelector('.folha-a4') as HTMLElement | null
    const fim = () => setOculto(null)
    ;(oculto.modo === 'imprimir' ? imprimirFolha(el, nomeArquivo(oculto.d, '')) : baixarPdfFolha(el, nomeArquivo(oculto.d))).finally(fim)
  }, [oculto])

  // ── Aguardando o termo assinado ──────────────────────────────────────────
  const [aguardando, setAguardando] = useState(aguardandoInicial)

  // ── Passo 1: aluno ───────────────────────────────────────────────────────
  const disponiveis = useMemo(() => turmas.filter(t => t.data_inicio <= hoje && t.data_termino >= hoje && nAtivos(t.id) > 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [turmas, hoje])
  const padroes = useMemo(() => padroesDeDias(disponiveis), [disponiveis])
  const salasUsadas = useMemo(() => salas.filter(s => disponiveis.some(t => t.sala_id === s.id)), [salas, disponiveis])

  const [busca, setBusca] = useState('')
  const [resultados, setResultados] = useState<Aluno[] | null>(null)
  const [buscando, setBuscando] = useState(false)
  const [codigo, setCodigo] = useState('')
  const [erroCodigo, setErroCodigo] = useState('')
  const [fDias, setFDias] = useState('')
  const [fTurno, setFTurno] = useState('')
  const [fSala, setFSala] = useState('')
  const [turmaLista, setTurmaLista] = useState<Turma | null>(null)
  const [alunosTurma, setAlunosTurma] = useState<Aluno[]>([])
  const [carregandoTurma, setCarregandoTurma] = useState(false)

  const filtrosCompletos = !!(fDias && fTurno && fSala)
  const candidatas = useMemo(() => !filtrosCompletos ? [] : disponiveis.filter(t =>
    chaveDias(t.dias_semana) === fDias && t.turno === fTurno && t.sala_id === fSala), [filtrosCompletos, disponiveis, fDias, fTurno, fSala])

  // Busca por nome ou matrícula (no servidor, a partir de 3 letras)
  useEffect(() => {
    const q = busca.trim()
    if (q.length < 3) { setResultados(null); return }
    const t = setTimeout(async () => {
      setBuscando(true)
      const termo = q.replace(/[%,()]/g, ' ')
      const { data } = await supabase.from('alunos').select('id, nome, matricula, turma_id, empresa')
        .eq('status', 'ativo').or(`nome.ilike.%${termo}%,matricula.ilike.%${termo}%`).order('nome').limit(20)
      setResultados((data ?? []) as Aluno[]); setBuscando(false)
    }, 300)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busca])

  async function abrirTurma(t: Turma) {
    setTurmaLista(t); setCarregandoTurma(true)
    const { data } = await supabase.from('alunos').select('id, nome, matricula, turma_id, empresa').eq('turma_id', t.id).eq('status', 'ativo').order('nome')
    setAlunosTurma((data ?? []) as Aluno[]); setCarregandoTurma(false)
  }

  function abrirPorCodigo(e: React.FormEvent) {
    e.preventDefault()
    const c = codigo.trim().toUpperCase()
    if (!c) return
    const t = turmas.find(x => x.codigo_sigop.toUpperCase() === c) ?? turmas.find(x => x.nome.toUpperCase() === c)
    if (!t) { setErroCodigo(`Nenhuma turma com o código ${c}.`); return }
    if (!nAtivos(t.id)) { setErroCodigo(`A turma ${t.nome} (${t.codigo_sigop}) não tem aluno ativo.`); return }
    setErroCodigo(''); abrirTurma(t)
  }

  // ── Passo 2: aluno escolhido ─────────────────────────────────────────────
  const [aluno, setAluno] = useState<Aluno | null>(null)
  const [historico, setHistorico] = useState<Doc[]>([])
  const [faltas, setFaltas] = useState<{ data: string; status: string }[]>([])
  const [dispensaAte, setDispensaAte] = useState<string | null>(null)
  const [carregandoAluno, setCarregandoAluno] = useState(false)
  const turmaAluno = aluno ? turmaPorId.get(aluno.turma_id) ?? null : null

  async function carregarAluno(a: Aluno) {
    setCarregandoAluno(true)
    const [adv, susp, fr, disp] = await Promise.all([
      supabase.from('advertencias').select('*').eq('aluno_id', a.id),
      supabase.from('suspensoes').select('*').eq('aluno_id', a.id),
      supabase.from('frequencias').select('data, status').eq('aluno_id', a.id).in('status', ['falta', 'justificada']).order('data', { ascending: false }).limit(1000),
      supabase.from('pendencias_dispensadas').select('ate_data').eq('aluno_id', a.id),
    ])
    const docs = [
      ...((adv.data ?? []) as Record<string, unknown>[]).map(r => paraDoc('advertencia', r)),
      ...((susp.data ?? []) as Record<string, unknown>[]).map(r => paraDoc('suspensao', r)),
    ].sort((x, y) => y.data_doc.localeCompare(x.data_doc) || String(y.created_at).localeCompare(String(x.created_at)))
    setHistorico(docs)
    setFaltas((fr.data ?? []) as { data: string; status: string }[])
    setDispensaAte(((disp.data ?? []) as { ate_data: string }[]).map(d => d.ate_data).sort().pop() ?? null)
    setCarregandoAluno(false)
  }

  function escolherAluno(a: Aluno) {
    setAluno(a); setEmitindo(null); setGerado(null); setMsg('')
    carregarAluno(a)
  }

  function trocarAluno() {
    setAluno(null); setEmitindo(null); setGerado(null); setHistorico([]); setFaltas([]); setMsg('')
  }

  // Vindo das pendências do Início: /documentos?aluno=…&tipo=…
  useEffect(() => {
    if (!inicial.aluno) return
    ;(async () => {
      const { data } = await supabase.from('alunos').select('id, nome, matricula, turma_id, empresa').eq('id', inicial.aluno!).maybeSingle()
      if (data) { escolherAluno(data as Aluno); if (inicial.tipo) setAbrirAoCarregar(inicial.tipo) }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const [abrirAoCarregar, setAbrirAoCarregar] = useState<Tipo | null>(null)

  const validos = historico.filter(d => !d.anulada_em)
  const ultimaSusp = validos.filter(d => d.tipo === 'suspensao' && d.conta_regra !== false).map(d => d.data_doc).sort().pop() ?? null
  const advDesdeSusp = validos.filter(d => d.tipo === 'advertencia' && d.conta_regra !== false && (!ultimaSusp || d.data_doc > ultimaSusp))
  const cobertura = [somarDias(INICIO_CONTROLE, -1), ...validos.map(d => d.data_doc), dispensaAte ?? ''].filter(Boolean).sort().pop()!
  const faltasAbertas = faltas.filter(f => f.status === 'falta' && f.data > cobertura).map(f => f.data).sort()
  const proximaEhSuspensao = advDesdeSusp.length >= LIMITE_ADVERTENCIAS
  const totalFaltas = faltas.filter(f => f.status === 'falta').length
  const totalJustificadas = faltas.filter(f => f.status === 'justificada').length

  useEffect(() => {
    if (abrirAoCarregar && aluno && !carregandoAluno) { abrirEmissao(abrirAoCarregar); setAbrirAoCarregar(null) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abrirAoCarregar, aluno, carregandoAluno])

  // ── Passo 3: emissão ─────────────────────────────────────────────────────
  const [emitindo, setEmitindo] = useState<Tipo | null>(null)
  const [motivos, setMotivos] = useState<string[]>([])
  const [obs, setObs] = useState('')
  const [dataDoc, setDataDoc] = useState(hoje)
  const [inicioSusp, setInicioSusp] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [msg, setMsg] = useState('')
  const [gerado, setGerado] = useState<Doc | null>(null)
  const previa = useRef<HTMLDivElement>(null)

  const diasSusp = useMemo(() => diasDeAulaAPartir(inicioSusp, turmaAluno?.dias_semana, 3), [inicioSusp, turmaAluno])

  function abrirEmissao(tipo: Tipo) {
    setEmitindo(tipo); setGerado(null); setMsg(''); setDataDoc(hoje)
    const listaFaltas = faltasAbertas.map(fmtData).join(', ')
    if (tipo === 'advertencia') {
      setMotivos(faltasAbertas.length ? ['faltas'] : [])
      setObs(faltasAbertas.length ? `Faltas sem justificativa em ${listaFaltas}.` : '')
    } else {
      setMotivos(faltasAbertas.length ? ['faltas'] : [])
      const advs = advDesdeSusp.map(d => fmtData(d.data_doc)).sort()
      const partes: string[] = []
      if (advs.length) partes.push(`O(a) aluno(a) está recebendo esta suspensão em decorrência do histórico de medidas disciplinares anteriores, com advertências registradas nos dias ${advs.length === 1 ? advs[0] : `${advs.slice(0, -1).join(', ')} e ${advs[advs.length - 1]}`}.`)
      if (faltasAbertas.length) partes.push(`Soma-se a esse histórico nova ocorrência: faltas sem justificativa em ${listaFaltas}.`)
      setObs(partes.join(' '))
      setInicioSusp(diasDeAulaAPartir(somarDias(hoje, 1), turmaAluno?.dias_semana, 1)[0] ?? somarDias(hoje, 1))
    }
    setTimeout(() => document.getElementById('passo3')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
  }

  const dadosPrevia: DadosTermo | null = aluno && emitindo ? {
    tipo: emitindo, aluno: { nome: aluno.nome, matricula: aluno.matricula }, config,
    turma: { codigo_sigop: turmaAluno?.codigo_sigop ?? '', nome: turmaAluno?.nome, curso: turmaAluno?.curso?.nome ?? null },
    motivos, observacoes: obs, data: dataDoc, dias: emitindo === 'suspensao' ? diasSusp : undefined,
  } : null

  async function gerar() {
    if (!aluno || !emitindo || !dadosPrevia) return
    if (!motivos.length && !obs.trim()) { setMsg('Marque ao menos um motivo ou escreva a observação.'); return }
    if (emitindo === 'suspensao' && diasSusp.length < 3) { setMsg('Escolha a data de início: a turma precisa ter os dias de aula cadastrados.'); return }
    setSalvando(true); setMsg('')
    const resumo = resumoMotivos(emitindo, motivos, obs.trim()) || '—'
    const base = { aluno_id: aluno.id, turma_id: aluno.turma_id, motivos, observacoes: obs.trim() || null, emitido_por: usuario.id }
    const res = emitindo === 'advertencia'
      ? await supabase.from('advertencias').insert({ ...base, data: dataDoc, descricao: resumo } as never).select('*').single()
      : await supabase.from('suspensoes').insert({
          ...base, data_emissao: dataDoc, motivo: resumo, dias: diasSusp, data_inicio: diasSusp[0], data_termino: diasSusp[diasSusp.length - 1],
        } as never).select('*').single()
    setSalvando(false)
    if (res.error) { setMsg(res.error.message); return }
    const doc = paraDoc(emitindo, res.data as Record<string, unknown>)
    setGerado(doc)
    setHistorico(h => [doc, ...h])
    setAguardando(l => [{ ...doc, aluno: { id: aluno.id, nome: aluno.nome, matricula: aluno.matricula }, turma: turmaAluno ? { codigo_sigop: turmaAluno.codigo_sigop, nome: turmaAluno.nome, curso: turmaAluno.curso ?? null } : null }, ...l])
    router.refresh()
  }

  function anexado(docId: string, caminho: string) {
    setHistorico(h => h.map(d => d.id === docId ? { ...d, arquivo_path: caminho } : d))
    setAguardando(l => l.filter(d => d.id !== docId))
    setGerado(g => g && g.id === docId ? { ...g, arquivo_path: caminho } : g)
    router.refresh()
  }

  // ── Gestão: anular termo / dispensar pendência ───────────────────────────
  const [anulando, setAnulando] = useState<string | null>(null)
  const [motivoGestao, setMotivoGestao] = useState('')
  const [dispensando, setDispensando] = useState(false)
  const [erroGestao, setErroGestao] = useState('')

  async function anular(doc: Doc) {
    if (motivoGestao.trim().length < 10) { setErroGestao('Escreva o motivo da anulação (pelo menos 10 letras). Ele vai para o relatório da ADM.'); return }
    const { error } = await supabase.from(doc.tipo === 'advertencia' ? 'advertencias' : 'suspensoes')
      .update({ anulada_em: new Date().toISOString(), anulada_por: usuario.id, motivo_anulacao: motivoGestao.trim() } as never).eq('id', doc.id)
    if (error) { setErroGestao(error.message); return }
    setAnulando(null); setMotivoGestao(''); setErroGestao('')
    setAguardando(l => l.filter(d => d.id !== doc.id))
    if (aluno) carregarAluno(aluno)
    router.refresh()
  }

  async function dispensar() {
    if (!aluno || !faltasAbertas.length) return
    if (!motivoGestao.trim()) { setErroGestao('Informe o motivo.'); return }
    const { error } = await supabase.from('pendencias_dispensadas').insert({
      aluno_id: aluno.id, ate_data: faltasAbertas[faltasAbertas.length - 1], motivo: motivoGestao.trim(), criado_por: usuario.id,
    } as never)
    if (error) { setErroGestao(error.message); return }
    setDispensando(false); setMotivoGestao(''); setErroGestao('')
    carregarAluno(aluno); router.refresh()
  }

  // ── ADM: dados impressos nos termos ──────────────────────────────────────
  const [editCfg, setEditCfg] = useState(false)
  const [cfgForm, setCfgForm] = useState(configInicial)
  const [cfgMsg, setCfgMsg] = useState('')
  async function salvarConfig() {
    const linhas = Object.entries(cfgForm).map(([chave, valor]) => ({ chave, valor: valor.trim(), atualizado_em: new Date().toISOString() }))
    const { error } = await supabase.from('configuracoes').upsert(linhas as never)
    if (error) { setCfgMsg(error.message); return }
    setConfig(cfgForm); setCfgMsg('Salvo.'); setEditCfg(false)
  }

  return (
    <div className="pagina" style={ui.pagina}>
      <div style={ui.cabecalho}>
        <div>
          <h1 style={ui.titulo}>Documentos</h1>
          <p style={ui.subtitulo}>Advertência e suspensão: gerar o termo, imprimir, colher as assinaturas e anexar o termo assinado.</p>
        </div>
      </div>

      {/* Etapas do documento */}
      <ol style={st.etapas} aria-label="Etapas do documento">
        {['Gerar o termo', 'Imprimir ou baixar em PDF', 'Aluno e responsáveis assinam', 'Anexar o termo assinado (foto ou arquivo)'].map((e, i) => (
          <li key={e} style={st.etapa}><span style={st.numero}>{i + 1}</span>{e}</li>
        ))}
      </ol>

      {/* ── Aguardando o termo assinado ─────────────────────────────────── */}
      {aguardando.length > 0 && (
        <section style={{ ...ui.card, marginBottom: '16px', overflow: 'hidden' }} aria-labelledby="ag-titulo">
          <div style={st.passoTopo}>
            <span style={{ color: '#b45309', display: 'flex' }}><IcAlerta tamanho={18} /></span>
            <h2 id="ag-titulo" style={st.passoTitulo}>Aguardando o termo assinado</h2>
            <span style={st.contador}>{aguardando.length} documento{aguardando.length !== 1 ? 's' : ''}</span>
          </div>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, maxHeight: '320px', overflowY: 'auto', borderTop: '1px solid #f1f5f9' }}>
            {aguardando.map(d => {
              const dados = d.aluno ? dadosDoDoc(d, d.aluno, d.turma, config) : null
              return (
                <li key={d.id} style={st.itemLista}>
                  <span style={{ ...ui.etiqueta, ...(d.tipo === 'suspensao' ? st.tagSusp : st.tagAdv) }}>{d.tipo === 'advertencia' ? 'Advertência' : 'Suspensão'}</span>
                  <div style={{ flex: 1, minWidth: '180px' }}>
                    <button type="button" style={{ ...ui.btnTexto, padding: 0, color: '#0f172a', fontSize: '14px' }} onClick={() => d.aluno && escolherAluno({ id: d.aluno.id, nome: d.aluno.nome, matricula: d.aluno.matricula, turma_id: d.turma_id })}>
                      {d.aluno?.nome ?? '—'}
                    </button>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>Emitido em {fmtData(d.data_doc)} · {d.turma?.nome} {d.turma?.codigo_sigop ? `(${d.turma.codigo_sigop})` : ''}</div>
                  </div>
                  {dados && (
                    <>
                      <button type="button" style={st.btnPeq} onClick={() => setOculto({ d: dados, modo: 'imprimir' })}><IcImprimir tamanho={15} /> Imprimir</button>
                      <AnexarTermo compacto tipo={d.tipo} documentoId={d.id} alunoId={d.aluno_id} onEnviado={c => anexado(d.id, c)} />
                    </>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {/* ── 1. Aluno ────────────────────────────────────────────────────── */}
      <section style={{ ...ui.card, marginBottom: '16px' }} aria-labelledby="passo1">
        <div style={st.passoTopo}>
          <span style={st.numero}>1</span>
          <h2 id="passo1" style={st.passoTitulo}>Aluno</h2>
          {aluno && <button style={{ ...ui.btnTexto, marginLeft: 'auto' }} onClick={trocarAluno}><IcFechar tamanho={14} /> Trocar aluno</button>}
        </div>

        {aluno ? (
          <div style={{ padding: '0 20px 18px' }}>
            <div style={st.turmaEscolhida}>
              <span style={st.avatar}>{aluno.nome.charAt(0)}</span>
              <div style={{ flex: 1, minWidth: '200px' }}>
                <div style={{ fontWeight: 700, color: '#0f172a' }}>{aluno.nome}</div>
                <div style={{ fontSize: '13px', color: '#475569', marginTop: '2px' }}>
                  Matrícula {aluno.matricula} · {turmaAluno ? `${turmaAluno.nome} (${turmaAluno.codigo_sigop}) · ${turmaAluno.curso?.nome ?? ''} · ${rotuloDias(turmaAluno.dias_semana)}, ${TURNO_LABEL[turmaAluno.turno]?.toLowerCase()}` : 'turma não encontrada'}
                  {aluno.empresa ? ` · ${aluno.empresa}` : ''}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div style={st.passoCorpo}>
            <div style={{ maxWidth: '520px' }}>
              <label style={ui.rotulo} htmlFor="f-busca">Nome ou matrícula</label>
              <div style={{ position: 'relative' }}>
                <span style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: '#64748b', display: 'flex' }}><IcBuscar tamanho={16} /></span>
                <input id="f-busca" style={{ ...ui.campo, paddingLeft: '34px' }} value={busca} onChange={e => setBusca(e.target.value)} placeholder="Digite ao menos 3 letras do nome ou a matrícula" autoComplete="off" />
              </div>
              {buscando && <p style={st.dica}>Buscando…</p>}
              {resultados && !buscando && (
                resultados.length === 0 ? <p style={st.dica}>Nenhum aluno ativo encontrado.</p> : (
                  <ListaAlunos alunos={resultados} turmaPorId={turmaPorId} onEscolher={escolherAluno} />
                )
              )}
            </div>

            <div style={st.separador}><span>ou encontre pela turma</span></div>

            {turmaLista ? (
              <div>
                <div style={{ ...st.turmaEscolhida, marginBottom: '10px' }}>
                  <span style={{ color: AZUL }}><IconeCurso nome={turmaLista.curso?.nome ?? ''} tamanho={20} /></span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 700, color: '#0f172a' }}>{turmaLista.nome} <code style={{ ...ui.codigo, marginLeft: '6px' }}>{turmaLista.codigo_sigop}</code></div>
                    <div style={{ fontSize: '13px', color: '#475569' }}>{turmaLista.curso?.nome} · {TURNO_LABEL[turmaLista.turno]} · {rotuloDias(turmaLista.dias_semana)} · {turmaLista.sala?.nome ?? 'sem sala'}</div>
                  </div>
                  <span style={st.contador}>{nAtivos(turmaLista.id)} aluno{nAtivos(turmaLista.id) !== 1 ? 's' : ''} ativo{nAtivos(turmaLista.id) !== 1 ? 's' : ''}</span>
                  <button type="button" style={ui.btnTexto} onClick={() => { setTurmaLista(null); setAlunosTurma([]) }}><IcFechar tamanho={14} /> Trocar turma</button>
                </div>
                {carregandoTurma ? <div className="skeleton" style={{ height: '160px' }} /> :
                  alunosTurma.length === 0 ? <p style={st.dica}>Nenhum aluno ativo nesta turma.</p> :
                  <ListaAlunos alunos={alunosTurma} turmaPorId={turmaPorId} onEscolher={escolherAluno} semTurma />}
              </div>
            ) : (
              <>
                <form onSubmit={abrirPorCodigo} style={{ maxWidth: '420px', marginBottom: '16px' }}>
                  <label style={ui.rotulo} htmlFor="f-codigo">Código SIGOP</label>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input id="f-codigo" style={ui.campo} value={codigo} onChange={e => setCodigo(e.target.value)} placeholder="Ex.: 696481" inputMode="numeric" />
                    <button type="submit" style={ui.btnPrimario}><IcBuscar tamanho={16} /> Abrir</button>
                  </div>
                  {erroCodigo && <div style={{ ...ui.erro, marginTop: '8px' }} role="alert">{erroCodigo}</div>}
                </form>
                <div style={{ display: 'grid', gap: '14px' }}>
                  <Grupo rotulo="Dias de aula">{padroes.map(p => <Chip key={p.chave} ativo={fDias === p.chave} onClick={() => setFDias(fDias === p.chave ? '' : p.chave)}>{p.rotulo}</Chip>)}</Grupo>
                  <Grupo rotulo="Turno">{Object.entries(TURNO_LABEL).filter(([k]) => disponiveis.some(t => t.turno === k)).map(([k, v]) => <Chip key={k} ativo={fTurno === k} onClick={() => setFTurno(fTurno === k ? '' : k)}>{v}</Chip>)}</Grupo>
                  <Grupo rotulo="Sala">{salasUsadas.map(s => <Chip key={s.id} ativo={fSala === s.id} onClick={() => setFSala(fSala === s.id ? '' : s.id)}>{s.nome === 'CRJ' ? 'CRJ (Centro de Ref. da Juventude)' : s.nome}</Chip>)}</Grupo>
                </div>
                {!filtrosCompletos ? <p style={st.dica}>Escolha os dias, o turno e a sala para ver as turmas.</p> :
                  candidatas.length === 0 ? <p style={st.dica}>Nenhuma turma em andamento com esses filtros.</p> : (
                    <div style={{ display: 'grid', gap: '6px', marginTop: '14px' }}>
                      {candidatas.map(t => (
                        <button key={t.id} type="button" style={st.opcaoTurma} onClick={() => abrirTurma(t)}>
                          <span style={{ color: AZUL }}><IconeCurso nome={t.curso?.nome ?? ''} tamanho={18} /></span>
                          <span style={{ fontWeight: 600, color: '#0f172a' }}>{t.nome}</span>
                          <code style={ui.codigo}>{t.codigo_sigop}</code>
                          <span style={{ fontSize: '13px', color: '#475569' }}>{t.curso?.nome ?? '—'}</span>
                          <span style={st.contador}>{nAtivos(t.id)} aluno{nAtivos(t.id) !== 1 ? 's' : ''} ativo{nAtivos(t.id) !== 1 ? 's' : ''}</span>
                          <IcSetaDireita tamanho={16} />
                        </button>
                      ))}
                    </div>
                  )}
              </>
            )}
          </div>
        )}
      </section>

      {/* ── 2. Situação disciplinar ─────────────────────────────────────── */}
      {aluno && (
        <section style={{ ...ui.card, marginBottom: '16px', overflow: 'hidden' }} aria-labelledby="passo2">
          <div style={st.passoTopo}>
            <span style={st.numero}>2</span>
            <h2 id="passo2" style={st.passoTitulo}>Situação disciplinar</h2>
          </div>
          {carregandoAluno ? <div style={{ padding: '0 20px 20px' }}><div className="skeleton" style={{ height: '140px' }} /></div> : (
            <div style={st.passoCorpo}>
              <div style={st.indicadores}>
                <Indicador valor={faltasAbertas.length} rotulo="Faltas sem justificativa em aberto" alerta={faltasAbertas.length > 0} />
                <Indicador valor={totalFaltas} rotulo="Faltas sem justificativa (total)" />
                <Indicador valor={totalJustificadas} rotulo="Faltas justificadas" />
                <Indicador valor={`${advDesdeSusp.length} de ${LIMITE_ADVERTENCIAS}`} rotulo="Advertências desde a última suspensão" alerta={proximaEhSuspensao} />
                <Indicador valor={validos.filter(d => d.tipo === 'suspensao').length} rotulo="Suspensões" />
              </div>

              {faltasAbertas.length > 0 && (
                <div style={{ ...ui.aviso, marginTop: '14px', flexWrap: 'wrap' }}>
                  <IcAlerta tamanho={18} style={{ marginTop: '1px' }} />
                  <span style={{ flex: 1, minWidth: '240px' }}>
                    Faltas sem justificativa em {faltasAbertas.map(fmtData).join(', ')}.{' '}
                    {proximaEhSuspensao ? 'O aluno já tem 2 advertências: a medida agora é a suspensão.' : 'Emita a advertência ou lance a justificativa na chamada.'}
                  </span>
                  {gestao && !dispensando && <button type="button" style={{ ...ui.btnTexto, color: '#78350f' }} onClick={() => { setDispensando(true); setErroGestao('') }}><IcDesfazer tamanho={15} /> Dispensar pendência</button>}
                  {gestao && dispensando && (
                    <form style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', width: '100%', alignItems: 'center' }} onSubmit={e => { e.preventDefault(); dispensar() }}>
                      <input style={{ ...ui.campo, maxWidth: '360px', padding: '7px 10px' }} value={motivoGestao} onChange={e => setMotivoGestao(e.target.value)} placeholder="Motivo (caso atípico, justificativa entregue…)" autoFocus />
                      <button type="submit" style={st.btnPeq}>Confirmar</button>
                      <button type="button" style={ui.btnTexto} onClick={() => { setDispensando(false); setMotivoGestao('') }}>Cancelar</button>
                      {erroGestao && <span style={{ color: '#b91c1c', fontSize: '13px' }}>{erroGestao}</span>}
                    </form>
                  )}
                </div>
              )}

              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '16px' }}>
                <button type="button" style={{ ...st.btnDoc, ...(emitindo === 'advertencia' ? st.btnDocAtivo : {}), opacity: proximaEhSuspensao && !gestao ? 0.5 : 1 }}
                  disabled={proximaEhSuspensao && !gestao} onClick={() => abrirEmissao('advertencia')}
                  title={proximaEhSuspensao ? 'O aluno já tem 2 advertências: a próxima medida é a suspensão' : undefined}>
                  <IcDocumento tamanho={18} />
                  <span><strong>Emitir advertência</strong><br /><small style={{ color: '#64748b' }}>{proximaEhSuspensao ? (gestao ? 'Já tem 2: só a gestão pode emitir' : 'Já tem 2: emita a suspensão') : 'Termo de advertência disciplinar'}</small></span>
                </button>
                <button type="button" style={{ ...st.btnDoc, ...(emitindo === 'suspensao' ? st.btnDocAtivo : {}), ...(proximaEhSuspensao ? { borderColor: '#b91c1c' } : {}) }} onClick={() => abrirEmissao('suspensao')}>
                  <IcDocumento tamanho={18} />
                  <span><strong>Emitir suspensão</strong><br /><small style={{ color: '#64748b' }}>3 dias de aula da turma</small></span>
                </button>
              </div>

              <h3 style={st.subtitulo}>Histórico</h3>
              {historico.length > validos.length && (
                <p style={{ fontSize: '12px', color: '#64748b', margin: '0 0 8px' }}>
                  {historico.length - validos.length} documento{historico.length - validos.length !== 1 ? 's' : ''} anulado{historico.length - validos.length !== 1 ? 's' : ''} não aparece{historico.length - validos.length !== 1 ? 'm' : ''} aqui
                  {usuario.perfil === 'adm' ? <> · <Link href="/admin/anulacoes" style={{ color: AZUL, fontWeight: 600 }}>ver no relatório de anulados</Link></> : ' (ficam no relatório da ADM)'}.
                </p>
              )}
              {validos.length === 0 ? <p style={{ fontSize: '13px', color: '#64748b' }}>Nenhuma advertência ou suspensão registrada.</p> : (
                <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                  <table className="tabela-cartoes" style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead><tr><th style={ui.th} data-cartao="titulo">Documento</th><th style={ui.th}>Data</th><th style={ui.th}>Motivo</th><th style={ui.th}>Situação</th><th style={{ ...ui.th, textAlign: 'right' }}>Ações</th></tr></thead>
                    <tbody>
                      {validos.map(d => {
                        const et = etapaDocumento(d)
                        const dados = dadosDoDoc(d, aluno, turmaPorId.get(d.turma_id) ?? turmaAluno, config)
                        return (
                          <tr key={d.id} className="linha-tabela" style={{ opacity: d.anulada_em ? 0.65 : 1 }}>
                            <td style={ui.td}><span style={{ ...ui.etiqueta, ...(d.tipo === 'suspensao' ? st.tagSusp : st.tagAdv) }}>{d.tipo === 'advertencia' ? 'Advertência' : 'Suspensão'}</span></td>
                            <td style={{ ...ui.td, whiteSpace: 'nowrap' }}>{fmtData(d.data_doc)}{d.tipo === 'suspensao' && dados.dias?.length ? <div style={{ fontSize: '12px', color: '#64748b' }}>Dias: {dados.dias.map(x => fmtData(x).slice(0, 5)).join(', ')}</div> : null}</td>
                            <td style={{ ...ui.td, maxWidth: '360px' }}>{resumoMotivos(d.tipo, d.motivos, d.observacoes) || d.descricao || d.motivo}
                              {d.anulada_em && <div style={{ fontSize: '12px', color: '#64748b' }}>Anulado: {d.motivo_anulacao}</div>}</td>
                            <td style={ui.td}><span style={{ ...ui.etiqueta, color: et.cor, background: et.fundo, borderColor: et.borda }}>{et.rotulo}</span></td>
                            <td style={{ ...ui.td, textAlign: 'right' }}>
                              <div style={{ display: 'inline-flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center' }}>
                                {d.arquivo_path && <VerTermoAssinado caminho={d.arquivo_path} />}
                                {d.origem !== 'planilha' && <button type="button" style={st.btnPeq} onClick={() => setOculto({ d: dados, modo: 'imprimir' })} title="Imprimir o termo"><IcImprimir tamanho={15} /> Imprimir</button>}
                                {!d.anulada_em && !d.arquivo_path && <AnexarTermo compacto tipo={d.tipo} documentoId={d.id} alunoId={d.aluno_id} onEnviado={c => anexado(d.id, c)} />}
                                {gestao && !d.anulada_em && anulando !== d.id && <button type="button" style={{ ...ui.btnTexto, color: '#b91c1c' }} onClick={() => { setAnulando(d.id); setMotivoGestao(''); setErroGestao('') }}>Anular</button>}
                              </div>
                              {anulando === d.id && (
                                <form style={{ display: 'flex', gap: '6px', marginTop: '8px', justifyContent: 'flex-end', flexWrap: 'wrap' }} onSubmit={e => { e.preventDefault(); anular(d) }}>
                                  <textarea style={{ ...ui.campo, maxWidth: '340px', padding: '6px 10px', fontSize: '13px', minHeight: '60px', resize: 'vertical' }} value={motivoGestao} onChange={e => setMotivoGestao(e.target.value)} placeholder="Motivo da anulação (obrigatório)" aria-label="Motivo da anulação" required minLength={10} autoFocus />
                                  <button type="submit" style={{ ...st.btnPeq, color: '#b91c1c', borderColor: '#fecaca' }}>Anular</button>
                                  <button type="button" style={ui.btnTexto} onClick={() => setAnulando(null)}>Cancelar</button>
                                  {erroGestao && <span style={{ color: '#b91c1c', fontSize: '12px', width: '100%' }}>{erroGestao}</span>}
                                </form>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* ── 3. Emissão ──────────────────────────────────────────────────── */}
      {aluno && emitindo && dadosPrevia && (
        <section id="passo3" style={{ ...ui.card, marginBottom: '16px', overflow: 'hidden' }} aria-labelledby="passo3t">
          <div style={st.passoTopo}>
            <span style={st.numero}>3</span>
            <h2 id="passo3t" style={st.passoTitulo}>{emitindo === 'advertencia' ? 'Advertência disciplinar' : 'Suspensão'}</h2>
            {!gerado && <button style={{ ...ui.btnTexto, marginLeft: 'auto' }} onClick={() => setEmitindo(null)}><IcFechar tamanho={14} /> Cancelar</button>}
          </div>
          <div style={st.emissao}>
            <div style={{ flex: '1 1 340px', minWidth: 0 }}>
              {gerado ? (
                <div style={{ display: 'grid', gap: '14px' }}>
                  <div style={ui.ok} role="status"><strong>Termo gerado.</strong> Imprima, colha as assinaturas e anexe o termo assinado.</div>
                  <Etapa n={1} feito titulo="Termo gerado" />
                  <Etapa n={2} titulo="Imprimir e colher as assinaturas">
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <button type="button" style={ui.btnPrimario} onClick={() => imprimirFolha(previa.current?.querySelector('.folha-a4') as HTMLElement, nomeArquivo(dadosPrevia, ''))}><IcImprimir tamanho={16} /> Imprimir</button>
                      <button type="button" style={ui.btnSecundario} onClick={() => baixarPdfFolha(previa.current?.querySelector('.folha-a4') as HTMLElement, nomeArquivo(dadosPrevia))}><IcDownload tamanho={16} /> Baixar PDF</button>
                    </div>
                  </Etapa>
                  <Etapa n={3} feito={!!gerado.arquivo_path} titulo={gerado.arquivo_path ? 'Termo assinado anexado' : 'Anexar o termo assinado'}>
                    {gerado.arquivo_path ? <VerTermoAssinado caminho={gerado.arquivo_path} /> :
                      <>
                        <p style={{ fontSize: '13px', color: '#475569', margin: '0 0 8px' }}>Pode ser agora ou depois: o termo fica em &quot;Aguardando o termo assinado&quot; e como pendência no Início até ser anexado.</p>
                        <AnexarTermo tipo={gerado.tipo} documentoId={gerado.id} alunoId={gerado.aluno_id} onEnviado={c => anexado(gerado.id, c)} />
                      </>}
                  </Etapa>
                  <button type="button" style={{ ...ui.btnTexto, justifySelf: 'start' }} onClick={() => { setEmitindo(null); setGerado(null) }}>Concluir</button>
                </div>
              ) : (
                <form onSubmit={e => { e.preventDefault(); gerar() }} style={{ display: 'grid', gap: '16px' }}>
                  {emitindo === 'suspensao' && (
                    <div>
                      <label style={ui.rotulo} htmlFor="f-inicio">Primeiro dia da suspensão</label>
                      <input id="f-inicio" type="date" style={{ ...ui.campo, maxWidth: '220px' }} value={inicioSusp} onChange={e => setInicioSusp(e.target.value)} required />
                      <p style={{ fontSize: '13px', color: '#334155', marginTop: '6px' }}>
                        {diasSusp.length ? <>Dias de aula suspensos: <strong>{listarDias(diasSusp)}</strong></> : 'A turma não tem dias de aula cadastrados.'}
                      </p>
                      {diasSusp.length > 0 && <p style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>Ao gerar, esses dias ficam travados como &quot;Suspenso&quot; na chamada do aluno.</p>}
                    </div>
                  )}
                  <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
                    <legend style={ui.rotulo}>{emitindo === 'advertencia' ? 'Motivos da advertência' : 'Fato'}</legend>
                    <div style={{ display: 'grid', gap: '4px' }}>
                      {(emitindo === 'advertencia' ? MOTIVOS_ADV : MOTIVOS_SUSP).map(m => (
                        <label key={m.key} style={st.check}>
                          <input type="checkbox" checked={motivos.includes(m.key)} onChange={() => setMotivos(l => l.includes(m.key) ? l.filter(x => x !== m.key) : [...l, m.key])} style={{ accentColor: AZUL, width: '16px', height: '16px' }} />
                          {m.label.replace(/\.$/, '')}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <div>
                    <label style={ui.rotulo} htmlFor="f-obs">{emitindo === 'advertencia' ? 'Obs.' : 'Outros'}</label>
                    <textarea id="f-obs" style={{ ...ui.campo, minHeight: '110px', resize: 'vertical', fontFamily: 'inherit' }} value={obs} onChange={e => setObs(e.target.value)}
                      placeholder={emitindo === 'advertencia' ? 'Descreva o que aconteceu (sai no campo "Obs." do termo)' : 'Histórico e nova ocorrência (sai no campo "Outros" do termo)'} />
                  </div>
                  <div>
                    <label style={ui.rotulo} htmlFor="f-data">Data do documento</label>
                    <input id="f-data" type="date" max={hoje} style={{ ...ui.campo, maxWidth: '220px' }} value={dataDoc} onChange={e => setDataDoc(e.target.value)} required />
                  </div>
                  {msg && <div style={ui.erro} role="alert">{msg}</div>}
                  <div>
                    <button type="submit" style={{ ...ui.btnPrimario, padding: '11px 20px', opacity: salvando ? 0.6 : 1 }} disabled={salvando}>
                      <IcCheck tamanho={16} /> {salvando ? 'Gerando…' : 'Gerar documento'}
                    </button>
                    <p style={{ fontSize: '12px', color: '#64748b', marginTop: '8px' }}>O termo fica registrado na ficha do aluno. Depois você imprime ou baixa em PDF.</p>
                  </div>
                </form>
              )}
            </div>
            <div style={{ flex: '0 1 476px', minWidth: 0, maxWidth: '100%' }}>
              <div style={{ ...ui.rotulo, marginBottom: '8px' }}>Prévia (A4)</div>
              <PreviaA4 refFolha={previa}><Termo d={dadosPrevia} /></PreviaA4>
            </div>
          </div>
        </section>
      )}

      {/* ── ADM: dados impressos nos termos ─────────────────────────────── */}
      {usuario.perfil === 'adm' && (
        <section style={{ ...ui.card, marginTop: '24px' }}>
          <div style={st.passoTopo}>
            <h2 style={{ ...st.passoTitulo, fontSize: '14px' }}>Dados impressos nos termos</h2>
            {!editCfg && <button style={{ ...ui.btnTexto, marginLeft: 'auto' }} onClick={() => { setCfgForm(config); setEditCfg(true); setCfgMsg('') }}>Alterar</button>}
          </div>
          <div style={st.passoCorpo}>
            {editCfg ? (
              <form onSubmit={e => { e.preventDefault(); salvarConfig() }} style={{ display: 'grid', gap: '12px', maxWidth: '520px' }}>
                <div><label style={ui.rotulo} htmlFor="c-nome">Técnico que assina a advertência</label><input id="c-nome" style={ui.campo} value={cfgForm.tecnico_nome} onChange={e => setCfgForm(f => ({ ...f, tecnico_nome: e.target.value }))} /></div>
                <div><label style={ui.rotulo} htmlFor="c-cargo">Cargo</label><input id="c-cargo" style={ui.campo} value={cfgForm.tecnico_cargo} onChange={e => setCfgForm(f => ({ ...f, tecnico_cargo: e.target.value }))} /></div>
                <div><label style={ui.rotulo} htmlFor="c-cnap">Nº da declaração de habilitação no CNAP <span style={{ fontWeight: 400, color: '#64748b' }}>(em branco = linha para preencher à mão)</span></label><input id="c-cnap" style={ui.campo} value={cfgForm.cnap} onChange={e => setCfgForm(f => ({ ...f, cnap: e.target.value }))} /></div>
                <div style={{ display: 'flex', gap: '8px' }}><button type="submit" style={ui.btnPrimario}>Salvar</button><button type="button" style={ui.btnSecundario} onClick={() => setEditCfg(false)}>Cancelar</button></div>
                {cfgMsg && <div style={ui.erro}>{cfgMsg}</div>}
              </form>
            ) : (
              <p style={{ fontSize: '13px', color: '#475569', margin: 0 }}>
                {config.tecnico_nome} · {config.tecnico_cargo} · CNAP: {config.cnap || 'em branco (preencher à mão)'} {cfgMsg && <span style={{ color: '#15803d' }}>· {cfgMsg}</span>}
              </p>
            )}
          </div>
        </section>
      )}

      {/* Folha oculta em tamanho real, usada para imprimir/baixar termos do histórico */}
      <div ref={folhaOculta} aria-hidden style={{ position: 'fixed', left: '-10000px', top: 0, pointerEvents: 'none' }}>
        {oculto && <Termo d={oculto.d} />}
      </div>
    </div>
  )
}

function ListaAlunos({ alunos, turmaPorId, onEscolher, semTurma }: { alunos: Aluno[]; turmaPorId: Map<string, Turma>; onEscolher: (a: Aluno) => void; semTurma?: boolean }) {
  return (
    <div style={{ display: 'grid', gap: '4px', marginTop: '10px' }}>
      <div style={{ fontSize: '12px', color: '#64748b' }}>{alunos.length} aluno{alunos.length !== 1 ? 's' : ''}</div>
      {alunos.map(a => {
        const t = turmaPorId.get(a.turma_id)
        return (
          <button key={a.id} type="button" style={st.opcaoTurma} onClick={() => onEscolher(a)}>
            <span style={st.avatarPeq}>{a.nome.charAt(0)}</span>
            <span style={{ fontWeight: 600, color: '#0f172a', textAlign: 'left' }}>{a.nome}</span>
            <span style={{ fontSize: '12px', color: '#64748b' }}>{a.matricula}</span>
            {!semTurma && t && <span style={{ fontSize: '12px', color: '#475569' }}>{t.nome} · {t.codigo_sigop}</span>}
            <span style={{ marginLeft: 'auto', display: 'flex', color: '#64748b' }}><IcSetaDireita tamanho={16} /></span>
          </button>
        )
      })}
    </div>
  )
}

/** Mostra a folha A4 reduzida; a folha dentro continua em tamanho real (para imprimir/PDF). */
function PreviaA4({ children, refFolha }: { children: React.ReactNode; refFolha: React.RefObject<HTMLDivElement> }) {
  // Até 60% do tamanho real; no celular encolhe para caber na largura da tela
  const caixa = useRef<HTMLDivElement>(null)
  const [escala, setEscala] = useState(0.6)
  useEffect(() => {
    const el = caixa.current
    if (!el) return
    const medir = () => setEscala(Math.min(0.6, Math.max(0.25, (el.clientWidth || 476) / 794)))
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <div ref={caixa} style={{ width: '476px', maxWidth: '100%' }}>
      <div style={{ width: `${794 * escala}px`, height: `${1123 * escala}px`, overflow: 'hidden', border: '1px solid #cbd5e1', borderRadius: '4px', boxShadow: '0 4px 16px rgba(15,23,42,.08)', background: '#fff' }}>
        <div ref={refFolha} style={{ transform: `scale(${escala})`, transformOrigin: 'top left', width: '794px' }}>{children}</div>
      </div>
    </div>
  )
}

function Etapa({ n, titulo, feito, children }: { n: number; titulo: string; feito?: boolean; children?: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
      <span style={{ ...st.numero, background: feito ? '#15803d' : AZUL }}>{feito ? <IcCheck tamanho={14} /> : n}</span>
      <div style={{ flex: 1 }}>
        <div style={{ fontWeight: 700, color: '#0f172a', marginBottom: children ? '8px' : 0, marginTop: '2px' }}>{titulo}</div>
        {children}
      </div>
    </div>
  )
}

function Indicador({ valor, rotulo, alerta }: { valor: number | string; rotulo: string; alerta?: boolean }) {
  return (
    <div style={{ ...st.indicador, ...(alerta ? { background: '#fffbeb', borderColor: '#fde68a' } : {}) }}>
      <div style={{ fontSize: '22px', fontWeight: 700, color: alerta ? '#b45309' : '#0f172a', fontVariantNumeric: 'tabular-nums' }}>{valor}</div>
      <div style={{ fontSize: '12px', color: '#64748b' }}>{rotulo}</div>
    </div>
  )
}

function Grupo({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div>
      <span style={ui.rotulo}>{rotulo}</span>
      <div style={ui.grupoFiltros} role="group" aria-label={rotulo}>{children}</div>
    </div>
  )
}

function Chip({ ativo, onClick, children }: { ativo: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" className="chip" aria-pressed={ativo} onClick={onClick}>{children}</button>
}

const st: Record<string, React.CSSProperties> = {
  etapas: { display: 'flex', flexWrap: 'wrap', gap: '8px 20px', listStyle: 'none', margin: '0 0 16px', padding: '12px 16px', background: '#fff', border: '1px solid #e2e8f0', borderRadius: '10px', fontSize: '13px', color: '#334155' },
  etapa: { display: 'flex', alignItems: 'center', gap: '8px' },
  passoTopo: { display: 'flex', alignItems: 'center', gap: '10px', padding: '16px 20px' },
  numero: { width: '24px', height: '24px', borderRadius: '50%', background: AZUL, color: '#fff', fontSize: '12px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  passoTitulo: { fontSize: '15px', fontWeight: 700, color: '#0f172a' },
  passoCorpo: { padding: '0 20px 20px' },
  separador: { display: 'flex', alignItems: 'center', gap: '10px', margin: '22px 0 14px', fontSize: '12px', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.5px' },
  dica: { marginTop: '12px', fontSize: '13px', color: '#64748b' },
  opcaoTurma: { display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', border: '1px solid #e2e8f0', borderRadius: '8px', background: '#fff', cursor: 'pointer', flexWrap: 'wrap', width: '100%', textAlign: 'left', fontSize: '14px' },
  contador: { marginLeft: 'auto', fontSize: '13px', fontWeight: 600, color: '#334155', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' },
  turmaEscolhida: { display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 14px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', flexWrap: 'wrap' },
  avatar: { width: '38px', height: '38px', borderRadius: '50%', background: AZUL, color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, flexShrink: 0 },
  avatarPeq: { width: '26px', height: '26px', borderRadius: '50%', background: '#e2e8f0', color: '#334155', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '12px', flexShrink: 0 },
  itemLista: { display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', padding: '10px 20px', borderBottom: '1px solid #f1f5f9' },
  tagAdv: { color: '#92400e', background: '#fffbeb', borderColor: '#fde68a' },
  tagSusp: { color: '#991b1b', background: '#fef2f2', borderColor: '#fecaca' },
  btnPeq: { ...{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 10px', background: '#fff', color: '#334155', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '13px', fontWeight: 600, cursor: 'pointer' } },
  indicadores: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px' },
  indicador: { padding: '12px 14px', border: '1px solid #e2e8f0', borderRadius: '8px', background: '#f8fafc' },
  btnDoc: { display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 16px', background: '#fff', border: '1px solid #cbd5e1', borderRadius: '8px', cursor: 'pointer', textAlign: 'left', fontSize: '14px', color: '#0f172a', minWidth: '240px' },
  btnDocAtivo: { borderColor: AZUL, background: '#f5f8fc', boxShadow: `inset 0 0 0 1px ${AZUL}` },
  subtitulo: { fontSize: '13px', fontWeight: 700, color: '#334155', margin: '22px 0 8px', textTransform: 'uppercase', letterSpacing: '0.4px' },
  emissao: { display: 'flex', gap: '28px', padding: '0 20px 20px', flexWrap: 'wrap', alignItems: 'flex-start' },
  check: { display: 'flex', alignItems: 'center', gap: '10px', fontSize: '14px', color: '#1e293b', padding: '5px 0', cursor: 'pointer' },
}
