import React from 'react';
import { GigTile } from '../redesign/GigTile';

interface GigCardProps {
  gig: any;
}

/** A gig inside the volunteer's app. It opens the full gig, where they can apply. */
const GigCard: React.FC<GigCardProps> = ({ gig }) => <GigTile gig={gig} to={`/dashboard/volunteer/gigs/${gig.id}`} />;

export default GigCard;
