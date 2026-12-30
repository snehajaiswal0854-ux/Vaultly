import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  AlertCircle,
  Ban,
  Check,
  Clock3,
  Copy,
  Download,
  FolderOpen,
  Link2,
  Lock,
  Settings2,
  Trash2,
} from 'lucide-react';
import { api, getErrorMessage } from '../lib/api';
import { copyToClipboard, getShareUrl } from '../lib/download';
import { cx, formatBytes, formatDate, formatDateTime, formatNumber, timeAgo } from '../lib/format';
import { useFilesChanged, notifyFilesChanged } from '../lib/hooks';
import { EditShareModal } from '../components/EditShareModal';
import { FileTypeIcon } from '../components/FileTypeIcon';
import { Badge, Button, ConfirmDialog, EmptyState, Skeleton } from '../components/ui';

const STATUS_META = {
  active: { label: 'Active', tone: 'green' },
  expired: { label: 'Expired', tone: 'amber' },
  revoked: { label: 'Revoked', tone: 'neutral' },
  unavailable: { label: 'File removed', tone: 'red' },
};

const TABS = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'expired', label: 'Expired' },
  { key: 'revoked', label: 'Revoked' },
  { key: 'unavailable', label: 'Unavailable' },
];

function SharesSkeleton() {
  return (
    <div className="space-y-4">
      {[0, 1, 2].map((item) => (
        <div key={item} className="card p-5">
          <div className="flex items-start gap-3.5">
            <Skeleton className="h-10 w-10 rounded-[13px]" />
            <div className="min-w-0 flex-1">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="mt-2 h-3 w-1/2" />
              <Skeleton className="mt-3 h-10 w-full rounded-[12px]" />
              <Skeleton className="mt-3 h-3 w-2/3" />
            </div>
            <Skeleton className="hidden h-9 w-32 rounded-full xl:block" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function SharedPage() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('all');
  const [copiedId, setCopiedId] = useState(null);
  const [editShare, setEditShare] = useState(null);
  const [revokeTarget, setRevokeTarget] = useState(null);
  const [revoking, setRevoking] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const copyTimer = useRef(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const response = await api.get('/shares');
      setData(response.data);
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Your shared links could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);
  useFilesChanged(load);

  useEffect(() => {
    return () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    };
  }, []);

  async function handleCopy(share) {
    const ok = await copyToClipboard(getShareUrl(share));
    if (!ok) {
      toast.error('Could not copy the link. Select the link text and copy it manually.');
      return;
    }
    setCopiedId(share.id);
    toast.success('Link copied successfully.');
    if (copyTimer.current) clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopiedId(null), 1800);
  }

  async function confirmRevoke() {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      await api.post(`/shares/${revokeTarget.id}/revoke`);
      toast.success('Share link revoked. It can no longer be used.');
      setRevokeTarget(null);
      notifyFilesChanged();
    } catch (requestError) {
      toast.error(getErrorMessage(requestError, 'The link could not be revoked.'));
    } finally {
      setRevoking(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/shares/${deleteTarget.id}`);
      toast.success('Share link deleted. The original file is unchanged.');
      setDeleteTarget(null);
      notifyFilesChanged();
    } catch (requestError) {
      toast.error(getErrorMessage(requestError, 'The link could not be deleted.'));
    } finally {
      setDeleting(false);
    }
  }

  const shares = data?.shares || [];
  const counts = data?.counts || { all: 0, active: 0, expired: 0, revoked: 0, unavailable: 0 };
  const visibleTabs = TABS.filter((item) => item.key !== 'unavailable' || counts.unavailable > 0);
  const filtered = tab === 'all' ? shares : shares.filter((share) => share.status === tab);

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Sharing</p>
          <h1 className="mt-2 text-[28px] font-extrabold leading-tight tracking-[-0.04em] text-ink sm:text-[34px]">Shared links</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">
            One place to see every link you created, who can open it and how often it was downloaded.
          </p>
        </div>
        <Button variant="outline" icon={FolderOpen} onClick={() => navigate('/files')} className="self-start sm:self-auto">
          Share from My files
        </Button>
      </div>

      <div className="mt-6 flex items-center gap-2 overflow-x-auto pb-1">
        {visibleTabs.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            aria-pressed={tab === item.key}
            className={cx(
              'inline-flex h-9 shrink-0 items-center gap-2 rounded-full px-4 text-[13px] font-bold transition-colors',
              tab === item.key ? 'bg-ink text-white' : 'border border-line bg-white text-ink/65 hover:border-ink/20 hover:text-ink'
            )}
          >
            {item.label}
            <span
              className={cx(
                'rounded-full px-1.5 py-0.5 text-[10.5px] font-extrabold leading-none',
                tab === item.key ? 'bg-white/15 text-white' : 'bg-paper text-muted'
              )}
            >
              {counts[item.key] || 0}
            </span>
          </button>
        ))}
      </div>

      <div className="mt-5">
        {error && !data ? (
          <div className="card px-6 py-10 text-center">
            <span className="mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#fceae7] text-danger" aria-hidden="true">
              <AlertCircle size={24} />
            </span>
            <h2 className="text-lg font-extrabold tracking-tight">We couldn’t load your shared links</h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">{error}</p>
            <Button className="mt-5" onClick={() => { setLoading(true); load(); }}>
              Try again
            </Button>
          </div>
        ) : loading && !data ? (
          <SharesSkeleton />
        ) : shares.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={Link2}
              title="Nothing shared yet"
              description="Open My files and choose Share on any file. You can set an expiry date, add a password and copy the private link."
              action={
                <Button icon={FolderOpen} onClick={() => navigate('/files')}>
                  Choose a file to share
                </Button>
              }
            />
          </div>
        ) : filtered.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={Link2}
              title={`No ${tab === 'unavailable' ? 'unavailable' : tab} links`}
              description="Try another tab to see the rest of your links."
              action={
                <Button variant="outline" onClick={() => setTab('all')}>
                  Show all links
                </Button>
              }
            />
          </div>
        ) : (
          <div className={cx('space-y-4 transition-opacity', loading && 'opacity-60')}>
            {filtered.map((share) => {
              const meta = STATUS_META[share.status] || STATUS_META.unavailable;
              const url = getShareUrl(share);
              const copied = copiedId === share.id;
              return (
                <article key={share.id} className="card p-4 sm:p-5">
                  <div className="flex flex-col gap-4 xl:flex-row xl:items-start">
                    <div className="flex min-w-0 flex-1 items-start gap-3.5">
                      <FileTypeIcon type={share.fileType || 'other'} size="md" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="max-w-full truncate text-[15px] font-extrabold tracking-tight text-ink">
                            {share.fileName || 'File no longer available'}
                          </h2>
                          <Badge tone={meta.tone}>{meta.label}</Badge>
                          {share.passwordProtected ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#f1f0ea] px-2.5 py-1 text-[11px] font-bold leading-none text-ink/65">
                              <Lock size={11} aria-hidden="true" />
                              Password
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1 text-[12px] text-muted">
                          {share.fileTypeLabel || 'File'}
                          {share.fileSize ? ` · ${formatBytes(share.fileSize)}` : ''} · Created {formatDate(share.createdAt)}
                        </p>

                        <div className="mt-3 flex items-center gap-1 rounded-[12px] border border-line bg-[#fbfaf7] py-1 pl-3 pr-1">
                          <Link2 size={14} className="shrink-0 text-muted" aria-hidden="true" />
                          <span className="min-w-0 flex-1 select-all truncate text-[12.5px] font-semibold text-ink/70" title={url}>
                            {url}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopy(share)}
                            title="Copy link"
                            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12px] font-bold text-brand transition-colors hover:bg-brand-soft"
                            aria-label={`Copy share link for ${share.fileName || 'file'}`}
                          >
                            {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
                            {copied ? 'Copied' : 'Copy link'}
                          </button>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-muted">
                          <span className="inline-flex items-center gap-1.5">
                            <Download size={13} aria-hidden="true" />
                            {formatNumber(share.downloadCount)} {share.downloadCount === 1 ? 'download' : 'downloads'}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <Clock3 size={13} aria-hidden="true" />
                            {!share.expiresAt
                              ? 'Never expires'
                              : share.status === 'expired'
                                ? `Expired ${formatDate(share.expiresAt)}`
                                : `Expires ${formatDateTime(share.expiresAt)}`}
                          </span>
                          {share.lastDownloadedAt ? <span>Last download {timeAgo(share.lastDownloadedAt)}</span> : null}
                          {share.recipients?.length ? (
                            <span>
                              Sent to {share.recipients.length} {share.recipients.length === 1 ? 'person' : 'people'}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap gap-2 xl:w-[138px] xl:flex-col">
                      <Button
                        variant="soft"
                        size="sm"
                        icon={Settings2}
                        disabled={share.status === 'revoked'}
                        onClick={() => setEditShare(share)}
                        className="flex-1 xl:flex-none"
                      >
                        Edit settings
                      </Button>
                      {share.status !== 'revoked' ? (
                        <Button
                          variant="danger-soft"
                          size="sm"
                          icon={Ban}
                          onClick={() => setRevokeTarget(share)}
                          className="flex-1 xl:flex-none"
                        >
                          Revoke
                        </Button>
                      ) : null}
                      <Button
                        variant="danger-soft"
                        size="sm"
                        icon={Trash2}
                        onClick={() => setDeleteTarget(share)}
                        className="flex-1 xl:flex-none"
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <EditShareModal share={editShare} open={Boolean(editShare)} onClose={() => setEditShare(null)} />
      <ConfirmDialog
        open={Boolean(revokeTarget)}
        onClose={() => !revoking && setRevokeTarget(null)}
        onConfirm={confirmRevoke}
        title="Revoke this share link?"
        description={
          revokeTarget?.fileName
            ? `Anyone who has the link to “${revokeTarget.fileName}” will lose access right away. This cannot be undone.`
            : 'Anyone who has this link will lose access right away. This cannot be undone.'
        }
        confirmLabel="Revoke link"
        loading={revoking}
      />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Delete this share link?"
        description={
          deleteTarget?.fileName
            ? `The link to “${deleteTarget.fileName}” will stop working permanently and cannot be restored. The file itself and your other links stay safe.`
            : 'This link will stop working permanently and cannot be restored. The file itself and your other links stay safe.'
        }
        confirmLabel="Delete link"
        loading={deleting}
      />
    </motion.div>
  );
}
