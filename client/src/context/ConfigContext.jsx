import { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api';

const DEFAULT_CONFIG = {
  maxFileSizeBytes: 50 * 1024 * 1024,
  maxFileSizeMb: 50,
  trashRetentionDays: 30,
  allowedExtensions: [
    'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'jpg', 'jpeg', 'png', 'gif', 'webp',
    'zip', 'txt', 'csv', 'json', 'md', 'mp4', 'mp3', 'wav',
  ],
  emailConfigured: false,
  storageProvider: 'local',
};

const ConfigContext = createContext({ config: DEFAULT_CONFIG, ready: false });

export function ConfigProvider({ children }) {
  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .get('/meta')
      .then((response) => {
        if (active) setConfig({ ...DEFAULT_CONFIG, ...response.data });
      })
      .catch(() => {
        /* The defaults match the server defaults, so the UI still works. */
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  return <ConfigContext.Provider value={{ config, ready }}>{children}</ConfigContext.Provider>;
}

export function useConfig() {
  return useContext(ConfigContext);
}
