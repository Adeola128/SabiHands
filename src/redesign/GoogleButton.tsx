import React from 'react';
import { supabase } from '../lib/supabase';

interface Props {
  /** Set on sign-up, so the choice survives the trip to Google. AuthContext reads it when they return. */
  role?: 'volunteer' | 'organization';
  /** Where to land after Google */
  to?: string;
  busy: boolean;
  onBusy: (busy: boolean) => void;
  onProblem: (error: unknown) => void;
}

export const GoogleButton: React.FC<Props> = ({ role, to = '/dashboard', busy, onBusy, onProblem }) => {
  const start = async () => {
    try {
      onBusy(true);
      if (role) localStorage.setItem('pendingOnboardingData', JSON.stringify({ role }));
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}${to}`,
          queryParams: { access_type: 'offline', prompt: 'consent' },
        },
      });
      if (error) throw error;
    } catch (error) {
      console.error('Google sign-in failed', error);
      if (role) localStorage.removeItem('pendingOnboardingData');
      onProblem(error);
      onBusy(false);
    }
  };

  return (
    <>
      <button type="button" className="r-b r-gg2" onClick={start} disabled={busy}>
            <svg viewBox="0 0 48 48" width="22" height="22" aria-hidden="true">
              <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.9 32.9 29.4 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.1 8 3l5.7-5.7C34.6 6.1 29.6 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.7-.4-3.5z"/>
              <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.6 15.9 18.9 13 24 13c3.1 0 5.8 1.1 8 3l5.7-5.7C34.6 6.1 29.6 4 24 4c-7.5 0-14 4.3-17.7 10.7z"/>
              <path fill="#4CAF50" d="M24 44c5.5 0 10.4-1.9 14.2-5.1l-6.6-5.4C29.6 35.1 26.9 36 24 36c-5.3 0-9.8-3-11.3-7.9l-6.6 5.1C9.9 39.6 16.4 44 24 44z"/>
              <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.9 3.1-3.3 5.7-6.3 7.1l6.6 5.4C39.3 37.4 44 31.5 44 24c0-1.3-.1-2.7-.4-3.5z"/>
            </svg>
        Continue with Google
      </button>
      <div className="r-or2">or use your email</div>
    </>
  );
};
