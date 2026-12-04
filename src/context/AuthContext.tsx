import React, { createContext, useContext, useState } from 'react';
import {
  bootstrapSuperAdmin,
  portalLogin,
  setSessionBearerToken,
  verifyPatientOtp,
  type SessionUser,
} from '../services/apiService';

interface AuthContextValue {
  user: SessionUser | null;
  loginWithPortalCredentials: (
    loginId: string,
    password: string,
    expectedRole: 'SUPER_ADMIN' | 'ADMIN' | 'STAFF' | 'DOCTOR'
  ) => Promise<SessionUser>;
  claimSuperAdminAccount: (payload: {
    loginId: string;
    displayName: string;
    email: string;
    password: string;
  }) => Promise<SessionUser>;
  loginPatientWithOtp: (
    phone: string,
    otp: string,
    displayName?: string
  ) => Promise<SessionUser>;
  updateLocalUser: (patch: Partial<SessionUser>) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);

  async function loginWithPortalCredentials(
    loginId: string,
    password: string,
    expectedRole: 'SUPER_ADMIN' | 'ADMIN' | 'STAFF' | 'DOCTOR'
  ): Promise<SessionUser> {
    const res = await portalLogin({ loginId, password, expectedRole });
    setSessionBearerToken(res.token);
    setUser(res.user);
    return res.user;
  }

  async function claimSuperAdminAccount(payload: {
    loginId: string;
    displayName: string;
    email: string;
    password: string;
  }): Promise<SessionUser> {
    const res = await bootstrapSuperAdmin(payload);
    setSessionBearerToken(res.token);
    setUser(res.user);
    return res.user;
  }

  async function loginPatientWithOtp(
    phone: string,
    otp: string,
    displayName?: string
  ): Promise<SessionUser> {
    const res = await verifyPatientOtp({ phone, otp, displayName });
    setSessionBearerToken(res.token);
    setUser(res.user);
    return res.user;
  }

  function updateLocalUser(patch: Partial<SessionUser>) {
    setUser((prev) => (prev ? { ...prev, ...patch } : prev));
  }

  function logout() {
    setSessionBearerToken(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loginWithPortalCredentials,
        claimSuperAdminAccount,
        loginPatientWithOtp,
        updateLocalUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
