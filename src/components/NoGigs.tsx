import React from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-hot-toast';

const INVITE = {
  title: 'Ralvo',
  text: 'I’m a volunteer on Ralvo. If your organisation needs hands, you can post it there free and choose who helps:',
  url: 'https://ralvo.com.ng/organizations',
};

/** Shown when nothing is open: what will happen next, and two useful things to do meanwhile. */
const NoGigs: React.FC = () => {
  const invite = async () => {
    try {
      if (navigator.share) await navigator.share(INVITE);
      else {
        await navigator.clipboard.writeText(`${INVITE.text} ${INVITE.url}`);
        toast.success('Message copied. Paste it to an organisation you know.');
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') toast.error('We couldn’t share that. Try again.');
    }
  };

  return (
    <div className="skin-nogigs">
      <h3>No open gigs right now</h3>
      <p>We’ll email you when a new one opens. While you wait:</p>
      <div>
        <Link to="/dashboard/volunteer/settings" className="gig-action">Choose your causes and state</Link>
        <button type="button" className="gig-action quiet" onClick={invite}>Invite an organisation</button>
      </div>
    </div>
  );
};

export default NoGigs;
