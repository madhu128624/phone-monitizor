import { revalidatePath } from 'next/cache';
import { type NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  if (supabase) {
    const { data } = await supabase.auth.getClaims();
    if (data?.claims?.sub) {
      await supabase.auth.signOut();
    }
  }
  revalidatePath('/', 'layout');
  const rawRole = request.nextUrl.searchParams.get('role');
  const target = rawRole === 'child' ? '/login?role=child' : '/login';
  return NextResponse.redirect(new URL(target, request.url), { status: 302 });
}
