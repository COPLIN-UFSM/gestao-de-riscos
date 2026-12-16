import React, { createContext, useCallback, useContext, useState } from 'react';
import {
  clearAuthData,
  getAuthValue,
  getRememberMe,
  setAuthValue,
  updateRememberMe as persistRememberMe,
} from '../services/authStorage';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [rememberMe, setRememberMeState] = useState(getRememberMe);
  const [user, setUserState] = useState(() => {
    try {
      const stored = getAuthValue('@SIGR:user');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  const updateUser = useCallback((novoUsuario) => {
    setUserState(novoUsuario);
    setAuthValue('@SIGR:user', JSON.stringify(novoUsuario));
  }, []);

  const setToken = useCallback((token) => {
    setAuthValue('@SIGR:token', token);
  }, []);

  const setRememberMe = useCallback((value) => {
    persistRememberMe(value);
    setRememberMeState(value);
  }, []);

  const logout = useCallback(() => {
    setUserState(null);
    clearAuthData();
  }, []);

  return (
    <AuthContext.Provider value={{ user, updateUser, setToken, rememberMe, setRememberMe, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth deve ser usado dentro de um AuthProvider');
  }
  return context;
}
