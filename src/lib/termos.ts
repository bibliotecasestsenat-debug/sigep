// Termos disciplinares (advertência e suspensão): textos dos modelos oficiais,
// datas e regras. Usado na emissão, na reimpressão e no portal da empresa.

export const MOTIVOS_ADV = [
  { key: 'faltas',        label: 'Faltas frequentes sem justificativa.' },
  { key: 'atrasos',       label: 'Atrasos constantes' },
  { key: 'desrespeito',   label: 'Desrespeito a instrutores, funcionários ou colegas.' },
  { key: 'atividades',    label: 'Não realização das atividades propostas' },
  { key: 'patrimonio',    label: 'Danos ao patrimônio da instituição' },
  { key: 'tecnologia',    label: 'Uso inadequado de tecnologia durante as aulas' },
  { key: 'comportamento', label: 'Comportamento inadequado no ambiente escolar' },
  { key: 'regras',        label: 'Descumprimento das regras de conduta da instituição' },
]

export const MOTIVOS_SUSP = [
  { key: 'faltas',      label: 'Faltas não justificadas ao Programa' },
  { key: 'disciplinar', label: 'Falta disciplinar grave' },
]

/** Com este número de advertências (desde a última suspensão), a próxima medida é suspensão. */
export const LIMITE_ADVERTENCIAS = 2

export type ConfigTermos = { tecnico_nome: string; tecnico_cargo: string; cnap: string }
export const CONFIG_PADRAO: ConfigTermos = {
  tecnico_nome: 'Victor Hugo Alves de Souza',
  tecnico_cargo: 'Técnico de Formação Profissional Pedagógico',
  cnap: '',
}

export type DadosTermo = {
  tipo: 'advertencia' | 'suspensao'
  aluno: { nome: string; matricula: string }
  turma: { codigo_sigop: string; nome?: string; curso?: string | null }
  motivos: string[]          // chaves de MOTIVOS_ADV / MOTIVOS_SUSP
  observacoes: string        // advertência: "Obs."; suspensão: "Outros"
  data: string               // data do documento (AAAA-MM-DD)
  dias?: string[]            // suspensão: dias de aula suspensos
  config: ConfigTermos
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const DIA_DOW: Record<string, number> = { segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6 }

function partes(iso: string) { const [y, m, d] = iso.slice(0, 10).split('-').map(Number); return { y, m, d } }
function iso(y: number, m: number, d: number) { return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` }

/** "09 de novembro de 2026" */
export function dataPorExtenso(d: string) {
  if (!d) return '____ de __________ de ______'
  const p = partes(d)
  return `${String(p.d).padStart(2, '0')} de ${MESES[p.m - 1]} de ${p.y}`
}

/** Próximos N dias de aula da turma a partir de uma data (inclusive). */
export function diasDeAulaAPartir(inicio: string, diasSemana: string[] | null | undefined, n = 3): string[] {
  const dows = (diasSemana ?? []).map(d => DIA_DOW[d]).filter(x => x !== undefined)
  if (!inicio || !dows.length) return []
  const p = partes(inicio)
  const cur = new Date(Date.UTC(p.y, p.m - 1, p.d, 12))
  const out: string[] = []
  for (let i = 0; i < 120 && out.length < n; i++) {
    if (dows.includes(cur.getUTCDay())) out.push(iso(cur.getUTCFullYear(), cur.getUTCMonth() + 1, cur.getUTCDate()))
    cur.setUTCDate(cur.getUTCDate() + 1)
  }
  return out
}

/** "10, 16 e 17 de novembro de 2026" (agrupa por mês). */
export function listarDias(dias: string[]) {
  if (!dias.length) return '____'
  const ord = [...dias].sort()
  const grupos: { chave: string; m: number; y: number; ds: number[] }[] = []
  ord.forEach(d => {
    const p = partes(d); const chave = `${p.y}-${p.m}`
    const g = grupos.find(x => x.chave === chave)
    if (g) g.ds.push(p.d); else grupos.push({ chave, m: p.m, y: p.y, ds: [p.d] })
  })
  const txt = grupos.map(g => {
    const ns = g.ds.map(x => String(x).padStart(2, '0'))
    const lista = ns.length === 1 ? ns[0] : `${ns.slice(0, -1).join(', ')} e ${ns[ns.length - 1]}`
    return `${lista} de ${MESES[g.m - 1]} de ${g.y}`
  })
  return txt.length === 1 ? txt[0] : `${txt.slice(0, -1).join(', ')} e ${txt[txt.length - 1]}`
}

/** Texto curto para listas: "Uso inadequado de tecnologia…; Obs.: …" */
export function resumoMotivos(tipo: 'advertencia' | 'suspensao', motivos: string[] | null | undefined, obs?: string | null) {
  const base = tipo === 'advertencia' ? MOTIVOS_ADV : MOTIVOS_SUSP
  const l = base.filter(m => (motivos ?? []).includes(m.key)).map(m => m.label.replace(/\.$/, ''))
  if (obs) l.push(obs)
  return l.join(' · ')
}

/** Situação do termo, na ordem do fluxo: gerado → assinado e anexado (ou anulado). */
export function etapaDocumento(d: { arquivo_path?: string | null; anulada_em?: string | null; origem?: string | null }) {
  if (d.anulada_em) return { rotulo: 'Anulado', cor: '#475569', fundo: '#f1f5f9', borda: '#e2e8f0' }
  // Histórico trazido dos comentários da planilha de frequência (antes do SIGEP)
  if (d.origem === 'planilha' && !d.arquivo_path) return { rotulo: 'Registro da planilha', cor: '#334155', fundo: '#f1f5f9', borda: '#cbd5e1' }
  if (d.arquivo_path) return { rotulo: 'Assinado e anexado', cor: '#15803d', fundo: '#f0fdf4', borda: '#bbf7d0' }
  return { rotulo: 'Aguardando assinatura', cor: '#b45309', fundo: '#fffbeb', borda: '#fde68a' }
}
