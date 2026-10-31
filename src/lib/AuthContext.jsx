import React, { createContext, useState, useContext, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { supabase } from '@/lib/supabaseClient';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [isLoadingPublicSettings, setIsLoadingPublicSettings] = useState(true);
  const [authError, setAuthError] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [appPublicSettings, setAppPublicSettings] = useState(null);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [maintenanceMessage, setMaintenanceMessage] = useState('');

  useEffect(() => {
    checkAppState();
  }, []);

  const checkAppState = async () => {
    setIsLoadingPublicSettings(true);
    setIsLoadingAuth(true);
    setAuthError(null);

    // Public app metadata is useful, but it must never prevent Supabase from
    // restoring a valid session (especially after an email confirmation link).
    const settingsRequest = Promise.resolve()
      .then(() => base44.app.getPublicSettings())
      .then((publicSettings) => setAppPublicSettings(publicSettings))
      .catch((appError) => {
        console.error('Public app settings could not be loaded:', appError);
        if (appError?.status === 403 && appError?.data?.extra_data?.reason === 'user_not_registered') {
          setAuthError({
            type: 'user_not_registered',
            message: 'User not registered for this app',
          });
        }
      });

    try {
      // Supabase waits for URL-session initialization / PKCE exchange here.
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;

      if (data.session) {
        await checkUserAuth();
      } else {
        setUser(null);
        setIsAuthenticated(false);
        setIsLoadingAuth(false);
        setAuthChecked(true);
      }
    } catch (error) {
      console.error('Supabase session restoration failed:', error);
      setUser(null);
      setIsAuthenticated(false);
      setIsLoadingAuth(false);
      setAuthChecked(true);
      setAuthError({
        type: error?.status === 401 || error?.status === 403 ? 'auth_required' : 'unknown',
        message: error?.message || 'Unable to restore your session',
      });
    } finally {
      await settingsRequest;
      setIsLoadingPublicSettings(false);
    }
  };

  const checkUserAuth = async () => {
    try {
      setIsLoadingAuth(true);
      const currentUser = await base44.auth.me();
      if (currentUser.role === 'banned') {
        setAuthError({ type: 'banned', message: 'Your account has been banned' });
        setIsAuthenticated(false);
        setIsLoadingAuth(false);
        setAuthChecked(true);
        return;
      }
      if (currentUser.deleted) {
        setAuthError({ type: 'deleted', message: 'Your account has been deleted' });
        setIsAuthenticated(false);
        setIsLoadingAuth(false);
        setAuthChecked(true);
        base44.auth.logout();
        return;
      }
      setUser(currentUser);
      setIsAuthenticated(true);
      setAuthError(null);
      setIsLoadingAuth(false);
      setAuthChecked(true);

      try {
        const page = await base44.entities.PlatformSettings.filter({}, { limit: 1 });
        const settings = page.items?.[0];
        setMaintenanceMode(!!settings?.maintenance_mode);
        setMaintenanceMessage(settings?.maintenance_message || '');
      } catch {
        // Maintenance settings are non-critical to authentication.
      }
    } catch (error) {
      console.error('User auth check failed:', error);
      setIsLoadingAuth(false);
      setIsAuthenticated(false);
      setAuthChecked(true);
      if (error?.status === 401 || error?.status === 403) {
        setAuthError({ type: 'auth_required', message: 'Authentication required' });
      }
    }
  };

  const logout = (shouldRedirect = true) => {
    setUser(null);
    setIsAuthenticated(false);
    setAuthError(null);
    if (shouldRedirect) {
      base44.auth.logout(window.location.href);
    } else {
      base44.auth.logout();
    }
  };

  const navigateToLogin = () => {
    base44.auth.redirectToLogin(window.location.href);
  };

  return (
    <AuthContext.Provider value={{
      user,
      isAuthenticated,
      isLoadingAuth,
      isLoadingPublicSettings,
      authError,
      appPublicSettings,
      authChecked,
      maintenanceMode,
      maintenanceMessage,
      logout,
      navigateToLogin,
      checkUserAuth,
      checkAppState,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
