import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  AlertCircle,
  ArrowUpRight,
  Download,
  Eye,
  FolderOpen,
  HardDrive,
  PieChart as PieChartIcon,
  Share2,
  Sparkles,
  Upload,
} from 'lucide-react';
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, getErrorMessage } from '../lib/api';
import { downloadOwnedFile } from '../lib/download';
import { TYPE_COLORS } from '../lib/fileMeta';
import { cx, firstName, formatBytes, formatNumber, getGreeting, percent, timeAgo } from '../lib/format';
import { useFilesChanged } from '../lib/hooks';
import { useAuth } from '../context/AuthContext';
import { useUpload } from '../context/UploadContext';
import { ActivityIcon } from '../components/ActivityIcon';
import { FilePreviewModal } from '../components/FilePreviewModal';
import { FileTypeIcon } from '../components/FileTypeIcon';
import { ShareModal } from '../components/ShareModal';
import { Button, EmptyState, Skeleton } from '../components/ui';

function StatCard({ icon: Icon, label, value, note, dark = false, children }) {
  return (
    <div className={cx('rounded-[22px] border p-5', dark ? 'border-ink bg-ink text-white shadow-[0_24px_48px_-30px_rgba(19,35,30,0.75)]' : 'border-line bg-white shadow-soft')}>
      <div className="flex items-start justify-between gap-3">
        <p className={cx('text-[12.5px] font-bold', dark ? 'text-white/60' : 'text-muted')}>{label}</p>
        <span
          className={cx(
            'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px]',
            dark ? 'bg-lime text-ink' : 'bg-paper text-brand'
          )}
          aria-hidden="true"
        >
          <Icon size={18} strokeWidth={2} />
        </span>
      </div>
      <p className="mt-3 text-[28px] font-extrabold leading-none tracking-[-0.04em]">{value}</p>
      {children}
      <p className={cx('mt-3 text-[12.5px] leading-relaxed', dark ? 'text-white/55' : 'text-muted')}>{note}</p>
    </div>
  );
}

function ChartTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const entry = payload[0].payload;
  return (
    <div className="rounded-xl border border-line bg-white px-3.5 py-2.5 shadow-soft">
      <p className="text-[12.5px] font-extrabold text-ink">{entry.label}</p>
      <p className="mt-0.5 text-[12px] text-muted">
        {formatNumber(entry.count)} {entry.count === 1 ? 'file' : 'files'} · {formatBytes(entry.size)}
      </p>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div>
      <div className="flex items-end justify-between gap-4">
        <div>
          <Skeleton className="h-4 w-24" />
          <Skeleton className="mt-3 h-9 w-64 max-w-[70vw]" />
          <Skeleton className="mt-3 h-4 w-80 max-w-[80vw]" />
        </div>
        <Skeleton className="hidden h-11 w-36 rounded-full sm:block" />
      </div>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <Skeleton key={item} className="h-[154px] rounded-[22px]" />
        ))}
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-[1.35fr_1fr]">
        <Skeleton className="h-[310px] rounded-[22px]" />
        <Skeleton className="h-[310px] rounded-[22px]" />
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-[1.45fr_1fr]">
        <Skeleton className="h-[340px] rounded-[22px]" />
        <Skeleton className="h-[340px] rounded-[22px]" />
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { openUpload } = useUpload();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [previewFile, setPreviewFile] = useState(null);
  const [shareFile, setShareFile] = useState(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const response = await api.get('/dashboard');
      setData(response.data);
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Your overview could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);
  useFilesChanged(load);

  async function handleDownload(file) {
    try {
      await downloadOwnedFile(file);
      toast.success('Download started.');
    } catch (downloadError) {
      toast.error(downloadError.message);
    }
  }

  if (loading && !data) return <DashboardSkeleton />;

  if (error && !data) {
    return (
      <div className="card mx-auto max-w-lg px-6 py-10 text-center">
        <span className="mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#fceae7] text-danger" aria-hidden="true">
          <AlertCircle size={24} />
        </span>
        <h1 className="text-xl font-extrabold tracking-tight">We couldn’t load your overview</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">{error}</p>
        <Button className="mt-5" onClick={() => { setLoading(true); load(); }}>
          Try again
        </Button>
      </div>
    );
  }

  const { stats, fileTypes, recentFiles, recentActivity } = data;
  const usedPercent = percent(stats.storageUsed, stats.storageLimit);
  const usedValue = Math.max(0, stats.storageUsed);
  const availableValue = Math.max(0, stats.storageAvailable);
  const pieData = [
    { name: 'Used', value: usedValue, color: '#14624e' },
    { name: 'Available', value: Math.max(availableValue, usedValue + availableValue === 0 ? 1 : 0), color: '#e3e2db' },
  ];
  const chartData = fileTypes.slice(0, 6).map((item) => ({
    ...item,
    fill: TYPE_COLORS[item.key] || TYPE_COLORS.other,
  }));

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Overview</p>
          <h1 className="mt-2 text-[28px] font-extrabold leading-tight tracking-[-0.04em] text-ink sm:text-[34px]">
            {getGreeting()}, {firstName(user.name)}.
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">Here is what is happening with your files today.</p>
        </div>
        <Button icon={Upload} onClick={openUpload} className="self-start sm:self-auto">
          Upload files
        </Button>
      </div>

      {error ? (
        <div className="mt-5 flex items-center justify-between gap-3 rounded-[14px] border border-[#f3d2cd] bg-[#fdf3f1] px-4 py-3 text-[13px] font-semibold text-[#9c3a30]">
          <span>{error}</span>
          <button type="button" className="shrink-0 underline underline-offset-2" onClick={load}>
            Retry
          </button>
        </div>
      ) : null}

      <div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={FolderOpen}
          label="Total files"
          value={formatNumber(stats.totalFiles)}
          note={stats.totalFiles === 0 ? 'Your library is ready for its first file.' : `${formatNumber(stats.uploadedThisWeek)} added in the last 7 days.`}
        />
        <StatCard
          icon={HardDrive}
          label="Storage used"
          value={formatBytes(stats.storageUsed)}
          note={`${usedPercent.toFixed(usedPercent > 0 && usedPercent < 1 ? 1 : 0)}% of ${formatBytes(stats.storageLimit)} used.`}
          dark
        >
          <div className="mt-3.5 h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
            <div className="h-full rounded-full bg-lime transition-[width] duration-500" style={{ width: `${Math.max(usedPercent > 0 ? 3 : 0, usedPercent)}%` }} />
          </div>
        </StatCard>
        <StatCard
          icon={Sparkles}
          label="Available storage"
          value={formatBytes(stats.storageAvailable)}
          note={
            stats.trashBytes > 0
              ? `${formatNumber(stats.trashFiles)} ${stats.trashFiles === 1 ? 'item' : 'items'} in trash still use ${formatBytes(stats.trashBytes)}.`
              : 'Ready for whatever you upload next.'
          }
        />
        <StatCard
          icon={Share2}
          label="Shared files"
          value={formatNumber(stats.sharedFiles)}
          note={`${formatNumber(stats.activeLinks)} active ${stats.activeLinks === 1 ? 'link' : 'links'} · ${formatNumber(stats.totalDownloads)} total ${stats.totalDownloads === 1 ? 'download' : 'downloads'}.`}
        />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.35fr_1fr]">
        <section className="card min-w-0 p-5 sm:p-6" aria-labelledby="storage-overview-heading">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="storage-overview-heading" className="text-[16px] font-extrabold tracking-tight text-ink">Storage overview</h2>
              <p className="mt-1 text-[12.5px] text-muted">Space used across your library and trash.</p>
            </div>
            <span className="badge badge-neutral">{Math.round(usedPercent)}% used</span>
          </div>

          <div className="mt-4 flex flex-col items-center gap-6 sm:flex-row">
            <div className="relative h-[210px] w-[210px] shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={68}
                    outerRadius={92}
                    paddingAngle={usedValue > 0 && availableValue > 0 ? 3 : 0}
                    startAngle={90}
                    endAngle={-270}
                    stroke="none"
                    cornerRadius={6}
                    isAnimationActive={false}
                  >
                    {pieData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-[30px] font-extrabold leading-none tracking-[-0.04em] text-ink">{Math.round(usedPercent)}%</span>
                <span className="mt-1 text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-muted">used</span>
              </div>
            </div>

            <div className="w-full min-w-0 flex-1 space-y-2.5">
              {[
                { label: 'Storage used', value: formatBytes(stats.storageUsed), color: '#14624e' },
                { label: 'Available', value: formatBytes(stats.storageAvailable), color: '#d9d8d0' },
                { label: 'In trash (included in used)', value: formatBytes(stats.trashBytes), color: '#d99a2b' },
              ].map((item) => (
                <div key={item.label} className="flex items-center justify-between gap-3 rounded-[14px] bg-[#fbfaf7] px-3.5 py-3">
                  <span className="flex min-w-0 items-center gap-2.5 text-[12.5px] font-semibold text-ink/70">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="shrink-0 text-[13px] font-extrabold text-ink">{item.value}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="card min-w-0 p-5 sm:p-6" aria-labelledby="file-types-heading">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="file-types-heading" className="text-[16px] font-extrabold tracking-tight text-ink">File types</h2>
              <p className="mt-1 text-[12.5px] text-muted">What your library is made of.</p>
            </div>
            <span className="badge badge-neutral">{formatNumber(stats.totalFiles)} files</span>
          </div>

          {chartData.length === 0 ? (
            <EmptyState
              compact
              icon={PieChartIcon}
              title="No file mix yet"
              description="Upload a few files and this chart will show what you store most."
            />
          ) : (
            <div className="mt-4 min-w-0 overflow-hidden">
              <ResponsiveContainer width="100%" height={Math.max(200, chartData.length * 42)}>
                <BarChart data={chartData} layout="vertical" margin={{ top: 2, right: 14, bottom: 2, left: 2 }}>
                  <XAxis type="number" dataKey="count" hide allowDecimals={false} />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={86}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 12, fill: '#5f6d68', fontWeight: 600 }}
                  />
                  <Tooltip cursor={{ fill: 'rgba(19,35,30,0.035)' }} content={<ChartTooltip />} />
                  <Bar dataKey="count" radius={[0, 7, 7, 0]} barSize={16} isAnimationActive={false}>
                    {chartData.map((entry) => (
                      <Cell key={entry.key} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.45fr_1fr]">
        <section className="card min-w-0 p-5 sm:p-6" aria-labelledby="recent-files-heading">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 id="recent-files-heading" className="text-[16px] font-extrabold tracking-tight text-ink">Recent files</h2>
              <p className="mt-1 text-[12.5px] text-muted">The newest additions to your library.</p>
            </div>
            <Link to="/files" className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1.5 text-[12.5px] font-bold text-brand transition-colors hover:bg-brand-soft">
              View all
              <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </div>

          {recentFiles.length === 0 ? (
            <EmptyState
              icon={FolderOpen}
              title="Your library is waiting"
              description="Upload your first file to see it here, with its size, type and quick actions."
              action={
                <Button icon={Upload} onClick={openUpload}>
                  Upload a file
                </Button>
              }
              className="py-10"
            />
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {recentFiles.map((file) => (
                <li key={file.id} className="flex items-center gap-3 py-3 first:pt-1 last:pb-0">
                  <button
                    type="button"
                    onClick={() => setPreviewFile(file)}
                    className="group flex min-w-0 flex-1 items-center gap-3 rounded-[12px] text-left focus-visible:ring-2 focus-visible:ring-brand/40"
                    aria-label={`Open details for ${file.name}`}
                  >
                    <FileTypeIcon type={file.type} size="md" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-bold text-ink transition-colors group-hover:text-brand">{file.name}</span>
                      <span className="mt-0.5 block text-[12px] text-muted">
                        {file.typeLabel} · {formatBytes(file.size)}
                      </span>
                    </span>
                  </button>
                  <span className="hidden w-24 shrink-0 text-right text-[12px] text-muted sm:block">{timeAgo(file.createdAt)}</span>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button type="button" className="icon-btn" onClick={() => setPreviewFile(file)} aria-label={`Preview ${file.name}`} title="Preview and details">
                      <Eye size={17} aria-hidden="true" />
                    </button>
                    <button type="button" className="icon-btn" onClick={() => handleDownload(file)} aria-label={`Download ${file.name}`} title="Download">
                      <Download size={17} aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card min-w-0 p-5 sm:p-6" aria-labelledby="recent-activity-heading">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 id="recent-activity-heading" className="text-[16px] font-extrabold tracking-tight text-ink">Recent activity</h2>
              <p className="mt-1 text-[12.5px] text-muted">Uploads, shares and downloads.</p>
            </div>
            <Link to="/activity" className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1.5 text-[12.5px] font-bold text-brand transition-colors hover:bg-brand-soft">
              View all
              <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </div>

          {recentActivity.length === 0 ? (
            <EmptyState
              compact
              icon={Sparkles}
              title="Nothing has happened yet"
              description="Upload, share or download a file and your activity will appear here."
            />
          ) : (
            <ul className="mt-4 space-y-4">
              {recentActivity.map((activity) => (
                <li key={activity.id} className="flex items-start gap-3">
                  <ActivityIcon type={activity.type} size="sm" className="mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-[13px] font-semibold leading-relaxed text-ink/85">{activity.message}</p>
                    <p className="mt-0.5 text-[11.5px] text-muted">{timeAgo(activity.createdAt)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <FilePreviewModal
        file={previewFile}
        open={Boolean(previewFile)}
        onClose={() => setPreviewFile(null)}
        onDownload={handleDownload}
        onShare={(file) => {
          setPreviewFile(null);
          setShareFile(file);
        }}
      />
      <ShareModal file={shareFile} open={Boolean(shareFile)} onClose={() => setShareFile(null)} />
    </motion.div>
  );
}
