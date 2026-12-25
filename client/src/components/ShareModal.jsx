import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Check, Clock3, Copy, Link2, Lock, Mail, ShieldCheck } from 'lucide-react';
import { api, getErrorMessage } from '../lib/api';
import { copyToClipboard, getShareUrl } from '../lib/download';
import { cx, defaultCustomExpiry, formatBytes, formatExpiry } from '../lib/format';
import { notifyFilesChanged } from '../lib/hooks';
import { useConfig } from '../context/ConfigContext';
import { FileTypeIcon } from './FileTypeIcon';
import { Button, Field, InlineAlert, Input, Modal, PasswordInput, Toggle } from './ui';

const EXPIRY_OPTIONS = [
  { value: '1d', label: '1 day' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: 'never', label: 'Never' },
  { value: 'custom', label: 'Custom' },
];

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ShareModal({ file, open, onClose }) {
  const { config } = useConfig();
  const [step, setStep] = useState('form');
  const [expiresIn, setExpiresIn] = useState('7d');
  const [customExpiry, setCustomExpiry] = useState(defaultCustomExpiry(2));
  const [protect, setProtect] = useState(false);
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState(null);
  const [emailResult, setEmailResult] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open && file) {
      setStep('form');
      setExpiresIn('7d');
      setCustomExpiry(defaultCustomExpiry(2));
      setProtect(false);
      setPassword('');
      setEmail('');
      setMessage('');
      setError('');
      setSubmitting(false);
      setCreated(null);
      setEmailResult(null);
      setCopied(false);
    }
  }, [open, file?.id]);

  if (!file) return null;

  async function handleCopy() {
    if (!created) return;
    const ok = await copyToClipboard(getShareUrl(created));
    if (ok) {
      setCopied(true);
      toast.success('Link copied to clipboard.');
    } else {
      toast.error('Could not copy automatically. Select the link and copy it.');
    }
  }

  async function handleCreate(event) {
    event.preventDefault();
    setError('');

    let expiresAt;
    if (expiresIn === 'custom') {
      const time = new Date(customExpiry).getTime();
      if (!customExpiry || Number.isNaN(time)) {
        setError('Choose a valid expiry date and time.');
        return;
      }
      if (time - Date.now() < 5 * 60 * 1000) {
        setError('The expiry time must be at least 5 minutes from now.');
        return;
      }
      expiresAt = new Date(customExpiry).toISOString();
    }

    if (protect && password.length < 6) {
      setError('Share passwords must be at least 6 characters.');
      return;
    }

    const trimmedEmail = email.trim();
    if (config.emailConfigured && trimmedEmail && !EMAIL_PATTERN.test(trimmedEmail)) {
      setError('Enter a valid email address for the recipient, or leave it empty.');
      return;
    }

    const body = {
      fileId: file.id,
      expiresIn,
      ...(expiresAt ? { expiresAt } : {}),
      ...(protect ? { password } : {}),
      ...(config.emailConfigured && trimmedEmail
        ? { recipientEmail: trimmedEmail, message: message.trim() || undefined }
        : {}),
    };

    setSubmitting(true);
    try {
      const response = await api.post('/shares', body);
      setCreated(response.data.share);
      setEmailResult(response.data.email || null);
      setStep('created');
      toast.success('Share link created.');
      notifyFilesChanged();
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'The share link could not be created.'));
    } finally {
      setSubmitting(false);
    }
  }

  const isCreated = step === 'created' && created;
  const linkUrl = isCreated ? getShareUrl(created) : '';

  const footer = isCreated ? (
    <>
      <Link to="/shared" onClick={onClose} className="btn btn-outline btn-md">
        View shared links
      </Link>
      <Button onClick={onClose}>Done</Button>
    </>
  ) : (
    <>
      <Button variant="outline" onClick={onClose} disabled={submitting}>
        Cancel
      </Button>
      <Button type="submit" form="create-share-form" icon={Link2} loading={submitting}>
        Create link
      </Button>
    </>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isCreated ? 'Your link is ready' : 'Share a file'}
      description={isCreated ? `“${file.name}” is ready to share.` : 'Create a private link with its own rules.'}
      size="lg"
      closeDisabled={submitting}
      footer={footer}
    >
      {isCreated ? (
        <div className="space-y-5 pt-1">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand" aria-hidden="true">
              <Check size={22} strokeWidth={2.4} />
            </span>
            <p className="text-sm leading-relaxed text-muted">
              Copy this link and send it to the people you trust. You can change or revoke it at any time.
            </p>
          </div>

          <div className="flex items-center gap-3 rounded-[16px] border border-line bg-[#fbfaf7] p-3">
            <FileTypeIcon type={file.type} size="md" />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-ink">{file.name}</p>
              <p className="mt-0.5 text-[12px] text-muted">
                {file.typeLabel} · {formatBytes(file.size)}
              </p>
            </div>
          </div>

          <div>
            <p className="label">Share link</p>
            <div className="flex items-center gap-2 rounded-[14px] border border-line-dark bg-[#fbfaf7] p-1.5 pl-3.5">
              <Link2 size={16} className="shrink-0 text-muted" aria-hidden="true" />
              <input
                readOnly
                value={linkUrl}
                onFocus={(event) => event.target.select()}
                className="min-w-0 flex-1 truncate bg-transparent text-[13px] font-semibold text-ink outline-none"
                aria-label="Share link"
              />
              <Button variant={copied ? 'soft' : 'dark'} size="sm" icon={copied ? Check : Copy} onClick={handleCopy}>
                {copied ? 'Copied' : 'Copy'}
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-[14px] border border-line px-3.5 py-3">
              <p className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted">
                <Clock3 size={13} aria-hidden="true" />
                Expires
              </p>
              <p className="mt-1.5 text-[13px] font-bold text-ink">{formatExpiry(created.expiresAt)}</p>
            </div>
            <div className="rounded-[14px] border border-line px-3.5 py-3">
              <p className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted">
                <Lock size={13} aria-hidden="true" />
                Protection
              </p>
              <p className="mt-1.5 text-[13px] font-bold text-ink">
                {created.passwordProtected ? 'Password required' : 'No password'}
              </p>
            </div>
          </div>

          {emailResult ? (
            <InlineAlert tone={emailResult.delivered ? 'success' : 'warning'}>
              {emailResult.delivered
                ? `The link was emailed to ${email.trim()}.`
                : emailResult.reason === 'not_configured'
                  ? 'The link was created, but email delivery is not configured on this server. Copy the link and share it directly.'
                  : 'The link was created, but the email could not be sent. Copy the link and share it directly.'}
            </InlineAlert>
          ) : null}

          {created.passwordProtected ? (
            <p className="flex items-start gap-2 text-[12.5px] leading-relaxed text-muted">
              <ShieldCheck size={15} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
              Send the password separately from the link. Anyone with both can open the file.
            </p>
          ) : null}
        </div>
      ) : (
        <form id="create-share-form" onSubmit={handleCreate} className="space-y-5 pt-1" noValidate>
          {error ? <InlineAlert tone="error">{error}</InlineAlert> : null}

          <div className="flex items-center gap-3 rounded-[16px] border border-line bg-[#fbfaf7] p-3">
            <FileTypeIcon type={file.type} size="md" />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-ink">{file.name}</p>
              <p className="mt-0.5 text-[12px] text-muted">
                {file.typeLabel} · {formatBytes(file.size)}
              </p>
            </div>
          </div>

          <div>
            <p className="label">Link expires</p>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {EXPIRY_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setExpiresIn(option.value)}
                  aria-pressed={expiresIn === option.value}
                  className={cx(
                    'h-9 rounded-[11px] border px-2 text-[12.5px] font-bold transition-colors',
                    expiresIn === option.value
                      ? 'border-brand bg-brand-soft text-brand-dark'
                      : 'border-line-dark bg-white text-ink/70 hover:border-ink/25 hover:text-ink'
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
            {expiresIn === 'custom' ? (
              <Field label="Expiry date and time" htmlFor="share-custom-expiry" className="mt-3" hint="Uses your local time. Must be at least 5 minutes from now.">
                <Input
                  id="share-custom-expiry"
                  type="datetime-local"
                  value={customExpiry}
                  onChange={(event) => setCustomExpiry(event.target.value)}
                />
              </Field>
            ) : (
              <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
                {expiresIn === 'never' ? 'The link stays active until you revoke it.' : 'After this time, the link stops working automatically.'}
              </p>
            )}
          </div>

          <div className="rounded-[16px] border border-line p-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-brand-soft text-brand" aria-hidden="true">
                  <Lock size={17} />
                </span>
                <div>
                  <p className="text-sm font-bold text-ink">Password protection</p>
                  <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">Require a password before anyone can preview or download.</p>
                </div>
              </div>
              <Toggle checked={protect} onChange={setProtect} label="Password protection" id="share-protect-toggle" />
            </div>
            {protect ? (
              <Field label="Password" htmlFor="share-password" className="mt-3.5" hint="At least 6 characters. Share it with the recipient separately.">
                <PasswordInput
                  id="share-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Create a password"
                  autoComplete="new-password"
                  maxLength={72}
                />
              </Field>
            ) : null}
          </div>

          <div className="rounded-[16px] border border-line p-4">
            <div className="flex items-center gap-2">
              <Mail size={16} className="text-brand" aria-hidden="true" />
              <p className="text-sm font-bold text-ink">
                Send by email <span className="font-medium text-muted">(optional)</span>
              </p>
            </div>
            {config.emailConfigured ? (
              <div className="mt-3.5 space-y-3.5">
                <Field label="Recipient email" htmlFor="share-recipient-email">
                  <Input
                    id="share-recipient-email"
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="name@example.com"
                    autoComplete="off"
                  />
                </Field>
                <Field label="Short message" htmlFor="share-message" hint="Optional. Do not include the password in this message.">
                  <textarea
                    id="share-message"
                    value={message}
                    onChange={(event) => setMessage(event.target.value)}
                    maxLength={500}
                    rows={3}
                    placeholder="Thought you might need this."
                    className="w-full resize-y rounded-[13px] border border-line-dark bg-white px-3.5 py-2.5 text-sm font-medium text-ink transition-shadow placeholder:font-normal placeholder:text-muted/65 focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10"
                  />
                </Field>
              </div>
            ) : (
              <InlineAlert tone="info" className="mt-3">
                Email delivery is not configured on this server. Create the link, then copy it to share directly.
              </InlineAlert>
            )}
          </div>

          <p className="flex items-start gap-2 text-[12.5px] leading-relaxed text-muted">
            <ShieldCheck size={15} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
            Links use secure random tokens. You can change the expiry, password or access at any time from Shared links.
          </p>
        </form>
      )}
    </Modal>
  );
}
