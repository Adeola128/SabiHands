import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { act, adminCall, day, useAdmin } from '../../lib/admin';
import type { CertificateRow } from '../../lib/admin';
import { Ask, Head, List, Tag, Wait } from './ui';
import type { Column, Filter } from './ui';

const FILTERS: Filter<CertificateRow>[] = [
  { key: 'all', label: 'All', test: () => true },
  { key: 'valid', label: 'Valid', test: (one) => !one.revoked_at },
  { key: 'cancelled', label: 'Cancelled', test: (one) => !!one.revoked_at },
];

const Certificates: React.FC = () => {
  const { data, error, reload } = useAdmin<CertificateRow[]>('admin_certificates');
  const [asking, setAsking] = useState<CertificateRow | null>(null);
  const columns = useMemo<Column<CertificateRow>[]>(() => [
    { label: 'Volunteer', value: (one) => one.volunteer, show: (one) => <Link to={`/hq/people/${one.volunteer_id}`}><b>{one.volunteer}</b></Link> },
    { label: 'Code', value: (one) => one.code, show: (one) => <a href={`/verify/${one.code}`} target="_blank" rel="noreferrer">{one.code}</a> },
    { label: 'Gig', value: (one) => one.gig, show: (one) => <span className="hq-who"><span><Link to={`/hq/gigs/${one.gig_id}`}>{one.gig}</Link><small>{one.org_name}</small></span></span> },
    { label: 'Hours', phone: 'skip', value: (one) => one.hours, show: (one) => one.hours ?? 0, number: true },
    { label: 'Issued', value: (one) => one.issued_at, show: (one) => day(one.issued_at) },
    { label: 'Status', phone: 'corner', value: (one) => (one.revoked_at ? 'cancelled' : 'valid'), show: (one) => <Tag of={one.revoked_at ? 'cancelled' : 'valid'} /> },
    { label: '', value: () => '', show: (one) => <button className="hq-btn quiet" onClick={() => setAsking(one)}>{one.revoked_at ? 'Restore' : 'Cancel'}</button> },
  ], []);
  const cancel = !asking?.revoked_at;
  return (
    <>
      <Head title="Certificates" text="Employers check these codes. A cancelled one no longer shows as verified." />
      {data ? <List rows={data} columns={columns} filters={FILTERS} find={(one) => `${one.volunteer} ${one.code} ${one.gig} ${one.org_name}`} file="certificates" extra={[{ label: 'Organisation', value: (one) => one.org_name }]} empty="No certificate has been issued yet" /> : <Wait error={error} retry={reload} />}
      <Ask open={!!asking} title={cancel ? `Cancel ${asking?.volunteer ?? 'this'}’s certificate?` : 'Restore this certificate?'} yes={cancel ? 'Cancel certificate' : 'Restore'} danger={cancel} onClose={() => setAsking(null)}
        reason={cancel ? { label: 'Why?', hint: 'Kept in the activity log.', needed: true } : undefined}
        onYes={async (reason) => {
          const ok = await act(adminCall('admin_set_certificate', { certificate: asking?.id, revoke: cancel, reason: reason || null }), cancel ? 'Certificate cancelled' : 'Certificate restored');
          if (ok) void reload();
          return ok;
        }}>
        <p>{cancel ? 'Anyone who checks the code will be told it was cancelled. You can restore it later.' : 'The code will show as verified again.'}</p>
      </Ask>
    </>
  );
};

export default Certificates;
