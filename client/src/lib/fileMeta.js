export const TYPE_COLORS = {
  pdf: '#c6544a',
  doc: '#3b6fa8',
  sheet: '#1e7a55',
  slides: '#b8731a',
  image: '#5b6bb5',
  archive: '#9a6b3f',
  text: '#5d6b66',
  video: '#a34c7c',
  audio: '#147d7d',
  other: '#7b8782',
};

export const TYPE_TINTS = {
  pdf: '#fbedea',
  doc: '#eaf2fa',
  sheet: '#e4f3eb',
  slides: '#fbf1de',
  image: '#eceffb',
  archive: '#f5ece3',
  text: '#ecf0ee',
  video: '#f8eaf1',
  audio: '#e2f3f3',
  other: '#eef0ee',
};

export const TYPE_FILTERS = [
  { key: 'all', label: 'All files' },
  { key: 'pdf', label: 'PDFs' },
  { key: 'doc', label: 'Documents' },
  { key: 'sheet', label: 'Spreadsheets' },
  { key: 'slides', label: 'Presentations' },
  { key: 'image', label: 'Images' },
  { key: 'archive', label: 'Archives' },
  { key: 'text', label: 'Text' },
  { key: 'video', label: 'Video' },
  { key: 'audio', label: 'Audio' },
];

export const SORT_OPTIONS = [
  { value: 'createdAt:desc', label: 'Newest first' },
  { value: 'createdAt:asc', label: 'Oldest first' },
  { value: 'name:asc', label: 'Name A–Z' },
  { value: 'name:desc', label: 'Name Z–A' },
  { value: 'size:desc', label: 'Largest first' },
  { value: 'size:asc', label: 'Smallest first' },
];

export const ALLOWED_EXTENSIONS_TEXT = 'PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, JPG, JPEG, PNG, GIF, WEBP, ZIP, TXT, CSV, JSON, MD, MP4, MP3, WAV';
