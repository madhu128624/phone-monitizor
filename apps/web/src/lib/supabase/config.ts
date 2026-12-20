export function getSupabasePublicConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    '';

  const isConfigured =
    url.startsWith('https://') &&
    !url.includes('YOUR_PROJECT_REF') &&
    publishableKey.length > 15 &&
    !publishableKey.includes('YOUR_KEY');

  return { url, publishableKey, isConfigured };
}
