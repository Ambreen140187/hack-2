'use client';

import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { isAuthenticated, getToken, getUserIdFromToken } from './auth';

interface AuthContextType {
  user: { id: string; name?: string } | null;
  loading: boolean;
  signIn: (token: string, name?: string) => void;
  signOut: () => void;
  checkAuthStatus: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<{ id: string; name?: string } | null>(null);
  const [loading, setLoading] = useState(true);

  const signIn = (token: string, name?: string) => {
    // Set the token in localStorage
    if (typeof window !== 'undefined') {
      localStorage.setItem('token', token);
      if (name) {
        localStorage.setItem('user_name', name);
      }
    }

    // Extract user info from token
    const userId = getUserIdFromToken();
    if (userId) {
      setUser({ id: userId, name });
    }
  };

  const signOut = () => {
    // Remove token from localStorage
    if (typeof window !== 'undefined') {
      localStorage.removeItem('token');
      localStorage.removeItem('user_name');
    }
    setUser(null);
  };

  const checkAuthStatus = async () => {
    setLoading(true);

    const token = getToken();
    if (token && !isAuthenticated()) {
      // Token exists but is expired, remove it
      signOut();
      setUser(null);
      setLoading(false);
      return;
    }

    if (token) {
      // Token exists and is valid, extract user info
      const userId = getUserIdFromToken();
      if (userId) {
        const name = typeof window !== 'undefined' ? localStorage.getItem('user_name') : null;
        setUser({ id: userId, name: name || undefined });
      }
    } else {
      setUser(null);
    }

    setLoading(false);
  };

  useEffect(() => {
    checkAuthStatus();

    // Listen for storage changes to sync auth state across tabs
    const handleStorageChange = () => {
      checkAuthStatus();
    };

    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  const value = {
    user,
    loading,
    signIn,
    signOut,
    checkAuthStatus,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}