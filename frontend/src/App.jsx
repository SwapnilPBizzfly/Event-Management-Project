import React from 'react';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import AppRoutes from './routes/AppRoutes';

export default function App() {
  return <ToastProvider><AuthProvider><ThemeProvider><AppRoutes/></ThemeProvider></AuthProvider></ToastProvider>;
}
