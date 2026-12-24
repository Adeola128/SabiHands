import React from 'react';
import { Link } from 'react-router-dom';
import { dayTime, useAdmin } from '../../lib/admin';
import type { LogRow } from '../../lib/admin';
import { Head, List, Wait, did, why } from './ui';
import type { Column, Filter } from './ui';

const PAGE: Record<string, string> = { person: 'people', organisation: 'organisations', gig: 'gigs' };
const FILTERS: Filter<LogRow>[] = [
  { key: 'all', label: 'Everything', test: () => true },
  { key: 'people', label: 'People', test: (one) => one.target_type === 'person' },
  { key: 'organisations', label: 'Organisations', test: (one) => one.target_type === 'organisation' },
  { key: 'gigs', label: 'Gigs', test: (one) => one.target_type === 'gig' },
  { key: 'deleted', label: 'Deletions', test: (one) => one.action.endsWith('_deleted') },
  { key: 'downloads', label: 'Downloads', test: (one) => one.action === 'list_downloaded' },
];
const COLUMNS: Column<LogRow>[] = [
  { label: 'What', value: did, show: (one) => <b>{did(one)}</b> },
  { label: 'Who or what to', value: (one) => one.label, show: (one) => (one.target_id && PAGE[one.target_type ?? ''] && !one.action.endsWith('_deleted') && one.label !== 'Deleted account' ? <Link to={`/hq/${PAGE[one.target_type ?? '']}/${one.target_id}`}>{one.label}</Link> : one.label) },
  { label: 'Reason or details', value: why, show: (one) => why(one) || <span className="hq-none">None</span> },
  { label: 'Admin', value: (one) => one.actor_email, show: (one) => one.actor_email },
  { label: 'When', value: (one) => one.created_at, show: (one) => dayTime(one.created_at) },
];

const Activity: React.FC = () => {
  const { data, error, reload } = useAdmin<LogRow[]>('admin_activity');
  return (
    <>
      <Head title="Activity log" text="Every change an admin makes, with the reason. Nobody can edit or clear it from here." />
      {data ? <List rows={data} columns={COLUMNS} filters={FILTERS} find={(one) => `${did(one)} ${one.label ?? ''} ${one.actor_email ?? ''} ${why(one)}`} file="activity" empty="No admin has changed anything yet" /> : <Wait error={error} retry={reload} />}
    </>
  );
};

export default Activity;
