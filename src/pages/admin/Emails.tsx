import React, { useMemo, useState } from 'react';
import { news, nudge } from '../../../supabase/functions/_shared/emails';
import type { Nudge } from '../../../supabase/functions/_shared/emails';
import { act, adminCall, ago, useAdmin } from '../../lib/admin';
import { Ask, Head, Wait } from './ui';

interface Row { kind: string; who: 'volunteer' | 'organisation'; label: string; about: string; done_label: string | null; enabled: boolean; waiting: number; due: number; sent: number; people: number; did: number }
type Audience = 'volunteers' | 'organisations' | 'everyone';
interface Data { nudges: Row[]; answers: Partial<Record<'ready' | 'near' | 'unsure' | 'later', number>>; stopped: number; audience: Record<Audience, number>; posts: { id: string; subject: string; audience: Audience; sent_to: number; sent_at: string }[] }

const many = (n: number, one = 'person', more = 'people') => `${n} ${n === 1 ? one : more}`;
const ANSWERS = { ready: 'Ready for a gig', near: 'Nothing near them', unsure: 'Don’t know how to start', later: 'Busy, ask later' };
const gig = (id: string, title: string, orgName: string, location: string) => ({ id, title, orgName, location, dateStart: new Date(Date.now() + 12 * 86400000).toISOString() });
/** Made-up details, so every email can be looked at before it goes to anyone */
const SAMPLE: Partial<Nudge> = {
  token: 'sample', interests: true, bio: false, photo: false, gigs: [gig('1', 'Read with children on Saturday', 'Sample Reading Club', 'Bodija, Ibadan'), gig('2', 'Design a flyer for a food drive', 'Sample Food Bank', 'Remote')],
  certificateId: 'sample', gigId: 'sample', gigTitle: 'Read with children on Saturday', orgName: 'Sample Reading Club', focus: 'Education', count: 3, people: [{ name: 'Seyi Sample', days: 3 }, { name: 'Amaka Sample', days: 2 }, { name: 'Musa Sample', days: 2 }],
};
const Paper: React.FC<{ html: string; title: string }> = ({ html, title }) => <iframe className="hq-paper" title={title} srcDoc={html.replace('<head>', '<head><base target="_blank">')} sandbox="" />;

const BLANK = { subject: '', headline: '', words: '', label: '', url: '', audience: 'volunteers' as Audience };
const Write: React.FC<{ data: Data; reload: () => void }> = ({ data, reload }) => {
  const [form, setForm] = useState(BLANK);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof BLANK) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [key]: e.target.value });
  const html = useMemo(() => news({ subject: form.subject, headline: form.headline || 'Your headline', words: form.words || 'Your words show here as you write them.', buttonLabel: form.label, buttonUrl: form.url, token: 'sample' }).html, [form]);
  const send = (test: boolean) => adminCall<number>('admin_send_news', { title: form.subject, top: form.headline, body: form.words, label: form.label, url: form.url, send_to: form.audience, test });
  const ready = form.subject.trim() && form.headline.trim() && form.words.trim();
  const count = data.audience[form.audience];
  return (
    <section className="hq-card">
      <h2>Tell people what’s new</h2>
      <p className="hq-soft">Only people who asked for news get this. {many(data.audience.everyone)} so far.</p>
      <div className="hq-write">
        <div className="hq-form">
          <label>Subject<input value={form.subject} maxLength={90} onChange={set('subject')} placeholder="Three new organisations in Ibadan" /></label>
          <label>Headline<input value={form.headline} maxLength={60} onChange={set('headline')} placeholder="More doors are open." /></label>
          <label>Words<textarea rows={8} maxLength={4000} value={form.words} onChange={set('words')} placeholder="Leave an empty line to start a new paragraph." /></label>
          <label>Button (if you want one)<input value={form.label} maxLength={40} onChange={set('label')} placeholder="See the gigs" /></label>
          <label>Where the button goes<input value={form.url} maxLength={500} inputMode="url" onChange={set('url')} placeholder="https://www.ralvo.com.ng/…" /></label>
          <label>Who gets it<select value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value as Audience })}><option value="volunteers">Volunteers ({data.audience.volunteers})</option><option value="organisations">Organisations ({data.audience.organisations})</option><option value="everyone">Everyone ({data.audience.everyone})</option></select></label>
          <div className="hq-write-end">
            <button className="hq-btn" disabled={!ready || busy} onClick={async () => { setBusy(true); await act(send(true), 'Test sent to your own email'); setBusy(false); }}>Send me a test</button>
            <button className="hq-btn go" disabled={!ready || busy || !count} onClick={() => setAsking(true)}>Send to {many(count)}</button>
          </div>
          {!count && <p className="hq-soft">Nobody in this group has asked for news yet. People can say yes when they join, and when they answer a check-in.</p>}
        </div>
        <Paper html={html} title="How your email looks" />
      </div>
      {data.posts.length > 0 && <ul className="hq-rows">{data.posts.map((post) => <li key={post.id}><span><b>{post.subject}</b><br /><span className="hq-soft">{many(post.sent_to)}, {post.audience}, {ago(post.sent_at)}</span></span></li>)}</ul>}
      <Ask open={asking} title={`Send this to ${many(count)}?`} yes="Send it" onClose={() => setAsking(false)} onYes={async () => {
        const ok = await act(send(false), 'Sent');
        if (ok) { setForm(BLANK); reload(); }
        return ok;
      }}><p>“{form.subject}” goes out straight away. You can’t take it back.</p></Ask>
    </section>
  );
};

const Emails: React.FC = () => {
  const { data, error, reload } = useAdmin<Data>('admin_emails');
  const [seeing, setSeeing] = useState<Row | null>(null);
  const [step, setStep] = useState(1);
  const [turning, setTurning] = useState<Row | null>(null);
  const [waitingToo, setWaitingToo] = useState(false);
  if (!data) return <><Head title="Emails" /><Wait error={error} retry={reload} /></>;
  const open = (row: Row) => { setStep(1); setSeeing(row); };
  const sample = seeing && nudge({ ...SAMPLE, kind: seeing.kind, step, name: seeing.who === 'organisation' ? 'Sample Reading Club' : 'Ada Sample' });
  const answers = Object.entries(ANSWERS).map(([key, label]) => ({ label, n: data.answers[key as keyof typeof ANSWERS] ?? 0 }));
  return (
    <>
      <Head title="Emails" text="Check-ins go out every morning at 10. Nobody gets more than one every 3 days, and each one stops when the person does the thing." />
      {(['organisation', 'volunteer'] as const).map((who) => (
        <section className="hq-card" key={who}>
          <h2>{who === 'organisation' ? 'To organisations' : 'To volunteers'}</h2>
          <ul className="hq-rows hq-emails">
            {data.nudges.filter((row) => row.who === who).map((row) => (
              <li key={row.kind}>
                <div>
                  <b>{row.label}</b>
                  <p className="hq-soft">{row.about}</p>
                  <p>{row.sent ? `${row.sent} sent in 30 days` : 'None sent in 30 days'}{row.done_label && row.people > 0 && `. ${row.did} of ${many(row.people)} ${row.done_label} after`}{!row.enabled && row.waiting > 0 && `. ${many(row.waiting)} would get it now`}</p>
                </div>
                <div className="hq-emails-end">
                  <button className="hq-btn quiet" onClick={() => open(row)}>See it</button>
                  <button type="button" role="switch" aria-checked={row.enabled} aria-label={row.label} className="hq-switch" onClick={() => { setWaitingToo(false); setTurning(row); }}><i /></button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <section className="hq-card">
        <h2>What people answered</h2>
        <p className="hq-soft">From “How is it going?”</p>
        {answers.some((one) => one.n) ? <ul className="hq-rows">{answers.map((one) => <li key={one.label}><span>{one.label}</span><b>{one.n}</b></li>)}</ul> : <p>No answers yet.</p>}
        <p className="hq-soft">{many(data.stopped)} stopped reminders and check-ins.</p>
      </section>
      <Write data={data} reload={reload} />

      <Ask open={!!turning} title={turning?.enabled ? 'Stop sending this?' : 'Start sending this?'} yes={turning?.enabled ? 'Stop' : 'Start'} danger={turning?.enabled} onClose={() => setTurning(null)} onYes={async () => {
        const ok = await act(adminCall('admin_switch_nudge', { which: turning?.kind, on_now: !turning?.enabled, include_waiting: waitingToo }), turning?.enabled ? 'Stopped' : 'Started. The first ones go out at 10am.');
        if (ok) void reload();
        return ok;
      }}>
        <p><b>{turning?.label}.</b> {turning?.about}</p>
        {turning && !turning.enabled && turning.waiting > 0 && (
          <fieldset className="hq-pickone"><legend>Who should get it?</legend>
            <label><input type="radio" name="who" checked={!waitingToo} onChange={() => setWaitingToo(false)} />Only people it fits from today on</label>
            <label><input type="radio" name="who" checked={waitingToo} onChange={() => setWaitingToo(true)} />Also the {many(turning.waiting)} it fits now, from the next 10am</label>
          </fieldset>
        )}
      </Ask>
      <Seen row={seeing} step={step} onStep={setStep} email={sample} onClose={() => setSeeing(null)} />
    </>
  );
};

const Seen: React.FC<{ row: Row | null; step: number; onStep: (n: number) => void; email: { subject: string; html: string } | null; onClose: () => void }> = ({ row, step, onStep, email, onClose }) => {
  const box = React.useRef<HTMLDialogElement>(null);
  React.useEffect(() => {
    if (row && !box.current?.open) box.current?.showModal();
    if (!row && box.current?.open) box.current.close();
  }, [row]);
  const twice = !!row && !['share_proof', 'find_me', 'check_in', 'applicants', 'come_back', 'need_hands'].includes(row.kind);
  return (
    <dialog ref={box} className="hq-ask big" aria-labelledby="hq-seen" onClose={onClose}>
      {row && email && (
        <>
          <div><h2 id="hq-seen">{email.subject}</h2><p className="hq-soft">Shown with made-up names.</p></div>
          {twice && <div className="hq-chips">{[1, 2].map((n) => <button key={n} type="button" aria-pressed={step === n} onClick={() => onStep(n)}>{n === 1 ? 'First email' : 'Reminder'}</button>)}</div>}
          <Paper html={email.html} title={email.subject} />
          <div className="hq-ask-end"><button type="button" className="hq-btn" onClick={onClose}>Close</button></div>
        </>
      )}
    </dialog>
  );
};

export default Emails;
