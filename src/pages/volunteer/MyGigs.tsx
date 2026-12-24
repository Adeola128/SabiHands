import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import LoadingScreen from '../../components/LoadingScreen';
import EmptyState from '../../components/EmptyState';
import { coverFor } from '../../redesign/helpers';
import { isRemoteGig } from '../../lib/gigs';
import { PLACE_FIELDS, placeLine, placeState, toPlace } from '../../lib/place';
import type { Place, PlaceState, StateKey } from '../../lib/place';
import { MapPin } from 'lucide-react';
import '../../redesign/gigpage.css';

const HERE = '/dashboard/volunteer/my-gigs';
const BUTTON: Partial<Record<StateKey, [string, string]>> = {
  confirm: ['Yes or no', ''], changed: ['See what changed', ''], work: ['Open gig', ''], changes: ['See what to change', ''], late: ['Send it now', ''], checkin: ['Check in', ''], checking: ['See what you sent', 'light'], ralvo: ['See what’s happening', 'light'],
};
const GROUPS = [['you', 'Your turn'], ['them', 'Waiting for them'], ['finished', 'Finished']] as const;

const MyGigs: React.FC = () => {
  const { user } = useAuth();
  const [rows, setRows] = useState<{ place: Place; state: PlaceState }[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    if (!user) return;
    setFailed(false);
    const { data, error } = await supabase.from('applications').select(PLACE_FIELDS).eq('volunteer_id', user.id).in('status', ['accepted', 'withdrawn']);
    if (error) return setFailed(true);
    const soonest = (state: PlaceState) => state.due?.getTime() ?? Infinity;
    setRows(data.map(toPlace)
      // Applications they took back before anyone answered stay under Applications
      .filter((place) => place.status === 'accepted' || place.certificate || place.left_why)
      .map((place) => ({ place, state: placeState(place) }))
      .sort((a, b) => (a.state.turn === 'finished' ? (b.place.decided_at ?? '').localeCompare(a.place.decided_at ?? '') : soonest(a.state) - soonest(b.state))));
  }, [user]);
  useEffect(() => { void load(); }, [load]);

  if (failed) return <div className="gp narrow"><header className="gp-head"><h1>We couldn’t load your gigs</h1><p>Check your network and try again.</p></header><button className="gp-btn" onClick={() => void load()}>Try again</button></div>;
  if (!rows) return <LoadingScreen message="Finding your gigs" fullScreen={false} />;

  return (
    <div className="gp" style={{ maxWidth: 860 }}>
      <header className="gp-head gp-top">
        <h1>My gigs</h1>
        <Link to="/dashboard/volunteer/gigs" className="gp-btn light small">Find a gig</Link>
      </header>
      {rows.length === 0 && (
        <div className="gp-card"><EmptyState icon={<MapPin size={40} color="#0B7A49" />} title="No gigs yet" description="When an organisation accepts you, the gig shows up here with what to do next." actionButton={<Link to="/dashboard/volunteer/gigs" className="gp-btn">Find a gig</Link>} /></div>
      )}
      <div className="gp-stack">
        {GROUPS.map(([turn, title]) => {
          const mine = rows.filter((row) => row.state.turn === turn);
          if (!mine.length) return null;
          return (
            <section className="gp-stack" key={turn} aria-label={title}>
              <div className="gp-group"><h2>{title}</h2><span>{mine.length}</span></div>
              {mine.map(({ place, state }) => {
                const [label, look] = state.key === 'done' ? ['Open certificate', 'light'] : BUTTON[state.key] ?? ['Open gig', 'light'];
                return (
                  <article className="gp-row" key={place.id}>
                    <img src={coverFor(place.gig?.image_url, place.gig?.id ?? place.gig_id)} alt="" />
                    <div>
                      <h3><Link to={`${HERE}/${place.id}`} style={{ color: 'inherit', textDecoration: 'none' }}>{place.gig?.title ?? 'A gig that was taken down'}</Link></h3>
                      {place.gig && <p>{place.gig.organizations?.name}, {isRemoteGig(place.gig) ? 'remote' : place.gig.location || 'in person'}</p>}
                      <p><b>{placeLine(place, state)}</b></p>
                    </div>
                    <div className="gp-row-act"><Link className={`gp-btn small ${look}`} to={state.key === 'done' ? `/dashboard/volunteer/certificates/${place.certificate!.id}` : `${HERE}/${place.id}`}>{label}</Link></div>
                  </article>
                );
              })}
            </section>
          );
        })}
      </div>
    </div>
  );
};

export default MyGigs;
