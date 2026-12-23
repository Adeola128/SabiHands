import React from 'react';
import { Link } from 'react-router-dom';
import { gigDay, gigTime, isRemote } from '../lib/publicGigs';
import type { PublicGig } from '../lib/publicGigs';
import { gigPhoto } from './helpers';
import { Arrow } from './parts';

/** One gig: its picture, when, how long, what, where and who with. */
export const GigTile: React.FC<{
  gig: PublicGig;
  big?: boolean;
  /** Where it leads. The public page, unless told otherwise. */
  to?: string;
  /** Shown at the bottom instead of the number of people needed. */
  note?: string;
}> = ({ gig, big = false, to, note }) => {
  const org = gig.organizations?.name;
  return (
    <Link className={`r-gig r-in-view${big ? ' r-big' : ''}`} to={to ?? `/gig/${gig.slug || gig.id}`}>
      <span className="r-im">
        <img src={gigPhoto(gig.image_url, gig.id)} alt="" loading="lazy" />
      </span>
      <span className="r-bd">
        <span className="r-dt">{gigDay(gig)}</span>
        <span className="r-tm">{gigTime(gig)}</span>
        <h3>{gig.title}</h3>
        <span className="r-pl">
          {isRemote(gig) ? 'Remote' : gig.location?.trim() || 'Nigeria'}
          {org && `. With ${org.trim()}.`}
        </span>
        <span className="r-ft">
          {note ?? (gig.volunteers_needed ? `${gig.volunteers_needed} needed` : 'See the gig')}
          <span className="r-go">
            <Arrow />
          </span>
        </span>
      </span>
    </Link>
  );
};
