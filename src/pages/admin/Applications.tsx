import React from 'react';
import { Link } from 'react-router-dom';
import { ago, day, useAdmin } from '../../lib/admin';
import type { ApplicationRow } from '../../lib/admin';
import { workState } from './Submissions';
import { Head, List, Tag, Wait } from './ui';
import type { Column, Filter } from './ui';

const FILTERS: Filter<ApplicationRow>[] = [
  { key: 'all', label: 'All', test: () => true },
  { key: 'pending', label: 'Waiting', test: (one) => one.status === 'pending' },
  { key: 'late', label: 'Waiting over 3 days', test: (one) => one.status === 'pending' && one.gig_state === 'open' && Date.now() - new Date(one.applied_at).getTime() > 3 * 86400000 },
  { key: 'accepted', label: 'Accepted', test: (one) => one.status === 'accepted' },
  { key: 'came', label: 'Showed up', test: (one) => one.came },
  { key: 'missed', label: 'In person, not marked', test: (one) => one.status === 'accepted' && !one.needs_work && !one.came && one.gig_state !== 'open' },
  { key: 'work', label: 'Handed in work', test: (one) => !!one.work },
  { key: 'declined', label: 'Declined', test: (one) => one.status === 'declined' },
];
const COLUMNS: Column<ApplicationRow>[] = [
  { label: 'Volunteer', value: (one) => one.volunteer, show: (one) => <span className="hq-who"><span><b>{one.volunteer}</b><small>{one.email}</small></span></span> },
  { label: 'Gig', value: (one) => one.gig, show: (one) => <span className="hq-who"><span><Link to={`/hq/gigs/${one.gig_id}`}>{one.gig}</Link><small>{one.org_name}</small></span></span> },
  { label: 'Status', phone: 'corner', value: (one) => (one.came ? 'showed up' : one.work ? workState(one) : one.status), show: (one) => <Tag of={one.came ? 'came' : one.work ? workState(one) : one.status} /> },
  { label: 'Applied', value: (one) => one.applied_at, show: (one) => <span title={day(one.applied_at)}>{ago(one.applied_at)}</span> },
  { label: 'Answered', phone: 'skip', value: (one) => one.decided_at, show: (one) => (one.decided_at ? day(one.decided_at) : <span className="hq-none">Not yet</span>) },
];

const Applications: React.FC = () => {
  const { data, error, reload } = useAdmin<ApplicationRow[]>('admin_applications');
  return (
    <>
      <Head title="Applications" text="Who asked to volunteer, and what happened next. Open the gig to accept or decline." />
      {data ? <List rows={data} columns={COLUMNS} filters={FILTERS} find={(one) => `${one.volunteer} ${one.email} ${one.gig} ${one.org_name}`} link={(one) => `/hq/gigs/${one.gig_id}`} file="applications" extra={[{ label: 'Organisation', value: (one) => one.org_name }, { label: 'Email', value: (one) => one.email }, { label: 'Pitch', value: (one) => one.pitch }]} empty="Nobody has applied for a gig yet" /> : <Wait error={error} retry={reload} />}
    </>
  );
};

export default Applications;
