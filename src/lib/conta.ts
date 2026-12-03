// Regras de e-mail/senha e mensagens do login, usadas na tela e no servidor.

export function emailValido(e: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)
}

/** Senha: 8+ caracteres, com letra e número. Devolve o problema ou null. */
export function problemaSenha(s: string) {
  if (!s || s.length < 8) return 'A senha precisa ter pelo menos 8 caracteres.'
  if (!/[A-Za-z]/.test(s) || !/\d/.test(s)) return 'A senha precisa ter letras e números.'
  return null
}

/** Código de confirmação: só dígitos (6 a 10). */
export function limparCodigo(c: string) {
  return c.replace(/\D/g, '').slice(0, 10)
}

/** Mensagens do Supabase Auth em português, para quem usa o sistema. */
export function erroAuth(msg?: string | null) {
  const m = (msg ?? '').toLowerCase()
  if (!m) return 'Não foi possível concluir. Tente de novo.'
  if (m.includes('expired') || m.includes('invalid') && (m.includes('otp') || m.includes('token') || m.includes('nonce')))
    return 'Código inválido ou vencido. Confira os números ou peça um código novo.'
  if (m.includes('rate limit') || m.includes('security purposes') || m.includes('too many'))
    return 'Muitas tentativas seguidas. Aguarde um minuto e peça o código de novo.'
  if (m.includes('already') && (m.includes('registered') || m.includes('exists') || m.includes('use')))
    return 'Este e-mail já está em uso por outro acesso.'
  if (m.includes('same') && m.includes('password')) return 'A nova senha precisa ser diferente da atual.'
  if (m.includes('weak') || m.includes('password should')) return 'Senha fraca: use pelo menos 8 caracteres, com letras e números.'
  if (m.includes('error sending') || m.includes('smtp') || m.includes('email address not authorized'))
    return 'O sistema não conseguiu enviar o e-mail agora. Avise a administração do SIGEP.'
  if (m.includes('invalid login')) return 'E-mail ou senha incorretos. Verifique e tente novamente.'
  return msg!
}
