import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, AlertTriangle, CheckCircle2, Eye, EyeOff, Info, Loader2, X } from 'lucide-react';
import { cx } from '../lib/format';

export function Spinner({ className = '', size = 18 }) {
  return <Loader2 size={size} className={cx('animate-spin', className)} aria-hidden="true" />;
}

export function Button({ variant = 'primary', size = 'md', loading = false, icon: Icon, children, className = '', disabled, type = 'button', ...props }) {
  return (
    <button
      type={type}
      className={cx('btn', `btn-${variant}`, `btn-${size}`, className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? <Spinner size={16} /> : Icon ? <Icon size={size === 'sm' ? 15 : 17} strokeWidth={2.1} aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

export function Field({ label, htmlFor, error, hint, children, className = '' }) {
  return (
    <div className={className}>
      {label ? (
        <label htmlFor={htmlFor} className="label">
          {label}
        </label>
      ) : null}
      {children}
      {error ? (
        <p className="mt-1.5 flex items-start gap-1.5 text-[12.5px] font-semibold text-danger" role="alert">
          <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : hint ? (
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export function Input({ invalid = false, className = '', ...props }) {
  return <input className={cx('input', invalid && 'input-error', className)} aria-invalid={invalid || undefined} {...props} />;
}

export function PasswordInput({ invalid = false, className = '', id, ...props }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className={cx('relative', className)}>
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        className={cx('input pr-11', invalid && 'input-error')}
        aria-invalid={invalid || undefined}
        {...props}
      />
      <button
        type="button"
        className="absolute right-1.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-muted transition-colors hover:bg-ink/5 hover:text-ink focus-visible:ring-2 focus-visible:ring-brand/40"
        onClick={() => setVisible((value) => !value)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        tabIndex={-1}
      >
        {visible ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
      </button>
    </div>
  );
}

export function Badge({ tone = 'neutral', children, className = '' }) {
  return <span className={cx('badge', `badge-${tone}`, className)}>{children}</span>;
}

export function InlineAlert({ tone = 'error', title, children, className = '' }) {
  const styles = {
    error: { wrap: 'border-[#f3d2cd] bg-[#fdf3f1] text-[#9c3a30]', Icon: AlertCircle },
    success: { wrap: 'border-[#cfe6da] bg-[#f1f9f5] text-[#14624e]', Icon: CheckCircle2 },
    info: { wrap: 'border-[#d5e6f4] bg-[#f2f8fd] text-[#2f5f8a]', Icon: Info },
    warning: { wrap: 'border-[#f0dfc0] bg-[#fdf8ee] text-[#8a5a14]', Icon: AlertTriangle },
  }[tone] || {};
  const Icon = styles.Icon;
  return (
    <div className={cx('flex items-start gap-2.5 rounded-[14px] border px-3.5 py-3 text-[13px] leading-relaxed', styles.wrap, className)} role={tone === 'error' ? 'alert' : undefined}>
      <Icon size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div className="min-w-0">
        {title ? <p className="font-bold">{title}</p> : null}
        {children ? <div className={cx(title && 'mt-0.5 opacity-90')}>{children}</div> : null}
      </div>
    </div>
  );
}

export function Toggle({ checked, onChange, label, id }) {
  return (
    <button
      type="button"
      id={id}
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange?.(!checked)}
      className={cx(
        'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-offset-2',
        checked ? 'bg-brand' : 'bg-[#d2d1c9]'
      )}
    >
      <span
        className={cx(
          'inline-block h-[18px] w-[18px] transform rounded-full bg-white shadow-sm transition-transform duration-200',
          checked ? 'translate-x-[23px]' : 'translate-x-[3px]'
        )}
      />
    </button>
  );
}

export function Skeleton({ className = '' }) {
  return <div className={cx('skeleton', className)} aria-hidden="true" />;
}

export function EmptyState({ icon: Icon, title, description, action, className = '', compact = false }) {
  return (
    <div className={cx('flex flex-col items-center justify-center text-center', compact ? 'px-4 py-9' : 'px-5 py-14', className)}>
      {Icon ? (
        <div className="relative mb-4">
          <span className="absolute inset-0 -z-10 translate-x-2 translate-y-2 rounded-[22px] bg-brand-soft" aria-hidden="true" />
          <span className="inline-flex h-16 w-16 items-center justify-center rounded-[22px] border border-line bg-white text-brand shadow-soft">
            <Icon size={27} strokeWidth={1.8} aria-hidden="true" />
          </span>
        </div>
      ) : null}
      <h3 className="text-[17px] font-extrabold tracking-tight text-ink">{title}</h3>
      {description ? <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-muted">{description}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

const MODAL_SIZES = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-xl',
  xl: 'max-w-3xl',
  '2xl': 'max-w-5xl',
};

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  closeDisabled = false,
  bodyClassName = '',
  panelClassName = '',
}) {
  const titleId = useId();
  const panelRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !closeDisabled) onClose?.();
    };
    document.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = setTimeout(() => panelRef.current?.focus(), 40);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      clearTimeout(focusTimer);
    };
  }, [open, closeDisabled, onClose]);

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center sm:p-5 md:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          <motion.div
            className="absolute inset-0 bg-ink/55 backdrop-blur-[3px]"
            onClick={() => !closeDisabled && onClose?.()}
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          />
          <motion.div
            ref={panelRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            className={cx(
              'relative z-10 flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[26px] border border-white/30 bg-white shadow-[0_32px_90px_-20px_rgba(10,22,18,0.55)] outline-none sm:rounded-[26px]',
              MODAL_SIZES[size] || MODAL_SIZES.md,
              panelClassName
            )}
            initial={{ opacity: 0, y: 28, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.985 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          >
            {title || onClose ? (
              <div className="flex items-start justify-between gap-4 px-5 pb-4 pt-5 sm:px-7 sm:pt-6">
                <div className="min-w-0">
                  {title ? (
                    <h2 id={titleId} className="break-words text-[19px] font-extrabold leading-tight tracking-[-0.025em] text-ink sm:text-[21px]">
                      {title}
                    </h2>
                  ) : null}
                  {description ? <p className="mt-1 break-words text-[13.5px] leading-relaxed text-muted">{description}</p> : null}
                </div>
                {onClose ? (
                  <button
                    type="button"
                    className="icon-btn -mr-1.5 -mt-1.5"
                    onClick={() => !closeDisabled && onClose()}
                    disabled={closeDisabled}
                    aria-label="Close dialog"
                  >
                    <X size={19} aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            ) : null}
            <div className={cx('min-h-0 flex-1 overflow-y-auto px-5 pb-6 sm:px-7', bodyClassName)}>{children}</div>
            {footer ? (
              <div className="flex flex-col-reverse gap-2.5 border-t border-line bg-[#fbfaf7] px-5 py-4 sm:flex-row sm:justify-end sm:px-7">
                {footer}
              </div>
            ) : null}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Delete forever',
  cancelLabel = 'Cancel',
  tone = 'danger',
  loading = false,
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      closeDisabled={loading}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} loading={loading} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex items-start gap-3.5 pt-1">
        <span
          className={cx(
            'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px]',
            tone === 'danger' ? 'bg-[#fceae7] text-danger' : 'bg-brand-soft text-brand'
          )}
          aria-hidden="true"
        >
          <AlertTriangle size={19} strokeWidth={2} />
        </span>
        <p className="pt-1 text-sm leading-relaxed text-muted">{description}</p>
      </div>
    </Modal>
  );
}

export function FullPageLoader({ label = 'Loading your workspace…' }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-paper">
      <div className="flex items-center gap-2.5">
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-ink text-white">
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5.5 8 12 4.2 18.5 8v8L12 19.8 5.5 16V8Z" />
            <path d="m5.5 8 6.5 3.7L18.5 8M12 11.7v8.1" />
          </svg>
        </span>
        <span className="text-2xl font-extrabold tracking-[-0.055em]">vaultly<span className="text-brand">.</span></span>
      </div>
      <div className="flex items-center gap-2 text-sm font-semibold text-muted">
        <Spinner size={16} />
        {label}
      </div>
    </div>
  );
}
