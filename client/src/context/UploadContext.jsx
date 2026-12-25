import { createContext, useCallback, useContext, useMemo, useState } from 'react';

const UploadContext = createContext(null);

export function UploadProvider({ children }) {
  const [open, setOpen] = useState(false);
  const openUpload = useCallback(() => setOpen(true), []);
  const closeUpload = useCallback(() => setOpen(false), []);

  const value = useMemo(() => ({ open, openUpload, closeUpload }), [open, openUpload, closeUpload]);
  return <UploadContext.Provider value={value}>{children}</UploadContext.Provider>;
}

export function useUpload() {
  const context = useContext(UploadContext);
  if (!context) throw new Error('useUpload must be used inside UploadProvider');
  return context;
}
