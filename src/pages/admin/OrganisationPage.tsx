import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Check, FileText, X } from 'lucide-react';
import { act, adminCall, ago, day, many, useAdmin, wait } from '../../lib/admin';
import type { Org } from '../../lib/admin';
import { getVerificationDocs } from '../../lib/verificationDocs';
import type { VerificationDoc } from '../../lib/verificationDocs';
import { Ask, Card, Empty, Face, Facts, Head, History, Notes, Numbers, Tag, Wait } from './ui';

const link = (url: string) => (/^https?:\/\//i.test(url) ? url : `https://${url}`);

const OrganisationPage: React.FC = () => {
  const { id = '' } = useParams();
  const { data: org, error, reload } = useAdmin<Org | null>('admin_organisation', { org: id });
  const { data: joined } = useAdmin<{ needs?: string[]; heard?: string }>('admin_joining', { person: org?.user_id ?? null });
  const [asking, setAsking] = useState<'verified' | 'rejected' | 'pending' | null>(null);
  const [docs, setDocs] = useState<VerificationDoc[] | null>(null);
  const [docsFailed, setDocsFailed] = useState(false);
  const owner = org?.user_id;
  useEffect(() => {
    if (owner) getVerificationDocs(owner).then(setDocs).catch(() => setDocsFailed(true));
  }, [owner]);
  const back = { to: '/hq/organisations', label: 'Organisations' };
  if (!org) return <><Head title="Organisation" back={back} /><Wait error={error} retry={reload} /></>;

  const set = (status: string, done: string) => async (reason: string) => {
    const ok = await act(adminCall('admin_set_organisation', { org: id, new_status: status, reason: reason || null }), done);
    if (ok) void reload();
    return ok;
  };
  const checks: [string, boolean, string][] = [
    org.proof && !org.cac_number ? ['Letter, no CAC', true, `Sent ${day(org.proof.sent_at)}`] : ['CAC number', !!org.cac_number, org.cac_number || 'Not given'],
    ['Documents', org.documents > 0, org.documents ? many(org.documents, 'file') : 'None sent'],
    ['Website', !!org.website, org.website ?? 'Not given'],
    ['Phone', !!org.phone, org.phone ?? 'Not given'],
    ['Place', !!org.location, org.location ?? 'Not given'],
    ['Description', !!org.bio, org.bio ? 'Written' : 'Empty'],
    ['Logo', !!org.logo_url, org.logo_url ? 'Added' : 'Not added'],
  ];

  return (
    <>
      <Head title={org.name} back={back} text={<span className="hq-tags"><Tag of={org.status} />{org.suspended_at && <Tag of="suspended" />}{org.org_type && <Tag of={org.org_type} />}</span>}>
        {org.status === 'verified'
          ? <button className="hq-btn quiet" onClick={() => setAsking('pending')}>Remove verification</button>
          : <><button className="hq-btn quiet" onClick={() => setAsking('rejected')}>Send back</button><button className="hq-btn go" onClick={() => setAsking('verified')}>Verify</button></>}
      </Head>
      {org.status === 'rejected' && <p className="hq-alert"><b>Sent back.</b> {org.rejection_reason}</p>}
      <Numbers of={[
        { label: 'Gigs', value: org.gigs, under: `${org.open_gigs} open now` },
        { label: 'Applicants', value: org.applied, under: `${org.waiting} waiting for an answer` },
        { label: 'Showed up', value: org.showed_up, under: 'In person' },
        { label: 'Work handed in', value: org.handed_in, under: `${org.to_review} to review` },
        { label: 'Usual reply time', value: org.reply_hours === null ? 'None' : wait(org.reply_hours), under: org.reply_hours === null ? 'No answers given yet' : undefined },
        { label: 'Followers', value: org.followers },
      ]} />
      <div className="hq-two wide">
        <div className="hq-stack">
          {org.proof && (
            <Card title="They sent a letter" text="Read it below, then call both people. Verify only when the leader and the person who wrote the letter both confirm.">
              <Facts rows={[['Leader', `${org.proof.leader}, ${org.proof.role}`], ['Phone', <a href={`tel:${org.proof.phone.replace(/[^+\d]/g, '')}`}>{org.proof.phone}</a>], ['Letter from', org.proof.backer], ['Their page', org.proof.link && <a href={link(org.proof.link)} target="_blank" rel="noreferrer nofollow">{org.proof.link}</a>], ['Sent', day(org.proof.sent_at)]]} />
            </Card>
          )}
          <Card title="Check before you verify" text={org.proof && !org.cac_number ? 'This group has no CAC number, so the letter and the calls are the check.' : 'Look the number up with Public Search on cac.gov.ng, and see that the name matches.'}>
            <ul className="hq-checks">{checks.map(([label, ok, text]) => (
              <li key={label} className={ok ? 'ok' : ''}>{ok ? <Check size={18} aria-label="Has it" /> : <X size={18} aria-label="Missing" />}<b>{label}</b><span>{text}</span></li>
            ))}</ul>
            {docs && docs.length > 0 && <ul className="hq-docs">{docs.map((doc) => <li key={doc.name}><a href={doc.url} target="_blank" rel="noreferrer"><FileText size={20} aria-hidden="true" />{doc.name}</a></li>)}</ul>}
            {docsFailed && <p className="hq-none">Their documents didn’t load. Refresh to try again.</p>}
          </Card>
          <Card title="Gigs">
            {org.gig_list.length ? (
              <ul className="hq-rows">{org.gig_list.map((gig) => (
                <li key={gig.id}><Link to={`/hq/gigs/${gig.id}`}><b>{gig.title}</b><small>{gig.date_start ? day(gig.date_start) : 'No date'}, {many(gig.applied, 'applicant')}</small></Link><Tag of={gig.state} /></li>
              ))}</ul>
            ) : <Empty title="No gigs yet" />}
          </Card>
          <Notes about={id} notes={org.notes} reload={reload} />
          <History rows={org.history} />
        </div>
        <div className="hq-stack">
          <Card title="Details" end={<Face name={org.name} src={org.logo_url} size={56} />}>
            <Facts rows={[
              ['Email', <a href={`mailto:${org.email}`}>{org.email}</a>], ['Phone', org.phone && <a href={`tel:${org.phone}`}>{org.phone}</a>],
              ['Website', org.website && <a href={link(org.website)} target="_blank" rel="noreferrer nofollow">{org.website}</a>], ['Place', org.location], ['Works on', org.focus_area], ['Needs', joined?.needs?.join(', ')], ['Heard about us from', joined?.heard], ['About', org.bio],
              ['Joined', day(org.joined)], ['Verified', org.verified_at ? `${day(org.verified_at)}${org.checked_as === 'group' ? ', with a letter and a call' : org.checked_as === 'cac' ? ', with a CAC number' : ''}` : 'Not yet'], ['Last here', ago(org.last_seen)],
            ]} />
          </Card>
          <Card title="Team" text="People they’ve invited to help.">
            {org.team.length ? <ul className="hq-rows">{org.team.map((one) => <li key={one.email}><span><b>{one.email}</b><small>{one.role}</small></span><Tag of={one.status} /></li>)}</ul> : <p className="hq-none">Just the owner.</p>}
          </Card>
          <Card title="Account"><ul className="hq-do"><li><Link to={`/hq/people/${org.user_id}`}>Open the owner’s account</Link><small>Suspend or delete the organisation from there.</small></li></ul></Card>
        </div>
      </div>
      <Ask open={asking === 'verified'} title={`Verify ${org.name}?`} yes="Verify" onClose={() => setAsking(null)} onYes={set('verified', 'Verified')}>
        <p>{org.proof && !org.cac_number && <><b>Only do this after you’ve called both people.</b> Their page will say they were checked with a letter and a call. </>}They get the Verified badge, an email, and can post gigs.{org.missing.length > 0 && <> Still missing: <b>{org.missing.join(', ')}</b>.</>}</p>
      </Ask>
      <Ask open={asking === 'rejected'} title={`Send ${org.name} back?`} yes="Send back" danger onClose={() => setAsking(null)} onYes={set('rejected', 'Sent back')}
        reason={{ label: 'What do they need to fix?', hint: 'They’ll read this in their email.', needed: true }} />
      <Ask open={asking === 'pending'} title={`Remove verification from ${org.name}?`} yes="Remove" danger onClose={() => setAsking(null)} onYes={set('pending', 'Verification removed')}
        reason={{ label: 'Why?', hint: 'Kept in the activity log.' }}>
        <p>They lose the badge and can’t post new gigs. {org.open_gigs > 0 && `Their ${many(org.open_gigs, 'open gig')} will stay up unless you take ${org.open_gigs === 1 ? 'it' : 'them'} down.`}</p>
      </Ask>
    </>
  );
};

export default OrganisationPage;
