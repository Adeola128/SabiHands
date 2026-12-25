import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Calendar, Check, MapPin } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { checkInState, gigClock, gigDate, isRemoteGig } from '../../lib/gigs';
import { coverFor } from '../../redesign/helpers';
import LoadingScreen from '../../components/LoadingScreen';
import Wrong from '../../components/help/Wrong';
import { asError } from '../../lib/plain';
import EmptyState from '../../components/EmptyState';

interface Booking {
  id: string;
  checked_in_at?: string | null;
  gigs: {
    id: string;
    title: string;
    location: string | null;
    date_start: string | null;
    date_end: string | null;
    image_url: string | null;
    cancelled_at: string | null;
    organizations: { name: string } | null;
  };
}

const GigCheckIn: React.FC = () => {
  const { applicationId } = useParams();
  const { user } = useAuth();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState<{ id: string; error: Error } | null>(null);

  useEffect(() => {
    if (!user) return;
    const load = async () => {
      let query = supabase
        .from('applications')
        .select('*, gigs(id, title, cancelled_at, location, date_start, date_end, image_url, organizations(name))')
        .eq('volunteer_id', user.id)
        .eq('status', 'accepted');
      if (applicationId) query = query.eq('id', applicationId);
      const { data, error } = await query;
      setFailed(!!error);
      setBookings(
        ((data ?? []) as unknown as Booking[])
          .filter(({ gigs }) => gigs && !gigs.cancelled_at && !isRemoteGig(gigs) && checkInState(gigs) !== 'over')
          .sort((a, b) => (a.gigs.date_start ?? '9').localeCompare(b.gigs.date_start ?? '9')),
      );
      setLoading(false);
    };
    void load();
  }, [user, applicationId]);

  const checkIn = async (id: string) => {
    setBusy(id);
    setProblem(null);
    const { data, error } = await supabase.rpc('check_in', { application: id });
    setBusy('');
    if (error) {
      // P0001 is our own plain message from the database. Anything else means it could not be saved.
      setProblem({ id, error: asError(error, 'That didn’t save. Try again, or ask the organiser to mark you present.') });
      return;
    }
    setBookings((all) => all.map((one) => (one.id === id ? { ...one, checked_in_at: data as string } : one)));
  };

  if (loading) return <LoadingScreen message="Finding your gigs" fullScreen={false} />;

  return (
    <div style={{ width: '100%', maxWidth: '720px', margin: '0 auto' }}>
      <h1 style={{ fontSize: '28px', fontFamily: 'var(--display)', color: 'var(--ink)', margin: '0 0 6px' }}>Check in</h1>
      <p style={{ fontSize: '15px', color: 'var(--body)', margin: '0 0 24px' }}>
        Tap when you get there. The organiser sees it on their list and confirms you came.
      </p>

      {bookings.length === 0 ? (
        <div className="dash-card">
          <EmptyState
            icon={<MapPin size={40} color="var(--purple-500)" />}
            title={failed ? 'We couldn’t load your gigs' : 'Nothing to check in to'}
            description={failed ? 'Check your network and open this page again.' : 'When an organisation accepts you for an in-person gig, it shows up here.'}
            actionButton={<Link to="/dashboard/volunteer/gigs" className="gig-action">Find a gig</Link>}
          />
        </div>
      ) : (
        bookings.map(({ id, checked_in_at, gigs: gig }) => {
          const state = checkInState(gig);
          return (
            <section key={id} className="dash-card" style={{ marginBottom: '20px', overflow: 'hidden' }}>
              <div style={{ height: '220px', background: `url(${coverFor(gig.image_url, gig.id)}) center 25%/cover` }} />
              <div className="dash-card-padding">
                <h2 style={{ fontSize: '21px', color: 'var(--ink)', margin: '0 0 4px', lineHeight: 1.25 }}>{gig.title}</h2>
                <p style={{ margin: '0 0 16px', color: 'var(--body)', fontSize: '15px' }}>{gig.organizations?.name}</p>
                <p style={{ display: 'flex', gap: '8px', alignItems: 'center', margin: '0 0 8px', fontSize: '15px', color: 'var(--ink)' }}>
                  <Calendar size={17} /> {gigDate(gig.date_start)}
                  {gig.date_start && `, ${gigClock(gig.date_start)}${gig.date_end ? ` to ${gigClock(gig.date_end)}` : ''}`}
                </p>
                <p style={{ display: 'flex', gap: '8px', alignItems: 'center', margin: '0 0 22px', fontSize: '15px', color: 'var(--ink)' }}>
                  <MapPin size={17} /> {gig.location?.trim() || 'Ask the organiser for the place'}
                </p>

                {checked_in_at ? (
                  <div role="status" style={{ display: 'flex', gap: '12px', alignItems: 'center', padding: '16px 18px', borderRadius: '14px', background: '#2BFFA0', color: '#0B1238' }}>
                    <Check size={24} strokeWidth={3} />
                    <span>
                      <strong style={{ display: 'block', fontSize: '16px' }}>You’re in. Checked in at {gigClock(checked_in_at)}.</strong>
                      <span style={{ fontSize: '14px' }}>Your certificate comes after the organiser confirms you came.</span>
                    </span>
                  </div>
                ) : state === 'open' ? (
                  <button type="button" className="btn-primary" disabled={busy === id} onClick={() => checkIn(id)} style={{ width: '100%', padding: '16px', fontSize: '17px' }}>
                    {busy === id ? 'Checking you in' : 'I’m here'}
                  </button>
                ) : (
                  <p style={{ margin: 0, padding: '14px 18px', borderRadius: '14px', background: '#F3FBF7', color: 'var(--ink)', fontSize: '15px' }}>
                    {state === 'no-date' ? 'The organiser hasn’t set a date yet.' : 'Check-in opens one hour before the gig starts.'}
                  </p>
                )}
                <div style={{ marginTop: problem?.id === id ? 14 : 0 }}><Wrong error={problem?.id === id ? problem.error : null} page="Check in" application={id} /></div>
              </div>
            </section>
          );
        })
      )}
    </div>
  );
};

export default GigCheckIn;
