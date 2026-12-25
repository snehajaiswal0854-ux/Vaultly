import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  KeyRound,
  Link2,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { api, getErrorMessage } from '../lib/api';
import { cx, firstName } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { Logo } from '../components/Logo';
import { Button, Field, InlineAlert, Input, PasswordInput } from '../components/ui';

const HIGHLIGHTS = [
  'Links that expire or ask for a password.',
  'Files whose content and type are checked before storage.',
  'A clear record of every upload, share and download.',
];

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TEXT_PREVIEW_BYTES = 200_000;

function toInternalPath(url) {
  try {
    const parsed = new URL(url, window.location.origin);
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return '/login';
  }
}

function AuthShell({ children }) {
  return (
    <div className="min-h-screen bg-paper lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
      <div className="flex min-h-screen flex-col px-5 py-6 sm:px-10 lg:px-14 xl:px-20">
        <div className="flex items-center justify-between gap-3">
          <Logo />
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-[12.5px] font-bold text-muted transition-colors hover:bg-ink/5 hover:text-ink"
          >
            <ArrowLeft size={15} aria-hidden="true" />
            Back to home
          </Link>
        </div>

        <main className="flex flex-1 items-center justify-center py-10">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-[420px]"
          >
            {children}
          </motion.div>
        </main>

        <p className="text-center text-[12px] text-muted lg:text-left">
          © {new Date().getFullYear()} Vaultly. Private by design.
        </p>
      </div>

      <aside className="relative hidden overflow-hidden bg-ink p-10 text-white lg:flex lg:flex-col xl:p-14">
        <div className="dot-grid-light absolute inset-0 opacity-60" aria-hidden="true" />
        <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-brand/50 blur-3xl" aria-hidden="true" />
        <div className="absolute -bottom-28 -left-16 h-72 w-72 rounded-full bg-lime/15 blur-3xl" aria-hidden="true" />

        <div className="relative flex flex-1 flex-col justify-center">
          <span className="inline-flex w-fit items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.16em] text-lime">
            <Sparkles size={13} aria-hidden="true" />
            Private by default
          </span>

          <h2 className="mt-6 text-balance text-[36px] font-extrabold leading-[1.08] tracking-[-0.045em] xl:text-[44px]">
            Files that stay yours,{' '}
            <span className="font-display text-[1.08em] font-normal italic text-lime">even when you share them.</span>
          </h2>
          <p className="mt-4 max-w-md text-[14px] leading-relaxed text-white/55">
            Vaultly gives every file a private home and every share link its own rules. No clutter, no surprises.
          </p>

          <ul className="mt-8 space-y-3">
            {HIGHLIGHTS.map((item) => (
              <li key={item} className="flex items-start gap-3 text-[13.5px] font-semibold text-white/80">
                <span
                  className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-lime text-ink"
                  aria-hidden="true"
                >
                  <Check size={12} strokeWidth={3} />
                </span>
                {item}
              </li>
            ))}
          </ul>

          <div className="mt-9 rounded-[20px] border border-white/10 bg-white/[0.06] p-4 backdrop-blur-sm">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-lime text-ink"
                  aria-hidden="true"
                >
                  <Link2 size={19} />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-bold">quarterly-report.pdf</p>
                  <p className="truncate text-[11.5px] text-white/50">Protected link · expires in 7 days</p>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold leading-none text-lime">
                <Lock size={11} aria-hidden="true" />
                Locked
              </span>
            </div>
            <div className="mt-4 flex items-center gap-2 rounded-[12px] border border-white/10 bg-ink/60 px-3 py-2.5 text-[11.5px] font-semibold text-white/55">
              <ShieldCheck size={14} className="shrink-0 text-lime" aria-hidden="true" />
              <span className="truncate">vaultly · share · ••••••••••••••••</span>
            </div>
          </div>
        </div>

        <p className="relative mt-10 text-[12px] text-white/40">
          Built for people who share files for a living.
        </p>
      </aside>
    </div>
  );
}

function Heading({ eyebrow, title, description }) {
  return (
    <div>
      <p className="eyebrow">{eyebrow}</p>
      <h1 className="mt-2 text-[30px] font-extrabold leading-tight tracking-[-0.04em] text-ink">{title}</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">{description}</p>
    </div>
  );
}

function InputIcon({ icon: Icon }) {
  return (
    <Icon size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
  );
}

function Rule({ ok, label }) {
  return (
    <li
      className={cx(
        'flex items-center gap-2 rounded-[12px] px-3 py-2 text-[12px] font-semibold transition-colors',
        ok ? 'bg-[#f1f9f5] text-brand-dark' : 'bg-[#fbfaf7] text-muted'
      )}
    >
      <span
        className={cx(
          'inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full',
          ok ? 'bg-brand text-white' : 'border border-line-dark bg-white text-transparent'
        )}
        aria-hidden="true"
      >
        <Check size={11} strokeWidth={3} />
      </span>
      {label}
    </li>
  );
}

/* ---------------------------------- Login --------------------------------- */

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const justReset = Boolean(location.state?.reset);
  const from = location.state?.from?.pathname;

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Enter your email address.');
      return;
    }
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setError('Enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      await login(trimmedEmail, password);
      toast.success('Welcome back.');
      navigate(from && from !== '/login' ? from : '/dashboard', { replace: true });
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Sign in failed. Check your details and try again.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell>
      <Heading
        eyebrow="Welcome back"
        title="Sign in to Vaultly"
        description="Pick up where you left off. Your files are waiting."
      />

      <form onSubmit={handleSubmit} className="mt-7 space-y-4" noValidate>
        {justReset ? (
          <InlineAlert tone="success">Your password has been reset. Sign in with your new password.</InlineAlert>
        ) : null}
        {error ? <InlineAlert tone="error">{error}</InlineAlert> : null}

        <Field label="Email address" htmlFor="login-email">
          <div className="relative">
            <InputIcon icon={Mail} />
            <Input
              id="login-email"
              type="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                if (error) setError('');
              }}
              placeholder="you@example.com"
              autoComplete="email"
              autoFocus
              maxLength={254}
              className="pl-10"
            />
          </div>
        </Field>

        <Field label="Password" htmlFor="login-password">
          <PasswordInput
            id="login-password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              if (error) setError('');
            }}
            placeholder="Enter your password"
            autoComplete="current-password"
            maxLength={200}
          />
        </Field>

        <div className="flex items-center justify-end">
          <Link
            to="/forgot-password"
            className="rounded text-[12.5px] font-bold text-brand underline-offset-2 hover:underline"
          >
            Forgot password?
          </Link>
        </div>

        <Button type="submit" size="lg" className="w-full" loading={submitting}>
          Sign in
          {!submitting ? <ArrowRight size={17} aria-hidden="true" /> : null}
        </Button>
      </form>

      <p className="mt-6 text-center text-[13px] text-muted">
        New to Vaultly?{' '}
        <Link to="/register" className="font-bold text-brand underline-offset-2 hover:underline">
          Create a free account
        </Link>
      </p>
    </AuthShell>
  );
}

/* --------------------------------- Register -------------------------------- */

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const hasLength = password.length >= 8;
  const hasLetterAndNumber = /[A-Za-z]/.test(password) && /[0-9]/.test(password);
  const passwordsMatch = password.length > 0 && password === confirmPassword;

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (trimmedName.length < 2) {
      setError('Enter your full name (at least 2 characters).');
      return;
    }
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setError('Enter a valid email address.');
      return;
    }
    if (!hasLength || !hasLetterAndNumber) {
      setError('Your password must be at least 8 characters and include a letter and a number.');
      return;
    }
    if (!passwordsMatch) {
      setError('The passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const user = await register(trimmedName, trimmedEmail, password);
      toast.success(`Welcome to Vaultly, ${firstName(user.name)}.`);
      navigate('/dashboard', { replace: true });
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Your account could not be created. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell>
      <Heading
        eyebrow="Create your account"
        title="Start storing calmly"
        description="5 GB of private storage is free. No credit card, no setup."
      />

      <form onSubmit={handleSubmit} className="mt-7 space-y-4" noValidate>
        {error ? <InlineAlert tone="error">{error}</InlineAlert> : null}

        <Field label="Full name" htmlFor="register-name">
          <div className="relative">
            <InputIcon icon={UserRound} />
            <Input
              id="register-name"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (error) setError('');
              }}
              placeholder="Maya Rodrigues"
              autoComplete="name"
              autoFocus
              maxLength={60}
              className="pl-10"
            />
          </div>
        </Field>

        <Field label="Email address" htmlFor="register-email">
          <div className="relative">
            <InputIcon icon={Mail} />
            <Input
              id="register-email"
              type="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                if (error) setError('');
              }}
              placeholder="you@example.com"
              autoComplete="email"
              maxLength={254}
              className="pl-10"
            />
          </div>
        </Field>

        <Field label="Password" htmlFor="register-password">
          <PasswordInput
            id="register-password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              if (error) setError('');
            }}
            placeholder="At least 8 characters"
            autoComplete="new-password"
            maxLength={72}
          />
        </Field>

        <Field label="Confirm password" htmlFor="register-confirm-password">
          <PasswordInput
            id="register-confirm-password"
            value={confirmPassword}
            onChange={(event) => {
              setConfirmPassword(event.target.value);
              if (error) setError('');
            }}
            placeholder="Repeat your password"
            autoComplete="new-password"
            maxLength={72}
            invalid={confirmPassword.length > 0 && !passwordsMatch}
          />
        </Field>

        <ul className="grid gap-2 sm:grid-cols-3" aria-label="Password requirements">
          <Rule ok={hasLength} label="8+ characters" />
          <Rule ok={hasLetterAndNumber} label="Letter and number" />
          <Rule ok={passwordsMatch} label="Passwords match" />
        </ul>

        <Button type="submit" size="lg" className="w-full" loading={submitting}>
          Create free account
          {!submitting ? <ArrowRight size={17} aria-hidden="true" /> : null}
        </Button>
      </form>

      <p className="mt-5 text-center text-[12px] leading-relaxed text-muted">
        By creating an account you agree to store files responsibly and to share only what you have the right to share.
      </p>

      <p className="mt-4 text-center text-[13px] text-muted">
        Already have an account?{' '}
        <Link to="/login" className="font-bold text-brand underline-offset-2 hover:underline">
          Sign in instead
        </Link>
      </p>
    </AuthShell>
  );
}

/* ----------------------------- Forgot password ---------------------------- */

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Enter your email address.');
      return;
    }
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setError('Enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await api.post('/auth/forgot-password', { email: trimmedEmail });
      setSent({
        message: response.data.message || 'If an account exists for that email, a reset link is on its way.',
        devResetUrl: response.data.devResetUrl || null,
      });
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'We could not send a reset link. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  }

  if (sent) {
    return (
      <AuthShell>
        <div className="text-center">
          <span
            className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-[19px] bg-brand-soft text-brand"
            aria-hidden="true"
          >
            <KeyRound size={26} />
          </span>
          <p className="eyebrow mt-5">Check your inbox</p>
          <h1 className="mt-2 text-[28px] font-extrabold leading-tight tracking-[-0.04em] text-ink">
            Reset link requested
          </h1>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted">{sent.message}</p>

          {sent.devResetUrl ? (
            <InlineAlert tone="info" title="Development mode" className="mt-6 text-left">
              Email delivery is not configured on this server, so the reset link is shown here instead. It is valid
              for 30 minutes.
              <div className="mt-2">
                <Link
                  to={toInternalPath(sent.devResetUrl)}
                  className="font-bold text-brand underline underline-offset-2"
                >
                  Open reset link
                </Link>
              </div>
            </InlineAlert>
          ) : null}

          <Link to="/login" className="btn btn-outline btn-md mt-6 w-full">
            <ArrowLeft size={16} aria-hidden="true" />
            Back to sign in
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <Heading
        eyebrow="Forgot password"
        title="Let’s get you back in"
        description="Enter the email linked to your account and we will send you a secure reset link."
      />

      <form onSubmit={handleSubmit} className="mt-7 space-y-4" noValidate>
        {error ? <InlineAlert tone="error">{error}</InlineAlert> : null}

        <Field label="Email address" htmlFor="forgot-email">
          <div className="relative">
            <InputIcon icon={Mail} />
            <Input
              id="forgot-email"
              type="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                if (error) setError('');
              }}
              placeholder="you@example.com"
              autoComplete="email"
              autoFocus
              maxLength={254}
              className="pl-10"
            />
          </div>
        </Field>

        <Button type="submit" size="lg" className="w-full" loading={submitting}>
          Send reset link
          {!submitting ? <ArrowRight size={17} aria-hidden="true" /> : null}
        </Button>
      </form>

      <p className="mt-6 text-center text-[13px] text-muted">
        Remembered it?{' '}
        <Link to="/login" className="font-bold text-brand underline-offset-2 hover:underline">
          Back to sign in
        </Link>
      </p>
    </AuthShell>
  );
}

/* ------------------------------ Reset password ---------------------------- */

export function ResetPasswordPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const hasLength = password.length >= 8;
  const hasLetterAndNumber = /[A-Za-z]/.test(password) && /[0-9]/.test(password);
  const passwordsMatch = password.length > 0 && password === confirmPassword;

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    if (!token) {
      setError('This reset link is incomplete. Request a new one.');
      return;
    }
    if (!hasLength || !hasLetterAndNumber) {
      setError('Your new password must be at least 8 characters and include a letter and a number.');
      return;
    }
    if (!passwordsMatch) {
      setError('The passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await api.post(`/auth/reset-password/${encodeURIComponent(token)}`, { password });
      toast.success('Your password has been reset. Sign in to continue.');
      navigate('/login', { replace: true, state: { reset: true } });
    } catch (requestError) {
      setError(
        getErrorMessage(
          requestError,
          'This reset link is invalid or has expired. Request a new one and try again.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell>
      <Heading
        eyebrow="Reset password"
        title="Choose a new password"
        description="Make it strong and different from your last one. Other sessions will be signed out."
      />

      <form onSubmit={handleSubmit} className="mt-7 space-y-4" noValidate>
        {error ? <InlineAlert tone="error">{error}</InlineAlert> : null}

        <Field label="New password" htmlFor="reset-password">
          <PasswordInput
            id="reset-password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              if (error) setError('');
            }}
            placeholder="At least 8 characters"
            autoComplete="new-password"
            autoFocus
            maxLength={72}
          />
        </Field>

        <Field label="Confirm new password" htmlFor="reset-confirm-password">
          <PasswordInput
            id="reset-confirm-password"
            value={confirmPassword}
            onChange={(event) => {
              setConfirmPassword(event.target.value);
              if (error) setError('');
            }}
            placeholder="Repeat your new password"
            autoComplete="new-password"
            maxLength={72}
            invalid={confirmPassword.length > 0 && !passwordsMatch}
          />
        </Field>

        <ul className="grid gap-2 sm:grid-cols-3" aria-label="Password requirements">
          <Rule ok={hasLength} label="8+ characters" />
          <Rule ok={hasLetterAndNumber} label="Letter and number" />
          <Rule ok={passwordsMatch} label="Passwords match" />
        </ul>

        <Button type="submit" size="lg" className="w-full" loading={submitting}>
          Reset password
          {!submitting ? <ArrowRight size={17} aria-hidden="true" /> : null}
        </Button>
      </form>

      <p className="mt-6 text-center text-[13px] text-muted">
        Link expired?{' '}
        <Link to="/forgot-password" className="font-bold text-brand underline-offset-2 hover:underline">
          Request a new one
        </Link>
      </p>
    </AuthShell>
  );
}
