import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  createdAt: number;
}

const AUTH_STORAGE_KEY = 'okx_futures_auth_user_v1';

interface AuthContextValue {
  user: AuthUser | null;
  authModalOpen: boolean;
  authModalMode: 'login' | 'register';
  openAuthModal: (mode?: 'login' | 'register') => void;
  closeAuthModal: () => void;
  login: (email: string, password: string) => { ok: boolean; error?: string };
  register: (name: string, email: string, password: string) => { ok: boolean; error?: string };
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<AuthUser | null>(() => {
    try {
      const raw = localStorage.getItem(AUTH_STORAGE_KEY);
      if (raw) return JSON.parse(raw) as AuthUser;
    } catch {
      // ignore
    }
    return null;
  });

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');

  useEffect(() => {
    try {
      if (user) {
        localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user));
      } else {
        localStorage.removeItem(AUTH_STORAGE_KEY);
      }
    } catch {
      // ignore
    }
  }, [user]);

  const openAuthModal = useCallback((mode: 'login' | 'register' = 'login') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const login = useCallback((email: string, password: string) => {
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return { ok: false, error: 'Email không hợp lệ / Invalid email' };
    }
    if (password.length < 4) {
      return { ok: false, error: 'Mật khẩu tối thiểu 4 ký tự / Min 4 chars' };
    }
    const name = cleanEmail.split('@')[0];
    setUser({
      id: `UID-${Math.floor(10000000 + Math.random() * 90000000)}`,
      email: cleanEmail,
      name,
      createdAt: Date.now(),
    });
    setAuthModalOpen(false);
    return { ok: true };
  }, []);

  const register = useCallback((name: string, email: string, password: string) => {
    const cleanEmail = email.trim();
    const cleanName = name.trim() || cleanEmail.split('@')[0];
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return { ok: false, error: 'Email không hợp lệ / Invalid email' };
    }
    if (password.length < 4) {
      return { ok: false, error: 'Mật khẩu tối thiểu 4 ký tự / Min 4 chars' };
    }
    setUser({
      id: `UID-${Math.floor(10000000 + Math.random() * 90000000)}`,
      email: cleanEmail,
      name: cleanName,
      createdAt: Date.now(),
    });
    setAuthModalOpen(false);
    return { ok: true };
  }, []);

  const logout = useCallback(() => {
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        authModalOpen,
        authModalMode,
        openAuthModal,
        closeAuthModal,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
