import type { Metadata, Viewport } from 'next';
import { APP_NAME, APP_TAGLINE } from '@guardian/shared';
import { ThemeProvider } from '@/components/theme-provider';
import { AppDataProvider } from '@/components/app-data-provider';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: `${APP_NAME} — ${APP_TAGLINE}`,
    template: `%s · ${APP_NAME}`,
  },
  description:
    'Cross-platform parental device assistance platform with explicit consent, native OS privacy indicators, encrypted WebRTC sessions, and transparent location sharing.',
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F5F5F7' },
    { media: '(prefers-color-scheme: dark)', color: '#101014' },
  ],
};

// Prevent flash of incorrect theme before hydration
const themeInitScript = `
(function() {
  try {
    var stored = localStorage.getItem('pm_theme');
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    var isDark = stored === 'dark' || ((!stored || stored === 'system') && prefersDark);
    document.documentElement.classList.toggle('dark', isDark);
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen antialiased selection:bg-[#007AFF]/20">
        <ThemeProvider>
          <AppDataProvider>{children}</AppDataProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
