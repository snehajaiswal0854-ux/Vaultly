import { useEffect, useState } from 'react';
import { AlertCircle, Download, Pencil, Share2, Trash2 } from 'lucide-react';
import { api, getErrorMessage } from '../lib/api';
import { DOCX_PREVIEW_MAX_BYTES, convertDocxToHtml } from '../lib/docx';
import { formatBytes, formatDateTime, formatNumber } from '../lib/format';
import { FileTypeIcon } from './FileTypeIcon';
import { Button, Modal, Spinner } from './ui';

const TEXT_PREVIEW_BYTES = 200_000;

export function FilePreviewModal({ file, open, onClose, onDownload, onShare, onRename, onDelete }) {
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [mediaUrl, setMediaUrl] = useState(null);
  const [text, setText] = useState('');
  const [docxHtml, setDocxHtml] = useState('');
  const [truncated, setTruncated] = useState(false);

  useEffect(() => {
    if (!open || !file) return undefined;

    let active = true;
    let objectUrl = null;
    setError('');
    setMediaUrl(null);
    setText('');
    setDocxHtml('');
    setTruncated(false);

    if (!file.previewKind) {
      setStatus('unsupported');
      return undefined;
    }

    setStatus('loading');

    (async () => {
      try {
        if (file.previewKind === 'text') {
          const response = await api.get(`/files/${file.id}/preview`, {
            responseType: 'text',
            headers: { Range: `bytes=0-${TEXT_PREVIEW_BYTES - 1}` },
            transformResponse: [(data) => data],
          });
          if (!active) return;
          setText(typeof response.data === 'string' ? response.data : String(response.data ?? ''));
          setTruncated(file.size > TEXT_PREVIEW_BYTES);
          setStatus('ready');
        } else if (file.previewKind === 'docx') {
          if (file.size > DOCX_PREVIEW_MAX_BYTES) {
            if (!active) return;
            setError('This document is too large to preview here. Download it to open it in Word.');
            setStatus('error');
            return;
          }
          const response = await api.get(`/files/${file.id}/preview`, { responseType: 'blob' });
          if (!active) return;
          const html = await convertDocxToHtml(await response.data.arrayBuffer());
          if (!active) return;
          if (!html.trim()) {
            setError('This document has no content that Vaultly can show. Download it to view it.');
            setStatus('error');
            return;
          }
          setDocxHtml(html);
          setStatus('ready');
        } else {
          const response = await api.get(`/files/${file.id}/preview`, { responseType: 'blob', timeout: 0 });
          objectUrl = URL.createObjectURL(response.data);
          if (!active) {
            URL.revokeObjectURL(objectUrl);
            return;
          }
          setMediaUrl(objectUrl);
          setStatus('ready');
        }
      } catch (requestError) {
        if (!active) return;
        let blobMessage = '';
        if (requestError?.response?.data instanceof Blob) {
          try {
            const parsed = JSON.parse(await requestError.response.data.text());
            blobMessage = parsed?.message || '';
          } catch {
            /* keep the original error */
          }
        }
        setError(blobMessage || requestError?.message || getErrorMessage(requestError, 'The preview could not be loaded.'));
        setStatus('error');
      }
    })();

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [open, file?.id]);

  if (!file) return null;

  const kind = file.previewKind;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={file.name}
      description={`${file.typeLabel} · ${formatBytes(file.size)}`}
      size="2xl"
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(250px,0.8fr)]">
        <div className="relative flex min-h-[260px] items-center justify-center overflow-hidden rounded-[20px] border border-line bg-[#f3f2ed] lg:min-h-[460px] lg:max-h-[68vh]">
          {status === 'loading' ? (
            <div className="flex flex-col items-center gap-3 text-sm font-semibold text-muted">
              <Spinner size={24} />
              Preparing preview…
            </div>
          ) : null}

          {status === 'error' ? (
            <div className="flex max-w-xs flex-col items-center px-6 text-center">
              <span className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#fceae7] text-danger">
                <AlertCircle size={22} aria-hidden="true" />
              </span>
              <p className="text-sm font-bold text-ink">Preview unavailable</p>
              <p className="mt-1 text-[13px] leading-relaxed text-muted">{error}</p>
            </div>
          ) : null}

          {status === 'unsupported' ? (
            <div className="flex max-w-xs flex-col items-center px-6 text-center">
              <FileTypeIcon type={file.type} size="xl" className="mb-4" />
              <p className="text-sm font-extrabold text-ink">Preview isn’t available for this type</p>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
                Download the file to open it in its native app. Its details are still available here.
              </p>
            </div>
          ) : null}

          {status === 'ready' && kind === 'image' ? (
            <img src={mediaUrl} alt={file.name} className="max-h-[65vh] w-auto max-w-full object-contain" />
          ) : null}

          {status === 'ready' && kind === 'pdf' ? (
            <iframe title={`Preview of ${file.name}`} src={`${mediaUrl}#toolbar=0&navpanes=0&view=FitH`} className="h-[58vh] min-h-[320px] w-full border-0 bg-white" />
          ) : null}

          {status === 'ready' && kind === 'video' ? (
            <video controls src={mediaUrl} className="max-h-[62vh] w-full bg-black" preload="metadata">
              Your browser cannot play this video.
            </video>
          ) : null}

          {status === 'ready' && kind === 'audio' ? (
            <div className="flex w-full max-w-sm flex-col items-center px-6 text-center">
              <FileTypeIcon type="audio" size="xl" className="mb-5" />
              <p className="mb-4 text-sm font-bold text-ink">Listen to {file.name}</p>
              <audio controls src={mediaUrl} className="w-full">
                Your browser cannot play this audio file.
              </audio>
            </div>
          ) : null}

          {status === 'ready' && kind === 'docx' ? (
            <div className="h-[55vh] min-h-[320px] w-full overflow-auto bg-white p-5 sm:p-7">
              <div className="docx-preview mx-auto max-w-[760px]" dangerouslySetInnerHTML={{ __html: docxHtml }} />
            </div>
          ) : null}

          {status === 'ready' && kind === 'text' ? (
            <>
              <pre className="h-[55vh] w-full overflow-auto whitespace-pre-wrap break-words p-5 font-mono text-[12.5px] leading-relaxed text-ink/85">
                {text || 'This file is empty.'}
              </pre>
              {truncated ? (
                <span className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-ink/85 px-3 py-1.5 text-[11px] font-bold text-white">
                  Showing the first 200 KB · download for the full file
                </span>
              ) : null}
            </>
          ) : null}
        </div>

        <aside className="min-w-0">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-muted">File details</p>
          <dl className="mt-2">
            {[
              ['Type', `${file.typeLabel} (.${file.extension})`],
              ['Size', formatBytes(file.size)],
              ['Uploaded', formatDateTime(file.createdAt)],
              ['Storage location', file.storageLocation],
              ['Downloads', formatNumber(file.downloads)],
            ].map(([label, value]) => (
              <div key={label} className="flex items-start justify-between gap-4 border-b border-line py-3 text-[13px]">
                <dt className="shrink-0 text-muted">{label}</dt>
                <dd className="max-w-[62%] break-words text-right font-bold text-ink">{value}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-5 space-y-2.5">
            {onDownload ? (
              <Button icon={Download} className="w-full" onClick={() => onDownload(file)}>
                Download file
              </Button>
            ) : null}
            {onShare ? (
              <Button variant="outline" icon={Share2} className="w-full" onClick={() => onShare(file)}>
                Share file
              </Button>
            ) : null}
            {onRename || onDelete ? (
              <div className="flex gap-2.5 pt-1">
                {onRename ? (
                  <Button variant="outline" size="sm" icon={Pencil} className="flex-1" onClick={() => onRename(file)}>
                    Rename
                  </Button>
                ) : null}
                {onDelete ? (
                  <Button variant="danger-soft" size="sm" icon={Trash2} className="flex-1" onClick={() => onDelete(file)}>
                    Trash
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
        </aside>
      </div>
    </Modal>
  );
}
