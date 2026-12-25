import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { Check, HardDrive, KeyRound, UserRound } from 'lucide-react';
import { api, getErrorMessage } from '../lib/api';
import { cx, formatBytes, getInitials, percent } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { Button, Field, InlineAlert, Input, PasswordInput } from '../components/ui';

function SectionHeader({ icon: Icon, title, description }) {
  return (
    <div className="flex items-start gap-3.5">
      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-brand-soft text-brand" aria-hidden="true">
        <Icon size={19} strokeWidth={2} />
      </span>
      <div>
        <h2 className="text-[17px] font-extrabold tracking-tight text-ink">{title}</h2>
        <p className="mt-1 text-[13px] leading-relaxed text-muted">{description}</p>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  const { user, updateUser, setSession } = useAuth();

  const [profileName, setProfileName] = useState(user.name);
  const [profileError, setProfileError] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);

  useEffect(() => {
    setProfileName(user.name);
  }, [user.name]);

  const profileDirty = profileName.trim() !== user.name;

  async function handleProfileSubmit(event) {
    event.preventDefault();
    setProfileError('');
    const trimmed = profileName.trim();
    if (trimmed.length < 2) {
      setProfileError('Name must be at least 2 characters.');
      return;
    }
    if (trimmed.length > 60) {
      setProfileError('Name cannot be longer than 60 characters.');
      return;
    }
    if (!profileDirty) return;

    setProfileSaving(true);
    try {
      const response = await api.patch('/auth/profile', { name: trimmed });
      updateUser(response.data.user);
      setProfileName(response.data.user.name);
      toast.success('Your profile has been updated.');
    } catch (requestError) {
      setProfileError(getErrorMessage(requestError, 'Your profile could not be updated.'));
    } finally {
      setProfileSaving(false);
    }
  }

  const hasLength = newPassword.length >= 8;
  const hasLetterAndNumber = /[A-Za-z]/.test(newPassword) && /[0-9]/.test(newPassword);
  const passwordsMatch = newPassword.length > 0 && newPassword === confirmPassword;

  async function handlePasswordSubmit(event) {
    event.preventDefault();
    setPasswordError('');
    if (!currentPassword) {
      setPasswordError('Enter your current password.');
      return;
    }
    if (!hasLength || !hasLetterAndNumber) {
      setPasswordError('Your new password must be at least 8 characters and include a letter and a number.');
      return;
    }
    if (!passwordsMatch) {
      setPasswordError('The new passwords do not match.');
      return;
    }
    if (newPassword === currentPassword) {
      setPasswordError('Choose a new password that is different from your current one.');
      return;
    }

    setPasswordSaving(true);
    try {
      const response = await api.post('/auth/change-password', {
        currentPassword,
        newPassword,
      });
      setSession(response.data.token, response.data.user);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Your password has been changed. Other sessions were signed out.');
    } catch (requestError) {
      setPasswordError(getErrorMessage(requestError, 'Your password could not be changed.'));
    } finally {
      setPasswordSaving(false);
    }
  }

  const usedPercent = percent(user.storageUsed, user.storageLimit);
  const available = Math.max(0, user.storageLimit - user.storageUsed);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="mx-auto max-w-3xl"
    >
      <div>
        <p className="eyebrow">Account</p>
        <h1 className="mt-2 text-[28px] font-extrabold leading-tight tracking-[-0.04em] text-ink sm:text-[34px]">Settings</h1>
        <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-muted">
          Manage your profile, password and storage plan.
        </p>
      </div>

      <div className="mt-7 space-y-5">
        <section className="card p-5 sm:p-7" aria-labelledby="profile-heading">
          <SectionHeader
            icon={UserRound}
            title="Profile"
            description="This name appears on emails you send through Vaultly and in your workspace."
          />

          <form onSubmit={handleProfileSubmit} className="mt-6 space-y-5" noValidate>
            {profileError ? <InlineAlert tone="error">{profileError}</InlineAlert> : null}

            <div className="flex items-center gap-4">
              <span className="inline-flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-ink text-lg font-extrabold text-lime" aria-hidden="true">
                {getInitials(user.name)}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[15px] font-extrabold text-ink">{user.name}</p>
                <p className="truncate text-[13px] text-muted">Member since {new Date(user.createdAt).getFullYear()}</p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name" htmlFor="settings-name">
                <Input
                  id="settings-name"
                  value={profileName}
                  onChange={(event) => {
                    setProfileName(event.target.value);
                    if (profileError) setProfileError('');
                  }}
                  maxLength={60}
                  autoComplete="name"
                />
              </Field>
              <Field label="Email address" htmlFor="settings-email" hint="Your sign-in email cannot be changed here.">
                <Input id="settings-email" value={user.email} disabled readOnly />
              </Field>
            </div>

            <div className="flex justify-end">
              <Button type="submit" loading={profileSaving} disabled={!profileDirty || profileName.trim().length < 2}>
                Save profile
              </Button>
            </div>
          </form>
        </section>

        <section className="card p-5 sm:p-7" aria-labelledby="security-heading">
          <SectionHeader
            icon={KeyRound}
            title="Password"
            description="Use at least 8 characters with a letter and a number. Changing it signs out your other sessions."
          />

          <form onSubmit={handlePasswordSubmit} className="mt-6 space-y-5" noValidate>
            {passwordError ? <InlineAlert tone="error">{passwordError}</InlineAlert> : null}

            <Field label="Current password" htmlFor="settings-current-password">
              <PasswordInput
                id="settings-current-password"
                value={currentPassword}
                onChange={(event) => {
                  setCurrentPassword(event.target.value);
                  if (passwordError) setPasswordError('');
                }}
                autoComplete="current-password"
                maxLength={200}
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="New password" htmlFor="settings-new-password">
                <PasswordInput
                  id="settings-new-password"
                  value={newPassword}
                  onChange={(event) => {
                    setNewPassword(event.target.value);
                    if (passwordError) setPasswordError('');
                  }}
                  autoComplete="new-password"
                  maxLength={72}
                />
              </Field>
              <Field label="Confirm new password" htmlFor="settings-confirm-password">
                <PasswordInput
                  id="settings-confirm-password"
                  value={confirmPassword}
                  onChange={(event) => {
                    setConfirmPassword(event.target.value);
                    if (passwordError) setPasswordError('');
                  }}
                  autoComplete="new-password"
                  maxLength={72}
                />
              </Field>
            </div>

            <ul className="grid gap-2 sm:grid-cols-3" aria-label="Password requirements">
              {[
                { ok: hasLength, label: '8+ characters' },
                { ok: hasLetterAndNumber, label: 'A letter and a number' },
                { ok: passwordsMatch, label: 'Passwords match' },
              ].map((rule) => (
                <li
                  key={rule.label}
                  className={cx(
                    'flex items-center gap-2 rounded-[12px] px-3 py-2.5 text-[12.5px] font-semibold transition-colors',
                    rule.ok ? 'bg-[#f1f9f5] text-brand-dark' : 'bg-[#fbfaf7] text-muted'
                  )}
                >
                  <span
                    className={cx(
                      'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full',
                      rule.ok ? 'bg-brand text-white' : 'border border-line-dark bg-white text-transparent'
                    )}
                    aria-hidden="true"
                  >
                    <Check size={12} strokeWidth={3} />
                  </span>
                  {rule.label}
                </li>
              ))}
            </ul>

            <div className="flex justify-end">
              <Button type="submit" loading={passwordSaving} disabled={!currentPassword || !newPassword || !confirmPassword}>
                Change password
              </Button>
            </div>
          </form>
        </section>

        <section className="card p-5 sm:p-7" aria-labelledby="storage-heading">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <SectionHeader icon={HardDrive} title="Storage" description="Your plan and the space your files use." />
            <span className="badge badge-green">{user.plan} plan</span>
          </div>

          <div className="mt-6 rounded-[18px] bg-[#fbfaf7] p-5">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-[12px] font-bold text-muted">Storage used</p>
                <p className="mt-1 text-[28px] font-extrabold leading-none tracking-[-0.04em] text-ink">
                  {formatBytes(user.storageUsed)}
                  <span className="text-[14px] font-semibold tracking-normal text-muted"> of {formatBytes(user.storageLimit)}</span>
                </p>
              </div>
              <span className="text-[13px] font-extrabold text-brand">{Math.round(usedPercent)}% used</span>
            </div>
            <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-paper-2" aria-hidden="true">
              <div
                className="h-full rounded-full bg-brand transition-[width] duration-500"
                style={{ width: `${Math.max(usedPercent > 0 ? 2 : 0, usedPercent)}%` }}
              />
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-[16px] border border-line px-4 py-3.5">
              <p className="text-[12px] font-bold text-muted">Available</p>
              <p className="mt-1 text-[17px] font-extrabold tracking-tight text-ink">{formatBytes(available)}</p>
            </div>
            <div className="rounded-[16px] border border-line px-4 py-3.5">
              <p className="text-[12px] font-bold text-muted">Plan limit</p>
              <p className="mt-1 text-[17px] font-extrabold tracking-tight text-ink">{formatBytes(user.storageLimit)}</p>
            </div>
          </div>

          <p className="mt-4 text-[12.5px] leading-relaxed text-muted">
            Files in Trash still count toward your storage until you delete them forever.{' '}
            <Link to="/trash" className="font-bold text-brand underline decoration-brand/30 underline-offset-2 hover:decoration-brand">
              Open Trash
            </Link>{' '}
            to free up space.
          </p>
        </section>
      </div>
    </motion.div>
  );
}
