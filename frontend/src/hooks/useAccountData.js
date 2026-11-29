import { useCallback, useEffect, useState } from 'react';
import { profileSettingsService } from '../services/profileSettingsService';

// One loader shared by profile and settings pages. Organization data is only
// requested for the organizer role; participants never call that endpoint.
export function useAccountData(role) {
  const [state, setState] = useState({
    profile: null,
    preferences: null,
    overview: null,
    organization: null,
    loading: true,
    error: '',
  });

  const refresh = useCallback(async () => {
    setState((current) => ({ ...current, loading: true, error: '' }));
    try {
      const [profile, preferences, overview, organization] = await Promise.all([
        profileSettingsService.getProfile(),
        profileSettingsService.getPreferences(),
        profileSettingsService.getOverview().catch(() => null),
        role === 'ORGANIZER'
          ? profileSettingsService.getOrganization().catch(() => null)
          : Promise.resolve(null),
      ]);
      setState({ profile, preferences, overview, organization, loading: false, error: '' });
      return { profile, preferences, overview, organization };
    } catch (error) {
      setState((current) => ({ ...current, loading: false, error: error.message }));
      throw error;
    }
  }, [role]);

  useEffect(() => {
    refresh().catch(() => { /* The error is exposed in state. */ });
  }, [refresh]);

  return { ...state, refresh, setState };
}
