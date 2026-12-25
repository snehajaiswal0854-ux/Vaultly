import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, tokenStore } from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [initializing, setInitializing] = useState(true);
  const userRef = useRef(null);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const clearSession = useCallback(() => {
    tokenStore.clear();
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    if (!tokenStore.get()) return null;
    try {
      const response = await api.get('/auth/me');
      setUser(response.data.user);
      return response.data.user;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!tokenStore.get()) {
        if (active) setInitializing(false);
        return;
      }
      try {
        const response = await api.get('/auth/me');
        if (active) setUser(response.data.user);
      } catch {
        tokenStore.clear();
        if (active) setUser(null);
      } finally {
        if (active) setInitializing(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onExpired = () => clearSession();
    const onFilesChanged = () => {
      if (userRef.current) refreshUser();
    };
    window.addEventListener('vaultly:session-expired', onExpired);
    window.addEventListener('vaultly:files-changed', onFilesChanged);
    return () => {
      window.removeEventListener('vaultly:session-expired', onExpired);
      window.removeEventListener('vaultly:files-changed', onFilesChanged);
    };
  }, [clearSession, refreshUser]);

  const login = useCallback(async (email, password) => {
    const response = await api.post('/auth/login', { email, password });
    tokenStore.set(response.data.token);
    setUser(response.data.user);
    return response.data.user;
  }, []);

  const register = useCallback(async (name, email, password) => {
    const response = await api.post('/auth/register', { name, email, password });
    tokenStore.set(response.data.token);
    setUser(response.data.user);
    return response.data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      /* Clear the local session even when the server cannot be reached. */
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const setSession = useCallback((token, nextUser) => {
    if (token) tokenStore.set(token);
    setUser(nextUser);
  }, []);

  const updateUser = useCallback((nextUser) => {
    setUser(nextUser);
  }, []);

  const value = useMemo(
    () => ({ user, initializing, login, register, logout, refreshUser, updateUser, setSession }),
    [user, initializing, login, register, logout, refreshUser, updateUser, setSession]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
