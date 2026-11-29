import React from 'react';
import { useAuth } from '../../hooks/useAuth';
import PublicNavbar from '../home/PublicNavbar';
import TopNavbar from './TopNavbar';

export default function MainNavigation() {
  const { user } = useAuth();
  return user ? <TopNavbar /> : <PublicNavbar />;
}
