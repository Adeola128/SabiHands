import React from 'react';
import { Link } from 'react-router-dom';

interface VerifyNoticeProps {
  org: { verification_status?: string; cac_number?: string | null; rejection_reason?: string | null; proof?: unknown };
  title?: string;
  text?: string;
}

/** Tells an organisation where its check stands, and only asks for a CAC number when we don't have one. */
const VerifyNotice: React.FC<VerifyNoticeProps> = ({ org, title, text }) => {
  const rejected = org.verification_status === 'rejected';
  const hasCac = !!org.cac_number?.trim();

  const heading = rejected ? 'We couldn’t verify you yet' : title ?? 'We’re checking your organisation';
  const next = rejected
    ? org.rejection_reason || 'Check your details and send them again.'
    : hasCac
      ? 'We have your CAC number and we’re checking it. We’ll email you when it’s done.'
      : org.proof ? 'We have your letter. We’ll read it and call you.' : 'Send your CAC number, or a letter if you don’t have one.';

  return (
    <div role="status" className="skin-verify">
      <div>
        <strong>{heading}</strong>
        <span>{!rejected && text ? `${text} ${next}` : !rejected ? `You can write your gig now and publish it once we’ve verified you. ${next}` : next}</span>
      </div>
      {(rejected || (!hasCac && !org.proof)) && (
        <Link to="/dashboard/org/settings?tab=verification" className="gig-action">{rejected ? 'Update your details' : 'Get checked'}</Link>
      )}
    </div>
  );
};

export default VerifyNotice;
