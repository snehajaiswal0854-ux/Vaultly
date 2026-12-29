import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  AlertCircle,
  ArrowRight,
  Clock3,
  Download,
  Lock,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { API_BASE, api, getErrorMessage } from '../lib/api';
import { DOCX_PREVIEW_MAX_BYTES, convertDocxToHtml } from '../lib/docx';
import { saveBlob } from '../lib/download';
import { formatBytes, formatDateTime, formatNumber } from '../lib/format';
import { FileTypeIcon } from '../components/FileTypeIcon';
import { Logo } from '../components/Logo';
import { Button, Field, InlineAlert, PasswordInput, Spinner } from '../components/ui';

const TEXT_PREVIEW_BYTES = 200_000;

const LINK_ERRORS = {
  SHARE_NOT_FOUND: {
    title: 'This link does not exist',
    message: 'Check the address for typos. Links are long on purpose so nobody can guess them.',
  },
  SHARE_REVOKED: {
    title: 'This link was turned off',
    message: 'The owner revoked this share link. Ask them to send you a new one.',
  },
  SHARE_EXPIRED: {
    title: 'This link has expired',
    message: 'Share links stop working after the expiry time the owner chose. Ask them for a fresh link.',
  },
  SHARE_FILE_MISSING: {
    title: 'This file is no longer available',
    message: 'The owner deleted the file, so this link cannot be opened anymore.',
  },
};

function describeLinkError(code, fallback) {
  return (
    LINK_ERRORS[code] || {
      title: 'This link cannot be opened',
      message: fallback || 'The link may be incomplete or no longer valid. Ask the owner for a new one.',
    }
  );
}

async function responseMessage(response, fallback) {
  try {
    const data = await response.json();
    if (data?.message) return data.message;
  } catch {
    /* the body was not JSON */
  }
  return fallback;
}

function Shell({ children }) {
  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip bg-paper">
      <div
        className="pointer-events-none absolute -right-32 -top-40 h-[420px] w-[420px] rounded-full bg-lime/30 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -left-40 top-1/3 h-[380px] w-[380px] rounded-full bg-brand/10 blur-3xl"
        aria-hidden="true"
      />

      <header className="relative z-10 flex items-center justify-between gap-3 px-5 py-5 sm:px-8">
        <Logo />
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 rounded-full border border-line-dark bg-white/80 px-3.5 py-2 text-[12.5px] font-bold text-ink transition-colors hover:border-ink/25 hover:bg-white"
        >
          Sign in
          <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-3xl flex-1 px-4 pb-14 pt-2 sm:px-6 sm:pt-6">{children}</main>

      <footer className="relative z-10 px-5 pb-7 pt-2 text-center">
        <p className="inline-flex flex-wrap items-center justify-center gap-1.5 text-[12px] leading-relaxed text-muted">
          <ShieldCheck size={14} className="shrink-0 text-brand" aria-hidden="true" />
          Files are delivered over a private, access-checked connection. Never send the password and the link together.
        </p>
      </footer>
    </div>
  );
}

export default function SharePage() {
  const { token } = useParams();

  const [meta, setMeta] = useState(null);
  const [status, setStatus] = useState('loading');
  const [linkError, setLinkError] = useState({ code: '', message: '' });

  const [grant, setGrant] = useState(null);
  const [needsPassword, setNeedsPassword] = useState(false);
  const [password, setPassword] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState('');

  const [downloadCount, setDownloadCount] = useState(0);
  const [downloading, setDownloading] = useState(false);

  const [previewStatus, setPreviewStatus] = useState('idle');
  const [previewUrl, setPreviewUrl] = useState(null);
  const [previewText, setPreviewText] = useState('');
  const [previewHtml, setPreviewHtml] = useState('');
  const [previewTruncated, setPreviewTruncated] = useState(false);
  const [previewError, setPreviewError] = useState('');

  const autoVerifyRef = useRef(false);

  const loadMeta = useCallback(async () => {
    setStatus('loading');
    setLinkError({ code: '', message: '' });
    setMeta(null);
    setGrant(null);
    setNeedsPassword(false);
    setVerifyError('');
    setPassword('');
    setDownloading(false);
    setPreviewStatus('idle');
    setPreviewUrl(null);
    setPreviewText('');
    setPreviewHtml('');
    setPreviewTruncated(false);
    setPreviewError('');
    autoVerifyRef.current = false;

    try {
      const response = await api.get(`/share/${token}`);
      const share = response.data.share;
      setMeta(share);
      setDownloadCount(share.downloadCount || 0);
      setNeedsPassword(Boolean(share.requiresPassword));
      setStatus('ready');
      if (!share.requiresPassword) autoVerifyRef.current = true;
    } catch (error) {
      const code = error.response?.data?.code || '';
      setLinkError({ code, message: getErrorMessage(error, 'This link could not be opened.') });
      setStatus('error');
    }
  }, [token]);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  const verify = useCallback(
    async (secret) => {
      setVerifying(true);
      setVerifyError('');
      try {
        const response = await api.post(`/share/${token}/verify`, secret ? { password: secret } : {});
        setGrant(response.data.grant);
        setNeedsPassword(false);
        setPassword('');
        return response.data.grant;
      } catch (error) {
        const code = error.response?.data?.code || '';
        if (code.startsWith('SHARE_')) {
          setLinkError({ code, message: getErrorMessage(error, 'This link is no longer available.') });
          setStatus('error');
        } else {
          setVerifyError(getErrorMessage(error, 'The file could not be unlocked. Please try again.'));
        }
        return null;
      } finally {
        setVerifying(false);
      }
    },
    [token]
  );

  // Links without a password unlock automatically so visitors can preview at once.
  useEffect(() => {
    if (status !== 'ready' || !meta || meta.requiresPassword || grant || verifying) return;
    if (!autoVerifyRef.current) return;
    autoVerifyRef.current = false;
    verify('');
  }, [status, meta, grant, verifying, verify]);

  // Load the preview with the short-lived grant. The storage URL is never exposed.
  useEffect(() => {
    if (!grant || !meta) return undefined;

    const kind = meta.file.previewKind;
    setPreviewUrl(null);
    setPreviewText('');
    setPreviewHtml('');
    setPreviewTruncated(false);
    setPreviewError('');

    if (!kind) {
      setPreviewStatus('unsupported');
      return undefined;
    }

    let active = true;
    let objectUrl = null;
    setPreviewStatus('loading');

    (async () => {
      const url = `${API_BASE}/share/${encodeURIComponent(token)}/preview?grant=${encodeURIComponent(grant)}`;
      try {
        if (kind === 'text') {
          const response = await fetch(url, {
            headers: { Range: `bytes=0-${TEXT_PREVIEW_BYTES - 1}` },
          });
          if (!response.ok) throw new Error(await responseMessage(response, 'The preview could not be loaded.'));
          const text = await response.text();
          if (!active) return;
          setPreviewText(text);
          setPreviewTruncated(meta.file.size > TEXT_PREVIEW_BYTES);
          setPreviewStatus('ready');
        } else if (kind === 'docx') {
          if (meta.file.size > DOCX_PREVIEW_MAX_BYTES) {
            throw new Error('This document is too large to preview here. Download it to open it in Word.');
          }
          const response = await fetch(url);
          if (!response.ok) throw new Error(await responseMessage(response, 'The preview could not be loaded.'));
          const html = await convertDocxToHtml(await response.arrayBuffer());
          if (!active) return;
          if (!html.trim()) {
            throw new Error('This document has no content that Vaultly can show. Download it to view it.');
          }
          setPreviewHtml(html);
          setPreviewStatus('ready');
        } else {
          const response = await fetch(url);
          if (!response.ok) throw new Error(await responseMessage(response, 'The preview could not be loaded.'));
          const blob = await response.blob();
          objectUrl = URL.createObjectURL(blob);
          if (!active) {
            URL.revokeObjectURL(objectUrl);
            return;
          }
          setPreviewUrl(objectUrl);
          setPreviewStatus('ready');
        }
      } catch (error) {
        if (!active) return;
        setPreviewError(error.message || 'The preview could not be loaded.');
        setPreviewStatus('error');
      }
    })();

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [grant, meta, token]);

  async function handleUnlock(event) {
    event.preventDefault();
    if (!password) {
      setVerifyError('Enter the password to open this file.');
      return;
    }
    await verify(password);
  }

  async function handleDownload() {
    if (!grant || !meta || downloading) return;
    setDownloading(true);

    const downloadUrl = (value) =>
      `${API_BASE}/share/${encodeURIComponent(token)}/download?grant=${encodeURIComponent(value)}`;

    try {
      let activeGrant = grant;
      let response = await fetch(downloadUrl(activeGrant));

      // Grants are short-lived. Refresh a password-free grant and retry once.
      if (response.status === 401 && !meta.requiresPassword) {
        const freshGrant = await verify('');
        if (!freshGrant) return;
        activeGrant = freshGrant;
        response = await fetch(downloadUrl(activeGrant));
      }

      if (response.status === 401) {
        setGrant(null);
        setPreviewStatus('idle');
        setNeedsPassword(true);
        setVerifyError('Your access timed out. Enter the password again to download.');
        return;
      }

      if (!response.ok) {
        throw new Error(await responseMessage(response, 'The file could not be downloaded. Please try again.'));
      }

      const blob = await response.blob();
      saveBlob(blob, meta.file.name);
      setDownloadCount((count) => count + 1);
      toast.success('Download started.');
    } catch (error) {
      toast.error(error.message || 'The file could not be downloaded. Please try again.');
    } finally {
      setDownloading(false);
    }
  }

  if (status === 'loading') {
    return (
      <Shell>
        <div className="card mx-auto mt-4 max-w-xl px-6 py-14 text-center sm:mt-8">
          <div className="flex flex-col items-center gap-3 text-sm font-semibold text-muted">
            <Spinner size={26} />
            Checking your secure link…
          </div>
        </div>
      </Shell>
    );
  }

  if (status === 'error') {
    const info = describeLinkError(linkError.code, linkError.message);
    return (
      <Shell>
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="card mx-auto mt-4 max-w-lg px-6 py-10 text-center sm:mt-8 sm:px-10"
        >
          <span
            className="mx-auto mb-5 inline-flex h-14 w-14 items-center justify-center rounded-[19px] bg-[#fceae7] text-danger"
            aria-hidden="true"
          >
            <AlertCircle size={27} />
          </span>
          <p className="eyebrow">Link unavailable</p>
          <h1 className="mt-2 text-[23px] font-extrabold tracking-[-0.03em] text-ink">{info.title}</h1>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted">{info.message}</p>
          <div className="mt-6 flex flex-col-reverse justify-center gap-2.5 sm:flex-row">
            <Button variant="outline" icon={RefreshCw} onClick={loadMeta}>
              Try again
            </Button>
            <Link to="/" className="btn btn-primary btn-md">
              Go to Vaultly
            </Link>
          </div>
        </motion.div>
      </Shell>
    );
  }

  if (!meta) return null;

  const file = meta.file;

  // Access is not granted yet: password gate or automatic unlock in progress.
  if (!grant) {
    return (
      <Shell>
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="card mx-auto mt-4 max-w-xl overflow-hidden sm:mt-8"
        >
          <div className="flex items-center gap-4 border-b border-line bg-[#fbfaf7] px-5 py-5 sm:px-7">
            <FileTypeIcon type={file.type} size="lg" />
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-muted">Shared with you</p>
              <h1 className="mt-1 break-words text-[19px] font-extrabold leading-tight tracking-[-0.025em] text-ink">
                {file.name}
              </h1>
              <p className="mt-1 text-[12.5px] font-semibold text-muted">
                {file.typeLabel} · {formatBytes(file.size)} · from {meta.sharedBy}
              </p>
            </div>
          </div>

          <div className="px-5 py-6 sm:px-7">
            {verifying ? (
              <div className="flex flex-col items-center gap-3 py-6 text-sm font-semibold text-muted">
                <Spinner size={24} />
                Unlocking your secure access…
              </div>
            ) : needsPassword || meta.requiresPassword ? (
              <form onSubmit={handleUnlock} className="space-y-4" noValidate>
                <div className="flex items-start gap-3">
                  <span
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-brand-soft text-brand"
                    aria-hidden="true"
                  >
                    <Lock size={18} />
                  </span>
                  <div>
                    <p className="text-[15px] font-extrabold text-ink">This file is password protected</p>
                    <p className="mt-0.5 text-[13px] leading-relaxed text-muted">
                      Enter the password you received from {meta.sharedBy} to preview and download it.
                    </p>
                  </div>
                </div>

                {verifyError ? <InlineAlert tone="error">{verifyError}</InlineAlert> : null}

                <Field label="Password" htmlFor="share-unlock-password">
                  <PasswordInput
                    id="share-unlock-password"
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      if (verifyError) setVerifyError('');
                    }}
                    placeholder="Enter the password"
                    autoComplete="off"
                    autoFocus
                    maxLength={200}
                  />
                </Field>

                <Button type="submit" size="lg" icon={Lock} className="w-full" loading={verifying}>
                  Unlock file
                </Button>
              </form>
            ) : (
              <div className="space-y-4">
                {verifyError ? <InlineAlert tone="error">{verifyError}</InlineAlert> : null}
                <Button size="lg" icon={Lock} className="w-full" loading={verifying} onClick={() => verify('')}>
                  Unlock file
                </Button>
              </div>
            )}
          </div>
        </motion.div>
      </Shell>
    );
  }

  const kind = file.previewKind;

  return (
    <Shell>
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="overflow-hidden rounded-[26px] border border-line bg-white shadow-lift"
      >
        <div className="flex flex-col gap-4 px-5 pt-6 sm:flex-row sm:items-center sm:justify-between sm:px-7">
          <div className="flex min-w-0 items-center gap-4">
            <FileTypeIcon type={file.type} size="lg" />
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-muted">Shared with you</p>
              <h1 className="mt-1 break-words text-[19px] font-extrabold leading-tight tracking-[-0.025em] text-ink sm:text-[22px]">
                {file.name}
              </h1>
              <p className="mt-1 text-[12.5px] font-semibold text-muted">
                {file.typeLabel} · {formatBytes(file.size)} · from {meta.sharedBy}
              </p>
            </div>
          </div>
          <span className="badge badge-green w-fit shrink-0">
            <ShieldCheck size={12} aria-hidden="true" />
            Secure link
          </span>
        </div>

        {previewStatus === 'unsupported' ? (
          <div className="px-5 pt-5 sm:px-7">
            <div className="flex flex-col items-center justify-center rounded-[20px] border border-line bg-[#fbfaf7] px-6 py-9 text-center">
              <FileTypeIcon type={file.type} size="xl" className="mb-4" />
              <p className="text-sm font-extrabold text-ink">Preview is not available for this file type</p>
              <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-muted">
                Download the file to open it in its native app. It is still delivered over a secure connection.
              </p>
            </div>
          </div>
        ) : (
          <div className="px-5 pt-5 sm:px-7">
            <div
              className={`relative flex items-center justify-center overflow-hidden rounded-[20px] border border-line bg-[#f3f2ed] ${
                kind === 'audio' ? 'min-h-[180px]' : 'min-h-[240px]'
              }`}
            >
              {previewStatus === 'loading' || previewStatus === 'idle' ? (
                <div className="flex flex-col items-center gap-3 py-10 text-sm font-semibold text-muted">
                  <Spinner size={24} />
                  Preparing preview…
                </div>
              ) : null}

              {previewStatus === 'error' ? (
                <div className="flex max-w-xs flex-col items-center px-6 py-10 text-center">
                  <span
                    className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#fceae7] text-danger"
                    aria-hidden="true"
                  >
                    <AlertCircle size={22} />
                  </span>
                  <p className="text-sm font-bold text-ink">Preview unavailable</p>
                  <p className="mt-1 text-[13px] leading-relaxed text-muted">{previewError}</p>
                  <p className="mt-3 text-[12.5px] leading-relaxed text-muted">You can still download the file below.</p>
                </div>
              ) : null}

              {previewStatus === 'ready' && kind === 'image' ? (
                <img
                  src={previewUrl}
                  alt={file.name}
                  className="max-h-[56vh] w-auto max-w-full object-contain"
                />
              ) : null}

              {previewStatus === 'ready' && kind === 'pdf' ? (
                <iframe
                  title={`Preview of ${file.name}`}
                  src={`${previewUrl}#toolbar=0&navpanes=0&view=FitH`}
                  className="h-[56vh] min-h-[320px] w-full border-0 bg-white"
                />
              ) : null}

              {previewStatus === 'ready' && kind === 'video' ? (
                <video controls src={previewUrl} className="max-h-[56vh] w-full bg-black" preload="metadata">
                  Your browser cannot play this video.
                </video>
              ) : null}

              {previewStatus === 'ready' && kind === 'audio' ? (
                <div className="flex w-full max-w-sm flex-col items-center px-6 py-8 text-center">
                  <FileTypeIcon type="audio" size="xl" className="mb-4" />
                  <p className="mb-4 text-sm font-bold text-ink">Listen to {file.name}</p>
                  <audio controls src={previewUrl} className="w-full">
                    Your browser cannot play this audio file.
                  </audio>
                </div>
              ) : null}

              {previewStatus === 'ready' && kind === 'docx' ? (
                <div className="max-h-[56vh] min-h-[240px] w-full overflow-auto bg-white p-5 sm:p-7">
                  <div className="docx-preview mx-auto max-w-[760px]" dangerouslySetInnerHTML={{ __html: previewHtml }} />
                </div>
              ) : null}

              {previewStatus === 'ready' && kind === 'text' ? (
                <>
                  <pre className="max-h-[52vh] min-h-[240px] w-full overflow-auto whitespace-pre-wrap break-words p-5 font-mono text-[12.5px] leading-relaxed text-ink/85">
                    {previewText || 'This file is empty.'}
                  </pre>
                  {previewTruncated ? (
                    <span className="pointer-events-none absolute bottom-3 left-1/2 w-max max-w-[90%] -translate-x-1/2 rounded-full bg-ink/85 px-3 py-1.5 text-center text-[11px] font-bold text-white">
                      Showing the first 200 KB · download for the full file
                    </span>
                  ) : null}
                </>
              ) : null}
            </div>
          </div>
        )}

        <div className="flex flex-col gap-4 px-5 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-7">
          <dl className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px] font-semibold text-muted">
            <div className="flex items-center gap-1.5">
              <Clock3 size={14} aria-hidden="true" />
              {meta.expiresAt ? `Expires ${formatDateTime(meta.expiresAt)}` : 'Never expires'}
            </div>
            <div className="flex items-center gap-1.5">
              <Download size={14} aria-hidden="true" />
              {formatNumber(downloadCount)} {downloadCount === 1 ? 'download' : 'downloads'}
            </div>
            {meta.requiresPassword ? (
              <div className="flex items-center gap-1.5">
                <Lock size={13} aria-hidden="true" />
                Password protected
              </div>
            ) : null}
          </dl>

          <Button
            size="lg"
            icon={Download}
            loading={downloading}
            onClick={handleDownload}
            className="w-full shrink-0 sm:w-auto"
          >
            Download {formatBytes(file.size)}
          </Button>
        </div>
      </motion.div>
    </Shell>
  );
}
