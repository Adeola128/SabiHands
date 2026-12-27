import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { gigClock, gigDate, isOver } from '../../lib/gigs';

/** The other days of a gig that repeats. Shows nothing for a gig that happens once. */
export const MoreDates: React.FC<{ gig: { id: string; series_id?: string | null }; to: (gig: { id: string; slug: string | null }) => string; heading?: React.CSSProperties }> = ({ gig, to, heading }) => {
  const [dates, setDates] = useState<{ id: string; slug: string | null; date_start: string | null; date_end: string | null }[]>([]);
  useEffect(() => {
    setDates([]);
    if (!gig.series_id) return;
    let old = false;
    void supabase.from('gigs').select('id, slug, date_start, date_end').eq('series_id', gig.series_id).eq('status', 'published').neq('id', gig.id).order('date_start').then(({ data }) => {
      if (!old) setDates((data ?? []).filter((one) => !isOver(one)));
    });
    return () => { old = true; };
  }, [gig.id, gig.series_id]);
  if (!dates.length) return null;
  return (
    <div className="more-dates">
      <h3 style={heading}>Other dates</h3>
      <ul>{dates.map((one) => <li key={one.id}><Link to={to(one)}>{gigDate(one.date_start)}, {gigClock(one.date_start)}</Link></li>)}</ul>
    </div>
  );
};

export const CHILDREN = 'You’ll be with children, so this is for people who are 18 or older. Someone from the organisation stays with you the whole time. If you’re ever left alone with a child, tell them and tell us.';
export const WithChildren: React.FC<{ gig: { with_children?: boolean } }> = ({ gig }) => (gig.with_children ? <p className="with-children"><b>18 and older.</b> {CHILDREN}</p> : null);
