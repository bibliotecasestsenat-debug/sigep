import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import EmpresaClient from './EmpresaClient'

export default async function EmpresaPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: usuario } = await supabase
    .from('usuarios')
    .select('*')
    .eq('id', user.id)
    .single()

  if (!usuario) redirect('/login')
  if (usuario.perfil !== 'empresa' && usuario.perfil !== 'adm' && usuario.perfil !== 'coordenacao') {
    redirect('/dashboard')
  }

  const cnpj = usuario.cnpj as string | null

  // Para empresa, filtra por CNPJ; para adm/coordenacao, pode ver tudo
  let alunosQuery = supabase
    .from('alunos')
    .select(`
      id, nome, matricula, status, empresa, cnpj_contratante,
      data_inicio_contrato, data_termino_contrato,
      turma:turmas(id, codigo_sigop, nome, turno, dias_semana, data_inicio, data_termino,
        curso:cursos(nome))
    `)
    .eq('status', 'ativo')
    .order('nome')

  if (usuario.perfil === 'empresa' && cnpj) {
    alunosQuery = alunosQuery.eq('cnpj_contratante', cnpj)
  }

  const { data: alunos } = await alunosQuery

  if (!alunos || alunos.length === 0) {
    return (
      <EmpresaClient
        usuario={usuario}
        alunos={[]}
        frequencias={[]}
        advertencias={[]}
        suspensoes={[]}
      />
    )
  }

  const alunoIds = alunos.map(a => a.id)

  // Buscar frequências, advertências e suspensões em paralelo
  const [freqRes, advRes, suspRes] = await Promise.all([
    supabase
      .from('frequencias')
      .select('id, aluno_id, turma_id, data, presente, justificativa')
      .in('aluno_id', alunoIds)
      .order('data', { ascending: false }),
    supabase
      .from('advertencias')
      .select('id, aluno_id, descricao, data')
      .in('aluno_id', alunoIds)
      .order('data', { ascending: false }),
    supabase
      .from('suspensoes')
      .select('id, aluno_id, motivo, data_inicio, data_termino')
      .in('aluno_id', alunoIds)
      .order('data_inicio', { ascending: false }),
  ])

  return (
    <EmpresaClient
      usuario={usuario}
      alunos={alunos ?? []}
      frequencias={freqRes.data ?? []}
      advertencias={advRes.data ?? []}
      suspensoes={suspRes.data ?? []}
    />
  )
}
