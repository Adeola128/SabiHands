import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { takeNext } from '../lib/returnTo';
import LoadingScreen from './LoadingScreen';
import SignInFirst from './SignInFirst';
import Stuck from './Stuck';

const DashboardRedirect: React.FC = () => {
  const { user, loading, unreachable, checkAgain } = useAuth();
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    if (!user || loading) {
      if (!loading && !user) setChecking(false);
      return;
    }

    const checkUserRole = async () => {
      try {
        setFailed(false);
        let metadataRole = user.user_metadata?.role;
        let onboardingComplete = user.user_metadata?.onboarding_complete;
        
        // Check for pending invite
        const pendingToken = localStorage.getItem('pending_team_invite_token');
        if (pendingToken) {
          navigate(`/join-team?token=${pendingToken}`, { replace: true });
          return;
        }

        // 1. If onboarding is not marked complete, check DB to see if they already have a profile
        // Sign-up already makes an empty profile, so look for the answers, not just the row
        if (!onboardingComplete && metadataRole !== 'admin') {
          const { data: orgData, error: orgError } = await supabase
            .from('organizations')
            .select('id, org_type')
            .eq('user_id', user.id)
            .maybeSingle();
          if (orgError) throw orgError; // not the same as having no organisation

          if (orgData?.org_type) {
            await supabase.auth.updateUser({ data: { role: 'organization', onboarding_complete: true } });
            metadataRole = 'organization';
            onboardingComplete = true;
          } else if (!orgData) {
            const { data: volData, error: volError } = await supabase
              .from('volunteer_profiles')
              .select('interests, location, bio')
              .eq('user_id', user.id)
              .maybeSingle();
            if (volError) throw volError;

            if (volData?.interests?.length || volData?.location || volData?.bio) {
              await supabase.auth.updateUser({ data: { role: 'volunteer', onboarding_complete: true } });
              metadataRole = 'volunteer';
              onboardingComplete = true;
            }
          }
        }

        // 2. If STILL not complete, route to onboarding
        if (!onboardingComplete && metadataRole !== 'admin') {
          if (metadataRole === 'organization') {
            navigate('/onboarding/organization', { replace: true });
          } else {
            if (!metadataRole) {
              await supabase.auth.updateUser({ data: { role: 'volunteer' } });
            }
            navigate('/onboarding/volunteer', { replace: true });
          }
          return;
        }

        // 3. Back to the page they were on, or to the right Home
        const next = takeNext(metadataRole || 'volunteer');
        if (next) {
          navigate(next, { replace: true });
          return;
        }
        if (metadataRole === 'organization') {
          navigate('/dashboard/org', { replace: true });
        } else if (metadataRole === 'admin') {
          navigate('/hq', { replace: true });
        } else {
          // Default to volunteer if it's somehow missing but onboarding is true
          if (!metadataRole) {
              await supabase.auth.updateUser({ data: { role: 'volunteer' } });
          }
          
          const pendingGigId = localStorage.getItem('pendingGigApply');
          if (pendingGigId) {
            localStorage.removeItem('pendingGigApply');
            navigate(`/dashboard/volunteer/gigs/${pendingGigId}/apply`, { replace: true });
          } else {
            navigate('/dashboard/volunteer', { replace: true });
          }
        }
        
      } catch (err) {
        console.error('Error checking role in redirect:', err);
        setFailed(true);
      } finally {
        setChecking(false);
      }
    };

    checkUserRole();
  }, [user, loading, navigate, tries]);

  if (unreachable || failed) {
    return <Stuck whole trouble={navigator.onLine ? 'broken' : 'offline'} retry={unreachable ? checkAgain : () => setTries((n) => n + 1)} tries={tries} />;
  }

  if (loading || checking) {
    return <LoadingScreen cover message="Opening Ralvo" />;
  }

  if (!user) {
    return <SignInFirst />;
  }

  return null;
};

export default DashboardRedirect;
