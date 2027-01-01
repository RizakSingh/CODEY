import { createContext, useContext, useState, useCallback } from 'react';
import api from '../services/api';
import { waitForServer } from '../services/server';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const stored = localStorage.getItem('user');
    return stored ? JSON.parse(stored) : null;
  });

  const persist = (token, user) => {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
    setUser(user);
  };

  const signup = useCallback(async (name, email, password) => {
    await waitForServer();
    const { data } = await api.post('/auth/signup', { name, email, password });
    persist(data.token, data.user);
  }, []);

  const login = useCallback(async (email, password) => {
    await waitForServer();
    const { data } = await api.post('/auth/login', { email, password });
    persist(data.token, data.user);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, signup, login, logout }}>{children}</AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
