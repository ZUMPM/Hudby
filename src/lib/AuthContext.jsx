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
  const [mfaRequired, setMfaRequired] = useState(false);
  const [mfaFactors, setMfaFactors] = useState([]);
  const [mfaCheckError, setMfaCheckError] = useState('');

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
        setMfaRequired(false);
        setMfaFactors([]);
        setMfaCheckError('');
        setIsLoadingAuth(false);
        setAuthChecked(true);
      }
    } catch (error) {
      console.error('Supabase session restoration failed:', error);
      setUser(null);
      setIsAuthenticated(false);
      setMfaRequired(false);
      setMfaFactors([]);
      setMfaCheckError('');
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
      const [{ data: authData, error: authUserError }, currentUser] = await Promise.all([
        supabase.auth.getUser(),
        base44.auth.me(),
      ]);
      if (authUserError || !authData?.user) {
        throw authUserError || new Error('Unable to verify the current account.');
      }
      if (!currentUser || currentUser.id !== authData.user.id) {
        throw new Error('The authenticated account session did not match.');
      }
      const secureDeleted = authData.user.app_metadata?.deleted === true;
      const legacyDeleted = authData.user.app_metadata?.deleted === undefined && currentUser.deleted === true;
      if (secureDeleted || legacyDeleted) {
        setAuthError({ type: 'deleted', message: 'Your account has been deleted' });
        setIsAuthenticated(false);
        setIsLoadingAuth(false);
        setAuthChecked(true);
        base44.auth.logout();
        return;
      }
      const currentRole = authData.user.app_metadata?.role ?? currentUser.role;
      if (currentRole === 'banned') {
        setAuthError({ type: 'banned', message: 'Your account has been banned' });
        setIsAuthenticated(false);
        setIsLoadingAuth(false);
        setAuthChecked(true);
        return;
      }
      // Check Supabase MFA state before releasing the authenticated application.
      // A failed security check is fail-closed: the user remains signed in, but the
      // app shell stays blocked until the assurance/factor state can be confirmed.
      try {
        const [{ data: factorData, error: factorError }, { data: assuranceData, error: assuranceError }] = await Promise.all([
          supabase.auth.mfa.listFactors(),
          supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
        ]);
        if (factorError) throw factorError;
        if (assuranceError) throw assuranceError;
        const verifiedFactors = (factorData?.totp || []).filter((factor) => factor.status === 'verified');
        const currentLevel = assuranceData?.currentLevel;
        const nextLevel = assuranceData?.nextLevel;
        if (!['aal1', 'aal2'].includes(currentLevel) || !['aal1', 'aal2'].includes(nextLevel)) {
          throw new Error('Supabase returned an incomplete MFA assurance status.');
        }
        // Supabase's nextLevel is authoritative for whether a second factor is
        // required. If it says AAL2 but no verified TOTP factor can be loaded,
        // block access instead of accidentally treating the account as MFA-free.
        if (nextLevel === 'aal2' && verifiedFactors.length === 0) {
          throw new Error('An authenticator is required, but no verified TOTP factor could be loaded.');
        }
        setMfaFactors(verifiedFactors);
        setMfaRequired(nextLevel === 'aal2' && currentLevel !== 'aal2');
        setMfaCheckError('');
      } catch (mfaError) {
        console.error('Supabase MFA assurance check failed:', mfaError);
        setMfaFactors([]);
        setMfaRequired(false);
        setMfaCheckError(mfaError?.message || 'Unable to verify multi-factor authentication status.');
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
    setMfaRequired(false);
    setMfaFactors([]);
    setMfaCheckError('');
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
      mfaRequired,
      mfaFactors,
      mfaCheckError,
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
