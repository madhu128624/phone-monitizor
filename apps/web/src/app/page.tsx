import Link from 'next/link';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Globe,
  MapPin,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { APP_NAME, APP_TAGLINE, PLATFORM_CAPABILITIES, PRIVACY_COMMITMENTS } from '@guardian/shared';
import { BrandMark } from '@/components/brand-mark';
import { ThemeToggle } from '@/components/theme-toggle';

const FEATURES = [
  {
    icon: MapPin,
    title: 'Authorized Live Location',
    description:
      'Exact location pins with accuracy radius, timestamp, and one-time, timed, or ongoing sharing. Zero coordinates are collected when turned off.',
  },
  {
    icon: Camera,
    title: 'Remote Camera Assistance',
    description:
      'Encrypted peer-to-peer WebRTC camera sessions over any Wi-Fi or mobile carrier network, with visible OS privacy indicators and instant Stop controls.',
  },
  {
    icon: Smartphone,
    title: 'Pair Once, Stay Connected',
    description:
      'Register and pair parent and child devices once using an expiring invitation code or QR scan. Relationship stays active until disconnected.',
  },
  {
    icon: Globe,
    title: 'Cross-Network Connectivity',
    description:
      'Built on Supabase Auth, PostgreSQL Row Level Security, Realtime signaling, and STUN/TURN WebRTC transport across different networks.',
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text-primary)]">
      {/* Sticky frosted header */}
      <header className="g-glass sticky top-0 z-30 border-b border-[var(--border)]">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
          <Link href="/" className="focus:outline-none">
            <BrandMark subtitle="Camera & Location" />
          </Link>
          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            <Link href="/login" className="g-btn-secondary hidden sm:inline-flex">
              Sign in
            </Link>
            <Link href="/register" className="g-btn-primary">
              Get started
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <main className="mx-auto max-w-6xl px-5 pb-20 pt-14 sm:px-8 sm:pt-20">
        <section className="mx-auto max-w-3xl text-center animate-fade-up">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1 text-[12px] font-medium text-[var(--text-secondary)]">
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={2} />
            Built on informed consent &amp; native OS privacy indicators
          </span>
          <h1 className="mt-6 text-[40px] font-semibold leading-[1.08] tracking-[-0.035em] text-[var(--text-primary)] sm:text-[56px]">
            Remote camera &amp; location assistance, built for trust.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-[17px] leading-[1.55] text-[var(--text-secondary)] sm:text-[19px]">
            {APP_NAME} connects parents and children across Android, iPhone, Windows, and macOS over the internet—with transparent permission onboarding, instant Stop controls, and zero hidden monitoring.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link href="/login?role=parent" className="g-btn-primary px-6 py-3 text-[15px]">
              Parent Login
              <ArrowRight className="h-4 w-4" strokeWidth={2} />
            </Link>
            <Link href="/login?role=child" className="g-btn-secondary px-6 py-3 text-[15px]">
              Child Login (Enter Code)
            </Link>
          </div>
          <p className="mt-4 text-[13.5px] text-[var(--text-secondary)]">
            New here?{' '}
            <Link href="/register?role=parent" className="font-medium text-[var(--accent)] hover:underline">
              Create Parent account
            </Link>
            {' · '}
            <Link href="/register?role=child" className="font-medium text-[var(--accent)] hover:underline">
              Create Child account
            </Link>
          </p>
        </section>

        {/* Feature Grid */}
        <section className="mt-16 grid gap-4 sm:grid-cols-2 lg:mt-20">
          {FEATURES.map(({ icon: Icon, title, description }) => (
            <div key={title} className="g-card p-6 sm:p-7">
              <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                <Icon className="h-5 w-5" strokeWidth={1.85} />
              </div>
              <h2 className="text-[18px] font-semibold tracking-[-0.015em]">{title}</h2>
              <p className="mt-2 text-[14.5px] leading-[1.55] text-[var(--text-secondary)]">
                {description}
              </p>
            </div>
          ))}
        </section>

        {/* Privacy Commitments */}
        <section className="g-card mt-12 p-7 sm:p-9">
          <div className="grid gap-8 lg:grid-cols-5">
            <div className="lg:col-span-2">
              <div className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--accent)]">
                Privacy boundary
              </div>
              <h2 className="mt-2 text-[26px] font-semibold tracking-[-0.025em]">
                Transparent by architecture.
              </h2>
              <p className="mt-2.5 text-[14.5px] leading-[1.55] text-[var(--text-secondary)]">
                PostgreSQL Row Level Security and native OS permissions ensure full visibility and control on every connected device.
              </p>
            </div>
            <ul className="space-y-3.5 lg:col-span-3">
              {PRIVACY_COMMITMENTS.map((item) => (
                <li key={item} className="flex items-start gap-3 text-[14.5px] text-[var(--text-primary)]">
                  <CheckCircle2
                    className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[var(--success)]"
                    strokeWidth={2}
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Platform Matrix */}
        <section className="mt-12">
          <h2 className="text-[22px] font-semibold tracking-[-0.02em]">
            Native platform support
          </h2>
          <p className="mt-1 text-[14.5px] text-[var(--text-secondary)]">
            Native Android and iOS companion apps handle OS camera and location APIs; the web dashboard runs across laptops and mobile browsers.
          </p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {(['android', 'ios', 'windows', 'macos'] as const).map((key) => {
              const cap = PLATFORM_CAPABILITIES[key];
              return (
                <div key={key} className="g-card p-5">
                  <h3 className="text-[16px] font-semibold">{cap.label}</h3>
                  <dl className="mt-3 space-y-2.5 text-[13px]">
                    <div>
                      <dt className="font-medium text-[var(--text-secondary)]">Camera</dt>
                      <dd className="mt-0.5 text-[var(--text-primary)]">{cap.camera}</dd>
                    </div>
                    <div>
                      <dt className="font-medium text-[var(--text-secondary)]">Location</dt>
                      <dd className="mt-0.5 text-[var(--text-primary)]">{cap.location}</dd>
                    </div>
                  </dl>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border)] py-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 text-[13px] text-[var(--text-secondary)] sm:px-8">
          <span>
            {APP_NAME} — {APP_TAGLINE}
          </span>
          <div className="flex items-center gap-5">
            <Link href="/login" className="hover:text-[var(--text-primary)]">
              Sign in
            </Link>
            <Link href="/register" className="hover:text-[var(--text-primary)]">
              Create account
            </Link>
            <Link href="/overview" className="hover:text-[var(--text-primary)]">
              Dashboard
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
