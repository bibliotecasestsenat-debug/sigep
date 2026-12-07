import { redirect } from 'next/navigation'
import { exigirSessao } from '@/lib/sessao'
import EmpresaClient from './EmpresaClient'

// Portal da empresa: só os aprendizes do CNPJ da empresa logada (garantido também
// pelas regras de acesso do banco). ADM/coordenação só abrem com ?cnpj= (pela Administração).
export default async function EmpresaPage({ searchParams }: { searchParams: Promise<{ cnpj?: string }> }) {
  const { supabase, usuario } = await exigirSessao(['empresa', 'adm', 'coordenacao'])
  const sp = await searchParams
  const digitos = (s?: string | null) => (s ?? '').replace(/\D/g, '')

  const cnpj = usuario.perfil === 'empresa' ? digitos(usuario.cnpj) : digitos(sp.cnpj)
  if (!cnpj) redirect(usuario.perfil === 'empresa' ? '/login' : '/admin')

  const { data: todos } = await supabase
    .from('alunos')
    .select(`id, nome, matricula, status, empresa, cnpj_contratante, data_inicio_contrato, data_termino_contrato,
      turma:turmas(id, codigo_sigop, nome, turno, dias_semana, data_inicio, data_termino, curso:cursos(nome))`)
    .eq('status', 'ativo')
    .order('nome')
    .limit(1000)
  const alunos = (todos ?? []).filter(a => digitos(a.cnpj_contratante) === cnpj)

  const vazio = { usuario: { ...usuario, cnpj }, alunos, frequencias: [], advertencias: [], suspensoes: [] }
  if (!alunos.length) return <EmpresaClient {...(vazio as never)} />

  const ids = alunos.map(a => a.id)
  // Frequências em páginas (a API devolve no máximo 1.000 linhas por consulta)
  const frequencias: unknown[] = []
  for (let de = 0; de < 30000; de += 1000) {
    const { data } = await supabase.from('frequencias')
      .select('id, aluno_id, turma_id, data, presente, status, justificativa')
      .in('aluno_id', ids).order('data', { ascending: false }).order('id').range(de, de + 999)
    frequencias.push(...(data ?? []))
    if (!data || data.length < 1000) break
  }
  const [advRes, suspRes] = await Promise.all([
    supabase.from('advertencias').select('id, aluno_id, turma_id, descricao, data, motivos, observacoes, arquivo_path, anulada_em, origem').in('aluno_id', ids).is('anulada_em', null).order('data', { ascending: false }),
    supabase.from('suspensoes').select('id, aluno_id, turma_id, motivo, data_inicio, data_termino, data_emissao, dias, motivos, observacoes, arquivo_path, anulada_em, origem').in('aluno_id', ids).is('anulada_em', null).order('data_emissao', { ascending: false }),
  ])

  return (
    <EmpresaClient
      usuario={{ ...usuario, cnpj } as never}
      alunos={alunos as never}
      frequencias={frequencias as never}
      advertencias={advRes.data ?? []}
      suspensoes={suspRes.data ?? []}
    />
  )
}
