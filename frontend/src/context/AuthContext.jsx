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

  function persistSession(result) {
    localStorage.setItem('token', result.token);
    localStorage.setItem('user', JSON.stringify(result.user));
    setUser(result.user);
    return result.user;
  }

  // A password can be correct while 2FA is still required. In that case the
  // short-lived challenge is returned to the login screen instead of being
  // stored as a normal session.
  async function login(input) {
    const result = await authService.login(input);
    if (result.requiresTwoFactor) return result;
    return persistSession(result);
  }

  async function verifyTwoFactor(challengeToken, code) {
    return persistSession(await authService.verifyTwoFactor(challengeToken, code));
  }
  async function register(input) {
    return authService.register({ name: input.name, email: input.email, password: input.password });
  }
  async function registerOrganizer(input) {
    return authService.registerOrganizer({ name: input.name, email: input.email, password: input.password });
  }
  const logout = () => { localStorage.removeItem('token'); localStorage.removeItem('user'); setUser(null); };
  return <AuthContext.Provider value={{ user, setUser, loading, login, verifyTwoFactor, register, registerOrganizer, logout }}>{children}</AuthContext.Provider>;
}
