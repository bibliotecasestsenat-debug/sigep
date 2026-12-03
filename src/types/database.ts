export type Perfil = 'adm' | 'coordenacao' | 'prof_efetivo' | 'prof_cnpj' | 'empresa'

export type StatusAluno = 'ativo' | 'inativo' | 'concluido' | 'cancelado' | 'desistente' | 'transferido'

// P = presente, F = falta, J = justificada, E = empresa (prática), GR = greve, suspenso = medida disciplinar
export type StatusFrequencia = 'presente' | 'falta' | 'justificada' | 'empresa' | 'greve' | 'suspenso'

export type Turno = 'manha' | 'tarde' | 'noite'

export type DiaSemana = 'segunda' | 'terca' | 'quarta' | 'quinta' | 'sexta' | 'sabado'

export interface Database {
  public: {
    Tables: {
      usuarios: {
        Row: {
          id: string
          nome: string
          email: string
          perfil: Perfil
          cnpj: string | null
          troca_obrigatoria: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          nome: string
          email: string
          perfil: Perfil
          cnpj?: string | null
          troca_obrigatoria?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          nome?: string
          email?: string
          perfil?: Perfil
          cnpj?: string | null
          troca_obrigatoria?: boolean
          updated_at?: string
        }
      }
      cursos: {
        Row: {
          id: string
          nome: string
          descricao: string | null
          carga_horaria: number | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          nome: string
          descricao?: string | null
          carga_horaria?: number | null
        }
        Update: {
          nome?: string
          descricao?: string | null
          carga_horaria?: number | null
        }
      }
      turmas: {
        Row: {
          id: string
          codigo_sigop: string
          nome: string
          curso_id: string
          professor_id: string | null
          turno: Turno
          dias_semana: DiaSemana[]
          data_inicio: string
          data_termino: string
          local: string | null
          sala_id: string | null
          vagas: number | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          codigo_sigop: string
          nome: string
          curso_id: string
          professor_id?: string | null
          turno: Turno
          dias_semana: DiaSemana[]
          data_inicio: string
          data_termino: string
          local?: string | null
          sala_id?: string | null
          vagas?: number | null
        }
        Update: {
          codigo_sigop?: string
          nome?: string
          curso_id?: string
          professor_id?: string | null
          turno?: Turno
          dias_semana?: DiaSemana[]
          data_inicio?: string
          data_termino?: string
          local?: string | null
          sala_id?: string | null
          vagas?: number | null
        }
      }
      alunos: {
        Row: {
          id: string
          matricula: string
          nome: string
          cpf: string | null
          turma_id: string
          empresa: string | null
          cnpj_contratante: string | null
          data_inicio_contrato: string | null
          data_termino_contrato: string | null
          status: StatusAluno
          matricula_provisoria: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          matricula: string
          nome: string
          cpf?: string | null
          turma_id: string
          empresa?: string | null
          cnpj_contratante?: string | null
          data_inicio_contrato?: string | null
          data_termino_contrato?: string | null
          status?: StatusAluno
          matricula_provisoria?: boolean
        }
        Update: {
          matricula?: string
          nome?: string
          cpf?: string | null
          turma_id?: string
          empresa?: string | null
          cnpj_contratante?: string | null
          data_inicio_contrato?: string | null
          data_termino_contrato?: string | null
          status?: StatusAluno
          matricula_provisoria?: boolean
        }
      }
      frequencias: {
        Row: {
          id: string
          aluno_id: string
          turma_id: string
          data: string
          presente: boolean
          status: StatusFrequencia
          justificativa: string | null
          registrado_por: string | null
          created_at: string
        }
        Insert: {
          id?: string
          aluno_id: string
          turma_id: string
          data: string
          presente?: boolean
          status?: StatusFrequencia
          justificativa?: string | null
          registrado_por?: string | null
        }
        Update: {
          presente?: boolean
          status?: StatusFrequencia
          justificativa?: string | null
        }
      }
      advertencias: {
        Row: {
          id: string
          aluno_id: string
          turma_id: string
          descricao: string
          data: string
          emitido_por: string | null
          created_at: string
        }
        Insert: {
          id?: string
          aluno_id: string
          turma_id: string
          descricao: string
          data: string
          emitido_por?: string | null
        }
        Update: {
          descricao?: string
          data?: string
        }
      }
      salas: {
        Row: {
          id: string
          nome: string
          descricao: string | null
          created_at: string
        }
        Insert: {
          id?: string
          nome: string
          descricao?: string | null
        }
        Update: {
          nome?: string
          descricao?: string | null
        }
      }
      justificativas_mensais: {
        Row: {
          id: string
          aluno_id: string
          turma_id: string | null
          mes: string
          texto: string
          created_at: string
        }
        Insert: {
          id?: string
          aluno_id: string
          turma_id?: string | null
          mes: string
          texto: string
        }
        Update: {
          texto?: string
        }
      }
      suspensoes: {
        Row: {
          id: string
          aluno_id: string
          turma_id: string
          motivo: string
          data_inicio: string
          data_termino: string
          emitido_por: string | null
          created_at: string
        }
        Insert: {
          id?: string
          aluno_id: string
          turma_id: string
          motivo: string
          data_inicio: string
          data_termino: string
          emitido_por?: string | null
        }
        Update: {
          motivo?: string
          data_inicio?: string
          data_termino?: string
        }
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      perfil: Perfil
      status_aluno: StatusAluno
      turno: Turno
      dia_semana: DiaSemana
      status_frequencia: StatusFrequencia
    }
  }
}

// Tipos de conveniência
export type Usuario = Database['public']['Tables']['usuarios']['Row']
export type Curso = Database['public']['Tables']['cursos']['Row']
export type Turma = Database['public']['Tables']['turmas']['Row']
export type Aluno = Database['public']['Tables']['alunos']['Row']
export type Frequencia = Database['public']['Tables']['frequencias']['Row']
export type Advertencia = Database['public']['Tables']['advertencias']['Row']
export type Suspensao = Database['public']['Tables']['suspensoes']['Row']
export type Sala = Database['public']['Tables']['salas']['Row']
export type JustificativaMensal = Database['public']['Tables']['justificativas_mensais']['Row']

// Turma com joins
export type TurmaComCurso = Turma & {
  curso: Curso
  professor: Usuario | null
}

// Aluno com joins
export type AlunoComTurma = Aluno & {
  turma: TurmaComCurso
}
