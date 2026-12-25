import { File, FileArchive, FileAudio, FileCode2, FileImage, FileSpreadsheet, FileText, FileVideo2, Presentation } from 'lucide-react';
import { TYPE_COLORS, TYPE_TINTS } from '../lib/fileMeta';
import { cx } from '../lib/format';

const ICONS = {
  pdf: FileText,
  doc: FileText,
  sheet: FileSpreadsheet,
  slides: Presentation,
  image: FileImage,
  archive: FileArchive,
  text: FileCode2,
  video: FileVideo2,
  audio: FileAudio,
  other: File,
};

const BOX_SIZES = {
  sm: 'h-8 w-8 rounded-[10px]',
  md: 'h-10 w-10 rounded-[13px]',
  lg: 'h-14 w-14 rounded-[18px]',
  xl: 'h-20 w-20 rounded-[24px]',
};

const ICON_SIZES = { sm: 16, md: 20, lg: 26, xl: 36 };

export function FileTypeIcon({ type = 'other', size = 'md', className = '' }) {
  const key = ICONS[type] ? type : 'other';
  const Icon = ICONS[key];
  return (
    <span
      className={cx('inline-flex shrink-0 items-center justify-center', BOX_SIZES[size] || BOX_SIZES.md, className)}
      style={{ backgroundColor: TYPE_TINTS[key], color: TYPE_COLORS[key] }}
      aria-hidden="true"
    >
      <Icon size={ICON_SIZES[size] || ICON_SIZES.md} strokeWidth={1.9} />
    </span>
  );
}
