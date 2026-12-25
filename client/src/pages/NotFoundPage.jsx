import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Compass, FolderOpen } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Logo } from '../components/Logo';

export default function NotFoundPage() {
  const { user } = useAuth();

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-paper">
      <div className="dot-grid pointer-events-none absolute inset-0 opacity-50" aria-hidden="true" />
      <div
        className="pointer-events-none absolute -right-32 -top-32 h-[420px] w-[420px] rounded-full bg-lime/35 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-40 -left-24 h-[380px] w-[380px] rounded-full bg-brand/10 blur-3xl"
        aria-hidden="true"
      />

      <header className="relative z-10 flex items-center justify-between gap-3 px-5 py-5 sm:px-8">
        <Logo />
        <div className="flex items-center gap-2">
          {user ? (
            <Link to="/dashboard" className="btn btn-primary btn-sm">
              Open dashboard
            </Link>
          ) : (
            <>
              <Link to="/login" className="btn btn-ghost btn-sm hidden sm:inline-flex">
                Sign in
              </Link>
              <Link to="/register" className="btn btn-primary btn-sm">
                Get started
              </Link>
            </>
          )}
        </div>
      </header>

      <main className="relative z-10 flex flex-1 items-center justify-center px-5 py-10 sm:px-8">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-xl text-center"
        >
          <div className="relative mx-auto w-fit">
            <span
              className="pointer-events-none absolute left-1/2 top-1/2 -z-10 -translate-x-1/2 -translate-y-1/2 select-none font-display text-[150px] italic leading-none text-brand/10 sm:text-[210px]"
              aria-hidden="true"
            >
              404
            </span>
            <span
              className="relative inline-flex h-16 w-16 items-center justify-center rounded-[22px] border border-line bg-white text-brand shadow-soft"
              aria-hidden="true"
            >
              <Compass size={30} strokeWidth={1.8} />
            </span>
          </div>

          <p className="eyebrow mt-7">Error 404</p>
          <h1 className="mt-2 text-balance text-[32px] font-extrabold leading-[1.08] tracking-[-0.045em] text-ink sm:text-[42px]">
            This page slipped out of{' '}
            <span className="font-display text-[1.08em] font-normal italic text-brand">the folder.</span>
          </h1>
          <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-muted sm:text-[15px]">
            The address may be misspelled, or the page moved. Your files are safe — here are the best places to go
            next.
          </p>

          <div className="mt-7 flex flex-col-reverse justify-center gap-2.5 sm:flex-row">
            <Link to="/" className="btn btn-outline btn-lg">
              Back to home
            </Link>
            <Link to={user ? '/dashboard' : '/register'} className="btn btn-primary btn-lg">
              {user ? 'Go to dashboard' : 'Create free account'}
              <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>

          <div className="mx-auto mt-10 flex max-w-md flex-col items-center justify-center gap-2 rounded-[18px] border border-line bg-white/70 px-4 py-3.5 text-[12.5px] font-semibold text-muted sm:flex-row sm:gap-5">
            <Link
              to={user ? '/files' : '/login'}
              className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 transition-colors hover:text-brand"
            >
              <FolderOpen size={14} aria-hidden="true" />
              {user ? 'My files' : 'Sign in'}
            </Link>
            <span className="hidden h-1 w-1 rounded-full bg-line-dark sm:block" aria-hidden="true" />
            <a
              href="/#features"
              className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 transition-colors hover:text-brand"
            >
              <Compass size={14} aria-hidden="true" />
              Explore features
            </a>
            <span className="hidden h-1 w-1 rounded-full bg-line-dark sm:block" aria-hidden="true" />
            {user ? (
              <Link
                to="/shared"
                className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 transition-colors hover:text-brand"
              >
                Shared links
              </Link>
            ) : (
              <a
                href="/#security"
                className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 transition-colors hover:text-brand"
              >
                Security
              </a>
            )}
          </div>
        </motion.div>
      </main>

      <footer className="relative z-10 px-5 pb-7 text-center text-[12px] text-muted">
        © {new Date().getFullYear()} Vaultly. Private by design.
      </footer>
    </div>
  );
}
