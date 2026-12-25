import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Lock } from 'lucide-react';
import { api, getErrorMessage } from '../lib/api';
import { cx, defaultCustomExpiry, formatBytes, formatExpiry, toDateTimeLocal } from '../lib/format';
import { notifyFilesChanged } from '../lib/hooks';
import { FileTypeIcon } from './FileTypeIcon';
import { Button, Field, InlineAlert, Input, Modal, PasswordInput, Toggle } from './ui';

const BASE_OPTIONS = [
  { value: '1d', label: '1 day' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: 'never', label: 'Never' },
  { value: 'custom', label: 'Custom' },
];

export function EditShareModal({ share, open, onClose }) {
  const [expiresIn, setExpiresIn] = useState('7d');
  const [customExpiry, setCustomExpiry] = useState(defaultCustomExpiry(2));
  const [protect, setProtect] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !share) return;
    const expiryTime = share.expiresAt ? new Date(share.expiresAt).getTime() : null;
    const futureExpiry = expiryTime !== null && expiryTime > Date.now() + 5 * 60 * 1000;
    // Keep the current expiry by default whenever the link can still be kept,
    // even when it is close to expiring. Only an expired link needs a new date.
    const canKeep = share.expiresAt !== null && share.status !== 'expired';
    setExpiresIn(share.expiresAt === null ? 'never' : canKeep ? 'keep' : '7d');
    setCustomExpiry(futureExpiry ? toDateTimeLocal(share.expiresAt) : defaultCustomExpiry(2));
    setProtect(Boolean(share.passwordProtected));
    setPassword('');
    setError('');
    setSaving(false);
  }, [open, share?.id]);

  if (!share) return null;

  const options = [
    ...(share.expiresAt !== null && share.status !== 'expired' ? [{ value: 'keep', label: 'Keep current' }] : []),
    ...BASE_OPTIONS,
  ];

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    const body = {};
    if (expiresIn !== 'keep') {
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
        body.expiresAt = new Date(customExpiry).toISOString();
      }
      body.expiresIn = expiresIn;
    }

    if (!protect) {
      if (share.passwordProtected) body.password = null;
    } else if (password) {
      if (password.length < 6) {
        setError('New share passwords must be at least 6 characters.');
        return;
      }
      body.password = password;
    } else if (!share.passwordProtected) {
      setError('Enter a password with at least 6 characters, or turn password protection off.');
      return;
    }

    if (Object.keys(body).length === 0) {
      onClose();
      return;
    }

    setSaving(true);
    try {
      await api.patch(`/shares/${share.id}`, body);
      toast.success('Sharing settings updated.');
      notifyFilesChanged();
      onClose();
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'The sharing settings could not be saved.'));
    } finally {
      setSaving(false);
    }
  }

  const passwordHint =
    share.passwordProtected && protect
      ? 'Leave blank to keep the current password. Enter a new one to replace it.'
      : 'At least 6 characters. Share it with the recipient separately.';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Edit share link"
      description={share.fileName ? `Change when and how “${share.fileName}” can be opened.` : 'Change when and how this file can be opened.'}
      size="lg"
      closeDisabled={saving}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="edit-share-form" loading={saving}>
            Save changes
          </Button>
        </>
      }
    >
      <form id="edit-share-form" onSubmit={handleSubmit} className="space-y-5 pt-1" noValidate>
        {error ? <InlineAlert tone="error">{error}</InlineAlert> : null}

        <div className="flex items-center gap-3 rounded-[16px] border border-line bg-[#fbfaf7] p-3">
          <FileTypeIcon type={share.fileType || 'other'} size="md" />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-ink">{share.fileName || 'File no longer available'}</p>
            <p className="mt-0.5 text-[12px] text-muted">
              {share.fileTypeLabel || 'File'}
              {share.fileSize ? ` · ${formatBytes(share.fileSize)}` : ''}
            </p>
          </div>
        </div>

        <div>
          <p className="label">Link expires</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {options.map((option) => (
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
            <Field label="Expiry date and time" htmlFor="edit-custom-expiry" className="mt-3" hint="Uses your local time. Must be at least 5 minutes from now.">
              <Input
                id="edit-custom-expiry"
                type="datetime-local"
                value={customExpiry}
                onChange={(event) => setCustomExpiry(event.target.value)}
              />
            </Field>
          ) : expiresIn === 'keep' ? (
            <p className="mt-2 text-[12.5px] leading-relaxed text-muted">Current expiry: {formatExpiry(share.expiresAt)}</p>
          ) : (
            <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
              {expiresIn === 'never'
                ? 'The link will stay active until you revoke it.'
                : share.status === 'expired'
                  ? 'Saving a new expiry makes this link active again.'
                  : 'The new expiry is counted from now.'}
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
                <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">
                  {share.passwordProtected ? 'This link currently needs a password.' : 'Anyone with the link can open it right now.'}
                </p>
              </div>
            </div>
            <Toggle checked={protect} onChange={setProtect} label="Password protection" id="edit-protect-toggle" />
          </div>
          {protect ? (
            <Field label={share.passwordProtected ? 'New password' : 'Password'} htmlFor="edit-share-password" className="mt-3.5" hint={passwordHint}>
              <PasswordInput
                id="edit-share-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={share.passwordProtected ? 'Leave blank to keep current' : 'Create a password'}
                autoComplete="new-password"
                maxLength={72}
              />
            </Field>
          ) : null}
          {share.passwordProtected && !protect ? (
            <p className="mt-3 rounded-[10px] bg-[#fdf8ee] px-3 py-2 text-[12.5px] leading-relaxed text-[#8a5a14]">
              Saving with this switch off removes the password. Existing access expires, and anyone with the link can open the file.
            </p>
          ) : null}
        </div>
      </form>
    </Modal>
  );
}
