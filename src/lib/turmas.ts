// Regras e rótulos de turma usados em várias telas.

export const TURNO_LABEL: Record<string, string> = { manha: 'Manhã', tarde: 'Tarde', noite: 'Noite' }

/** Horário em que a chamada do dia abre, por turno (regra do responsável, 02/12/2026). */
export const TURNO_ABRE: Record<string, { h: number; m: number; texto: string }> = {
  manha: { h: 7, m: 30, texto: '7h30' },
  tarde: { h: 13, m: 30, texto: '13h30' },
  noite: { h: 18, m: 30, texto: '18h30' },
}

/** Dias que o professor pode voltar para fazer ou corrigir a chamada. */
export const DIAS_RETROATIVOS_PROFESSOR = 7

export const ORDEM_DIAS = ['segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'] as const
const CURTO: Record<string, string> = { segunda: 'Seg', terca: 'Ter', quarta: 'Qua', quinta: 'Qui', sexta: 'Sex', sabado: 'Sáb', domingo: 'Dom' }
const LONGO: Record<string, string> = { segunda: 'segunda', terca: 'terça', quarta: 'quarta', quinta: 'quinta', sexta: 'sexta', sabado: 'sábado', domingo: 'domingo' }
const DIA_JS = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado']

/** Chave estável de um conjunto de dias (ordem da semana). */
export function chaveDias(dias: string[] | null | undefined) {
  return [...(dias ?? [])].sort((a, b) => ORDEM_DIAS.indexOf(a as never) - ORDEM_DIAS.indexOf(b as never)).join(',')
}

/** "Seg e Ter", "Qui e Sex", "Seg a Sex"… */
export function rotuloDias(dias: string[] | null | undefined) {
  const k = chaveDias(dias)
  if (!k) return 'Dias não definidos'
  if (k === 'segunda,terca,quarta,quinta,sexta') return 'Seg a Sex'
  if (k === 'segunda,terca,quarta,quinta,sexta,sabado') return 'Seg a Sáb'
  const l = k.split(',').map(d => CURTO[d] ?? d)
  return l.length === 1 ? l[0] : `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}`
}

/** Conjuntos de dias que existem nas turmas cadastradas, do mais usado ao menos usado. */
export function padroesDeDias(turmas: { dias_semana?: string[] | null }[]) {
  const cont = new Map<string, number>()
  turmas.forEach(t => { const k = chaveDias(t.dias_semana); if (k) cont.set(k, (cont.get(k) ?? 0) + 1) })
  return [...cont.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => ({ chave: k, rotulo: rotuloDias(k.split(',')) }))
}

export function fmtData(d?: string | null) {
  if (!d) return '—'
  const [y, m, dia] = d.slice(0, 10).split('-')
  return `${dia}/${m}/${y}`
}

/** Agora no fuso de Brasília/ES, independentemente do relógio do computador. */
export function agoraSP() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(new Date()).map(x => [x.type, x.value]))
  return { data: `${p.year}-${p.month}-${p.day}`, h: Number(p.hour) % 24, m: Number(p.minute) }
}

export function somarDias(iso: string, n: number) {
  const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export function diaDaSemana(iso: string) {
  return DIA_JS[new Date(`${iso}T12:00:00Z`).getUTCDay()]
}

export function rotuloDiaSemana(iso: string) {
  return LONGO[diaDaSemana(iso)]
}

export function emAndamento(t: { data_inicio: string; data_termino: string }, hoje = agoraSP().data) {
  return t.data_inicio <= hoje && t.data_termino >= hoje
}

type TurmaRegra = { nome: string; turno: string; dias_semana?: string[] | null; data_inicio: string; data_termino: string }

/**
 * Diz se dá para fazer a chamada destas turmas nesta data.
 * Mesmas regras do banco (trigger validar_chamada); aqui só para avisar antes.
 */
export function validarDataChamada(dia: string, turmas: TurmaRegra[], podeCorrigirQualquerData: boolean): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return 'Escolha a data da aula.'
  const agora = agoraSP()
  if (dia > agora.data) return `${fmtData(dia)} ainda não chegou. Não é possível fazer chamada de dias futuros.`
  for (const t of turmas) {
    const dias = t.dias_semana ?? []
    if (dias.length && !dias.includes(diaDaSemana(dia))) {
      return `${fmtData(dia)} é ${rotuloDiaSemana(dia)}. A turma ${t.nome} tem aula ${rotuloDias(dias)}.`
    }
    if (dia < t.data_inicio || dia > t.data_termino) {
      return `${fmtData(dia)} está fora do período da turma ${t.nome} (${fmtData(t.data_inicio)} a ${fmtData(t.data_termino)}).`
    }
  }
  if (podeCorrigirQualquerData) return null
  if (dia < somarDias(agora.data, -DIAS_RETROATIVOS_PROFESSOR)) {
    return `Chamadas com mais de ${DIAS_RETROATIVOS_PROFESSOR} dias só podem ser feitas ou corrigidas pela coordenação.`
  }
  if (dia === agora.data) {
    for (const t of turmas) {
      const abre = TURNO_ABRE[t.turno] ?? TURNO_ABRE.manha
      if (agora.h * 60 + agora.m < abre.h * 60 + abre.m) {
        return `A chamada do turno da ${TURNO_LABEL[t.turno]?.toLowerCase() ?? t.turno} abre às ${abre.texto}.`
      }
    }
  }
  return null
}

/** Últimas datas de aula válidas (para atalhos), mais recente primeiro. */
export function ultimasAulas(turmas: TurmaRegra[], quantidade: number, podeCorrigirQualquerData: boolean) {
  const out: string[] = []
  let d = agoraSP().data
  for (let i = 0; i < 60 && out.length < quantidade; i++, d = somarDias(d, -1)) {
    if (!validarDataChamada(d, turmas, podeCorrigirQualquerData)) out.push(d)
  }
  return out
}
