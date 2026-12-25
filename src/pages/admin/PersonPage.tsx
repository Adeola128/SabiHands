import React, { useState } from 'react';
import CvLink from '../../components/CvLink';
import { cvName } from '../../lib/cv';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { act, adminCall, ago, day, dayTime, downloadPerson, many, useAdmin } from '../../lib/admin';
import type { Person } from '../../lib/admin';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { workState } from './Submissions';
import { Ask, Card, Empty, Face, Facts, Head, History, Notes, Numbers, Tag, Wait } from './ui';

const site = (url?: string | null) => (url && /^https?:\/\//i.test(url) ? <a href={url} target="_blank" rel="noreferrer nofollow">{url.replace(/^https?:\/\/(www\.)?/i, '')}</a> : url);

const PersonPage: React.FC = () => {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data: one, error, reload } = useAdmin<Person | null>('admin_person', { person: id });
  const { data: joined } = useAdmin<{ doing?: string; heard?: string }>('admin_joining', { person: id });
  const [asking, setAsking] = useState<'suspend' | 'restore' | 'delete' | 'admin' | 'unadmin' | 'password' | null>(null);
  const back = { to: '/hq/people', label: 'People' };
  if (!one) return <><Head title="Person" back={back} /><Wait error={error} retry={reload} /></>;

  const me = one.id === user?.id;
  const admin = one.kind === 'admin';
  const v = one.profile;
  const close = () => setAsking(null);
  const then = async (work: Promise<unknown>, done: string) => {
    const ok = await act(work, done);
    if (ok) void reload();
    return ok;
  };

  const remove = async (typed: string) => {
    const ok = await act(adminCall('admin_delete_person', { person: id, typed_email: typed }), 'Account deleted');
    if (!ok) return false;
    // The database part is done. Their pictures and papers sit in file storage, so they go separately.
    let left = 0;
    for (const bucket of [...new Set(one.files.map((file) => file.bucket))]) {
      const names = one.files.filter((file) => file.bucket === bucket).map((file) => file.name);
      const { error: failed } = await supabase.storage.from(bucket).remove(names);
      if (failed) left += names.length;
    }
    if (left) toast.error(`The account is gone, but ${many(left, 'file')} stayed in storage. Delete ${left === 1 ? 'it' : 'them'} in Supabase.`, { duration: 12000 });
    navigate('/hq/people', { replace: true });
    return true;
  };

  return (
    <>
      <Head title={one.name} back={back} text={<span className="hq-tags"><Tag of={one.kind} />{one.suspended_at && <Tag of="suspended" />}{!one.confirmed && <Tag of="pending">Email not confirmed</Tag>}</span>}>
        <button className="hq-btn quiet" onClick={() => downloadPerson(one)}>Download their data</button>
        {!admin && (one.suspended_at
          ? <button className="hq-btn go" onClick={() => setAsking('restore')}>Lift suspension</button>
          : <button className="hq-btn" onClick={() => setAsking('suspend')}>Suspend</button>)}
      </Head>

      {one.suspended_at && <p className="hq-alert"><b>Suspended {day(one.suspended_at)}.</b> {one.suspended_reason}</p>}

      <Numbers of={[
        { label: 'Applied for', value: one.applied, under: many(one.applied, 'gig').replace(/^\S+ /, '') },
        { label: 'Accepted', value: one.accepted },
        { label: 'Showed up', value: one.showed_up, under: 'In person' },
        { label: 'Handed in work', value: one.handed_in, under: `${one.work_approved} approved` },
        { label: 'Certificates', value: one.certificates },
      ]} />

      <div className="hq-two wide">
        <div className="hq-stack">
          {one.org_id && (
            <Card title="Runs an organisation" end={<Link className="hq-btn quiet" to={`/hq/organisations/${one.org_id}`}>Open it</Link>}>
              <p className="hq-tags"><b>{one.org_name}</b><Tag of={one.org_status ?? 'pending'} /></p>
            </Card>
          )}
          <Card title="Applications">
            {one.applications.length ? (
              <ul className="hq-rows">{one.applications.map((a) => (
                <li key={a.id}><Link to={`/hq/gigs/${a.gig_id}`}><b>{a.gig}</b><small>{a.org_name}, applied {day(a.applied_at)}</small></Link><span className="hq-tags"><Tag of={a.status} />{a.came && <Tag of="came" />}{a.work && <Tag of={workState(a)} />}</span></li>
              ))}</ul>
            ) : <Empty title="No applications yet" />}
          </Card>
          <Card title="Certificates">
            {one.certificate_list.length ? (
              <ul className="hq-rows">{one.certificate_list.map((c) => (
                <li key={c.id}><Link to={`/hq/certificates?q=${encodeURIComponent(c.code)}`}><b>{c.gig}</b><small>{c.code}, {day(c.issued_at)}</small></Link><Tag of={c.revoked_at ? 'cancelled' : 'valid'} /></li>
              ))}</ul>
            ) : <Empty title="No certificates yet" />}
          </Card>
          <Notes about={id} notes={one.notes} reload={reload} />
          <History rows={one.history} />
        </div>

        <div className="hq-stack">
          <Card title="Details" className="lead" end={<Face name={one.name} src={one.avatar} size={56} />}>
            <Facts rows={[
              ['Email', <a href={`mailto:${one.email}`}>{one.email}</a>],
              ['Phone', one.phone && <a href={`tel:${one.phone}`}>{one.phone}</a>],
              ['Place', one.location],
              ['Joined', day(one.joined)],
              ['Last here', ago(one.last_seen)],
              ['Signs in with', one.signs_in_with === 'google' ? 'Google' : 'Email'],
              ['Posts and comments', one.posts],
            ]} />
          </Card>
          {v && (
            <Card title="Profile" end={<Tag of={one.profile_done ? 'done' : 'pending'}>{one.profile_done ? 'Finished' : 'Not finished'}</Tag>}>
              <Facts rows={[
                ['Came to', v.primary_goals?.join(', ')], ['Does now', joined?.doing], ['Heard about us from', joined?.heard], ['Headline', v.headline], ['About', v.bio], ['Cares about', v.interests?.join(', ')], ['Skills', v.skills?.join(', ')], ['Education', v.education],
                ['Why they volunteer', v.motivation], ['Free', v.pref_availability], ['CV', v.resume_url && <CvLink address={v.resume_url} style={{ textDecoration: 'underline', overflowWrap: 'anywhere' }}>{cvName(v.resume_url)}</CvLink>], ['LinkedIn', site(v.linkedin_url)], ['Portfolio', site(v.portfolio_url)],
              ]} />
            </Card>
          )}
          <Card title="Account">
            <ul className="hq-do">
              {one.signs_in_with !== 'google' && <li><button onClick={() => setAsking('password')}>Send a password reset</button><small>Emails them a link to choose a new one.</small></li>}
              {me ? <li><small>This is you. Another admin has to change your access.</small></li> : admin
                ? <li><button onClick={() => setAsking('unadmin')}>Remove admin access</button><small>Needed before you can suspend or delete them.</small></li>
                : <><li><button onClick={() => setAsking('admin')}>Make them an admin</button><small>They’ll see and control everything here.</small></li>
                  <li><button className="bad" onClick={() => setAsking('delete')}>Delete this account</button><small>Gone for good. Suspend if you might change your mind.</small></li></>}
            </ul>
          </Card>
        </div>
      </div>

      <Ask open={asking === 'suspend'} title={`Suspend ${one.name}?`} yes="Suspend" danger reason={{ label: 'Why?', hint: 'Only admins see this.', needed: true }} onClose={close}
        onYes={(text) => then(adminCall('admin_suspend', { person: id, suspend: true, reason: text }), 'Suspended')}>
        <p>They can’t sign in again until you lift it. If they’re using Ralvo right now, it can take up to an hour to stop.{one.org_id && ' Their open gigs come down too, and go back up when you lift it.'}</p>
      </Ask>
      <Ask open={asking === 'restore'} title={`Lift the suspension on ${one.name}?`} yes="Lift it" onClose={close} onYes={() => then(adminCall('admin_suspend', { person: id, suspend: false }), 'Suspension lifted')}>
        <p>They can sign in again straight away.{one.org_id && ' Gigs that came down with the suspension go back up.'}</p>
      </Ask>
      <Ask open={asking === 'delete'} title={`Delete ${one.name}?`} yes="Delete for good" danger type={one.email} onClose={close} onYes={remove}>
        {one.org_certificates > 0 ? (
          <p><b>This will be refused.</b> Volunteers hold {many(one.org_certificates, 'certificate')} from {one.org_name}. Suspend the account instead, so their proof still works.</p>
        ) : (
          <><p>You can’t undo this. It removes:</p>
            <ul>
              <li>their account and profile</li>
              <li>{many(one.applications.length, 'application')} and {many(one.certificate_list.length, 'certificate')}</li>
              <li>{one.posts > 0 && `${many(one.posts, 'post or comment', 'posts and comments')}, and `}every message to or from them</li>
              {one.files.length > 0 && <li>{many(one.files.length, 'uploaded file')}</li>}
              {one.org_id && <li><b>{one.org_name}</b>, with {many(one.org_gigs, 'gig')} and {many(one.org_applications, 'volunteer application')}</li>}
            </ul></>
        )}
      </Ask>
      <Ask open={asking === 'admin'} title={`Make ${one.name} an admin?`} yes="Make admin" type={one.email} onClose={close} onYes={() => then(adminCall('admin_set_admin', { person: id, make_admin: true }), 'They’re an admin now')}>
        <p>They’ll be able to see everyone’s details, delete accounts and add other admins.</p>
      </Ask>
      <Ask open={asking === 'unadmin'} title={`Remove admin access from ${one.name}?`} yes="Remove access" danger onClose={close} onYes={() => then(adminCall('admin_set_admin', { person: id, make_admin: false }), 'Admin access removed')}>
        <p>They keep their Ralvo account but can’t open HQ any more.</p>
      </Ask>
      <Ask open={asking === 'password'} title="Send a password reset?" yes="Send it" onClose={close} onYes={() => act(
        supabase.auth.resetPasswordForEmail(one.email, { redirectTo: `${window.location.origin}/reset-password` }).then(({ error: failed }) => { if (failed) throw failed; }), 'Reset email sent')}>
        <p>Goes to {one.email}. Last here {dayTime(one.last_seen) || 'never'}.</p>
      </Ask>
    </>
  );
};

export default PersonPage;
