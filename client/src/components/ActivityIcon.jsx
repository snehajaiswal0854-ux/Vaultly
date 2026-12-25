import {
  Download,
  KeyRound,
  Link2,
  Link2Off,
  Pencil,
  RotateCcw,
  Send,
  Settings2,
  Trash2,
  Upload,
} from 'lucide-react';
import { cx } from '../lib/format';

const ACTIVITY_META = {
  upload: { icon: Upload, tone: 'bg-[#e4f4ec] text-[#14624e]' },
  download: { icon: Download, tone: 'bg-[#e9f1fa] text-[#356391]' },
  share_download: { icon: Download, tone: 'bg-[#edecfb] text-[#5148a0]' },
  share_created: { icon: Link2, tone: 'bg-[#e4f4ec] text-[#14624e]' },
  share_updated: { icon: Settings2, tone: 'bg-[#fbf0dc] text-[#966216]' },
  share_revoked: { icon: Link2Off, tone: 'bg-[#eef0ee] text-[#5f6d68]' },
  share_sent: { icon: Send, tone: 'bg-[#e9f1fa] text-[#356391]' },
  file_renamed: { icon: Pencil, tone: 'bg-[#fbf0dc] text-[#966216]' },
  file_deleted: { icon: Trash2, tone: 'bg-[#fceae7] text-[#b54338]' },
  file_restored: { icon: RotateCcw, tone: 'bg-[#e4f4ec] text-[#14624e]' },
  file_purged: { icon: Trash2, tone: 'bg-[#fceae7] text-[#b54338]' },
  trash_emptied: { icon: Trash2, tone: 'bg-[#fceae7] text-[#b54338]' },
  password_changed: { icon: KeyRound, tone: 'bg-[#fbf0dc] text-[#966216]' },
};

export function ActivityIcon({ type, size = 'md', className = '' }) {
  const meta = ACTIVITY_META[type] || { icon: Link2, tone: 'bg-[#eef0ee] text-[#5f6d68]' };
  const Icon = meta.icon;
  return (
    <span
      className={cx(
        'inline-flex shrink-0 items-center justify-center rounded-full',
        size === 'sm' ? 'h-8 w-8' : 'h-9 w-9',
        meta.tone,
        className
      )}
      aria-hidden="true"
    >
      <Icon size={size === 'sm' ? 14 : 16} strokeWidth={2} />
    </span>
  );
}
