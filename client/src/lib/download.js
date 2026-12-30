import { api, getErrorMessage } from './api';

export function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename || 'download';
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}

export async function downloadOwnedFile(file) {
  try {
    const response = await api.get(`/files/${file.id}/download`, { responseType: 'blob', timeout: 0 });
    saveBlob(response.data, file.name);
  } catch (error) {
    // Blob error responses hide the JSON message. Decode it so the toast is useful.
    if (error.response?.data instanceof Blob) {
      try {
        const parsed = JSON.parse(await error.response.data.text());
        error.response.data = parsed;
      } catch {
        /* keep original error */
      }
    }
    throw new Error(getErrorMessage(error, 'The file could not be downloaded. Please try again.'));
  }
}

export async function copyToClipboard(text) {
  const value = String(text || '');
  if (!value) return false;

  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    /* fall through to the legacy method */
  }

  try {
    const area = document.createElement('textarea');
    area.value = value;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '0';
    area.style.left = '-9999px';
    area.style.fontSize = '16px';
    document.body.appendChild(area);
    area.focus({ preventScroll: true });
    area.select();
    area.setSelectionRange(0, value.length);
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

/** Use the canonical public share URL from the API when present, so copied links open in any browser. */
export function getShareUrl(share) {
  if (share?.url) return share.url;
  return `${window.location.origin}/share/${share?.token || ''}`;
}
