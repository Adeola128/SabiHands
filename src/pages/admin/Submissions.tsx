import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ago, day, useAdmin } from '../../lib/admin';
import type { ApplicationRow } from '../../lib/admin';
import { WorkBox } from './Work';
import { Head, List, Tag, Wait } from './ui';
import type { Column, Filter } from './ui';

/** Accepted onto a gig that needs work, and nothing has come in */
const missing = (one: ApplicationRow) => !one.work && one.status === 'accepted' && one.gig_state !== 'open';
export const workState = (one: ApplicationRow) => (one.work === 'pending' ? 'to_review' : one.work === 'approved' ? 'work_approved' : one.work === 'rejected' ? 'changes' : missing(one) ? 'not_in' : 'working');

const FILTERS: Filter<ApplicationRow>[] = [
  { key: 'all', label: 'All', test: () => true },
  { key: 'review', label: 'To review', test: (one) => one.work === 'pending' },
  { key: 'late', label: 'Ralvo steps in (5 days)', test: (one) => one.work === 'pending' && Date.now() - new Date(one.submitted_at ?? 0).getTime() > 5 * 86400000 },
  { key: 'changes', label: 'Changes asked for', test: (one) => one.work === 'rejected' },
  { key: 'approved', label: 'Approved', test: (one) => one.work === 'approved' },
  { key: 'missing', label: 'Ended, nothing handed in', test: missing },
];

const Submissions: React.FC = () => {
  const { data, error, reload } = useAdmin<ApplicationRow[]>('admin_applications');
  const [open, setOpen] = useState<ApplicationRow | null>(null);
  // People who volunteered in person for a skilled gig have done their part without handing anything in
  const rows = useMemo(() => data?.filter((one) => one.work || (one.needs_work && one.status === 'accepted' && !one.came)) ?? [], [data]);
  const columns = useMemo<Column<ApplicationRow>[]>(() => [
    { label: 'Volunteer', value: (one) => one.volunteer, show: (one) => <Link to={`/hq/people/${one.volunteer_id}`} className="hq-who"><span><b>{one.volunteer}</b><small>{one.email}</small></span></Link> },
    { label: 'Gig', value: (one) => one.gig, show: (one) => <span className="hq-who"><span><Link to={`/hq/gigs/${one.gig_id}`}>{one.gig}</Link><small>{one.org_name}</small></span></span> },
    { label: 'Status', phone: 'corner', value: workState, show: (one) => <Tag of={workState(one)} /> },
    { label: 'Handed in', value: (one) => one.submitted_at, show: (one) => (one.submitted_at ? <span title={day(one.submitted_at)}>{ago(one.submitted_at)}</span> : <span className="hq-none">Not yet</span>) },
    { label: '', value: () => '', show: (one) => (one.work ? <button className="hq-btn quiet" onClick={() => setOpen(one)}>See the work</button> : null) },
  ], []);
  return (
    <>
      <Head title="Submissions" text="Work volunteers hand in for skilled gigs. Turning up in person is counted separately, under Applications." />
      {data ? <List rows={rows} columns={columns} filters={FILTERS} find={(one) => `${one.volunteer} ${one.email} ${one.gig} ${one.org_name}`} file="submissions" extra={[{ label: 'Organisation', value: (one) => one.org_name }, { label: 'Reviewed', value: (one) => one.reviewed_at }, { label: 'Email', value: (one) => one.email }, { label: 'Link', value: (one) => one.work_link }, { label: 'Feedback', value: (one) => one.work_feedback }]} empty="No volunteer has been accepted onto a skilled gig yet" /> : <Wait error={error} retry={reload} />}
      <WorkBox work={open} onClose={() => setOpen(null)} onDone={reload} />
    </>
  );
};

export default Submissions;
