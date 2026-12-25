import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, Clock3 } from 'lucide-react';
import { api, getErrorMessage } from '../lib/api';
import { dateGroupLabel, formatNumber, formatTime } from '../lib/format';
import { useFilesChanged } from '../lib/hooks';
import { ActivityIcon } from '../components/ActivityIcon';
import { Button, EmptyState, Skeleton } from '../components/ui';

const PAGE_SIZE = 30;

function ActivitySkeleton() {
  return (
    <div className="space-y-5">
      {[0, 1].map((group) => (
        <div key={group} className="card overflow-hidden">
          <div className="border-b border-line bg-[#fbfaf7] px-5 py-3.5">
            <Skeleton className="h-3.5 w-24" />
          </div>
          <div className="divide-y divide-line">
            {[0, 1, 2].map((row) => (
              <div key={row} className="flex items-center gap-3.5 px-5 py-4">
                <Skeleton className="h-9 w-9 rounded-full" />
                <div className="flex-1">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="mt-2 h-3 w-20" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function ActivityPage() {
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');

  const loadPage = useCallback(async (targetPage, append = false) => {
    if (append) setLoadingMore(true);
    else setLoading(true);
    setError('');
    try {
      const response = await api.get('/activity', { params: { page: targetPage, limit: PAGE_SIZE } });
      setPagination(response.data.pagination);
      setItems((previous) => (append ? [...previous, ...response.data.activities] : response.data.activities));
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Your activity could not be loaded.'));
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    loadPage(1, false);
  }, [loadPage]);
  useFilesChanged(() => loadPage(1, false));

  const groups = [];
  for (const activity of items) {
    const label = dateGroupLabel(activity.createdAt);
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.items.push(activity);
    else groups.push({ label, items: [activity] });
  }

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }} className="mx-auto max-w-4xl">
      <div>
        <p className="eyebrow">History</p>
        <h1 className="mt-2 text-[28px] font-extrabold leading-tight tracking-[-0.04em] text-ink sm:text-[34px]">Activity</h1>
        <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-muted">
          A clear record of uploads, downloads, shares and file changes on your account.
        </p>
      </div>

      <div className="mt-7">
        {loading && items.length === 0 ? (
          <ActivitySkeleton />
        ) : error && items.length === 0 ? (
          <div className="card px-6 py-10 text-center">
            <span className="mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#fceae7] text-danger" aria-hidden="true">
              <AlertCircle size={24} />
            </span>
            <h2 className="text-lg font-extrabold tracking-tight">We couldn’t load your activity</h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">{error}</p>
            <Button className="mt-5" onClick={() => loadPage(1, false)}>
              Try again
            </Button>
          </div>
        ) : items.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={Clock3}
              title="No activity yet"
              description="Upload a file, create a share link or download something. Your history will show up here."
            />
          </div>
        ) : (
          <>
            <div className="space-y-5">
              {groups.map((group) => (
                <section key={group.label} className="card overflow-hidden" aria-label={group.label}>
                  <div className="flex items-center justify-between border-b border-line bg-[#fbfaf7] px-5 py-3">
                    <h2 className="text-[11.5px] font-extrabold uppercase tracking-[0.14em] text-muted">{group.label}</h2>
                    <span className="text-[11.5px] font-semibold text-muted">
                      {group.items.length} {group.items.length === 1 ? 'event' : 'events'}
                    </span>
                  </div>
                  <ul className="divide-y divide-line">
                    {group.items.map((activity) => (
                      <li key={activity.id} className="flex items-start gap-3.5 px-5 py-4">
                        <ActivityIcon type={activity.type} className="mt-0.5" />
                        <div className="min-w-0 flex-1">
                          <p className="break-words text-[13.5px] font-semibold leading-relaxed text-ink/85">{activity.message}</p>
                          <p className="mt-0.5 text-[11.5px] text-muted">{formatTime(activity.createdAt)}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>

            {error ? <p className="mt-4 text-center text-[13px] font-semibold text-danger">{error}</p> : null}

            <div className="mt-7 flex flex-col items-center gap-3">
              <p className="text-[12.5px] text-muted">
                Showing <span className="font-bold text-ink">{formatNumber(items.length)}</span> of <span className="font-bold text-ink">{formatNumber(pagination.total)}</span> events
              </p>
              {pagination.page < pagination.totalPages ? (
                <Button variant="outline" loading={loadingMore} onClick={() => loadPage(pagination.page + 1, true)}>
                  Load older activity
                </Button>
              ) : null}
            </div>
          </>
        )}
      </div>
    </motion.div>
  );
}
