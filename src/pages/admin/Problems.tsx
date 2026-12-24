import React from 'react';
import { act, adminCall, ago, dayTime, useAdmin } from '../../lib/admin';
import { Head, List, Wait } from './ui';
import type { Column, Filter } from './ui';

interface Problem { id: string; kind: 'crash' | 'request' | 'update'; page: string; detail: string; times: number; signed_in: number; first_at: string; last_at: string; fixed_at: string | null }

const KIND = { crash: 'Page broke', request: 'Data didn’t load or save', update: 'Page file missing' };
const FILTERS: Filter<Problem>[] = [
  { key: 'open', label: 'Open', test: (one) => !one.fixed_at },
  { key: 'crash', label: 'Pages that broke', test: (one) => one.kind === 'crash' && !one.fixed_at },
  { key: 'fixed', label: 'Fixed', test: (one) => !!one.fixed_at },
];

const Problems: React.FC = () => {
  const { data, error, reload } = useAdmin<Problem[]>('admin_problems');
  const mark = async (one: Problem) => (await act(adminCall('admin_fix_problem', { problem: one.id, fixed: !one.fixed_at }), one.fixed_at ? 'Open again' : 'Marked as fixed')) && reload();
  const columns: Column<Problem>[] = [
    { label: 'What happened', value: (one) => KIND[one.kind], show: (one) => <><b>{KIND[one.kind]}</b><small style={{ display: 'block', overflowWrap: 'anywhere' }}>{one.detail}</small></> },
    { label: 'Page', value: (one) => one.page, show: (one) => <span style={{ overflowWrap: 'anywhere' }}>{one.page}</span> },
    { label: 'Times', value: (one) => one.times, show: (one) => one.times },
    { label: 'Last seen', value: (one) => one.last_at, show: (one) => <span title={`First seen ${dayTime(one.first_at)}`}>{ago(one.last_at)}</span> },
    { label: '', value: () => '', show: (one) => <button className="hq-btn quiet" onClick={() => void mark(one)}>{one.fixed_at ? 'Open again' : 'Mark as fixed'}</button> },
  ];
  return (
    <>
      <Head title="Problems" text="What went wrong for people using Ralvo, without their names or anything they typed. A fixed problem comes back if it happens again." />
      {data ? <List rows={data} columns={columns} filters={FILTERS} find={(one) => `${KIND[one.kind]} ${one.page} ${one.detail}`} file="problems" empty="No problems" /> : <Wait error={error} retry={reload} />}
    </>
  );
};

export default Problems;
