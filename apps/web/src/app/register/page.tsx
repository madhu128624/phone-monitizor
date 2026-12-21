import type { UserRole } from '@guardian/shared';
import { RegisterForm } from '@/components/register-form';

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>;
}) {
  const params = await searchParams;
  const initialRole: UserRole = params.role === 'child' ? 'child' : 'parent';

  return <RegisterForm initialRole={initialRole} />;
}
