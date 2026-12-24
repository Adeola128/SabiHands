import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { act, adminCall, day, dayTime, many, useAdmin } from '../../lib/admin';
import type { ApplicationRow, Gig } from '../../lib/admin';
import { workState } from './Submissions';
import { WorkBox } from './Work';
import { Ask, Card, Empty, Facts, Head, History, Notes, Numbers, Tag, Wait } from './ui';

// Nigeria is always one hour ahead of UTC
const toBox = (at: string | null) => (at ? new Date(new Date(at).getTime() + 3600000).toISOString().slice(0, 16) : '');
const fromBox = (text: string) => (text ? new Date(`${text}:00+01:00`).toISOString() : null);

const Edit: React.FC<{ gig: Gig; open: boolean; onClose: () => void; onSaved: () => void }> = ({ gig, open, onClose, onSaved }) => {
  const box = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open && !box.current?.open) box.current?.showModal();
    if (!open && box.current?.open) box.current.close();
  }, [open]);
  const start: Record<string, string> = {
    title: gig.title, description: gig.description, location: gig.location ?? '', category: gig.category ?? '', date_start: toBox(gig.date_start), date_end: toBox(gig.date_end), volunteers_needed: String(gig.volunteers_needed ?? ''),
  };
  return (
    <dialog ref={box} className="hq-ask big" aria-labelledby="hq-edit" onClose={onClose}>
      {open && (
        <form onSubmit={async (e) => {
          e.preventDefault();
          const now = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
          const changes = Object.fromEntries(Object.entries(now).filter(([key, value]) => value.replace(/\r\n/g, '\n') !== start[key].replace(/\r\n/g, '\n')).map(([key, value]) =>
            [key, key.startsWith('date_') ? fromBox(value) : key === 'volunteers_needed' ? (value ? Number(value) : null) : value]));
          if (!Object.keys(changes).length) return onClose();
          setBusy(true);
          const ok = await act(adminCall('admin_edit_gig', { gig: gig.id, changes }), 'Gig saved');
          setBusy(false);
          if (ok) onSaved();
        }}>
          <h2 id="hq-edit">Edit this gig</h2>
          <label>Title<input name="title" defaultValue={start.title} required maxLength={200} /></label>
          <label>What volunteers will do<textarea name="description" rows={6} defaultValue={start.description} required /></label>
          <div className="hq-pair">
            <label>Starts<input type="datetime-local" name="date_start" defaultValue={start.date_start} /></label>
            <label>Ends<input type="datetime-local" name="date_end" defaultValue={start.date_end} /></label>
          </div>
          <div className="hq-pair">
            <label>Place<input name="location" defaultValue={start.location} /></label>
            <label>Volunteers needed<input type="number" name="volunteers_needed" min={1} max={100000} defaultValue={start.volunteers_needed} /></label>
          </div>
          <label>Category<input name="category" defaultValue={start.category} /></label>
          <div className="hq-ask-end"><button type="button" className="hq-btn quiet" onClick={onClose}>Cancel</button><button className="hq-btn go" disabled={busy}>{busy ? 'Saving' : 'Save'}</button></div>
        </form>
      )}
    </dialog>
  );
};

const GigPage: React.FC = () => {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { data: gig, error, reload } = useAdmin<Gig | null>('admin_gig', { gig: id });
  const [asking, setAsking] = useState<'edit' | 'closed' | 'rejected' | 'published' | 'delete' | null>(null);
  const [answer, setAnswer] = useState<{ id: string; name: string; status: 'accepted' | 'declined' } | null>(null);
  const [work, setWork] = useState<ApplicationRow | null>(null);
  const back = { to: '/hq/gigs', label: 'Gigs' };
  if (!gig) return <><Head title="Gig" back={back} /><Wait error={error} retry={reload} /></>;

  const close = () => setAsking(null);
  const then = async (work: Promise<unknown>, done: string) => {
    const ok = await act(work, done);
    if (ok) void reload();
    return ok;
  };
  const set = (status: string, done: string) => (reason: string) => then(adminCall('admin_set_gig', { gig: id, new_status: status, reason: reason || null }), done);

  return (
    <>
      <Head title={gig.title} back={back} text={<span className="hq-tags"><Tag of={gig.state} /><Link to={`/hq/organisations/${gig.org_id}`}>{gig.org_name}</Link></span>}>
        {['open', 'ended'].includes(gig.state) && <a className="hq-btn quiet" href={`/gig/${gig.slug || gig.id}`} target="_blank" rel="noreferrer">See it live</a>}
        <button className="hq-btn quiet" onClick={() => setAsking('edit')}>Edit</button>
        {gig.state === 'open' && <button className="hq-btn" onClick={() => setAsking('closed')}>Close it</button>}
        {(gig.state === 'taken_down' || gig.state === 'closed') && <button className="hq-btn go" onClick={() => setAsking('published')}>Put it back up</button>}
      </Head>
      {gig.state === 'taken_down' && <p className="hq-alert"><b>Taken down.</b> {gig.rejection_reason}</p>}
      <Numbers of={[
        { label: 'Applied', value: gig.applied, under: `${gig.waiting} waiting` },
        { label: 'Accepted', value: gig.accepted, under: gig.volunteers_needed ? `Of ${gig.volunteers_needed} needed` : 'No limit set' },
        gig.needs_work ? { label: 'Handed in work', value: gig.handed_in, under: `${gig.work_approved} approved, ${gig.to_review} to review` } : { label: 'Showed up', value: gig.showed_up, under: 'In person' },
        { label: 'Certificates', value: gig.certificates },
      ]} />
      <div className="hq-two wide">
        <div className="hq-stack">
          <Card title="Applicants">
            {gig.applicants.length ? (
              <ul className="hq-rows">{gig.applicants.map((a) => (
                <li key={a.id}>
                  <Link to={`/hq/people/${a.volunteer_id}`}><b>{a.volunteer}</b><small>Applied {day(a.applied_at)}</small>{a.pitch && <q>{a.pitch}</q>}</Link>
                  {a.status === 'pending' ? (
                    <span className="hq-mini">
                      <button className="hq-btn quiet" onClick={() => setAnswer({ id: a.id, name: a.volunteer, status: 'declined' })}>Decline</button>
                      <button className="hq-btn go" onClick={() => setAnswer({ id: a.id, name: a.volunteer, status: 'accepted' })}>Accept</button>
                    </span>
                  ) : (
                    <span className="hq-tags hq-end">
                      {a.came ? <Tag of="came" /> : a.work || (gig.needs_work && a.status === 'accepted') ? <Tag of={workState(a)} /> : <Tag of={a.status} />}
                      {a.work && <button className="hq-btn quiet" onClick={() => setWork(a)}>See the work</button>}
                    </span>
                  )}
                </li>
              ))}</ul>
            ) : <Empty title="Nobody has applied yet" />}
          </Card>
          <Card title="What volunteers will do"><p className="hq-long">{gig.description}</p></Card>
          <Notes about={id} notes={gig.notes} reload={reload} />
          <History rows={gig.history} />
        </div>
        <div className="hq-stack">
          <Card title="Details" className="lead">
            {gig.image_url && <img className="hq-photo" src={gig.image_url} alt="" />}
            <Facts rows={[
              ['Starts', dayTime(gig.date_start)], ['Ends', dayTime(gig.date_end)], ['Hours', gig.hours_required || null], ['Place', gig.location], ['Finishes with', gig.needs_work ? 'Work handed in' : 'Showing up in person'],
              ['Category', gig.category], ['Skills', gig.skills_required?.join(', ')], ['Posted', day(gig.created_at)],
            ]} />
          </Card>
          <Card title="Remove it">
            <ul className="hq-do">
              {gig.state !== 'taken_down' && <li><button className="bad" onClick={() => setAsking('rejected')}>Take it down</button><small>Hides it. The organisation can’t put it back, only you can.</small></li>}
              <li><button className="bad" onClick={() => setAsking('delete')}>Delete it</button><small>Gone for good, with its applications.</small></li>
            </ul>
          </Card>
        </div>
      </div>
      <WorkBox work={work} onClose={() => setWork(null)} onDone={reload} />
      <Edit gig={gig} open={asking === 'edit'} onClose={close} onSaved={() => { close(); void reload(); }} />
      <Ask open={asking === 'closed'} title="Close this gig?" yes="Close it" onClose={close} onYes={set('closed', 'Gig closed')}><p>Nobody new can apply. People already accepted keep their place.</p></Ask>
      <Ask open={asking === 'published'} title="Put this gig back up?" yes="Put it up" onClose={close} onYes={set('published', 'Gig is back up')}>
        <p>{gig.date_end && new Date(gig.date_end) < new Date() ? 'Its date has passed, so it will show as ended. Edit the date to open it.' : 'Volunteers can find it and apply again.'}</p>
      </Ask>
      <Ask open={asking === 'rejected'} title="Take this gig down?" yes="Take it down" danger onClose={close} onYes={set('rejected', 'Gig taken down')} reason={{ label: 'Why?', hint: 'The organisation sees this next to the gig.', needed: true }} />
      <Ask open={asking === 'delete'} title="Delete this gig?" yes="Delete for good" danger type={gig.title.trim()} onClose={close}
        onYes={async () => {
          const ok = await act(adminCall('admin_delete_gig', { gig: id }), 'Gig deleted');
          if (ok) navigate('/hq/gigs', { replace: true });
          return ok;
        }}>
        <p>{gig.certificates ? <><b>This will be refused.</b> Volunteers hold {many(gig.certificates, 'certificate')} from it. Take it down instead, so their proof still works.</> : `You can’t undo this. ${many(gig.applied, 'application')} will go with it, and nobody is told.`}</p>
      </Ask>
      <Ask open={!!answer} title={`${answer?.status === 'accepted' ? 'Accept' : 'Decline'} ${answer?.name ?? ''}?`} yes={answer?.status === 'accepted' ? 'Accept' : 'Decline'} danger={answer?.status === 'declined'} onClose={() => setAnswer(null)}
        onYes={() => then(adminCall('admin_set_application', { application: answer?.id, new_status: answer?.status }), answer?.status === 'accepted' ? 'Accepted' : 'Declined')}>
        <p>They get an email about it straight away. {gig.org_name} usually decides this.</p>
      </Ask>
    </>
  );
};

export default GigPage;
