import { Link } from 'react-router-dom';
import { cx } from '../lib/format';

export function Logo({ light = false, to = '/', className = '', onClick }) {
  const content = (
    <>
      <span
        className={cx(
          'relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px]',
          light ? 'bg-lime text-ink' : 'bg-ink text-white'
        )}
      >
        <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5.5 8 12 4.2 18.5 8v8L12 19.8 5.5 16V8Z" />
          <path d="m5.5 8 6.5 3.7L18.5 8M12 11.7v8.1" />
        </svg>
        <span className={cx('absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full', light ? 'bg-white' : 'bg-lime')} />
      </span>
      <span className={cx('text-[22px] font-extrabold leading-none tracking-[-0.055em]', light ? 'text-white' : 'text-ink')}>
        vaultly<span className="text-lime">.</span>
      </span>
    </>
  );

  const classes = cx('inline-flex items-center gap-2.5 rounded-lg focus-visible:ring-2 focus-visible:ring-lime/70', className);
  if (!to) {
    return (
      <span className={classes} aria-label="Vaultly">
        {content}
      </span>
    );
  }
  return (
    <Link to={to} className={classes} aria-label="Vaultly home" onClick={onClick}>
      {content}
    </Link>
  );
}
