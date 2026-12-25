import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  AlertCircle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FolderOpen,
  LayoutGrid,
  List,
  Pencil,
  Search,
  SearchX,
  Share2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api, getErrorMessage } from '../lib/api';
import { downloadOwnedFile } from '../lib/download';
import { SORT_OPTIONS, TYPE_FILTERS, TYPE_TINTS } from '../lib/fileMeta';
import { cx, formatBytes, formatDate } from '../lib/format';
import { useDebouncedValue, useFilesChanged, notifyFilesChanged } from '../lib/hooks';
import { useConfig } from '../context/ConfigContext';
import { useUpload } from '../context/UploadContext';
import { FilePreviewModal } from '../components/FilePreviewModal';
import { FileTypeIcon } from '../components/FileTypeIcon';
import { RenameModal } from '../components/RenameModal';
import { ShareModal } from '../components/ShareModal';
import { Button, ConfirmDialog, EmptyState, Skeleton, Spinner } from '../components/ui';

const PAGE_SIZE = 12;

function pageNumbers(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);
  const wanted = [...new Set([1, total, current - 1, current, current + 1])].filter((page) => page >= 1 && page <= total).sort((a, b) => a - b);
  const output = [];
  let previous = 0;
  for (const page of wanted) {
    if (page - previous > 1) output.push('…');
    output.push(page);
    previous = page;
  }
  return output;
}

function GridSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      {Array.from({ length: 8 }).map((_, index) => (
        <div key={index} className="card overflow-hidden">
          <Skeleton className="h-36 rounded-none" />
          <div className="p-4">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="mt-2 h-3 w-1/2" />
            <Skeleton className="mt-4 h-9 w-full rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="card overflow-hidden">
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="flex items-center gap-4 border-b border-line px-5 py-4 last:border-b-0">
          <Skeleton className="h-10 w-10 rounded-[13px]" />
          <div className="flex-1">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="mt-2 h-3 w-1/5" />
          </div>
          <Skeleton className="hidden h-4 w-20 sm:block" />
          <Skeleton className="hidden h-4 w-24 md:block" />
        </div>
      ))}
    </div>
  );
}

export default function FilesPage() {
  const { openUpload } = useUpload();
  const { config } = useConfig();

  const [searchInput, setSearchInput] = useState('');
  const search = useDebouncedValue(searchInput, 350);
  const [typeFilter, setTypeFilter] = useState('all');
  const [sortValue, setSortValue] = useState('createdAt:desc');
  const [page, setPage] = useState(1);
  const [view, setView] = useState(() => {
    try {
      return localStorage.getItem('vaultly_view') === 'list' ? 'list' : 'grid';
    } catch {
      return 'grid';
    }
  });

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const [previewFile, setPreviewFile] = useState(null);
  const [shareFile, setShareFile] = useState(null);
  const [renameFile, setRenameFile] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const requestSeq = useRef(0);

  const load = useCallback(async () => {
    const seq = requestSeq.current + 1;
    requestSeq.current = seq;
    setLoading(true);
    setError('');
    try {
      const [sort, order] = sortValue.split(':');
      const response = await api.get('/files', {
        params: {
          search: search.trim() || undefined,
          type: typeFilter === 'all' ? undefined : typeFilter,
          sort,
          order,
          page,
          limit: PAGE_SIZE,
        },
      });
      if (seq !== requestSeq.current) return;
      const totalPages = response.data.pagination.totalPages;
      if (page > totalPages) {
        setPage(totalPages);
        return;
      }
      setData(response.data);
    } catch (requestError) {
      if (seq === requestSeq.current) setError(getErrorMessage(requestError, 'Your files could not be loaded.'));
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  }, [search, typeFilter, sortValue, page]);

  useEffect(() => {
    load();
  }, [load]);
  useFilesChanged(load);

  function changeView(nextView) {
    setView(nextView);
    try {
      localStorage.setItem('vaultly_view', nextView);
    } catch {
      /* ignore */
    }
  }

  function clearFilters() {
    setSearchInput('');
    setTypeFilter('all');
    setPage(1);
  }

  async function handleDownload(file) {
    setBusyId(file.id);
    try {
      await downloadOwnedFile(file);
      toast.success('Download started.');
    } catch (downloadError) {
      toast.error(downloadError.message);
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const response = await api.delete(`/files/${deleteTarget.id}`);
      const revoked = response.data.revokedLinks || 0;
      toast.success(
        revoked > 0
          ? `Moved to trash. ${revoked} share ${revoked === 1 ? 'link was' : 'links were'} revoked.`
          : 'File moved to trash.'
      );
      setDeleteTarget(null);
      notifyFilesChanged();
    } catch (requestError) {
      toast.error(getErrorMessage(requestError, 'The file could not be moved to trash.'));
    } finally {
      setDeleting(false);
    }
  }

  const files = data?.files || [];
  const pagination = data?.pagination || { page: 1, totalPages: 1, total: 0, limit: PAGE_SIZE };
  const hasFilters = searchInput.trim() !== '' || typeFilter !== 'all';
  const showSkeleton = loading && !data;
  const dimExisting = loading && Boolean(data);
  const rangeStart = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const rangeEnd = Math.min(pagination.total, pagination.page * pagination.limit);

  const sharedModalCallbacks = {
    onDownload: handleDownload,
    onShare: (file) => {
      setPreviewFile(null);
      setShareFile(file);
    },
    onRename: (file) => {
      setPreviewFile(null);
      setRenameFile(file);
    },
    onDelete: (file) => {
      setPreviewFile(null);
      setDeleteTarget(file);
    },
  };

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Library</p>
          <h1 className="mt-2 text-[28px] font-extrabold leading-tight tracking-[-0.04em] text-ink sm:text-[34px]">My files</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">
            {data ? `${pagination.total} ${pagination.total === 1 ? 'file' : 'files'}${hasFilters ? ' match your view' : ' in your library'}.` : 'Everything you have uploaded, in one calm place.'}
          </p>
        </div>
        <Button icon={Upload} onClick={openUpload} className="self-start sm:self-auto">
          Upload files
        </Button>
      </div>

      <div className="card mt-7 p-3.5 sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              type="search"
              value={searchInput}
              onChange={(event) => {
                setSearchInput(event.target.value);
                setPage(1);
              }}
              placeholder="Search files by name…"
              aria-label="Search files by name"
              className="input h-10 rounded-full border-line bg-[#fbfaf7] pl-10 pr-10 focus:bg-white"
            />
            {searchInput ? (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setPage(1);
                }}
                className="absolute right-2.5 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-muted transition-colors hover:bg-ink/5 hover:text-ink"
                aria-label="Clear search"
              >
                <X size={14} aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <div className="flex items-center gap-2.5">
            <div className="relative min-w-0 flex-1 sm:w-[176px] sm:flex-none">
              <select
                value={sortValue}
                onChange={(event) => {
                  setSortValue(event.target.value);
                  setPage(1);
                }}
                aria-label="Sort files"
                className="input h-10 cursor-pointer appearance-none rounded-full border-line bg-[#fbfaf7] pl-4 pr-9 text-[13px] font-bold focus:bg-white"
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <ChevronDown size={15} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
            </div>

            <div className="flex shrink-0 items-center rounded-full border border-line bg-[#fbfaf7] p-1" role="group" aria-label="File view">
              <button
                type="button"
                onClick={() => changeView('grid')}
                aria-pressed={view === 'grid'}
                aria-label="Grid view"
                title="Grid view"
                className={cx('inline-flex h-8 w-9 items-center justify-center rounded-full transition-colors', view === 'grid' ? 'bg-ink text-white shadow-sm' : 'text-muted hover:text-ink')}
              >
                <LayoutGrid size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => changeView('list')}
                aria-pressed={view === 'list'}
                aria-label="List view"
                title="List view"
                className={cx('inline-flex h-8 w-9 items-center justify-center rounded-full transition-colors', view === 'list' ? 'bg-ink text-white shadow-sm' : 'text-muted hover:text-ink')}
              >
                <List size={17} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        <div className="mt-3 flex items-center gap-2.5 border-t border-line pt-3">
          <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
            {TYPE_FILTERS.map((filter) => (
              <button
                key={filter.key}
                type="button"
                onClick={() => {
                  setTypeFilter(filter.key);
                  setPage(1);
                }}
                aria-pressed={typeFilter === filter.key}
                className={cx(
                  'h-8 shrink-0 rounded-full px-3.5 text-[12.5px] font-bold transition-colors',
                  typeFilter === filter.key ? 'bg-ink text-white' : 'bg-[#fbfaf7] text-ink/65 hover:bg-paper-2 hover:text-ink'
                )}
              >
                {filter.label}
              </button>
            ))}
          </div>
          {hasFilters ? (
            <button type="button" onClick={clearFilters} className="shrink-0 rounded-full px-2.5 py-1.5 text-[12.5px] font-bold text-brand transition-colors hover:bg-brand-soft">
              Clear
            </button>
          ) : null}
        </div>
      </div>

      <div className="mt-5">
        {error && !data ? (
          <div className="card px-6 py-10 text-center">
            <span className="mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#fceae7] text-danger" aria-hidden="true">
              <AlertCircle size={24} />
            </span>
            <h2 className="text-lg font-extrabold tracking-tight">We couldn’t load your files</h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">{error}</p>
            <Button className="mt-5" onClick={load}>
              Try again
            </Button>
          </div>
        ) : showSkeleton ? (
          view === 'grid' ? <GridSkeleton /> : <ListSkeleton />
        ) : files.length === 0 ? (
          <div className="card">
            {hasFilters || data?.pagination?.total === 0 ? (
              hasFilters ? (
                <EmptyState
                  icon={SearchX}
                  title="No files match these filters"
                  description="Try a different name, or clear the filters to see everything in your library."
                  action={
                    <Button variant="outline" onClick={clearFilters}>
                      Clear filters
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon={FolderOpen}
                  title="Your library is waiting"
                  description={`Upload PDFs, Office files, images, video, audio, archives and text up to ${config.maxFileSizeMb} MB each. They will all show up here.`}
                  action={
                    <Button icon={Upload} onClick={openUpload}>
                      Upload your first file
                    </Button>
                  }
                />
              )
            ) : null}
          </div>
        ) : (
          <div className={cx('relative transition-opacity duration-200', dimExisting && 'pointer-events-none opacity-55')}>
            {dimExisting ? (
              <div className="absolute right-2 top-2 z-10 inline-flex items-center gap-2 rounded-full border border-line bg-white px-3 py-1.5 text-[12px] font-bold text-muted shadow-soft">
                <Spinner size={14} />
                Updating
              </div>
            ) : null}

            {view === 'grid' ? (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {files.map((file) => (
                  <article key={file.id} className="group card overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:border-ink/15 hover:shadow-lift">
                    <button
                      type="button"
                      onClick={() => setPreviewFile(file)}
                      className="relative flex h-36 w-full items-center justify-center overflow-hidden border-b border-line bg-[#fbfaf7] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand/50"
                      aria-label={`Open preview and details for ${file.name}`}
                    >
                      <span
                        className="absolute -right-7 -top-9 h-28 w-28 rounded-full opacity-60 transition-transform duration-500 group-hover:scale-110"
                        style={{ backgroundColor: TYPE_TINTS[file.type] || TYPE_TINTS.other }}
                        aria-hidden="true"
                      />
                      <span className="absolute -bottom-10 -left-8 h-24 w-24 rounded-full bg-white/70" aria-hidden="true" />
                      <span className="absolute left-3.5 top-3.5 rounded-full border border-line bg-white/90 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.1em] text-muted">
                        {file.extension}
                      </span>
                      <FileTypeIcon type={file.type} size="xl" className="relative transition-transform duration-300 group-hover:-rotate-2 group-hover:scale-105" />
                    </button>

                    <div className="p-4">
                      <button type="button" onClick={() => setPreviewFile(file)} className="block w-full text-left outline-none focus-visible:ring-2 focus-visible:ring-brand/40 rounded-md" title={file.name}>
                        <span className="block truncate text-[14px] font-extrabold tracking-tight text-ink transition-colors group-hover:text-brand">{file.name}</span>
                      </button>
                      <p className="mt-1 text-[12px] text-muted">
                        {formatBytes(file.size)} · {formatDate(file.createdAt)}
                      </p>

                      <div className="mt-3.5 flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setShareFile(file)}
                          className="btn btn-soft h-9 flex-1 px-3 text-[12.5px]"
                          aria-label={`Share ${file.name}`}
                          title="Share file"
                        >
                          <Share2 size={15} aria-hidden="true" />
                          Share
                        </button>
                        <button type="button" className="icon-btn" onClick={() => handleDownload(file)} disabled={busyId === file.id} aria-label={`Download ${file.name}`} title="Download">
                          {busyId === file.id ? <Spinner size={16} /> : <Download size={17} aria-hidden="true" />}
                        </button>
                        <button type="button" className="icon-btn" onClick={() => setPreviewFile(file)} aria-label={`View details for ${file.name}`} title="Details and preview">
                          <Eye size={17} aria-hidden="true" />
                        </button>
                        <button type="button" className="icon-btn" onClick={() => setRenameFile(file)} aria-label={`Rename ${file.name}`} title="Rename">
                          <Pencil size={16} aria-hidden="true" />
                        </button>
                        <button type="button" className="icon-btn hover:bg-[#fceae7] hover:text-danger" onClick={() => setDeleteTarget(file)} aria-label={`Move ${file.name} to trash`} title="Move to trash">
                          <Trash2 size={17} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="card overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[620px] text-left">
                    <thead>
                      <tr className="border-b border-line text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted">
                        <th scope="col" className="px-5 py-3.5">Name</th>
                        <th scope="col" className="hidden px-4 py-3.5 md:table-cell">Type</th>
                        <th scope="col" className="hidden px-4 py-3.5 sm:table-cell">Size</th>
                        <th scope="col" className="hidden px-4 py-3.5 lg:table-cell">Uploaded</th>
                        <th scope="col" className="px-5 py-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {files.map((file) => (
                        <tr key={file.id} className="border-b border-line transition-colors last:border-b-0 hover:bg-[#fbfaf7]">
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-3">
                              <FileTypeIcon type={file.type} size="sm" />
                              <button type="button" onClick={() => setPreviewFile(file)} className="min-w-0 text-left outline-none focus-visible:ring-2 focus-visible:ring-brand/40 rounded-md" title={file.name}>
                                <span className="block max-w-[260px] truncate text-[13.5px] font-bold text-ink transition-colors hover:text-brand">{file.name}</span>
                                <span className="mt-0.5 block text-[11.5px] text-muted">.{file.extension}</span>
                              </button>
                            </div>
                          </td>
                          <td className="hidden px-4 py-3.5 text-[13px] font-semibold text-ink/70 md:table-cell">{file.typeLabel}</td>
                          <td className="hidden whitespace-nowrap px-4 py-3.5 text-[13px] text-muted sm:table-cell">{formatBytes(file.size)}</td>
                          <td className="hidden whitespace-nowrap px-4 py-3.5 text-[13px] text-muted lg:table-cell">{formatDate(file.createdAt)}</td>
                          <td className="px-5 py-3.5">
                            <div className="flex items-center justify-end gap-0.5">
                              <button type="button" className="icon-btn" onClick={() => setPreviewFile(file)} aria-label={`Preview and details for ${file.name}`} title="Details and preview">
                                <Eye size={17} aria-hidden="true" />
                              </button>
                              <button type="button" className="icon-btn" onClick={() => setShareFile(file)} aria-label={`Share ${file.name}`} title="Share file">
                                <Share2 size={16} aria-hidden="true" />
                              </button>
                              <button type="button" className="icon-btn" onClick={() => handleDownload(file)} disabled={busyId === file.id} aria-label={`Download ${file.name}`} title="Download">
                                {busyId === file.id ? <Spinner size={16} /> : <Download size={17} aria-hidden="true" />}
                              </button>
                              <button type="button" className="icon-btn" onClick={() => setRenameFile(file)} aria-label={`Rename ${file.name}`} title="Rename">
                                <Pencil size={16} aria-hidden="true" />
                              </button>
                              <button type="button" className="icon-btn hover:bg-[#fceae7] hover:text-danger" onClick={() => setDeleteTarget(file)} aria-label={`Move ${file.name} to trash`} title="Move to trash">
                                <Trash2 size={17} aria-hidden="true" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {pagination.totalPages > 1 ? (
              <div className="mt-6 flex flex-col items-center justify-between gap-3 sm:flex-row">
                <p className="text-[12.5px] text-muted">
                  Showing <span className="font-bold text-ink">{rangeStart}–{rangeEnd}</span> of <span className="font-bold text-ink">{pagination.total}</span> files
                </p>
                <nav className="flex items-center gap-1" aria-label="File pages">
                  <button
                    type="button"
                    onClick={() => setPage((current) => Math.max(1, current - 1))}
                    disabled={pagination.page <= 1}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full text-ink/65 transition-colors hover:bg-white hover:text-ink disabled:pointer-events-none disabled:opacity-35"
                    aria-label="Previous page"
                  >
                    <ChevronLeft size={18} aria-hidden="true" />
                  </button>
                  {pageNumbers(pagination.page, pagination.totalPages).map((item, index) =>
                    item === '…' ? (
                      <span key={`gap-${index}`} className="px-1.5 text-sm text-muted" aria-hidden="true">
                        …
                      </span>
                    ) : (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setPage(item)}
                        aria-current={item === pagination.page ? 'page' : undefined}
                        className={cx(
                          'h-9 min-w-9 rounded-full px-2 text-[13px] font-bold transition-colors',
                          item === pagination.page ? 'bg-ink text-white' : 'text-ink/65 hover:bg-white hover:text-ink'
                        )}
                      >
                        {item}
                      </button>
                    )
                  )}
                  <button
                    type="button"
                    onClick={() => setPage((current) => Math.min(pagination.totalPages, current + 1))}
                    disabled={pagination.page >= pagination.totalPages}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full text-ink/65 transition-colors hover:bg-white hover:text-ink disabled:pointer-events-none disabled:opacity-35"
                    aria-label="Next page"
                  >
                    <ChevronRight size={18} aria-hidden="true" />
                  </button>
                </nav>
              </div>
            ) : null}
          </div>
        )}
      </div>

      <FilePreviewModal
        file={previewFile}
        open={Boolean(previewFile)}
        onClose={() => setPreviewFile(null)}
        {...sharedModalCallbacks}
      />
      <ShareModal file={shareFile} open={Boolean(shareFile)} onClose={() => setShareFile(null)} />
      <RenameModal file={renameFile} open={Boolean(renameFile)} onClose={() => setRenameFile(null)} />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title={deleteTarget ? `Move “${deleteTarget.name}” to trash?` : 'Move file to trash?'}
        description={`Its share links stop working right away. You can restore it from Trash for ${config.trashRetentionDays} days before it is permanently deleted.`}
        confirmLabel="Move to trash"
        loading={deleting}
      />
    </motion.div>
  );
}
