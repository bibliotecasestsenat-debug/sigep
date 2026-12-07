// Termos de saúde: autorização assinada pelo responsável (ou pelo aluno maior de idade)
// para os atendimentos de Fisioterapia, Odontologia, Nutrição e Psicologia.

export const SERVICOS = [
  { chave: 'fisioterapia', sigla: 'F', nome: 'Fisioterapia' },
  { chave: 'odontologia',  sigla: 'O', nome: 'Odontologia' },
  { chave: 'nutricao',     sigla: 'N', nome: 'Nutrição' },
  { chave: 'psicologia',   sigla: 'P', nome: 'Psicologia' },
] as const

export type Servico = typeof SERVICOS[number]['chave']

export type TermoSaude = Record<Servico, boolean> & {
  aluno_id: string
  observacao: string | null
  origem: string
  atualizado_em: string
}

export type ArquivoSaude = { id: string; aluno_id: string; path: string; enviado_em: string }

export const TERMO_VAZIO: Record<Servico, boolean> = { fisioterapia: false, odontologia: false, nutricao: false, psicologia: false }

export function qtdAutorizados(t?: Partial<Record<Servico, boolean>> | null) {
  return t ? SERVICOS.filter(s => t[s.chave]).length : 0
}
