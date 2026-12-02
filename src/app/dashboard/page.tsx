import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'

export default async function DashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: usuario } = await supabase
    .from('usuarios')
    .select('nome, perfil')
    .eq('id', user.id)
    .single()

  const [
    { count: totalTurmas },
    { count: totalAlunos },
    { count: totalCursos },
    { count: totalDocs },
  ] = await Promise.all([
    supabase.from('turmas').select('*', { count: 'exact', head: true }),
    supabase.from('alunos').select('*', { count: 'exact', head: true }).eq('status', 'ativo'),
    supabase.from('cursos').select('*', { count: 'exact', head: true }),
    supabase.from('documentos').select('*', { count: 'exact', head: true }),
  ])

  const { data: turmasRecentes } = await supabase
    .from('turmas')
    .select('id, codigo_sigop, nome, data_inicio, data_termino, turno, status, curso:cursos(nome)')
    .order('created_at', { ascending: false })
    .limit(6)

  const hoje = new Date().toLocaleDateString('pt-BR', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })

  const primeiroNome = usuario?.nome?.split(' ')[0] ?? 'Usuário'

  return (
    <div style={s.page}>

      {/* ── HEADER ─────────────────────────────────────────────────── */}
      <div style={s.hero}>
        <div style={s.heroInner}>
          <div>
            <div style={s.heroGreeting}>Bem-vindo, {primeiroNome} 👋</div>
            <h1 style={s.heroTitle}>Painel de Controle</h1>
            <p style={s.heroDate}>{hoje}</p>
          </div>
          <div style={s.heroBadge}>
            <span style={s.heroBadgeIcon}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
              </svg>
            </span>
            <span>Unidade Serra · DN122</span>
          </div>
        </div>
      </div>

      <div style={s.content}>

        {/* ── STAT CARDS ─────────────────────────────────────────────── */}
        <div style={s.statsGrid}>
          <StatCard
            href="/turmas"
            label="Turmas Ativas"
            value={totalTurmas ?? 0}
            sub="turmas em andamento"
            gradient="linear-gradient(135deg, #002969 0%, #0040a0 100%)"
            icon={
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/>
              </svg>
            }
          />
          <StatCard
            href="/alunos"
            label="Alunos Ativos"
            value={totalAlunos ?? 0}
            sub="matriculados no momento"
            gradient="linear-gradient(135deg, #15803d 0%, #22c55e 100%)"
            icon={
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/>
              </svg>
            }
          />
          <StatCard
            href="/cursos"
            label="Cursos"
            value={totalCursos ?? 0}
            sub="cursos cadastrados"
            gradient="linear-gradient(135deg, #b45309 0%, #f59e0b 100%)"
            icon={
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/>
              </svg>
            }
          />
          <StatCard
            href="/documentos"
            label="Documentos"
            value={totalDocs ?? 0}
            sub="registros no sistema"
            gradient="linear-gradient(135deg, #6d28d9 0%, #a78bfa 100%)"
            icon={
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/>
                <line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>
              </svg>
            }
          />
        </div>

        {/* ── CONTEÚDO PRINCIPAL ─────────────────────────────────────── */}
        <div style={s.mainRow}>

          {/* Tabela de turmas recentes */}
          <div style={s.card}>
            <div style={s.cardHead}>
              <div>
                <div style={s.cardTitle}>Turmas Recentes</div>
                <div style={s.cardSub}>Últimas turmas cadastradas no sistema</div>
              </div>
              <Link href="/turmas" style={s.viewAll}>Ver todas →</Link>
            </div>

            {!turmasRecentes?.length ? (
              <div style={s.empty}>
                <div style={{ fontSize: '36px', marginBottom: '8px' }}>📋</div>
                <div>Nenhuma turma cadastrada ainda.</div>
              </div>
            ) : (
              <div style={s.tableWrap}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      <Th>Código</Th>
                      <Th>Turma</Th>
                      <Th>Curso</Th>
                      <Th>Turno</Th>
                      <Th>Período</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {turmasRecentes.map((t) => (
                      <tr key={t.id} style={s.tr}>
                        <td style={s.td}>
                          <span style={s.codeBadge}>{t.codigo_sigop}</span>
                        </td>
                        <td style={{ ...s.td, fontWeight: 600, color: '#1e293b' }}>{t.nome}</td>
                        <td style={{ ...s.td, color: '#475569' }}>
                          {(t.curso as { nome: string } | null)?.nome ?? '—'}
                        </td>
                        <td style={s.td}>
                          <span style={s.turnoBadge}>{TURNO_LABEL[t.turno as string] ?? t.turno}</span>
                        </td>
                        <td style={{ ...s.td, color: '#64748b', fontSize: '12px' }}>
                          {fmt(t.data_inicio)} — {fmt(t.data_termino)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Acesso rápido */}
          <div style={s.aside}>
            <div style={s.card}>
              <div style={s.cardHead}>
                <div>
                  <div style={s.cardTitle}>Acesso Rápido</div>
                  <div style={s.cardSub}>Ações frequentes</div>
                </div>
              </div>
              <div style={s.quickList}>
                <QuickLink href="/turmas/nova" icon="➕" label="Nova Turma" desc="Cadastrar turma" />
                <QuickLink href="/alunos/novo" icon="👤" label="Novo Aluno" desc="Matricular aprendiz" />
                <QuickLink href="/frequencia" icon="📅" label="Frequência" desc="Lançar presença" />
                <QuickLink href="/documentos/novo" icon="📄" label="Documento" desc="Emitir documento" />
              </div>
            </div>

            <div style={{ ...s.card, background: 'linear-gradient(135deg, #002969 0%, #0040a0 100%)', color: '#fff' }}>
              <div style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '0.08em', opacity: 0.6, marginBottom: '8px' }}>
                SISTEMA
              </div>
              <div style={{ fontSize: '15px', fontWeight: 700, marginBottom: '4px' }}>SIGEP v2.0</div>
              <div style={{ fontSize: '12px', opacity: 0.7, marginBottom: '16px', lineHeight: 1.5 }}>
                Sistema de Gestão do Programa de Aprendizagem Profissional
              </div>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {['CNT', 'SEST SENAT', 'ITL'].map(tag => (
                  <span key={tag} style={{ background: 'rgba(255,255,255,0.15)', borderRadius: '20px', padding: '3px 10px', fontSize: '11px', fontWeight: 600 }}>
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Helpers ──────────────────────────────────────────────────────────────────

const TURNO_LABEL: Record<string, string> = {
  manha: 'Manhã',
  tarde: 'Tarde',
  noite: 'Noite',
}

function fmt(d: string) {
  if (!d) return '—'
  const [y, m, day] = d.split('-')
  return `${day}/${m}/${y}`
}

function Th({ children }: { children: React.ReactNode }) {
  return (
    <th style={{
      padding: '10px 14px',
      textAlign: 'left',
      fontSize: '11px',
      fontWeight: 700,
      color: '#94a3b8',
      textTransform: 'uppercase',
      letterSpacing: '0.07em',
      background: '#f8fafc',
      borderBottom: '1px solid #e2e8f0',
    }}>{children}</th>
  )
}

function StatCard({ label, value, sub, gradient, icon, href }: {
  label: string; value: number; sub: string; gradient: string; icon: React.ReactNode; href: string
}) {
  return (
    <Link href={href} style={{ textDecoration: 'none' }}>
      <div style={{ ...s.statCard }}>
        <div style={{ ...s.statIcon, background: gradient }}>{icon}</div>
        <div style={s.statValue}>{value}</div>
        <div style={s.statLabel}>{label}</div>
        <div style={s.statSub}>{sub}</div>
        <div style={{ ...s.statBar, background: gradient }} />
      </div>
    </Link>
  )
}

function QuickLink({ href, icon, label, desc }: { href: string; icon: string; label: string; desc: string }) {
  return (
    <Link href={href} style={s.quickItem}>
      <div style={s.quickIcon}>{icon}</div>
      <div>
        <div style={s.quickLabel}>{label}</div>
        <div style={s.quickDesc}>{desc}</div>
      </div>
      <div style={{ marginLeft: 'auto', color: '#94a3b8', fontSize: '16px' }}>›</div>
    </Link>
  )
}

// ── Styles ───────────────────────────────────────────────────────────────────

const s: Record<string, React.CSSProperties> = {
  page: {
    minHeight: '100vh',
    display: 'flex',
    flexDirection: 'column',
    fontFamily: "'Inter', 'Segoe UI', Arial, sans-serif",
  },
  hero: {
    background: 'linear-gradient(135deg, #001a44 0%, #002969 60%, #003580 100%)',
    padding: '32px 36px 56px',
    position: 'relative',
  },
  heroInner: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    maxWidth: '1100px',
  },
  heroGreeting: {
    fontSize: '14px',
    color: 'rgba(255,255,255,0.65)',
    marginBottom: '6px',
    fontWeight: 500,
  },
  heroTitle: {
    fontSize: '28px',
    fontWeight: 800,
    color: '#fff',
    margin: 0,
    letterSpacing: '-0.3px',
  },
  heroDate: {
    fontSize: '12px',
    color: 'rgba(255,255,255,0.45)',
    marginTop: '6px',
    textTransform: 'capitalize',
  },
  heroBadge: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    background: 'rgba(255,255,255,0.1)',
    border: '1px solid rgba(255,255,255,0.15)',
    borderRadius: '20px',
    padding: '8px 14px',
    fontSize: '12px',
    fontWeight: 600,
    color: 'rgba(255,255,255,0.75)',
  },
  heroBadgeIcon: {
    display: 'flex',
    alignItems: 'center',
    color: 'rgba(255,255,255,0.6)',
  },
  content: {
    flex: 1,
    padding: '0 32px 40px',
    maxWidth: '1140px',
    width: '100%',
  },
  statsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(4, 1fr)',
    gap: '16px',
    marginTop: '-32px',
    marginBottom: '28px',
  },
  statCard: {
    background: '#fff',
    borderRadius: '16px',
    padding: '20px',
    boxShadow: '0 4px 24px rgba(0,0,0,0.10)',
    cursor: 'pointer',
    overflow: 'hidden',
    position: 'relative',
    transition: 'transform 0.15s, box-shadow 0.15s',
  },
  statIcon: {
    width: '44px',
    height: '44px',
    borderRadius: '12px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: '#fff',
    marginBottom: '14px',
  },
  statValue: {
    fontSize: '34px',
    fontWeight: 800,
    color: '#0f172a',
    lineHeight: 1,
    marginBottom: '4px',
  },
  statLabel: {
    fontSize: '13px',
    fontWeight: 700,
    color: '#1e293b',
    marginBottom: '2px',
  },
  statSub: {
    fontSize: '11px',
    color: '#94a3b8',
    fontWeight: 500,
  },
  statBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '3px',
    opacity: 0.6,
  },
  mainRow: {
    display: 'grid',
    gridTemplateColumns: '1fr 300px',
    gap: '20px',
    alignItems: 'flex-start',
  },
  card: {
    background: '#fff',
    borderRadius: '16px',
    padding: '24px',
    boxShadow: '0 2px 12px rgba(0,0,0,0.07)',
    marginBottom: '16px',
  },
  cardHead: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: '20px',
  },
  cardTitle: {
    fontSize: '16px',
    fontWeight: 700,
    color: '#1e293b',
    marginBottom: '2px',
  },
  cardSub: {
    fontSize: '12px',
    color: '#94a3b8',
    fontWeight: 500,
  },
  viewAll: {
    fontSize: '12px',
    fontWeight: 700,
    color: '#002969',
    textDecoration: 'none',
    whiteSpace: 'nowrap',
  },
  tableWrap: {
    overflowX: 'auto',
    borderRadius: '10px',
    border: '1px solid #f1f5f9',
  },
  tr: {
    borderBottom: '1px solid #f8fafc',
    transition: 'background 0.1s',
  },
  td: {
    padding: '12px 14px',
    fontSize: '13px',
    color: '#374151',
    verticalAlign: 'middle',
  },
  codeBadge: {
    fontFamily: 'monospace',
    background: '#eff6ff',
    color: '#1d4ed8',
    padding: '3px 8px',
    borderRadius: '6px',
    fontSize: '12px',
    fontWeight: 700,
    letterSpacing: '0.3px',
  },
  turnoBadge: {
    background: '#f0fdf4',
    color: '#15803d',
    padding: '3px 8px',
    borderRadius: '6px',
    fontSize: '11px',
    fontWeight: 700,
    letterSpacing: '0.3px',
  },
  empty: {
    padding: '40px 0',
    textAlign: 'center',
    color: '#94a3b8',
    fontSize: '14px',
  },
  aside: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0',
  },
  quickList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
  },
  quickItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '11px 12px',
    borderRadius: '10px',
    background: '#f8fafc',
    textDecoration: 'none',
    transition: 'background 0.15s',
    border: '1px solid transparent',
  },
  quickIcon: {
    fontSize: '18px',
    flexShrink: 0,
    width: '32px',
    height: '32px',
    background: '#fff',
    borderRadius: '8px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
  },
  quickLabel: {
    fontSize: '13px',
    fontWeight: 700,
    color: '#1e293b',
    marginBottom: '1px',
  },
  quickDesc: {
    fontSize: '11px',
    color: '#94a3b8',
    fontWeight: 500,
  },
}
