import React, { createContext, useEffect, useState } from 'react';
import { authService } from '../services/authService';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('user') || 'null'); } catch { return null; }
  });
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem('token')));

  useEffect(() => {
    if (!localStorage.getItem('token')) return;
    authService.me()
      .then((currentUser) => { setUser(currentUser); localStorage.setItem('user', JSON.stringify(currentUser)); })
      .catch(() => { localStorage.removeItem('token'); localStorage.removeItem('user'); setUser(null); })
      .finally(() => setLoading(false));
  }, []);

  async function login(input) {
    const result = await authService.login(input);
    localStorage.setItem('token', result.token);
    localStorage.setItem('user', JSON.stringify(result.user));
    setUser(result.user);
    return result.user;
  }
  async function register(input) {
    return authService.register({ name: input.name, email: input.email, password: input.password });
  }
  async function registerOrganizer(input) {
    return authService.registerOrganizer({ name: input.name, email: input.email, password: input.password });
  }
  const logout = () => { localStorage.removeItem('token'); localStorage.removeItem('user'); setUser(null); };
  return <AuthContext.Provider value={{ user, setUser, loading, login, register, registerOrganizer, logout }}>{children}</AuthContext.Provider>;
}
