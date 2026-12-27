import React from 'react';
import { ago, day, useAdmin, wait } from '../../lib/admin';
import type { OrgRow } from '../../lib/admin';
import { Head, List, Tag, Wait, Who } from './ui';
import type { Column, Filter } from './ui';

const FILTERS: Filter<OrgRow>[] = [
  { key: 'all', label: 'All', test: () => true },
  { key: 'pending', label: 'To verify', test: (one) => one.status === 'pending' && !one.suspended_at },
  { key: 'verified', label: 'Verified', test: (one) => one.status === 'verified' },
  { key: 'rejected', label: 'Sent back', test: (one) => one.status === 'rejected' },
  { key: 'idle', label: 'Verified, no gig yet', test: (one) => one.status === 'verified' && one.gigs === 0 },
  { key: 'reviewing', label: 'Has work to review', test: (one) => one.to_review > 0 },
  { key: 'suspended', label: 'Suspended', test: (one) => !!one.suspended_at },
];
const COLUMNS: Column<OrgRow>[] = [
  { label: 'Organisation', value: (one) => one.name, show: (one) => <Who name={one.name} under={one.org_type || one.email} src={one.logo_url} /> },
  { label: 'Status', phone: 'corner', value: (one) => one.status, show: (one) => <Tag of={one.suspended_at ? 'suspended' : one.status} /> },
  { label: 'Still missing', value: (one) => one.missing.join(', '), show: (one) => (one.missing.length ? <span className="hq-soft">{one.missing.join(', ')}</span> : 'Nothing') },
  { label: 'Gigs', value: (one) => one.gigs, show: (one) => one.gigs, number: true },
  { label: 'Applicants', value: (one) => one.applied, show: (one) => one.applied, number: true },
  { label: 'Usual reply', phone: 'skip', value: (one) => one.reply_hours, show: (one) => (one.reply_hours === null ? <span className="hq-none">None yet</span> : wait(one.reply_hours)) },
  { label: 'Joined', phone: 'skip', value: (one) => one.joined, show: (one) => day(one.joined) },
  { label: 'Last here', value: (one) => one.last_seen, show: (one) => ago(one.last_seen) },
];
const EXTRA = [
  { label: 'Email', value: (one: OrgRow) => one.email },
  { label: 'Phone', value: (one: OrgRow) => one.phone },
  { label: 'CAC number', value: (one: OrgRow) => one.cac_number || (one.proof_at ? 'Sent a letter' : null) },
  { label: 'Followers', value: (one: OrgRow) => one.followers },
];

const Organisations: React.FC = () => {
  const { data, error, reload } = useAdmin<OrgRow[]>('admin_organisations');
  return (
    <>
      <Head title="Organisations" text="Only verified ones can post a gig." />
      {data ? <List rows={data} columns={COLUMNS} filters={FILTERS} find={(one) => `${one.name} ${one.email} ${one.location ?? ''} ${one.cac_number ?? ''} ${one.org_type ?? ''}`} link={(one) => `/hq/organisations/${one.id}`} file="organisations" extra={EXTRA} empty="No organisation has joined yet" /> : <Wait error={error} retry={reload} />}
    </>
  );
};

export default Organisations;
