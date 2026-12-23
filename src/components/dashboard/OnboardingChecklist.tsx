import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Tick } from '../../redesign/parts';
import { useOrgOnboardingState } from '../../hooks/useOrgOnboardingState';
interface ChecklistItem {
  id: string;
  title: string;
  description: string;
  link: string;
  isComplete: boolean;
}

interface OnboardingChecklistProps {
  organization: any;
  stats: any;
}

const OnboardingChecklist: React.FC<OnboardingChecklistProps> = ({ organization, stats }) => {
  const [isDismissed, setIsDismissed] = useState(false);

  // Derive completed status from data
  const { hasProfile, hasContact, hasDocs, hasGigs } = useOrgOnboardingState(organization, stats);

  const items: ChecklistItem[] = [
    {
      id: 'profile',
      title: 'Describe your organisation',
      description: 'Add a logo and a few words about what you do.',
      link: '/dashboard/org/settings',
      isComplete: hasProfile
    },
    {
      id: 'contact',
      title: 'Add your contact details',
      description: 'A phone number and where you are.',
      link: '/dashboard/org/settings',
      isComplete: hasContact
    },
    {
      id: 'verify',
      title: 'Get verified',
      description: 'Add your CAC number so we can check you.',
      link: '/dashboard/org/settings',
      isComplete: hasDocs
    },
    {
      id: 'gig',
      title: 'Post your first gig',
      description: 'Say what you need, where and when.',
      link: '/dashboard/org/gigs/new',
      isComplete: hasGigs
    }
  ];

  const completedCount = items.filter(i => i.isComplete).length;
  const totalCount = items.length;

  if (isDismissed || completedCount === totalCount) return null;

  return (
    <section className="a-card">
      <h2>Get set up</h2>
      <p>
        {completedCount} of {totalCount} done
      </p>
      <ul className="a-steps">
        {items.map((item) => (
          <li key={item.id} className={item.isComplete ? 'is-done' : undefined}>
            {item.isComplete ? <Tick size={28} /> : <i aria-hidden="true" />}
            <span>
              {item.isComplete ? (
                item.title
              ) : (
                <>
                  <Link to={item.link}>{item.title}</Link>
                  {item.description}
                </>
              )}
            </span>
          </li>
        ))}
      </ul>
      <button type="button" className="a-hide" onClick={() => setIsDismissed(true)}>
        Hide this
      </button>
    </section>
  );
};

export default OnboardingChecklist;
