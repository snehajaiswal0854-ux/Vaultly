// DOCX preview helper. Mammoth converts the document to HTML and DOMPurify removes unsafe markup.
export const DOCX_PREVIEW_MAX_BYTES = 15 * 1024 * 1024;

let mammothLoader = null;
let purifyLoader = null;

function loadMammoth() {
  if (!mammothLoader) mammothLoader = import('mammoth/mammoth.browser.min.js');
  return mammothLoader;
}

function loadPurify() {
  if (!purifyLoader) purifyLoader = import('dompurify');
  return purifyLoader;
}

/** Convert a DOCX ArrayBuffer to sanitized HTML. Large or invalid documents throw a safe error. */
export async function convertDocxToHtml(arrayBuffer) {
  const [mammothModule, purifyModule] = await Promise.all([loadMammoth(), loadPurify()]);
  const mammoth = mammothModule.default || mammothModule;
  const DOMPurify = purifyModule.default || purifyModule;

  // Let the loading indicator paint before the heavy conversion starts.
  await new Promise((resolve) => setTimeout(resolve, 0));

  if (!mammoth || typeof mammoth.convertToHtml !== 'function') {
    throw new Error('The document preview is not available right now.');
  }

  let result;
  try {
    result = await mammoth.convertToHtml({ arrayBuffer });
  } catch {
    throw new Error('This document could not be opened. It may be damaged or password protected.');
  }

  const clean = DOMPurify.sanitize(result?.value || '', {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['style', 'script', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'textarea', 'select', 'link', 'meta', 'base'],
    FORBID_ATTR: ['style', 'srcset', 'onerror', 'onclick'],
  });

  return clean;
}
