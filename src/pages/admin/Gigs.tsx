import React from 'react';
import { day, useAdmin } from '../../lib/admin';
import type { GigRow } from '../../lib/admin';
import { Head, List, Tag, Wait } from './ui';
import type { Column, Filter } from './ui';

const soon = (at: string | null) => !!at && new Date(at).getTime() < Date.now() + 3 * 86400000;
const FILTERS: Filter<GigRow>[] = [
  { key: 'all', label: 'All', test: () => true },
  { key: 'open', label: 'Open', test: (one) => one.state === 'open' },
  { key: 'soon', label: 'Starting soon, nobody accepted', test: (one) => one.state === 'open' && soon(one.date_start) && one.accepted === 0 },
  { key: 'unmarked', label: 'Attendance not marked', test: (one) => one.state === 'ended' && !one.needs_work && one.accepted > 0 && one.showed_up === 0 },
  { key: 'work', label: 'Work to review', test: (one) => one.to_review > 0 },
  { key: 'skilled', label: 'Needs work handed in', test: (one) => one.needs_work },
  { key: 'in_person', label: 'In person', test: (one) => !one.needs_work },
  { key: 'ended', label: 'Ended or closed', test: (one) => ['ended', 'closed', 'completed'].includes(one.state) },
  { key: 'taken_down', label: 'Taken down', test: (one) => one.state === 'taken_down' },
  { key: 'draft', label: 'Drafts', test: (one) => one.state === 'draft' },
];
const COLUMNS: Column<GigRow>[] = [
  { label: 'Gig', value: (one) => one.title, show: (one) => <span className="hq-who"><span><b>{one.title}</b><small>{one.org_name}</small></span></span> },
  { label: 'Status', phone: 'corner', value: (one) => one.state, show: (one) => <Tag of={one.state} /> },
  { label: 'Date', value: (one) => one.date_start, show: (one) => (one.date_start ? day(one.date_start) : <span className="hq-none">Not set</span>) },
  { label: 'Place', value: (one) => one.location, show: (one) => one.location || <span className="hq-none">Not given</span> },
  { label: 'Applied', value: (one) => one.applied, show: (one) => one.applied, number: true },
  { label: 'Accepted', value: (one) => one.accepted, show: (one) => (one.volunteers_needed ? `${one.accepted} of ${one.volunteers_needed}` : one.accepted), number: true },
  { label: 'Showed up', value: (one) => one.showed_up, show: (one) => (one.needs_work && !one.showed_up ? <span className="hq-none">Not needed</span> : one.showed_up), number: true },
  { label: 'Work handed in', value: (one) => one.handed_in, show: (one) => (one.needs_work ? one.handed_in : <span className="hq-none">Not needed</span>), number: true },
];
const EXTRA = [
  { label: 'Organisation', value: (one: GigRow) => one.org_name },
  { label: 'Category', value: (one: GigRow) => one.category },
  { label: 'Places', value: (one: GigRow) => one.volunteers_needed },
  { label: 'Posted', value: (one: GigRow) => one.created_at },
];

const Gigs: React.FC = () => {
  const { data, error, reload } = useAdmin<GigRow[]>('admin_gigs');
  return (
    <>
      <Head title="Gigs" text="Every gig on Ralvo, open or not. Open one to edit, close or take it down." />
      {data ? <List rows={data} columns={COLUMNS} filters={FILTERS} find={(one) => `${one.title} ${one.org_name} ${one.location ?? ''} ${one.category ?? ''}`} link={(one) => `/hq/gigs/${one.id}`} file="gigs" extra={EXTRA} empty="No gig has been posted yet" /> : <Wait error={error} retry={reload} />}
    </>
  );
};

export default Gigs;
