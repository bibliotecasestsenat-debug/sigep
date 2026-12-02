import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// Rota de keep-alive — chamada pelo cron do Vercel diariamente
// Mantém o projeto Supabase ativo para não entrar em modo inativo
export async function GET() {
  try {
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    )

    // Query leve só para manter o banco acordado
    const { error } = await supabase
      .from('usuarios')
      .select('id')
      .limit(1)

    if (error) throw error

    return NextResponse.json({
      ok: true,
      ts: new Date().toISOString(),
      msg: 'Supabase ativo ✓'
    })
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message ?? 'Erro desconhecido' },
      { status: 500 }
    )
  }
}
