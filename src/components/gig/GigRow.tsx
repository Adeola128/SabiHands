import React from 'react';
import { Link } from 'react-router-dom';
import { coverFor } from '../../redesign/helpers';
import { gigClock, isOver } from '../../lib/gigs';

const part = (day: string, how: Intl.DateTimeFormatOptions) => new Date(day).toLocaleDateString('en-GB', { timeZone: 'Africa/Lagos', ...how });
const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;

/** Which list a gig belongs in */
export const gigPlace = (gig: any): 'next' | 'draft' | 'past' =>
  gig.status === 'draft' ? 'draft' : gig.cancelled_at || gig.status === 'completed' || isOver(gig) ? 'past' : 'next';

/** The one thing this gig needs from them, if anything */
const need = (gig: any) => {
  const here = `/dashboard/org/gigs/${gig.id}`;
  const apps = (gig.applications ?? []) as any[];
  const waiting = apps.filter((one) => one.status === 'pending').length;
  const team = apps.filter((one) => one.status === 'accepted');
  const marked = team.flatMap((one) => [one.attendance ?? []].flat());
  if (gig.status === 'draft') return { to: `/dashboard/org/gigs/new?draft=${gig.id}`, label: 'Finish it', strong: true };
  if (gig.cancelled_at || gig.status === 'rejected') return null;
  if (waiting && gigPlace(gig) === 'next') return { to: `${here}/applicants`, label: `Answer ${many(waiting, 'person', 'people')}`, strong: true };
  if (gigPlace(gig) === 'past') {
    if (gig.type !== 'skilled' && team.length && !marked.length) return { to: `${here}/attendance`, label: 'Say who came', strong: true };
    if (marked.filter((one) => one.attended).length > (gig.certificates?.length ?? 0)) return { to: `${here}/certificates`, label: 'Give certificates', strong: true };
    return { to: `/dashboard/org/gigs/new?again=${gig.id}`, label: 'Post it again', strong: false };
  }
  return null;
};

/** One gig in the organisation's list: the day first, then who is in, then what it needs */
const GigRow: React.FC<{ gig: any; also?: React.ReactNode }> = ({ gig, also }) => {
  const place = gigPlace(gig);
  const team = ((gig.applications ?? []) as any[]).filter((one) => one.status === 'accepted').length;
  const spots = gig.volunteers_needed ?? 0;
  const next = need(gig);
  const chip = gig.cancelled_at ? ['Cancelled', 'warn'] : gig.status === 'rejected' ? ['Taken down', 'warn'] : place === 'draft' ? ['Draft', ''] : place === 'next' && gig.status === 'closed' ? ['Closed to new people', ''] : null;
  return (
    <article className={`og-gig${place === 'past' ? ' og-past' : ''}`}>
      <div className="og-day">{gig.date_start ? <><span>{part(gig.date_start, { weekday: 'short' })}</span><b>{part(gig.date_start, { day: 'numeric' })}</b><span>{part(gig.date_start, { month: 'short' })}</span></> : <span>No<br />date</span>}</div>
      <div className="og-pic" style={{ backgroundImage: `url(${coverFor(gig.image_url, gig.id)})` }} />
      <div>
        <h3><Link to={place === 'draft' ? `/dashboard/org/gigs/new?draft=${gig.id}` : `/dashboard/org/gigs/${gig.id}`}>{gig.title || 'No title yet'}</Link></h3>
        <p className="og-line">
          {chip && <span className={`gp-chip ${chip[1]}`}>{chip[0]}</span>}
          {place === 'next' && spots > 0 && <span className="og-fill" aria-hidden="true"><i style={{ width: `${Math.min(100, (team / spots) * 100)}%` }} /></span>}
          {place === 'next' && <span>{spots ? `${team} of ${spots} in` : `${team} in`}</span>}
          {place === 'past' && <span>{gig.certificates?.length ? many(gig.certificates.length, 'certificate given', 'certificates given') : team ? many(team, 'person was in', 'people were in') : 'Nobody joined'}</span>}
          {place === 'next' && gig.date_start && <span>{gig.type === 'skilled' ? 'Work due' : gigClock(gig.date_start)}</span>}
        </p>
      </div>
      {(next || also) && <div className="og-do">{next && <Link className={`gp-btn small${next.strong ? '' : ' light'}`} to={next.to}>{next.label}</Link>}{also}</div>}
    </article>
  );
};
export default GigRow;
