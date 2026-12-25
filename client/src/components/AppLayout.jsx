import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  Clock3,
  FolderOpen,
  HardDrive,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  Settings,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useUpload } from '../context/UploadContext';
import { cx, formatBytes, getInitials, percent } from '../lib/format';
import { Logo } from './Logo';
import { UploadModal } from './UploadModal';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { to: '/files', label: 'My files', icon: FolderOpen },
  { to: '/shared', label: 'Shared links', icon: Link2 },
  { to: '/trash', label: 'Trash', icon: Trash2 },
  { to: '/activity', label: 'Activity', icon: Clock3 },
];

function SidebarContent({ onNavigate }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const usedPercent = percent(user.storageUsed, user.storageLimit);

  async function handleLogout() {
    await logout();
    toast.success('You have been signed out.');
    navigate('/login', { replace: true });
  }

  return (
    <div className="grain flex h-full w-full flex-col overflow-y-auto bg-ink px-5 pb-5 pt-6 text-white">
      <div className="px-1.5">
        <Logo light to="/dashboard" onClick={onNavigate} />
      </div>

      <p className="mb-2 mt-8 px-3.5 text-[10.5px] font-extrabold uppercase tracking-[0.18em] text-white/35">Workspace</p>
      <nav className="space-y-1" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            className={({ isActive }) =>
              cx(
                'group relative flex items-center gap-3 rounded-[14px] px-3.5 py-2.5 text-[13.5px] font-semibold transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-lime/60',
                isActive ? 'bg-white/10 text-white' : 'text-white/60 hover:bg-white/5 hover:text-white'
              )
            }
          >
            {({ isActive }) => (
              <>
                {isActive ? (
                  <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-lime" aria-hidden="true" />
                ) : null}
                <item.icon size={18} strokeWidth={isActive ? 2.2 : 1.9} className={isActive ? 'text-lime' : 'text-white/50 group-hover:text-white/80'} aria-hidden="true" />
                {item.label}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="mt-auto pt-7">
        <NavLink
          to="/settings"
          onClick={onNavigate}
          className={({ isActive }) =>
            cx(
              'group relative mb-4 flex items-center gap-3 rounded-[14px] px-3.5 py-2.5 text-[13.5px] font-semibold transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-lime/60',
              isActive ? 'bg-white/10 text-white' : 'text-white/60 hover:bg-white/5 hover:text-white'
            )
          }
        >
          {({ isActive }) => (
            <>
              {isActive ? (
                <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-lime" aria-hidden="true" />
              ) : null}
              <Settings size={18} strokeWidth={isActive ? 2.2 : 1.9} className={isActive ? 'text-lime' : 'text-white/50 group-hover:text-white/80'} aria-hidden="true" />
              Settings
            </>
          )}
        </NavLink>

        <div className="rounded-[18px] border border-white/10 bg-white/5 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-[12px] font-bold text-white/80">
              <HardDrive size={14} aria-hidden="true" />
              Storage
            </span>
            <span className="text-[11px] font-bold text-lime">{Math.round(usedPercent)}%</span>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
            <div className="h-full rounded-full bg-lime transition-[width] duration-500" style={{ width: `${Math.max(usedPercent > 0 ? 3 : 0, usedPercent)}%` }} />
          </div>
          <p className="mt-2.5 text-[11.5px] leading-relaxed text-white/45">
            {formatBytes(user.storageUsed)} of {formatBytes(user.storageLimit)} used
          </p>
        </div>

        <div className="mt-3 flex items-center gap-3 px-1 py-1">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-lime text-[12px] font-extrabold text-ink" aria-hidden="true">
            {getInitials(user.name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-bold text-white">{user.name}</p>
            <p className="truncate text-[11.5px] text-white/45">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/50 transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-lime/60"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut size={17} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const { openUpload } = useUpload();

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', onKey);
    };
  }, [mobileOpen]);

  return (
    <div className="min-h-screen bg-paper">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[264px] lg:block">
        <SidebarContent />
      </aside>

      <AnimatePresence>
        {mobileOpen ? (
          <motion.div
            className="fixed inset-0 z-[70] lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
          >
            <div className="absolute inset-0 bg-ink/60 backdrop-blur-[2px]" onClick={() => setMobileOpen(false)} aria-hidden="true" />
            <motion.aside
              className="absolute inset-y-0 left-0 w-[280px] max-w-[86vw] shadow-2xl"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
              aria-label="Navigation menu"
            >
              <SidebarContent onNavigate={() => setMobileOpen(false)} />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="absolute right-3 top-4 inline-flex h-9 w-9 items-center justify-center rounded-full text-white/60 transition-colors hover:bg-white/10 hover:text-white"
                aria-label="Close navigation"
              >
                <X size={19} aria-hidden="true" />
              </button>
            </motion.aside>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="min-h-screen lg:pl-[264px]">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-line bg-paper/90 px-4 backdrop-blur-md lg:hidden">
          <div className="flex items-center gap-2">
            <button type="button" className="icon-btn -ml-1.5" onClick={() => setMobileOpen(true)} aria-label="Open navigation menu">
              <Menu size={21} aria-hidden="true" />
            </button>
            <Logo to="/dashboard" />
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={openUpload}>
            <Upload size={15} strokeWidth={2.2} aria-hidden="true" />
            Upload
          </button>
        </header>

        <main className="mx-auto w-full max-w-[1440px] px-4 pb-14 pt-6 sm:px-6 lg:px-8 lg:pb-16 lg:pt-9 xl:px-10">
          <Outlet />
        </main>
      </div>

      <UploadModal />
    </div>
  );
}
