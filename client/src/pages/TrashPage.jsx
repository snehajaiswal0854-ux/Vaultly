import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { AlertCircle, ArrowLeft, Info, RotateCcw, Trash2 } from 'lucide-react';
import { api, getErrorMessage } from '../lib/api';
import { daysUntil, formatBytes, formatDate } from '../lib/format';
import { notifyFilesChanged, useFilesChanged } from '../lib/hooks';
import { useConfig } from '../context/ConfigContext';
import { FileTypeIcon } from '../components/FileTypeIcon';
import { Badge, Button, ConfirmDialog, EmptyState, Skeleton } from '../components/ui';

function TrashSkeleton() {
  return (
    <div className="card overflow-hidden">
      {[0, 1, 2].map((item) => (
        <div key={item} className="flex items-center gap-4 border-b border-line px-5 py-4 last:border-b-0">
          <Skeleton className="h-10 w-10 rounded-[13px]" />
          <div className="flex-1">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="mt-2 h-3 w-1/2" />
          </div>
          <Skeleton className="hidden h-9 w-24 rounded-full sm:block" />
          <Skeleton className="hidden h-9 w-32 rounded-full sm:block" />
        </div>
      ))}
    </div>
  );
}

export default function TrashPage() {
  const { config } = useConfig();
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [restoringId, setRestoringId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [emptyOpen, setEmptyOpen] = useState(false);
  const [emptying, setEmptying] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      const response = await api.get('/trash');
      setFiles(response.data.files);
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Your trash could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);
  useFilesChanged(load);

  async function handleRestore(file) {
    setRestoringId(file.id);
    try {
      const response = await api.post(`/trash/${file.id}/restore`);
      toast.success(response.data.message);
      notifyFilesChanged();
    } catch (requestError) {
      toast.error(getErrorMessage(requestError, 'The file could not be restored.'));
    } finally {
      setRestoringId(null);
    }
  }

  async function confirmDeleteForever() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const response = await api.delete(`/trash/${deleteTarget.id}`);
      toast.success(response.data.message);
      setDeleteTarget(null);
      notifyFilesChanged();
    } catch (requestError) {
      toast.error(getErrorMessage(requestError, 'The file could not be deleted.'));
    } finally {
      setDeleting(false);
    }
  }

  async function confirmEmptyTrash() {
    setEmptying(true);
    try {
      const response = await api.delete('/trash');
      if (response.data.failed > 0) toast.error(response.data.message);
      else toast.success(response.data.message);
      setEmptyOpen(false);
      notifyFilesChanged();
    } catch (requestError) {
      toast.error(getErrorMessage(requestError, 'The trash could not be emptied.'));
    } finally {
      setEmptying(false);
    }
  }

  const retentionDays = config.trashRetentionDays;
  const totalSize = files.reduce((sum, file) => sum + file.size, 0);

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Cleanup</p>
          <h1 className="mt-2 text-[28px] font-extrabold leading-tight tracking-[-0.04em] text-ink sm:text-[34px]">Trash</h1>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-muted">
            Deleted files wait here before they are removed for good. Restore them while they are still in the list.
          </p>
        </div>
        {files.length > 0 ? (
          <Button variant="danger-soft" icon={Trash2} onClick={() => setEmptyOpen(true)} className="self-start sm:self-auto">
            Empty trash
          </Button>
        ) : null}
      </div>

      {!loading && !error && files.length > 0 ? (
        <div className="mt-6 flex flex-col gap-3 rounded-[18px] border border-[#cfe6da] bg-[#f1f9f5] px-4 py-3.5 text-[13px] leading-relaxed text-brand-dark sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2.5">
            <Info size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              Trash items still use your storage. After {retentionDays} days they are permanently deleted, or you can remove them now.
            </span>
          </p>
          <span className="shrink-0 pl-6 text-[12.5px] font-bold text-brand sm:pl-0">
            {files.length} {files.length === 1 ? 'item' : 'items'} · {formatBytes(totalSize)}
          </span>
        </div>
      ) : null}

      <div className="mt-5">
        {loading ? (
          <TrashSkeleton />
        ) : error ? (
          <div className="card px-6 py-10 text-center">
            <span className="mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#fceae7] text-danger" aria-hidden="true">
              <AlertCircle size={24} />
            </span>
            <h2 className="text-lg font-extrabold tracking-tight">We couldn’t load your trash</h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">{error}</p>
            <Button className="mt-5" onClick={() => { setLoading(true); load(); }}>
              Try again
            </Button>
          </div>
        ) : files.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={Trash2}
              title="Trash is empty"
              description={`Nothing to clean up. Files you delete appear here for ${retentionDays} days, so you can restore them if you change your mind.`}
              action={
                <Link to="/files" className="btn btn-outline btn-md">
                  <ArrowLeft size={16} aria-hidden="true" />
                  Back to My files
                </Link>
              }
            />
          </div>
        ) : (
          <div className="card overflow-hidden">
            <ul className="divide-y divide-line">
              {files.map((file) => {
                const days = daysUntil(file.purgeAt);
                return (
                  <li key={file.id} className="flex flex-col gap-3.5 px-4 py-4 sm:flex-row sm:items-center sm:px-5">
                    <div className="flex min-w-0 flex-1 items-center gap-3.5">
                      <FileTypeIcon type={file.type} size="md" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-ink" title={file.name}>{file.name}</p>
                        <p className="mt-0.5 text-[12px] text-muted">
                          {file.typeLabel} · {formatBytes(file.size)} · Deleted {formatDate(file.deletedAt)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pl-[54px] sm:justify-end sm:pl-0">
                      {days !== null ? (
                        <Badge tone="amber" className="mr-auto sm:mr-1">
                          {days <= 0 ? 'Deletes today' : `Deletes in ${days} ${days === 1 ? 'day' : 'days'}`}
                        </Badge>
                      ) : null}
                      <Button
                        variant="soft"
                        size="sm"
                        icon={RotateCcw}
                        loading={restoringId === file.id}
                        disabled={Boolean(restoringId)}
                        onClick={() => handleRestore(file)}
                      >
                        Restore
                      </Button>
                      <Button
                        variant="danger-soft"
                        size="sm"
                        icon={Trash2}
                        disabled={Boolean(restoringId)}
                        onClick={() => setDeleteTarget(file)}
                      >
                        Delete forever
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        onConfirm={confirmDeleteForever}
        title={deleteTarget ? `Delete “${deleteTarget.name}” forever?` : 'Delete this file forever?'}
        description="This cannot be undone. The file is removed from private storage and the space is freed in your plan right away. Any share links for it already stopped working."
        confirmLabel="Delete forever"
        loading={deleting}
      />

      <ConfirmDialog
        open={emptyOpen}
        onClose={() => !emptying && setEmptyOpen(false)}
        onConfirm={confirmEmptyTrash}
        title="Empty the trash?"
        description={`This permanently deletes ${files.length} ${files.length === 1 ? 'item' : 'items'} and frees ${formatBytes(totalSize)} of storage. It cannot be undone.`}
        confirmLabel="Empty trash"
        loading={emptying}
      />
    </motion.div>
  );
}
