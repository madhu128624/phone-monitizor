import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { getSupabasePublicConfig } from './config';

const PARENT_PREFIXES = [
  '/overview',
  '/devices',
  '/location',
  '/camera',
  '/activity',
  '/permissions',
  '/settings',
  '/profile',
];

const PROTECTED_PREFIXES = [...PARENT_PREFIXES, '/child'];

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const { url, publishableKey, isConfigured } = getSupabasePublicConfig();
  if (!isConfigured) {
    // Preview / local setup mode before Supabase credentials are linked.
    return supabaseResponse;
  }

  const supabase = createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  // Always call getClaims() immediately after createServerClient to refresh JWT cookies safely.
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub ?? null;
  const isAuthenticated = Boolean(userId);
  const { pathname } = request.nextUrl;

  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (isProtected && !isAuthenticated) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    loginUrl.searchParams.set('next', pathname);
    if (pathname === '/child' || pathname.startsWith('/child/')) {
      loginUrl.searchParams.set('role', 'child');
    }
    return NextResponse.redirect(loginUrl);
  }

  const isParentRoute = PARENT_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (isAuthenticated && userId && isParentRoute) {
    const { data: prof } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .maybeSingle();

    if (prof?.role === 'child') {
      const childUrl = request.nextUrl.clone();
      childUrl.pathname = '/child';
      childUrl.search = '';
      return NextResponse.redirect(childUrl);
    }
  }

  return supabaseResponse;
}
