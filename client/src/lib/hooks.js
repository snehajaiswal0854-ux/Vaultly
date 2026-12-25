import { useEffect, useRef, useState } from 'react';

export function useDebouncedValue(value, delay = 350) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/** Run a callback whenever another part of the app changes files or shares. */
export function useFilesChanged(callback) {
  const ref = useRef(callback);
  useEffect(() => {
    ref.current = callback;
  }, [callback]);
  useEffect(() => {
    const handler = () => ref.current?.();
    window.addEventListener('vaultly:files-changed', handler);
    return () => window.removeEventListener('vaultly:files-changed', handler);
  }, []);
}

export function notifyFilesChanged() {
  window.dispatchEvent(new Event('vaultly:files-changed'));
}
