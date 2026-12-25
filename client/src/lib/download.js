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
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the legacy method */
  }

  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.left = '-9999px';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

export function getShareUrl(share) {
  return `${window.location.origin}/share/${share.token}`;
}
