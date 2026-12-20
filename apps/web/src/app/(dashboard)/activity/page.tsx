'use client';

import { useState } from 'react';
import { Activity, Trash2 } from 'lucide-react';
import { formatDuration, type AuthorizationStatus } from '@guardian/shared';
import { useAppData } from '@/components/app-data-provider';
import { EmptyState, SectionHeader, StatusBadge } from '@/components/ui';

const FILTERS: Array<{ label: string; value: 'all' | AuthorizationStatus }> = [
  { label: 'All', value: 'all' },
  { label: 'Authorized', value: 'authorized' },
  { label: 'Pending', value: 'pending' },
  { label: 'Declined / Revoked', value: 'revoked' },
  { label: 'System', value: 'system' },
];

export default function ActivityPage() {
  const { activityLogs, deleteActivityLog } = useAppData();
  const [filter, setFilter] = useState<'all' | AuthorizationStatus>('all');

  const visibleLogs = activityLogs.filter((log) => {
    if (filter === 'all') return true;
    if (filter === 'revoked') {
      return log.authorization_status === 'revoked' || log.authorization_status === 'declined';
    }
    return log.authorization_status === filter;
  });

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Activity History"
        description="Complete audit log of pairings, permission changes, sessions, and logins."
      />

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            onClick={() => setFilter(f.value)}
            className={`rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors cursor-pointer ${
              filter === f.value
                ? 'bg-[var(--accent)] text-white'
                : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {visibleLogs.length === 0 ? (
        <EmptyState
          icon={<Activity className="h-6 w-6" />}
          title="No matching records"
          description="Events appear automatically whenever devices pair, permissions change, or sessions run."
        />
      ) : (
        <div className="g-card divide-y divide-[var(--border)] overflow-hidden">
          {visibleLogs.map((log) => (
            <div key={log.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[14.5px] font-medium text-[var(--text-primary)]">
                    {log.summary}
                  </span>
                  <StatusBadge
                    tone={
                      log.authorization_status === 'authorized'
                        ? 'success'
                        : log.authorization_status === 'revoked' || log.authorization_status === 'declined'
                        ? 'danger'
                        : log.authorization_status === 'pending'
                        ? 'warning'
                        : 'neutral'
                    }
                  >
                    {log.authorization_status}
                  </StatusBadge>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12.5px] text-[var(--text-secondary)]">
                  <span>{log.event_type.replaceAll('_', ' ')}</span>
                  {log.device_name ? <span>· {log.device_name}</span> : null}
                  <span>· {new Date(log.created_at).toLocaleString()}</span>
                  {log.duration_seconds != null ? (
                    <span>· Duration {formatDuration(log.duration_seconds)}</span>
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void deleteActivityLog(log.id)}
                title="Delete eligible record"
                aria-label={`Delete activity record ${log.summary}`}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-tertiary)] transition-colors hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
