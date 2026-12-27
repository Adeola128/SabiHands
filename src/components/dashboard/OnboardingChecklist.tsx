import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import { useOrgOnboardingState } from '../../hooks/useOrgOnboardingState';
interface ChecklistItem {
  id: string;
  title: string;
  description: string;
  link: string;
  linkText: string;
  isComplete: boolean;
}

interface OnboardingChecklistProps {
  organization: any;
  stats: any;
}

const OnboardingChecklist: React.FC<OnboardingChecklistProps> = ({ organization, stats }) => {
  const [isDismissed, setIsDismissed] = useState(() => localStorage.getItem('ralvo:org-checklist-closed') === 'yes');

  // Derive completed status from data
  const { hasProfile, hasContact, hasDocs, hasGigs } = useOrgOnboardingState(organization, stats);

  const items: ChecklistItem[] = [
    {
      id: 'profile',
      title: 'Finish your page',
      description: 'Add your logo and say what you do.',
      link: '/dashboard/org/settings',
      linkText: 'Add them',
      isComplete: hasProfile
    },
    {
      id: 'contact',
      title: 'Say how to reach you',
      description: 'Your phone number and your state.',
      link: '/dashboard/org/settings?tab=contact',
      linkText: 'Add them',
      isComplete: hasContact
    },
    {
      id: 'verify',
      title: 'Get checked',
      description: !hasDocs && organization?.cac_number ? 'We have your CAC number and we’re checking it. We’ll email you.' : !hasDocs && organization?.proof ? 'We have your letter. We’ll read it and call you.' : 'Send your CAC number, or a letter if you don’t have one.',
      link: '/dashboard/org/settings?tab=verification',
      linkText: organization?.cac_number || organization?.proof ? '' : 'Get checked',
      isComplete: hasDocs
    },
    {
      id: 'gig',
      title: 'Post your first gig',
      description: 'Say what you need and when.',
      link: '/dashboard/org/gigs/new',
      linkText: 'Post a gig',
      isComplete: hasGigs
    }
  ];

  const completedCount = items.filter(i => i.isComplete).length;
  const totalCount = items.length;

  if (isDismissed || completedCount === totalCount) return null;

  return (
    <section className="gp-card" aria-label="Getting started">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div><h2>Getting started</h2><p className="gp-soft">{completedCount} of {totalCount} done</p></div>
        <button type="button" className="gp-link" onClick={() => { localStorage.setItem('ralvo:org-checklist-closed', 'yes'); setIsDismissed(true); }}>Hide</button>
      </div>
      <ul className="og-steps">
        {items.map((item) => (
          <li key={item.id} className={item.isComplete ? 'done' : ''}>
            <i>{item.isComplete && <Check size={18} strokeWidth={3.6} aria-label="Done" />}</i>
            <div><b>{item.title}</b>{!item.isComplete && <><p>{item.description}</p>{item.linkText && <Link to={item.link}>{item.linkText}</Link>}</>}</div>
          </li>
        ))}
      </ul>
    </section>
  );
};

export default OnboardingChecklist;
