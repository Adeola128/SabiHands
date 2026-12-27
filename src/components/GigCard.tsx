import React from 'react';
import { Link } from 'react-router-dom';
import { coverFor, letterMark } from '../redesign/helpers';
import { gigDate, isRemoteGig, placesLeft, postedAgo } from '../lib/gigs';
import { Calendar, Check, Clock, Globe, MapPin, Users } from 'lucide-react';

interface GigCardProps {
  gig: any;
  userRole?: 'volunteer' | 'organization';
  layout?: 'list' | 'grid'; // list = image on left (BrowseGigs), grid = image on top (Dashboard)
  applied?: boolean;
}

const pill: React.CSSProperties = { backgroundColor: '#F3FBF7', color: 'var(--body)', display: 'inline-flex', alignItems: 'center', gap: '5px' };

const GigCard: React.FC<GigCardProps> = ({ gig, userRole = 'volunteer', layout = 'list', applied = false }) => {
  const isGrid = layout === 'grid';
  const forVolunteer = userRole === 'volunteer';
  const details = `/dashboard/volunteer/gigs/${gig.id}`;
  const remote = isRemoteGig(gig);
  const places = placesLeft(gig.volunteers_needed, gig.taken);
  const org = gig.organizations;

  const reasons: string[] = gig.fit?.reasons ?? [];

  const action = applied ? (
    <Link to={details} className="gig-action" style={{ background: 'none', color: 'var(--ink)', border: '1.5px solid #D6E8DF', boxShadow: 'none', ...(isGrid && { width: '100%' }) }}>
      You applied
    </Link>
  ) : (
    <Link to={details} className="gig-action" style={isGrid ? { width: '100%' } : undefined}>
      See the gig
    </Link>
  );

  return (
    <div className={isGrid ? 'gig-media-card-horizontal' : 'gig-media-card'}>
      <Link
        to={details}
        aria-hidden="true"
        tabIndex={-1}
        className={isGrid ? 'gig-media-cover-horizontal' : 'gig-media-cover'}
        style={{
          display: 'block',
          backgroundImage: `url(${coverFor(gig.image_url, gig.id)})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center 25%',
          backgroundColor: '#F3FBF7',
        }}
      />

      <div className={isGrid ? 'gig-media-body-horizontal' : 'gig-media-body'} style={{ display: 'flex', flexDirection: 'column' }}>
        <div className="gig-media-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
          <div>
            <h3 className="gig-media-title" style={{ fontSize: '18px', fontWeight: 600, margin: '0 0 8px 0' }}>
              <Link to={details} style={{ color: 'var(--ink)', textDecoration: 'none' }}>{gig.title?.trim()}</Link>
            </h3>

            {forVolunteer && (
              <Link to={`/organization/${org?.slug || gig.organization_id}`} className="gig-media-org" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '14px', flexWrap: 'wrap' }}>
                <img src={org?.logo_url || letterMark(org?.name)} alt="" style={{ width: '20px', height: '20px', borderRadius: '50%', objectFit: 'cover' }} />
                <strong style={{ color: 'var(--purple-600)' }}>{org?.name?.trim() || 'Organisation'}</strong>
                {org?.verification_status === 'verified' && (
                  <span title="Ralvo has checked this organisation" style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', color: '#0B7A4B', fontWeight: 600, fontSize: '13px' }}>
                    <Check size={13} strokeWidth={3} aria-hidden="true" /> Verified
                  </span>
                )}
              </Link>
            )}
          </div>

          {forVolunteer && !isGrid && action}
        </div>

        <p style={{ fontSize: '14px', color: 'var(--body)', margin: '0 0 16px 0', lineHeight: 1.5, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', whiteSpace: 'pre-wrap' }}>
          {gig.description}
        </p>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '14px' }}>
          <span className="tag" style={pill}>{remote ? <Globe size={13} /> : <MapPin size={13} />} {remote ? 'Remote' : gig.location?.trim() || 'Nigeria'}</span>
          <span className="tag" style={pill}><Calendar size={13} /> {gigDate(gig.date_start)}{gig.more_dates ? `, and ${gig.more_dates} more ${gig.more_dates === 1 ? 'date' : 'dates'}` : ''}</span>
          {!!gig.hours_required && <span className="tag" style={pill}><Clock size={13} /> {gig.hours_required} {gig.hours_required === 1 ? 'hour' : 'hours'}</span>}
          {gig.category && <span className="tag" style={pill}>{gig.category}</span>}
          {gig.with_children && <span className="tag" style={{ ...pill, backgroundColor: '#FFE7AD', color: '#0B1238' }}>18 and older</span>}
        </div>

        {reasons.length > 0 && (
          <ul style={{ listStyle: 'none', margin: '0 0 14px', padding: 0, display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '14px', fontWeight: 600, color: 'var(--ink)' }}>
            {reasons.map((reason) => (
              <li key={reason} style={{ display: 'flex', gap: '7px', alignItems: 'flex-start' }}>
                <Check size={14} strokeWidth={3} color="#0B7A4B" style={{ marginTop: '2px', flexShrink: 0 }} /> {reason}
              </li>
            ))}
          </ul>
        )}

        <div style={{ marginTop: 'auto', display: 'flex', flexWrap: 'wrap', gap: '4px 14px', fontSize: '13px', color: 'var(--body)' }}>
          {gig.created_at && <span>{postedAgo(gig.created_at)}</span>}
          {places && <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 600, color: 'var(--ink)' }}><Users size={14} /> {places}</span>}
        </div>

        {forVolunteer && isGrid && <div style={{ marginTop: '16px', display: 'flex' }}>{action}</div>}
      </div>
    </div>
  );
};

export default GigCard;
