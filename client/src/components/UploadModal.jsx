import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { AlertCircle, Check, CheckCircle2, CloudUpload, Plus, RotateCcw, Upload, X } from 'lucide-react';
import { api, API_ORIGIN, getErrorMessage } from '../lib/api';
import { ALLOWED_EXTENSIONS_TEXT } from '../lib/fileMeta';
import { cx, formatBytes } from '../lib/format';
import { notifyFilesChanged } from '../lib/hooks';
import { useConfig } from '../context/ConfigContext';
import { useUpload } from '../context/UploadContext';
import { FileTypeIcon } from './FileTypeIcon';
import { Button, InlineAlert, Modal, Spinner } from './ui';

const EXT_TYPE = {
  pdf: 'pdf',
  doc: 'doc',
  docx: 'doc',
  xls: 'sheet',
  xlsx: 'sheet',
  ppt: 'slides',
  pptx: 'slides',
  jpg: 'image',
  jpeg: 'image',
  png: 'image',
  gif: 'image',
  webp: 'image',
  zip: 'archive',
  txt: 'text',
  csv: 'text',
  json: 'text',
  md: 'text',
  mp4: 'video',
  mp3: 'audio',
  wav: 'audio',
};

function typeForName(name) {
  const extension = String(name || '').toLowerCase().split('.').pop();
  return EXT_TYPE[extension] || 'other';
}

function makeId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function UploadModal() {
  const { open, closeUpload } = useUpload();
  const { config } = useConfig();
  const [items, setItems] = useState([]);
  const [phase, setPhase] = useState('pick');
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);

  const inputRef = useRef(null);
  const dragDepth = useRef(0);
  const controllers = useRef(new Map());
  const cancelAllRef = useRef(false);

  useEffect(() => {
    if (open) {
      setItems([]);
      setPhase('pick');
      setUploading(false);
      setDragging(false);
      dragDepth.current = 0;
      cancelAllRef.current = false;
      controllers.current.clear();
    }
  }, [open]);

  function validateFile(file) {
    const extension = String(file.name || '').toLowerCase().split('.').pop();
    const allowed = config.allowedExtensions || [];
    if (!file.name.includes('.') || !allowed.includes(extension)) {
      return 'This file type is not supported.';
    }
    if (file.size === 0) return 'This file is empty.';
    if (file.size > config.maxFileSizeBytes) {
      return `This file is larger than the ${config.maxFileSizeMb} MB limit.`;
    }
    return null;
  }

  function addFiles(fileList) {
    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;
    const next = incoming.map((file) => {
      const validationError = validateFile(file);
      return {
        id: makeId(),
        file,
        name: file.name,
        size: file.size,
        status: validationError ? 'error' : 'ready',
        invalid: Boolean(validationError),
        error: validationError,
        progress: 0,
        serverFile: null,
      };
    });
    setItems((previous) => [...previous, ...next]);
  }

  async function uploadOne(item) {
    const controller = new AbortController();
    controllers.current.set(item.id, controller);
    setItems((previous) =>
      previous.map((entry) =>
        entry.id === item.id ? { ...entry, status: 'uploading', progress: 0, error: null } : entry
      )
    );

    try {
      let response;
      if (API_ORIGIN) {
        const signatureResponse = await api.post(
          '/files/upload-signature',
          { originalName: item.name, size: item.file.size },
          { signal: controller.signal }
        );
        const signature = signatureResponse.data;
        const cloudForm = new FormData();
        cloudForm.append('file', item.file, item.name);
        cloudForm.append('api_key', signature.apiKey);
        cloudForm.append('timestamp', signature.timestamp);
        cloudForm.append('signature', signature.signature);
        cloudForm.append('public_id', signature.publicId);
        cloudForm.append('type', signature.type);
        const cloudResponse = await axios.post(
          `https://api.cloudinary.com/v1_1/${signature.cloudName}/${signature.resourceType}/upload`,
          cloudForm,
          {
            signal: controller.signal,
            timeout: 0,
            onUploadProgress: (event) => {
              if (!event.total) return;
              const progress = Math.min(95, Math.round((event.loaded / event.total) * 100));
              setItems((previous) =>
                previous.map((entry) => (entry.id === item.id ? { ...entry, progress } : entry))
              );
            },
          }
        );
        setItems((previous) =>
          previous.map((entry) => (entry.id === item.id ? { ...entry, progress: 98 } : entry))
        );
        response = await api.post(
          '/files/upload-finalize',
          {
            publicId: cloudResponse.data.public_id,
            resourceType: cloudResponse.data.resource_type,
            format: cloudResponse.data.format,
            bytes: cloudResponse.data.bytes,
            originalName: item.name,
          },
          { signal: controller.signal }
        );
      } else {
        const form = new FormData();
        form.append('file', item.file, item.name);
        response = await api.post('/files', form, {
          signal: controller.signal,
          timeout: 0,
          onUploadProgress: (event) => {
            if (!event.total) return;
            const progress = Math.min(99, Math.round((event.loaded / event.total) * 100));
            setItems((previous) =>
              previous.map((entry) => (entry.id === item.id ? { ...entry, progress } : entry))
            );
          },
        });
      }
      setItems((previous) =>
        previous.map((entry) =>
          entry.id === item.id
            ? { ...entry, status: 'done', progress: 100, serverFile: response.data.file }
            : entry
        )
      );
      return true;
    } catch (error) {
      const cancelled = axios.isCancel(error) || error?.code === 'ERR_CANCELED' || cancelAllRef.current;
      let message = cancelled ? 'Upload cancelled.' : getErrorMessage(error, 'Upload failed. Please try again.');
      // Cloudinary rejects damaged or wrongly named files before finalize. Give the user a clear reason
      // instead of the generic axios status text.
      if (!cancelled && error?.response && String(error?.config?.url || '').includes('api.cloudinary.com')) {
        message =
          error.response.status === 429
            ? 'Cloud storage is busy right now. Please wait a moment and try again.'
            : 'Cloud storage could not accept this file. Check that it is a genuine file and matches its extension.';
      }
      setItems((previous) =>
        previous.map((entry) =>
          entry.id === item.id
            ? { ...entry, status: cancelled ? 'cancelled' : 'error', error: message }
            : entry
        )
      );
      return false;
    } finally {
      controllers.current.delete(item.id);
    }
  }

  async function startUpload() {
    const queue = items.filter((item) => !item.invalid && ['ready', 'error', 'cancelled'].includes(item.status));
    if (queue.length === 0) return;

    cancelAllRef.current = false;
    setUploading(true);
    setPhase('uploading');

    let succeeded = 0;
    let nextIndex = 0;
    const worker = async () => {
      while (!cancelAllRef.current && nextIndex < queue.length) {
        const item = queue[nextIndex];
        nextIndex += 1;
        const ok = await uploadOne(item);
        if (ok) succeeded += 1;
      }
    };

    await Promise.all(Array.from({ length: Math.min(3, queue.length) }, () => worker()));

    setItems((previous) =>
      previous.map((entry) =>
        !entry.invalid && entry.status === 'ready'
          ? { ...entry, status: 'cancelled', error: 'Upload cancelled.' }
          : entry
      )
    );
    setUploading(false);
    setPhase('done');
    if (succeeded > 0) notifyFilesChanged();
  }

  function cancelUploads() {
    cancelAllRef.current = true;
    controllers.current.forEach((controller) => controller.abort());
  }

  function removeItem(id) {
    setItems((previous) => previous.filter((item) => item.id !== id));
  }

  function resetForMore() {
    setItems([]);
    setPhase('pick');
  }

  function handleClose() {
    if (uploading) return;
    closeUpload();
  }

  const uploadable = items.filter((item) => !item.invalid);
  const validReady = items.filter((item) => !item.invalid && item.status === 'ready').length;
  const doneCount = items.filter((item) => item.status === 'done').length;
  const failedCount = uploadable.filter((item) => ['error', 'cancelled'].includes(item.status)).length;
  const hasValid = uploadable.length > 0;

  const title = uploading ? 'Uploading your files' : phase === 'done' ? 'Upload summary' : 'Upload files';
  const description = uploading
    ? 'Keep this window open until every file finishes.'
    : phase === 'done'
      ? failedCount > 0
        ? 'Some files need another try. The rest are safely in your library.'
        : 'Everything is safely in your library.'
      : `Private library storage. Up to ${config.maxFileSizeMb} MB per file.`;

  let footer = null;
  if (uploading) {
    footer = (
      <>
        <p className="mr-auto hidden text-[12.5px] text-muted sm:block">You can cancel the uploads that are still running.</p>
        <Button variant="danger-soft" onClick={cancelUploads}>
          Cancel uploads
        </Button>
      </>
    );
  } else if (phase === 'done') {
    footer = (
      <>
        <p className="mr-auto text-[13px] font-bold text-ink">
          {doneCount} of {uploadable.length} uploaded
        </p>
        {failedCount > 0 ? (
          <Button variant="outline" icon={RotateCcw} onClick={startUpload}>
            Retry failed
          </Button>
        ) : (
          <Button variant="outline" icon={Plus} onClick={resetForMore}>
            Upload more
          </Button>
        )}
        <Button onClick={handleClose}>Done</Button>
      </>
    );
  } else {
    footer = (
      <>
        <Button variant="outline" onClick={handleClose}>
          Cancel
        </Button>
        <Button icon={Upload} onClick={startUpload} disabled={validReady === 0}>
          {validReady > 0 ? `Upload ${validReady} ${validReady === 1 ? 'file' : 'files'}` : 'Upload files'}
        </Button>
      </>
    );
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={title}
      description={description}
      size="lg"
      closeDisabled={uploading}
      footer={footer}
    >
      <input
        ref={inputRef}
        type="file"
        multiple
        className="hidden"
        accept={(config.allowedExtensions || []).map((extension) => `.${extension}`).join(',')}
        onChange={(event) => {
          addFiles(event.target.files);
          event.target.value = '';
        }}
      />

      {phase === 'pick' ? (
        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragEnter={(event) => {
            event.preventDefault();
            dragDepth.current += 1;
            setDragging(true);
          }}
          onDragOver={(event) => event.preventDefault()}
          onDragLeave={(event) => {
            event.preventDefault();
            dragDepth.current = Math.max(0, dragDepth.current - 1);
            if (dragDepth.current === 0) setDragging(false);
          }}
          onDrop={(event) => {
            event.preventDefault();
            dragDepth.current = 0;
            setDragging(false);
            addFiles(event.dataTransfer.files);
          }}
          className={cx(
            'flex cursor-pointer flex-col items-center justify-center rounded-[20px] border-2 border-dashed px-5 py-9 text-center outline-none transition-all duration-200 focus-visible:ring-2 focus-visible:ring-brand/40',
            dragging
              ? 'border-brand bg-brand-soft/70'
              : 'border-line-dark bg-[#fbfaf7] hover:border-brand/45 hover:bg-[#f8f7f2]'
          )}
        >
          <span
            className={cx(
              'mb-3 inline-flex h-14 w-14 items-center justify-center rounded-[18px] transition-transform duration-200',
              dragging ? 'scale-105 bg-brand text-white' : 'bg-white text-brand shadow-soft'
            )}
            aria-hidden="true"
          >
            <CloudUpload size={26} strokeWidth={1.8} />
          </span>
          <p className="text-[15px] font-extrabold tracking-tight text-ink">
            {dragging ? 'Drop your files here' : 'Drag and drop files here'}
          </p>
          <p className="mt-1 text-sm text-muted">
            or <span className="font-bold text-brand underline decoration-brand/30 underline-offset-2">browse from your device</span>
          </p>
          <p className="mt-4 max-w-sm text-[12px] leading-relaxed text-muted/85">
            {ALLOWED_EXTENSIONS_TEXT} · up to {config.maxFileSizeMb} MB each
          </p>
        </div>
      ) : null}

      {items.length > 0 ? (
        <div className={cx(phase === 'pick' && 'mt-4')}>
          <div className="mb-2.5 flex items-center justify-between gap-3">
            <p className="text-[12px] font-extrabold uppercase tracking-[0.12em] text-muted">
              {phase === 'done' ? 'Summary' : 'Selected files'} · {items.length}
            </p>
            {phase === 'pick' ? (
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12.5px] font-bold text-brand transition-colors hover:bg-brand-soft"
              >
                <Plus size={14} aria-hidden="true" />
                Add more
              </button>
            ) : null}
          </div>

          <ul className="space-y-2.5">
            {items.map((item) => (
              <li key={item.id} className="rounded-[16px] border border-line bg-white p-3">
                <div className="flex items-center gap-3">
                  <FileTypeIcon type={typeForName(item.name)} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-bold text-ink" title={item.name}>
                      {item.name}
                    </p>
                    <p className="mt-0.5 text-[12px] text-muted">
                      {formatBytes(item.size)}
                      {item.status === 'uploading' ? ` · ${item.progress}%` : ''}
                      {item.status === 'done' && item.serverFile && item.serverFile.name !== item.name
                        ? ` · Saved as ${item.serverFile.name}`
                        : ''}
                    </p>
                  </div>

                  {item.status === 'ready' && phase === 'pick' ? (
                    <button type="button" className="icon-btn" onClick={() => removeItem(item.id)} aria-label={`Remove ${item.name}`}>
                      <X size={17} aria-hidden="true" />
                    </button>
                  ) : null}
                  {item.status === 'uploading' ? (
                    <span className="flex items-center gap-2 text-[12.5px] font-bold text-brand">
                      <Spinner size={16} />
                      {item.progress > 0 ? `${item.progress}%` : 'Starting'}
                    </span>
                  ) : null}
                  {item.status === 'done' ? (
                    <span className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-brand">
                      <CheckCircle2 size={17} aria-hidden="true" />
                      Uploaded
                    </span>
                  ) : null}
                  {['error', 'cancelled'].includes(item.status) ? (
                    <span className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-danger">
                      {item.invalid ? <AlertCircle size={16} aria-hidden="true" /> : null}
                      {item.invalid ? 'Not added' : item.status === 'cancelled' ? 'Cancelled' : 'Failed'}
                    </span>
                  ) : null}
                </div>

                {item.status === 'uploading' ? (
                  <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-paper-2" aria-hidden="true">
                    <div
                      className="h-full rounded-full bg-brand transition-[width] duration-200"
                      style={{ width: `${Math.max(3, item.progress)}%` }}
                    />
                  </div>
                ) : null}

                {['error', 'cancelled'].includes(item.status) && item.error ? (
                  <p className="mt-2 rounded-[10px] bg-[#fdf3f1] px-3 py-2 text-[12px] leading-relaxed text-[#9c3a30]">
                    {item.error}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>

          {phase === 'done' && doneCount > 0 && failedCount === 0 ? (
            <InlineAlert tone="success" className="mt-4">
              All {doneCount} {doneCount === 1 ? 'file is' : 'files are'} ready. You can find them in My files.
            </InlineAlert>
          ) : null}
          {phase === 'done' && doneCount > 0 && failedCount > 0 ? (
            <InlineAlert tone="warning" className="mt-4">
              {doneCount} uploaded, {failedCount} {failedCount === 1 ? 'needs' : 'need'} another try.
            </InlineAlert>
          ) : null}
          {phase === 'done' && hasValid && doneCount === 0 && failedCount > 0 ? (
            <InlineAlert tone="error" className="mt-4">
              No files were uploaded. Check the messages above, then try again.
            </InlineAlert>
          ) : null}
        </div>
      ) : null}

      {phase === 'pick' && items.length === 0 ? (
        <div className="mt-3 flex items-start gap-2.5 text-[12.5px] leading-relaxed text-muted">
          <Check size={15} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
          <span>Your files stay private. Only you can open them, and only people you share a link with can download them.</span>
        </div>
      ) : null}
    </Modal>
  );
}
