import React from 'react';
import { Link } from 'react-router-dom';
import EmptyState from '../components/EmptyState';

/** Points can't be spent yet. This page used to show everyone a made-up balance. */
export const Rewards: React.FC = () => (
  <div className="a-home">
    <h1>Rewards</h1>
    <EmptyState
      title="Rewards aren’t open yet"
      description="For now, every gig you finish gives you hours on your profile and a certificate."
      actionButton={
        <Link className="a-btn" to="/dashboard/volunteer/gigs">
          Find a gig
        </Link>
      }
    />
  </div>
);
