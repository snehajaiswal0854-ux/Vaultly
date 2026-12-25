import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Clock3,
  FileImage,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  HardDrive,
  Link2,
  Lock,
  Menu,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { cx } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { Logo } from '../components/Logo';

const NAV_LINKS = [
  { label: 'Features', href: '#features' },
  { label: 'How it works', href: '#how' },
  { label: 'Security', href: '#security' },
  { label: 'FAQ', href: '#faq' },
];

const FEATURES = [
  {
    icon: Clock3,
    title: 'Links that follow your rules',
    description:
      'Choose when a link expires and whether it needs a password. Change your mind later, or revoke it in one click — old links stop working immediately.',
  },
  {
    icon: Lock,
    title: 'Password-protected sharing',
    description:
      'Add a password before anyone can preview or download. Change or remove it at any time from one place.',
  },
  {
    icon: ShieldCheck,
    title: 'Every upload is checked',
    description:
      'Vaultly inspects the actual content and type of each file before storing it. Renamed executables and mismatched files are rejected.',
  },
  {
    icon: HardDrive,
    title: 'Your own private vault',
    description:
      'Files are kept in private storage and streamed through an access-checked API. No public bucket URLs, ever.',
  },
  {
    icon: Link2,
    title: 'One place for every link',
    description:
      'See active, expired and revoked links together, with download counts and the power to revoke instantly.',
  },
  {
    icon: Trash2,
    title: 'Delete without the fear',
    description:
      'Deleted files wait safely in Trash for 30 days. Restore them in one click, or remove them for good.',
  },
];

const STEPS = [
  {
    number: '01',
    title: 'Create your free account',
    description:
      'Sign up with your name, email and a strong password. You get 5 GB of private storage straight away — no card needed.',
  },
  {
    number: '02',
    title: 'Upload what matters',
    description:
      'Drop in PDFs, documents, images, archives and more. Vaultly verifies each file, then shows its progress as it lands.',
  },
  {
    number: '03',
    title: 'Share with clear rules',
    description:
      'Make a link that expires, add a password if you want, and send it with confidence. Track downloads and revoke any time.',
  },
];

const SECURITY_POINTS = [
  'Passwords hashed with bcrypt, never stored in plain text',
  'Signed sessions that can be revoked on logout or password change',
  'File types verified from real content, not just the extension',
  'Short-lived share grants tied to each link and its password',
  'Private storage with range-aware streaming through the API',
  'Rate limits on sign-in, password reset and link unlock',
];

const FAQS = [
  {
    question: 'Is Vaultly free to use?',
    answer:
      'Yes. Every new account starts with 5 GB of storage and all sharing features, including expiring links and password protection. There is no credit card step.',
  },
  {
    question: 'How do share links stay secure?',
    answer:
      'Each link uses a long random token that cannot be guessed. Downloads and previews need a short-lived access grant, so the storage location is never exposed. Revoking a link, changing its password or letting it expire stops access right away.',
  },
  {
    question: 'Can I revoke a link after I send it?',
    answer:
      'Yes. Open Shared links at any time to revoke a link, change its expiry or set a new password. Anyone who opens the old link will see that it no longer works.',
  },
  {
    question: 'What happens to deleted files?',
    answer:
      'Deleted files move to Trash and stay there for 30 days. You can restore them in one click or delete them forever to free up storage. Files in Trash still count toward your storage until they are removed for good.',
  },
  {
    question: 'Which file types can I upload?',
    answer:
      'PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, JPG, PNG, GIF, WEBP, ZIP, TXT, CSV, JSON, MD, MP4, MP3 and WAV. Each file is limited to 50 MB and checked before it is stored.',
  },
  {
    question: 'Can I see who downloaded my file?',
    answer:
      'You can see a download count for every link and file, along with recent activity such as uploads, shares, downloads and revocations. Per-visitor identities are not tracked.',
  },
];

/* --------------------------------- Header --------------------------------- */

function Header() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-line/80 bg-paper/85 backdrop-blur-xl">
      <div className="mx-auto flex h-[70px] w-full max-w-[1180px] items-center justify-between gap-4 px-5 sm:px-8">
        <Logo />

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Landing navigation">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="rounded-full px-3.5 py-2 text-[13px] font-bold text-ink/65 transition-colors hover:bg-ink/5 hover:text-ink"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          {user ? (
            <Link to="/dashboard" className="btn btn-primary btn-sm">
              Open dashboard
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          ) : (
            <>
              <Link to="/login" className="btn btn-ghost btn-sm">
                Sign in
              </Link>
              <Link to="/register" className="btn btn-primary btn-sm">
                Get started free
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="icon-btn lg:hidden"
          onClick={() => setOpen((value) => !value)}
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
        >
          {open ? <X size={21} aria-hidden="true" /> : <Menu size={21} aria-hidden="true" />}
        </button>
      </div>

      <AnimatePresence>
        {open ? (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden border-t border-line bg-paper lg:hidden"
          >
            <div className="mx-auto w-full max-w-[1180px] space-y-1 px-5 py-4 sm:px-8">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setOpen(false)}
                  className="block rounded-[13px] px-3.5 py-3 text-sm font-bold text-ink/75 transition-colors hover:bg-white hover:text-ink"
                >
                  {link.label}
                </a>
              ))}
              <div className="grid gap-2 pb-1 pt-3">
                {user ? (
                  <Link to="/dashboard" onClick={() => setOpen(false)} className="btn btn-primary btn-md w-full">
                    Open dashboard
                    <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                ) : (
                  <>
                    <Link to="/register" onClick={() => setOpen(false)} className="btn btn-primary btn-md w-full">
                      Get started free
                    </Link>
                    <Link to="/login" onClick={() => setOpen(false)} className="btn btn-outline btn-md w-full">
                      Sign in
                    </Link>
                  </>
                )}
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </header>
  );
}

/* ----------------------------- Dashboard mock ----------------------------- */

function DashboardMock() {
  const sidebar = [
    { icon: FolderOpen, label: 'Files', active: true },
    { icon: Link2, label: 'Shared' },
    { icon: Trash2, label: 'Trash' },
  ];

  const rows = [
    {
      icon: FileText,
      tint: '#fbedea',
      color: '#c6544a',
      name: 'Q4-brand-report.pdf',
      meta: 'PDF · 2.4 MB',
      tag: 'Shared',
      tagClass: 'bg-[#e4f4ec] text-[#14624e]',
    },
    {
      icon: FileSpreadsheet,
      tint: '#e4f3eb',
      color: '#1e7a55',
      name: 'Budget-2026.xlsx',
      meta: 'Spreadsheet · 812 KB',
      tag: 'Private',
      tagClass: 'bg-[#eef0ee] text-[#5f6d68]',
    },
    {
      icon: FileImage,
      tint: '#eceffb',
      color: '#5b6bb5',
      name: 'Launch-hero.png',
      meta: 'Image · 1.1 MB',
      tag: 'Shared',
      tagClass: 'bg-[#e4f4ec] text-[#14624e]',
    },
  ];

  return (
    <div className="relative mx-auto w-full max-w-[540px]">
      <div
        className="absolute -inset-5 -z-10 rounded-[40px] bg-gradient-to-br from-brand/15 via-lime/30 to-transparent blur-2xl"
        aria-hidden="true"
      />

      <div className="overflow-hidden rounded-[24px] border border-line bg-white shadow-[0_44px_90px_-42px_rgba(19,35,30,0.5)]">
        <div className="flex items-center gap-1.5 border-b border-line bg-[#fbfaf7] px-4 py-3">
          <span className="h-2.5 w-2.5 rounded-full bg-[#e7b4ad]" aria-hidden="true" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#efd9a8]" aria-hidden="true" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#b9dcc8]" aria-hidden="true" />
          <span className="ml-2.5 hidden truncate rounded-md bg-white px-2.5 py-1 text-[10px] font-bold text-muted sm:block">
            app.vaultly.io / dashboard
          </span>
          <span className="ml-auto inline-flex items-center gap-1 text-[9.5px] font-extrabold uppercase tracking-[0.12em] text-brand">
            <Lock size={10} aria-hidden="true" />
            Encrypted
          </span>
        </div>

        <div className="grid grid-cols-[62px_minmax(0,1fr)] sm:grid-cols-[140px_minmax(0,1fr)]">
          <div className="grain flex flex-col gap-1.5 bg-ink p-2.5 sm:p-3.5">
            <span
              className="mb-3 inline-flex h-7 w-7 items-center justify-center rounded-[9px] bg-lime text-[11px] font-extrabold text-ink"
              aria-hidden="true"
            >
              v
            </span>
            {sidebar.map((item) => (
              <span
                key={item.label}
                className={cx(
                  'flex items-center gap-2 rounded-[9px] px-2 py-2 text-[10px] font-bold sm:text-[11px]',
                  item.active ? 'bg-white/10 text-white' : 'text-white/45'
                )}
              >
                <item.icon size={13} className={item.active ? 'shrink-0 text-lime' : 'shrink-0'} aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </span>
            ))}
            <div className="mt-auto hidden rounded-[10px] border border-white/10 bg-white/5 p-2.5 sm:block">
              <div className="flex items-center justify-between text-[9px] font-bold text-white/60">
                <span>Storage</span>
                <span className="text-lime">48%</span>
              </div>
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                <div className="h-full w-[48%] rounded-full bg-lime" />
              </div>
            </div>
          </div>

          <div className="min-w-0 bg-[#fbfaf7] p-3.5 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[9px] font-extrabold uppercase tracking-[0.14em] text-brand">Overview</p>
                <p className="mt-0.5 truncate text-[13px] font-extrabold tracking-[-0.02em] text-ink sm:text-[15px]">
                  Good morning, Maya.
                </p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-brand px-2.5 py-1.5 text-[9.5px] font-bold text-white sm:px-3">
                <Upload size={11} aria-hidden="true" />
                Upload
              </span>
            </div>

            <div className="mt-3.5 grid grid-cols-3 gap-2">
              <div className="rounded-[12px] border border-line bg-white p-2.5 sm:p-3">
                <p className="text-[8.5px] font-bold text-muted sm:text-[9.5px]">Total files</p>
                <p className="mt-1 text-[15px] font-extrabold tracking-[-0.03em] text-ink sm:text-[18px]">24</p>
              </div>
              <div className="rounded-[12px] bg-ink p-2.5 text-white sm:p-3">
                <p className="text-[8.5px] font-bold text-white/55 sm:text-[9.5px]">Storage used</p>
                <p className="mt-1 text-[15px] font-extrabold tracking-[-0.03em] sm:text-[18px]">2.4 GB</p>
              </div>
              <div className="rounded-[12px] border border-line bg-white p-2.5 sm:p-3">
                <p className="text-[8.5px] font-bold text-muted sm:text-[9.5px]">Active links</p>
                <p className="mt-1 text-[15px] font-extrabold tracking-[-0.03em] text-ink sm:text-[18px]">6</p>
              </div>
            </div>

            <div className="mt-3 rounded-[14px] border border-line bg-white p-2.5 sm:p-3.5">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-extrabold text-ink sm:text-[11px]">Recent files</p>
                <span className="text-[9px] font-bold text-brand">View all</span>
              </div>
              <ul className="mt-1.5 divide-y divide-line">
                {rows.map((row) => (
                  <li key={row.name} className="flex items-center gap-2.5 py-2">
                    <span
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px]"
                      style={{ backgroundColor: row.tint, color: row.color }}
                      aria-hidden="true"
                    >
                      <row.icon size={14} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[10px] font-bold text-ink sm:text-[11px]">{row.name}</span>
                      <span className="mt-0.5 block text-[8.5px] font-semibold text-muted sm:text-[9.5px]">
                        {row.meta}
                      </span>
                    </span>
                    <span
                      className={cx('hidden rounded-full px-2 py-0.5 text-[8.5px] font-bold sm:inline-flex', row.tagClass)}
                    >
                      {row.tag}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>

      <motion.div
        animate={{ y: [0, -8, 0] }}
        transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute -right-4 -top-7 hidden w-[190px] rounded-[16px] border border-line bg-white p-3.5 shadow-lift sm:block xl:-right-9"
      >
        <div className="flex items-center gap-2.5">
          <span
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-lime text-ink"
            aria-hidden="true"
          >
            <Link2 size={15} />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold text-ink">Share link ready</p>
            <p className="truncate text-[9.5px] font-semibold text-muted">Protected · 7 days</p>
          </div>
        </div>
        <div className="mt-2.5 flex items-center gap-1.5 rounded-[9px] border border-line bg-[#fbfaf7] px-2.5 py-1.5 text-[9.5px] font-bold text-muted">
          <Lock size={11} className="shrink-0 text-brand" aria-hidden="true" />
          <span className="truncate">vaultly · share · 9f3a…</span>
        </div>
      </motion.div>

      <motion.div
        animate={{ y: [0, 8, 0] }}
        transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut', delay: 0.6 }}
        className="absolute -bottom-7 -left-5 hidden w-[196px] rounded-[16px] border border-line bg-white p-3.5 shadow-lift sm:block xl:-left-10"
      >
        <div className="flex items-center gap-2.5">
          <span
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand"
            aria-hidden="true"
          >
            <Check size={15} strokeWidth={2.6} />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold text-ink">Upload complete</p>
            <p className="truncate text-[9.5px] font-semibold text-muted">Q4-report.pdf · 2.4 MB</p>
          </div>
        </div>
        <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-paper-2" aria-hidden="true">
          <div className="h-full w-full rounded-full bg-brand" />
        </div>
      </motion.div>
    </div>
  );
}

/* ---------------------------------- Hero ---------------------------------- */

function Hero() {
  const { user } = useAuth();

  return (
    <section className="relative overflow-hidden px-5 pb-20 pt-12 sm:px-8 sm:pb-28 sm:pt-16 lg:pt-20">
      <div
        className="pointer-events-none absolute -right-40 top-0 h-[520px] w-[520px] rounded-full bg-lime/35 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -left-52 top-40 h-[460px] w-[460px] rounded-full bg-brand/10 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative mx-auto grid w-full max-w-[1180px] items-center gap-14 lg:grid-cols-[1.02fr_minmax(0,1fr)] lg:gap-10">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        >
          <span className="inline-flex items-center gap-2 rounded-full border border-line-dark bg-white/80 px-3.5 py-1.5 text-[11.5px] font-bold text-ink/70 shadow-soft">
            <span className="relative flex h-2 w-2" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand/50" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-brand" />
            </span>
            Secure file sharing, without the clutter
          </span>

          <h1 className="mt-5 text-balance text-[40px] font-extrabold leading-[1.03] tracking-[-0.045em] text-ink sm:text-[54px] xl:text-[62px]">
            Your files, shared with{' '}
            <span className="relative inline-block font-display text-[1.1em] font-normal italic tracking-[-0.02em] text-brand">
              absolute calm.
              <svg
                className="absolute -bottom-1 left-0 h-2.5 w-full text-lime-strong sm:h-3"
                viewBox="0 0 240 12"
                preserveAspectRatio="none"
                fill="none"
                aria-hidden="true"
              >
                <path d="M2 9c48-6 128-9 236-4" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
              </svg>
            </span>
          </h1>

          <p className="mt-5 max-w-lg text-[15px] leading-relaxed text-muted sm:text-[16.5px]">
            Vaultly keeps your files in a private vault and gives every share link its own rules. Expiring links,
            password protection and a clear view of every download — all in one calm place.
          </p>

          <div className="mt-7 flex flex-col gap-2.5 sm:flex-row">
            <Link to={user ? '/dashboard' : '/register'} className="btn btn-primary btn-lg">
              {user ? 'Open your dashboard' : 'Start sharing for free'}
              <ArrowRight size={17} aria-hidden="true" />
            </Link>
            <a href="#how" className="btn btn-outline btn-lg">
              See how it works
            </a>
          </div>

          <ul className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12.5px] font-semibold text-muted">
            {['5 GB free storage', 'No credit card needed', 'Private by default'].map((item) => (
              <li key={item} className="inline-flex items-center gap-1.5">
                <span
                  className="inline-flex h-[18px] w-[18px] items-center justify-center rounded-full bg-brand-soft text-brand"
                  aria-hidden="true"
                >
                  <Check size={11} strokeWidth={3} />
                </span>
                {item}
              </li>
            ))}
          </ul>

          <p className="mt-7 text-[11px] font-extrabold uppercase tracking-[0.16em] text-muted/80">
            PDF · DOCX · XLSX · PPTX · PNG · ZIP · MP4 · MP3 · and more
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 22 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
          className="px-2 sm:px-6 lg:px-0"
        >
          <DashboardMock />
        </motion.div>
      </div>
    </section>
  );
}

/* -------------------------------- Features -------------------------------- */

function Features() {
  const [featured, ...rest] = FEATURES;
  const FeaturedIcon = featured.icon;

  return (
    <section id="features" className="scroll-mt-24 px-5 py-16 sm:px-8 sm:py-24">
      <div className="mx-auto w-full max-w-[1180px]">
        <div className="max-w-2xl">
          <p className="eyebrow">Everything you need</p>
          <h2 className="mt-3 text-balance text-[30px] font-extrabold leading-[1.08] tracking-[-0.04em] text-ink sm:text-[40px]">
            Sharing that feels light.{' '}
            <span className="font-display text-[1.08em] font-normal italic text-brand">
              Protection that feels solid.
            </span>
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-muted">
            Every feature exists for one reason: to make it easy to hand someone a file without giving up control of
            it.
          </p>
        </div>

        <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <article className="card relative flex flex-col justify-between gap-7 overflow-hidden p-6 sm:p-8 md:col-span-2 md:flex-row md:items-center">
            <div className="max-w-md">
              <span
                className="inline-flex h-11 w-11 items-center justify-center rounded-[14px] bg-brand-soft text-brand"
                aria-hidden="true"
              >
                <FeaturedIcon size={21} strokeWidth={2} />
              </span>
              <h3 className="mt-4 text-[21px] font-extrabold tracking-[-0.03em] text-ink">{featured.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{featured.description}</p>
            </div>

            <div className="w-full max-w-[250px] shrink-0 space-y-2.5" aria-hidden="true">
              <div className="flex items-center justify-between rounded-[13px] border border-line bg-[#fbfaf7] px-3.5 py-3 text-[12px] font-bold">
                <span className="flex items-center gap-2 text-ink/70">
                  <Clock3 size={14} className="text-brand" />
                  Expires
                </span>
                <span className="font-extrabold text-ink">In 7 days</span>
              </div>
              <div className="flex items-center justify-between rounded-[13px] border border-line bg-[#fbfaf7] px-3.5 py-3 text-[12px] font-bold">
                <span className="flex items-center gap-2 text-ink/70">
                  <Lock size={14} className="text-brand" />
                  Password
                </span>
                <span className="badge badge-green">Required</span>
              </div>
              <div className="flex items-center justify-between rounded-[13px] border border-line bg-[#fbfaf7] px-3.5 py-3 text-[12px] font-bold">
                <span className="flex items-center gap-2 text-ink/70">
                  <ShieldCheck size={14} className="text-brand" />
                  Status
                </span>
                <span className="badge badge-green">Active</span>
              </div>
              <div className="flex items-center justify-between rounded-[13px] border border-dashed border-line bg-white px-3.5 py-3 text-[12px] font-bold opacity-70">
                <span className="flex items-center gap-2 text-ink/60">
                  <Link2 size={14} />
                  After revoke
                </span>
                <span className="badge badge-red">Off</span>
              </div>
            </div>
          </article>

          {rest.map((feature) => (
            <article key={feature.title} className="card flex flex-col p-6 transition-transform duration-200 hover:-translate-y-0.5 sm:p-7">
              <span
                className="inline-flex h-11 w-11 items-center justify-center rounded-[14px] bg-paper text-brand"
                aria-hidden="true"
              >
                <feature.icon size={21} strokeWidth={2} />
              </span>
              <h3 className="mt-4 text-[17px] font-extrabold tracking-[-0.025em] text-ink">{feature.title}</h3>
              <p className="mt-2 text-[13.5px] leading-relaxed text-muted">{feature.description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------- Steps --------------------------------- */

function Steps() {
  return (
    <section id="how" className="scroll-mt-24 border-y border-line bg-white/60 px-5 py-16 sm:px-8 sm:py-24">
      <div className="mx-auto w-full max-w-[1180px]">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="max-w-xl">
            <p className="eyebrow">How it works</p>
            <h2 className="mt-3 text-balance text-[30px] font-extrabold leading-[1.08] tracking-[-0.04em] text-ink sm:text-[40px]">
              From upload to shared link in{' '}
              <span className="font-display text-[1.08em] font-normal italic text-brand">three small steps.</span>
            </h2>
          </div>
          <p className="max-w-sm text-sm leading-relaxed text-muted">
            No setup, no plugins, no learning curve. If you can drag a file, you already know how to use Vaultly.
          </p>
        </div>

        <ol className="mt-10 grid gap-4 md:grid-cols-3">
          {STEPS.map((step) => (
            <li key={step.number} className="card relative overflow-hidden p-6 sm:p-7">
              <div className="flex items-center justify-between">
                <span className="font-display text-[44px] italic leading-none text-brand/25" aria-hidden="true">
                  {step.number}
                </span>
                <span
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line bg-paper text-brand"
                  aria-hidden="true"
                >
                  <Check size={16} strokeWidth={2.4} />
                </span>
              </div>
              <h3 className="mt-5 text-[18px] font-extrabold tracking-[-0.025em] text-ink">{step.title}</h3>
              <p className="mt-2 text-[13.5px] leading-relaxed text-muted">{step.description}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* -------------------------------- Security -------------------------------- */

function Security() {
  return (
    <section id="security" className="scroll-mt-24 px-5 py-16 sm:px-8 sm:py-24">
      <div className="relative mx-auto w-full max-w-[1180px] overflow-hidden rounded-[32px] bg-ink px-6 py-10 text-white sm:px-12 sm:py-14 lg:px-16">
        <div className="dot-grid-light pointer-events-none absolute inset-0 opacity-60" aria-hidden="true" />
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-brand/50 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-28 -left-20 h-72 w-72 rounded-full bg-lime/15 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative grid items-center gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.16em] text-lime">
              <ShieldCheck size={13} aria-hidden="true" />
              Security by design
            </span>
            <h2 className="mt-5 text-balance text-[30px] font-extrabold leading-[1.08] tracking-[-0.04em] sm:text-[40px]">
              Built to protect your files,{' '}
              <span className="font-display text-[1.08em] font-normal italic text-lime">not just store them.</span>
            </h2>
            <p className="mt-4 max-w-lg text-[14.5px] leading-relaxed text-white/55">
              Security is not an add-on here. Every request, upload and shared link passes through the same checked
              path before it reaches your files.
            </p>

            <ul className="mt-7 grid gap-3 sm:grid-cols-2">
              {SECURITY_POINTS.map((point) => (
                <li key={point} className="flex items-start gap-2.5 text-[13px] font-semibold leading-relaxed text-white/80">
                  <span
                    className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-lime text-ink"
                    aria-hidden="true"
                  >
                    <Check size={12} strokeWidth={3} />
                  </span>
                  {point}
                </li>
              ))}
            </ul>
          </div>

          <div className="relative">
            <div className="rounded-[24px] border border-white/10 bg-white/[0.06] p-5 backdrop-blur-sm sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[12.5px] font-bold text-white/70">Link permissions</p>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-lime/15 px-2.5 py-1 text-[11px] font-bold leading-none text-lime">
                  <Lock size={11} aria-hidden="true" />
                  Protected
                </span>
              </div>

              <div className="mt-4 space-y-2.5">
                {[
                  ['Password required', 'On'],
                  ['Expires in', '7 days'],
                  ['Downloads', '12'],
                  ['Shared by', 'Maya R.'],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="flex items-center justify-between rounded-[13px] border border-white/10 bg-ink/50 px-3.5 py-3 text-[12.5px]"
                  >
                    <span className="font-semibold text-white/50">{label}</span>
                    <span className="font-extrabold text-white">{value}</span>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex items-center gap-2 rounded-[14px] border border-dashed border-white/15 px-3.5 py-3 text-[12px] font-semibold text-white/50">
                <Link2 size={14} className="shrink-0 text-lime" aria-hidden="true" />
                <span className="truncate">vaultly · share · 9f3a…c21</span>
              </div>
            </div>

            <div className="absolute -bottom-5 -right-2 hidden rounded-[14px] border border-white/10 bg-ink/90 px-3.5 py-2.5 text-[11px] font-bold text-white/70 shadow-2xl backdrop-blur-sm sm:flex sm:items-center sm:gap-2">
              <ShieldCheck size={14} className="text-lime" aria-hidden="true" />
              Storage URL never exposed
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ----------------------------------- FAQ ---------------------------------- */

function FaqItem({ question, answer, open, onToggle }) {
  return (
    <div className="border-b border-line last:border-b-0">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-4 py-5 text-left"
      >
        <span className="text-[15px] font-bold text-ink sm:text-base">{question}</span>
        <span
          className={cx(
            'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-all duration-200',
            open ? 'rotate-180 border-brand bg-brand text-white' : 'border-line-dark bg-white text-muted'
          )}
          aria-hidden="true"
        >
          <ChevronDown size={16} />
        </span>
      </button>
      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <p className="max-w-2xl pb-5 pr-6 text-sm leading-relaxed text-muted sm:pr-10">{answer}</p>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function Faq() {
  const [openIndex, setOpenIndex] = useState(0);

  return (
    <section id="faq" className="scroll-mt-24 px-5 py-16 sm:px-8 sm:py-24">
      <div className="mx-auto grid w-full max-w-[1180px] gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
        <div>
          <p className="eyebrow">Good questions</p>
          <h2 className="mt-3 text-balance text-[30px] font-extrabold leading-[1.08] tracking-[-0.04em] text-ink sm:text-[40px]">
            Everything you might{' '}
            <span className="font-display text-[1.08em] font-normal italic text-brand">wonder about.</span>
          </h2>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted">
            Still unsure about something? Create an account and try it. The free plan is a real workspace, not a demo.
          </p>
          <Link
            to="/register"
            className="mt-5 inline-flex items-center gap-1.5 rounded-full px-1 py-1 text-[13px] font-bold text-brand underline-offset-4 hover:underline"
          >
            Create your free account
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>

        <div className="card px-5 sm:px-7">
          {FAQS.map((faq, index) => (
            <FaqItem
              key={faq.question}
              question={faq.question}
              answer={faq.answer}
              open={openIndex === index}
              onToggle={() => setOpenIndex(openIndex === index ? -1 : index)}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

/* -------------------------------- CTA band -------------------------------- */

function CtaBand() {
  const { user } = useAuth();

  return (
    <section className="px-5 pb-16 sm:px-8 sm:pb-24">
      <div className="relative mx-auto w-full max-w-[1180px] overflow-hidden rounded-[32px] bg-lime px-6 py-12 text-ink sm:px-12 sm:py-16">
        <div className="dot-grid pointer-events-none absolute inset-0 opacity-40" aria-hidden="true" />
        <div className="relative flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.18em] text-brand-dark">
              <Sparkles size={14} aria-hidden="true" />
              Ready when you are
            </p>
            <h2 className="mt-3 text-balance text-[32px] font-extrabold leading-[1.05] tracking-[-0.045em] sm:text-[44px]">
              Share files the{' '}
              <span className="font-display text-[1.1em] font-normal italic">calm way.</span>
            </h2>
            <p className="mt-3 max-w-lg text-[14.5px] leading-relaxed text-ink/70">
              Create your free workspace in under a minute. 5 GB of storage, protected links and a clear view of
              everything you share.
            </p>
          </div>

          <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row lg:flex-col xl:flex-row">
            <Link
              to={user ? '/dashboard' : '/register'}
              className="btn btn-dark btn-lg whitespace-nowrap"
            >
              {user ? 'Open your dashboard' : 'Create free account'}
              <ArrowRight size={17} aria-hidden="true" />
            </Link>
            <a
              href="#features"
              className="btn btn-lg whitespace-nowrap border border-ink/15 bg-white/40 text-ink hover:bg-white/60"
            >
              Explore features
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

/* --------------------------------- Footer --------------------------------- */

function Footer() {
  return (
    <footer className="border-t border-line px-5 py-10 sm:px-8 sm:py-12">
      <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-9 md:flex-row md:items-start md:justify-between">
        <div className="max-w-xs">
          <Logo />
          <p className="mt-3.5 text-[13px] leading-relaxed text-muted">
            A calmer way to store, share and protect your files. Built with care, private by default.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-9 sm:grid-cols-3">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-ink/50">Product</p>
            <ul className="mt-3.5 space-y-2.5 text-[13px] font-semibold text-muted">
              {NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <a href={link.href} className="transition-colors hover:text-brand">
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-ink/50">Account</p>
            <ul className="mt-3.5 space-y-2.5 text-[13px] font-semibold text-muted">
              <li>
                <Link to="/login" className="transition-colors hover:text-brand">
                  Sign in
                </Link>
              </li>
              <li>
                <Link to="/register" className="transition-colors hover:text-brand">
                  Create an account
                </Link>
              </li>
              <li>
                <Link to="/forgot-password" className="transition-colors hover:text-brand">
                  Forgot password
                </Link>
              </li>
            </ul>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-ink/50">File types</p>
            <p className="mt-3.5 text-[13px] leading-relaxed text-muted">
              PDF, DOCX, XLSX, PPTX, images, ZIP, text, video and audio files — up to 50 MB each.
            </p>
          </div>
        </div>
      </div>

      <div className="mx-auto mt-9 flex w-full max-w-[1180px] flex-col items-center justify-between gap-2 border-t border-line pt-5 text-[12px] text-muted sm:flex-row">
        <p>© {new Date().getFullYear()} Vaultly. All rights reserved.</p>
        <p className="inline-flex items-center gap-1.5">
          <Lock size={12} aria-hidden="true" />
          Private by design.
        </p>
      </div>
    </footer>
  );
}

/* --------------------------------- Landing -------------------------------- */

export default function LandingPage() {
  return (
    <div className="min-h-screen overflow-x-clip bg-paper text-ink">
      <Header />
      <main>
        <Hero />
        <Features />
        <Steps />
        <Security />
        <Faq />
        <CtaBand />
      </main>
      <Footer />
    </div>
  );
}
