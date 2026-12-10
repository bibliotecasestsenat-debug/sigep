'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import type { Usuario } from '@/types/database'
import { IcInicio, IcTurmas, IcUsuarios, IcChamada, IcDocumento, IcLivro, IcEngrenagem, IcSair, IcPredio, IcUsuario, IcSaude, IcMenu, IcFechar } from '@/components/ui/Icones'

interface SidebarProps {
  usuario: Usuario
  pendencias?: number
  pendenciasDocs?: number
  pendenciasSaude?: number
}

type NavItem = {
  href: string
  label: string
  Icon: React.FC<{ tamanho?: number }>
  perfis?: string[]
}

const NAV: NavItem[] = [
  { href: '/dashboard',  label: 'Início',        Icon: IcInicio,     perfis: ['adm', 'coordenacao', 'prof_efetivo', 'prof_cnpj'] },
  { href: '/turmas',     label: 'Turmas',        Icon: IcTurmas,     perfis: ['adm', 'coordenacao', 'prof_efetivo', 'prof_cnpj'] },
  { href: '/alunos',     label: 'Alunos',        Icon: IcUsuarios,   perfis: ['adm', 'coordenacao', 'prof_efetivo', 'prof_cnpj'] },
  { href: '/frequencia', label: 'Frequência',    Icon: IcChamada,    perfis: ['adm', 'coordenacao', 'prof_efetivo', 'prof_cnpj'] },
  { href: '/documentos', label: 'Documentos',    Icon: IcDocumento,  perfis: ['adm', 'coordenacao', 'prof_efetivo', 'prof_cnpj'] },
  { href: '/saude',      label: 'Termos de saúde', Icon: IcSaude,  perfis: ['adm', 'coordenacao', 'prof_efetivo', 'prof_cnpj'] },
  { href: '/cursos',     label: 'Cursos',        Icon: IcLivro,      perfis: ['adm', 'coordenacao'] },
  { href: '/admin',      label: 'Administração', Icon: IcEngrenagem, perfis: ['adm'] },
  // Só o perfil empresa vê o próprio portal
  { href: '/empresa',    label: 'Meus aprendizes', Icon: IcPredio,   perfis: ['empresa'] },
  // Todos: e-mail e senha com código de confirmação
  { href: '/conta',      label: 'Minha conta',   Icon: IcUsuario },
]

const PERFIL_LABEL: Record<string, string> = {
  adm:          'Administrador',
  coordenacao:  'Coordenação',
  prof_efetivo: 'Professor',
  prof_cnpj:    'Professor CNPJ',
  empresa:      'Empresa Parceira',
}

// Logo SEST SENAT oficial ─────────────────────────────────────────────────
function LogoSidebar() {
  return (
    <img src="/logo-sest-senat-branco-vertical.png" alt="SEST SENAT · CNT / SEST SENAT / ITL · Sistema Transporte" style={{ width: '176px', height: 'auto', display: 'block' }} />
  )
}

export default function Sidebar({ usuario, pendencias = 0, pendenciasDocs = 0, pendenciasSaude = 0 }: SidebarProps) {
  const pathname = usePathname()
  const router   = useRouter()
  const supabase = createClient()

  const handleLogout = async () => {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  const navItems = NAV.filter(item =>
    !item.perfis || item.perfis.includes(usuario.perfil)
  )

  // Celular e tablet: o menu abre por cima da tela (botão na barra do topo)
  const [aberto, setAberto] = useState(false)
  useEffect(() => { setAberto(false) }, [pathname])
  useEffect(() => {
    if (!aberto) return
    const fechar = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberto(false) }
    document.addEventListener('keydown', fechar)
    const antes = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', fechar); document.body.style.overflow = antes }
  }, [aberto])
  const atual = navItems.find(i => pathname === i.href || pathname.startsWith(i.href + '/'))
  const totalAvisos = pendencias + pendenciasDocs + pendenciasSaude

  return (
    <>
    <header className="topo-movel">
      <button type="button" className="menu-botao" aria-label={`Abrir o menu${totalAvisos ? ` (${totalAvisos} pendências)` : ''}`} aria-expanded={aberto} aria-controls="menu-lateral" onClick={() => setAberto(true)}>
        <IcMenu tamanho={24} />
        {totalAvisos > 0 && <span className="topo-ponto" aria-hidden>{totalAvisos > 99 ? '99+' : totalAvisos}</span>}
      </button>
      <div className="topo-titulo">
        <small>SIGEP</small>
        {atual?.label ?? 'SIGEP'}
      </div>
      <img src="/logo-sest-senat-branco.png" alt="SEST SENAT" className="topo-logo" style={{ height: '20px', width: 'auto' }} />
    </header>
    {aberto && <div className="menu-fundo" onClick={() => setAberto(false)} aria-hidden />}
    <aside id="menu-lateral" className="menu-lateral" data-aberto={aberto} style={S.sidebar}>
      <button type="button" className="menu-fechar" aria-label="Fechar o menu" onClick={() => setAberto(false)}><IcFechar tamanho={20} /></button>
      {/* Cabeçalho com logo SEST SENAT */}
      <div style={S.logoArea}>
        <LogoSidebar />
        <div style={S.logoSub}>Sistema de Gestão do Programa de Aprendizagem</div>
      </div>

      {/* Card do usuário */}
      <div style={S.userCard}>
        <div style={S.avatar}>
          {usuario.nome.charAt(0).toUpperCase()}
        </div>
        <div style={S.userInfo}>
          <div style={S.userName}>{usuario.nome}</div>
          <div style={S.userRole}>{PERFIL_LABEL[usuario.perfil] ?? usuario.perfil}</div>
        </div>
      </div>

      {/* Navegação */}
      <nav style={S.nav} aria-label="Menu principal">
        <div style={S.navSectionLabel}>{usuario.perfil === 'empresa' ? 'PORTAL DA EMPRESA' : 'MENU PRINCIPAL'}</div>
        {navItems.map(item => {
          const active = pathname === item.href || pathname.startsWith(item.href + '/')
          return (
            <Link
              key={item.href}
              href={item.href}
              className="nav-item"
              aria-current={active ? 'page' : undefined}
              style={{ ...S.navItem, ...(active ? S.navItemActive : {}) }}
            >
              <span style={{ ...S.navIcon, ...(active ? S.navIconActive : {}) }}>
                <item.Icon tamanho={17} />
              </span>
              <span style={S.navLabel}>{item.label}</span>
              {item.href === '/frequencia' && pendencias > 0 && (
                <span style={S.badge} title={`${pendencias} chamada(s) pendente(s)`} aria-label={`${pendencias} chamadas pendentes`}>{pendencias > 99 ? '99+' : pendencias}</span>
              )}
              {item.href === '/documentos' && pendenciasDocs > 0 && (
                <span style={S.badge} title={`${pendenciasDocs} pendência(s) disciplinar(es)`} aria-label={`${pendenciasDocs} pendências disciplinares`}>{pendenciasDocs > 99 ? '99+' : pendenciasDocs}</span>
              )}
              {item.href === '/saude' && pendenciasSaude > 0 && (
                <span style={S.badge} title={`${pendenciasSaude} aluno(s) sem todos os termos de saúde`} aria-label={`${pendenciasSaude} alunos com termos de saúde pendentes`}>{pendenciasSaude > 99 ? '99+' : pendenciasSaude}</span>
              )}
            </Link>
          )
        })}
      </nav>

      {/* Rodapé */}
      <div style={S.footer}>
        <div style={S.divider} />
        <button onClick={handleLogout} style={S.logoutBtn}>
          <span style={S.navIcon}><IcSair tamanho={17} /></span>
          <span>Sair do sistema</span>
        </button>
        <div style={S.version}>SIGEP v2.0 · SEST SENAT Serra/ES</div>
      </div>
    </aside>
    </>
  )
}

const BRAND = '#002969'

const S: Record<string, React.CSSProperties> = {
  sidebar: {
    width: '240px',
    minWidth: '240px',
    height: '100vh',
    background: BRAND,
    display: 'flex',
    flexDirection: 'column',
    position: 'sticky',
    top: 0,
    overflow: 'hidden',

  },
  logoArea: {
    padding: '24px 20px 18px',
    borderBottom: '1px solid rgba(255,255,255,0.1)',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    textAlign: 'center',
  },
  logoSub: {
    fontSize: '11px',
    color: 'rgba(255,255,255,0.6)',
    marginTop: '12px',
    lineHeight: 1.4,
    maxWidth: '190px',
  },
  userCard: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    padding: '12px 16px',
    margin: '12px 12px 4px',
    background: 'rgba(255,255,255,0.08)',
    borderRadius: '10px',
    border: '1px solid rgba(255,255,255,0.06)',
  },
  avatar: {
    width: '34px',
    height: '34px',
    background: 'rgba(255,255,255,0.2)',
    border: '2px solid rgba(255,255,255,0.3)',
    color: '#fff',
    borderRadius: '8px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '14px',
    fontWeight: '700',
    flexShrink: 0,
  },
  userInfo: { minWidth: 0 },
  userName: {
    fontSize: '12.5px',
    fontWeight: '600',
    color: '#fff',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  userRole: {
    fontSize: '10.5px',
    color: 'rgba(255,255,255,0.45)',
    marginTop: '1px',
  },
  nav: {
    flex: 1,
    padding: '8px 12px',
    display: 'flex',
    flexDirection: 'column',
    gap: '1px',
    overflowY: 'auto',
  },
  navSectionLabel: {
    fontSize: '9.5px',
    fontWeight: '700',
    color: 'rgba(255,255,255,0.28)',
    letterSpacing: '1.2px',
    padding: '8px 10px 5px',
    marginTop: '4px',
  },
  navItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    padding: '9px 10px',
    borderRadius: '8px',
    color: 'rgba(255,255,255,0.6)',
    fontSize: '13.5px',
    fontWeight: '500',
    cursor: 'pointer',
    transition: 'all 0.12s',
    position: 'relative',
    textDecoration: 'none',
  },
  navItemActive: {
    background: 'rgba(255,255,255,0.12)',
    color: '#fff',
    boxShadow: 'inset 3px 0 0 #fff',
  },
  navIcon: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '22px',
    flexShrink: 0,
    color: 'rgba(255,255,255,0.5)',
  },
  navIconActive: {
    color: '#fff',
  },
  navLabel: { flex: 1 },
  badge: { minWidth: '20px', height: '20px', padding: '0 6px', borderRadius: '10px', background: '#fff', color: '#002969', fontSize: '11px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontVariantNumeric: 'tabular-nums' },
  activeDot: {
    width: '5px',
    height: '5px',
    background: 'rgba(255,255,255,0.7)',
    borderRadius: '50%',
    flexShrink: 0,
  },
  footer: {
    padding: '0 12px 14px',
  },
  divider: {
    height: '1px',
    background: 'rgba(255,255,255,0.08)',
    marginBottom: '10px',
  },
  logoutBtn: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '10px',
    width: '100%',
    padding: '9px 10px',
    background: 'transparent',
    border: 'none',
    color: 'rgba(255,255,255,0.45)',
    fontSize: '13.5px',
    cursor: 'pointer',
    borderRadius: '8px',
    fontWeight: '500',
  },
  version: {
    textAlign: 'center',
    fontSize: '9.5px',
    color: 'rgba(255,255,255,0.4)',
    marginTop: '6px',
    padding: '2px',
  },
}
