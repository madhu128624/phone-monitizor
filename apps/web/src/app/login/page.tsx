import type { UserRole } from '@guardian/shared';
import { LoginForm } from '@/components/login-form';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string; next?: string }>;
}) {
  const params = await searchParams;
  const rawNext = params.next ?? null;
  const safeNext =
    rawNext && rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : null;
  const initialTab: UserRole =
    params.role === 'child' || (safeNext?.startsWith('/child') ?? false) ? 'child' : 'parent';

  return <LoginForm initialTab={initialTab} initialNext={safeNext} />;
}
