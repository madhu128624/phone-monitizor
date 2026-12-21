'use client';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          fontFamily:
            '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", system-ui, sans-serif',
          backgroundColor: '#F5F5F7',
          color: '#1D1D1F',
          display: 'flex',
          minHeight: '100vh',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
        }}
      >
        <div
          style={{
            maxWidth: '420px',
            width: '100%',
            backgroundColor: '#FFFFFF',
            borderRadius: '20px',
            padding: '28px',
            boxShadow: '0 8px 30px rgba(0,0,0,0.08)',
          }}
        >
          <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 600 }}>
            Phone Monitizor hit a temporary error
          </h1>
          <p style={{ margin: '10px 0 14px', fontSize: '14px', color: '#6E6E73', lineHeight: 1.5 }}>
            Reload the page to pick up the latest version and reconnect cleanly.
          </p>
          <pre
            style={{
              margin: '0 0 18px',
              padding: '10px 12px',
              borderRadius: '12px',
              backgroundColor: '#F5F5F7',
              fontSize: '12px',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              color: '#3A3A3C',
            }}
          >
            {error?.message || 'Unexpected client exception'}
          </pre>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  window.location.reload();
                } else {
                  reset();
                }
              }}
              style={{
                border: 'none',
                borderRadius: '999px',
                backgroundColor: '#007AFF',
                color: '#FFFFFF',
                padding: '10px 18px',
                fontSize: '14px',
                fontWeight: 500,
                cursor: 'pointer',
              }}
            >
              Reload page
            </button>
            <a
              href="/login"
              style={{
                borderRadius: '999px',
                backgroundColor: '#EFEFF4',
                color: '#1D1D1F',
                padding: '10px 18px',
                fontSize: '14px',
                fontWeight: 500,
                textDecoration: 'none',
              }}
            >
              Sign in
            </a>
          </div>
        </div>
      </body>
    </html>
  );
}
