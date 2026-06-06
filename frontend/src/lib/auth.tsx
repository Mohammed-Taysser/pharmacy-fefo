import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';

import { api, hasSession, setTokens } from './api';
import type { AuthTokens, UserProfile } from './types';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  login: (tenantSlug: string, email: string, password: string) => Promise<void>;
  signup: (body: {
    pharmacyName: string;
    fullName: string;
    email: string;
    password: string;
  }) => Promise<string>;
  acceptInvite: (
    token: string,
    fullName: string,
    password: string
  ) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!hasSession()) {
      setLoading(false);
      return;
    }
    api
      .me()
      .then(setUser)
      .catch(() => setTokens(null, null))
      .finally(() => setLoading(false));
  }, []);

  const apply = (tokens: AuthTokens) =>
    setTokens(tokens.accessToken, tokens.refreshToken);

  const login = async (tenantSlug: string, email: string, password: string) => {
    apply(await api.login({ tenantSlug, email, password }));
    setUser(await api.me());
  };

  const signup: AuthContextValue['signup'] = async (body) => {
    const tokens = await api.signup(body);
    apply(tokens);
    setUser(await api.me());
    return tokens.tenantSlug ?? '';
  };

  const acceptInvite: AuthContextValue['acceptInvite'] = async (
    token,
    fullName,
    password
  ) => {
    apply(await api.acceptInvite({ token, fullName, password }));
    setUser(await api.me());
  };

  const logout = async () => {
    const refresh = localStorage.getItem('pf_refresh');
    try {
      if (refresh) await api.logout(refresh);
    } catch {
      // ignore — clearing local state is what matters
    }
    setTokens(null, null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, login, signup, acceptInvite, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
