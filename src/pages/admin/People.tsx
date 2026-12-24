import React from 'react';
import { ago, day, useAdmin } from '../../lib/admin';
import type { PersonRow } from '../../lib/admin';
import { Head, List, Tag, Wait, Who } from './ui';
import type { Column, Filter } from './ui';

const recent = (at: string | null, days: number) => !!at && Date.now() - new Date(at).getTime() < days * 86400000;

const FILTERS: Filter<PersonRow>[] = [
  { key: 'all', label: 'Everyone', test: () => true },
  { key: 'volunteers', label: 'Volunteers', test: (one) => one.kind === 'volunteer' },
  { key: 'organisations', label: 'Organisations', test: (one) => one.kind === 'organisation' },
  { key: 'new', label: 'New this week', test: (one) => recent(one.joined, 7) },
  { key: 'active', label: 'Active this week', test: (one) => recent(one.last_seen, 7) },
  { key: 'quiet', label: 'Quiet for 30 days', test: (one) => !recent(one.last_seen, 30) },
  { key: 'unfinished', label: 'Profile not finished', test: (one) => one.kind === 'volunteer' && !one.profile_done },
  { key: 'suspended', label: 'Suspended', test: (one) => !!one.suspended_at },
];
const COLUMNS: Column<PersonRow>[] = [
  { label: 'Name', value: (one) => one.name, show: (one) => <Who name={one.name} under={one.email} src={one.avatar} /> },
  { label: 'Type', phone: 'corner', value: (one) => one.kind, show: (one) => <span className="hq-tags"><Tag of={one.kind} />{one.suspended_at && <Tag of="suspended" />}</span> },
  { label: 'Place', value: (one) => one.location, show: (one) => one.location || <span className="hq-none">Not given</span> },
  { label: 'Applied', value: (one) => one.applied, show: (one) => one.applied, number: true },
  { label: 'Showed up', value: (one) => one.showed_up, show: (one) => one.showed_up, number: true },
  { label: 'Work handed in', value: (one) => one.handed_in, show: (one) => one.handed_in, number: true },
  { label: 'Joined', phone: 'skip', value: (one) => one.joined, show: (one) => day(one.joined) },
  { label: 'Last here', value: (one) => one.last_seen, show: (one) => ago(one.last_seen) },
];
const EXTRA = [
  { label: 'Email', value: (one: PersonRow) => one.email },
  { label: 'Phone', value: (one: PersonRow) => one.phone },
  { label: 'Work approved', value: (one: PersonRow) => one.work_approved },
  { label: 'Certificates', value: (one: PersonRow) => one.certificates },
  { label: 'Profile finished', value: (one: PersonRow) => (one.profile_done ? 'Yes' : 'No') },
];
const find = (one: PersonRow) => `${one.name} ${one.email} ${one.location ?? ''} ${one.phone ?? ''} ${one.org_name ?? ''}`;

const People: React.FC = () => {
  const { data, error, reload } = useAdmin<PersonRow[]>('admin_people');
  return (
    <>
      <Head title="People" text="Everyone with a Ralvo account. Open one to see all they’ve done." />
      {data ? <List rows={data} columns={COLUMNS} filters={FILTERS} find={find} link={(one) => `/hq/people/${one.id}`} file="people" extra={EXTRA} empty="Nobody has joined yet" /> : <Wait error={error} retry={reload} />}
    </>
  );
};

export default People;
