import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { dbAPI } from "@/lib/db";
import type { Session, Profile } from "@/types/db";

interface AuthContextType {
  session: Session | null;
  profile: Profile | null;
  isAdmin: boolean;
  isOwner: boolean;
  isSuperOwner: boolean;
  impersonatorProfile: Profile | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  signOut: () => Promise<void>;
  claimAccount: (username: string, password: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
  exitImpersonation: () => void;
  impersonateUser: (targetId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [impersonatorProfile, setImpersonatorProfile] = useState<Profile | null>(null);

  const profile = session?.profile ?? null;
  const role = profile?.role ?? session?.user?.role ?? '';
  const isAdmin = ['admin', 'owner', 'super_owner'].includes(role);
  const isOwner = ['owner', 'super_owner'].includes(role);
  const isSuperOwner = role === 'super_owner';

  const refreshProfile = useCallback(async () => {
    try {
      const updatedSession = await dbAPI.getSession();
      setSession(updatedSession);
    } catch (error) {
      console.error('Failed to refresh profile:', error);
    }
  }, []);

  useEffect(() => {
    const initSession = async () => {
      try {
        const initialSession = await dbAPI.getSession();
        setSession(initialSession);
      } catch (error) {
        console.error('Failed to get session:', error);
        setSession(null);
      } finally {
        setLoading(false);
      }
    };

    initSession();

    const unsubscribe = dbAPI.onAuthStateChange((newSession) => {
      setSession(newSession);
      setLoading(false);
    });

    const handleDbUpdate = () => {
      dbAPI.getSession().then(setSession).catch(console.error);
    };
    window.addEventListener("classvault-db-update", handleDbUpdate);

    return () => {
      unsubscribe();
      window.removeEventListener("classvault-db-update", handleDbUpdate);
    };
  }, []);

  const login = async (username: string, password: string) => {
    const newSession = await dbAPI.login(username, password);
    setSession(newSession);
  };

  const logout = async () => {
    await dbAPI.logout();
    setSession(null);
    setImpersonatorProfile(null);
  };

  const claimAccount = async (username: string, password: string) => {
    const newSession = await dbAPI.claimAccount(username, password);
    setSession(newSession);
  };

  const impersonateUser = async (targetId: string) => {
    try {
      const targetProfile = await dbAPI.getProfile(targetId);
      if (!targetProfile) throw new Error('Target user not found');
      setImpersonatorProfile(profile);
      setSession(prev => prev ? {
        ...prev,
        profile: targetProfile,
        user: {
          ...prev.user,
          id: targetProfile.id,
          username: targetProfile.username,
          role: targetProfile.role as any,
          displayName: targetProfile.display_name || targetProfile.username,
        }
      } : null);
    } catch (error) {
      console.error('Impersonation failed:', error);
      throw error;
    }
  };

  const exitImpersonation = () => {
    setImpersonatorProfile(null);
    refreshProfile();
  };

  const value: AuthContextType = {
    session,
    profile,
    isAdmin,
    isOwner,
    isSuperOwner,
    impersonatorProfile,
    loading,
    login,
    logout,
    signOut: logout,
    claimAccount,
    refreshProfile,
    exitImpersonation,
    impersonateUser,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
