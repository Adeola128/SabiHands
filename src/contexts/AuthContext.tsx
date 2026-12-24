import React, { createContext, useContext, useEffect, useState } from 'react';
import type { User, Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { forgetDrafts } from '../lib/draft';
import { dropNext, saveNext } from '../lib/returnTo';

/** Coming back to the tab brings the same person again. Keeping the same object stops every page from loading again and dropping what they typed. */
const same = (a: User | null, b: User | null) => (a && b && JSON.stringify(a) === JSON.stringify(b) ? a : b);

let leaving = false;
/** True once, right after someone pressed Sign out */
export const choseToLeave = () => {
  const was = leaving;
  leaving = false;
  return was;
};

interface AuthContextType {
  user: User | null;
  session: Session | null;
  role: 'volunteer' | 'organization' | 'admin' | null;
  loading: boolean;
  /** We couldn't check who they are: the network or the server is down. Not the same as signed out. */
  unreachable: boolean;
  checkAgain: () => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<'volunteer' | 'organization' | 'admin' | null>(null);
  const [loading, setLoading] = useState(true);
  const [unreachable, setUnreachable] = useState(false);
  const [checks, setChecks] = useState(0);

  useEffect(() => {
    const handleSession = async (session: Session | null) => {
      setSession(session);
      setUser((was) => same(was, session?.user ?? null));
      setUnreachable(false);
      
      if (session?.user) {
        // Counts one visit a day, so HQ can tell how many people use Ralvo and who comes back
        const today = `${session.user.id} ${new Date().toDateString()}`;
        try {
          if (localStorage.getItem('ralvo_seen') !== today) {
            localStorage.setItem('ralvo_seen', today);
            void supabase.rpc('i_was_here').then(({ error }) => error && localStorage.removeItem('ralvo_seen'));
          }
        } catch {
          // The browser blocks storage: skip the count
        }
        // Sync any pending onboarding data
        let currentMetadata = session.user.user_metadata;
        const pendingData = localStorage.getItem('pendingOnboardingData');
        if (pendingData) {
          try {
            const parsedData = JSON.parse(pendingData);
            // Update auth metadata
            const { data: updatedUser } = await supabase.auth.updateUser({
              data: parsedData
            });
            if (updatedUser.user) {
              currentMetadata = updatedUser.user.user_metadata;
            }
            localStorage.removeItem('pendingOnboardingData');
          } catch (e) {
            console.error('Failed to sync onboarding data', e);
          }
        }
        
        const role = currentMetadata?.role;

        if (role) {
          setRole(role);
        }
      } else {
        setRole(null);
      }
      setLoading(false);
    };

    // Get initial session
    supabase.auth.getSession().then(({ data: { session }, error }) => {
      if (!session && error?.name === 'AuthRetryableFetchError') {
        setUnreachable(true);
        setLoading(false);
      } else void handleSession(session);
    });

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event !== 'INITIAL_SESSION') void handleSession(session); // getSession above answers that one, and knows if the network failed
    });
    const expired = () => saveNext(window.location.pathname + window.location.search, true);
    window.addEventListener('ralvo:expired', expired);

    return () => {
      subscription.unsubscribe();
      window.removeEventListener('ralvo:expired', expired);
    };
  }, [checks]);

  const checkAgain = () => {
    setLoading(true);
    setUnreachable(false);
    setChecks((n) => n + 1);
  };

  const signOut = async () => {
    forgetDrafts();
    leaving = true;
    setTimeout(() => { leaving = false; }, 4000);
    // Works without a network too: this phone is signed out either way
    const { error } = await supabase.auth.signOut();
    if (error) await supabase.auth.signOut({ scope: 'local' });
    dropNext();
  };

  return (
    <AuthContext.Provider value={{ user, session, role, loading, unreachable, checkAgain, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
