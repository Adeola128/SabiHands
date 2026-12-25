import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { act, adminCall, ago, dayTime, useAdmin } from '../../lib/admin';
import { titleOf, useHelpPictures } from '../../lib/help';
import type { HelpKind } from '../../lib/help';
import { Empty, Head, Tag, Wait } from './ui';

interface Message {
  id: string; name: string; email: string; topic: string; message: string; status: 'new' | 'waiting' | 'done'; created_at: string; last_at: string; user_id: string | null; account: string | null;
  kind: HelpKind | 'ralvo' | null; urgent: boolean; page: string | null; problem: string | null; device: string | null; files: string[]; application_id: string | null; gig_id: string | null; gig_title: string | null; org_id: string | null; org_name: string | null;
  replies: { id: string; from_ralvo: boolean; body: string; created_at: string; by: string | null }[];
}
const TOPICS: Record<string, string> = { volunteer_support: 'Volunteer', org_support: 'Organisation', billing: 'Billing', partnership: 'Partnership', other: 'Something else' };
const TABS = [['new', 'New'], ['waiting', 'Waiting on them'], ['done', 'Done']] as const;
const subject = (one: Message) => (one.kind === 'ralvo' ? 'Work waiting 5 days' : titleOf({ kind: one.kind ?? 'question', message: one.message, page: one.page } as Parameters<typeof titleOf>[0]));

const Answer: React.FC<{ one: Message; reload: () => Promise<void> }> = ({ one, reload }) => {
  const keep = `ralvo:hq:answer:${one.id}`;
  const [text, setText] = useState(() => { try { return sessionStorage.getItem(keep) ?? ''; } catch { return ''; } });
  const [busy, setBusy] = useState(false);
  useEffect(() => { try { if (text) sessionStorage.setItem(keep, text); else sessionStorage.removeItem(keep); } catch { /* still on screen */ } }, [keep, text]);
  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy || !text.trim()) return;
    setBusy(true);
    if (await act(adminCall('admin_answer', { question: one.id, words: text }), `Sent to ${one.name.split(' ')[0]}`)) { setText(''); await reload(); }
    setBusy(false);
  };
  return (
    <form className="hq-answer" onSubmit={send}>
      <label htmlFor="answer">Your answer</label>
      <textarea id="answer" rows={5} maxLength={4000} value={text} onChange={(event) => setText(event.target.value)} />
      <div className="hq-actions"><button className="hq-btn go" disabled={busy || !text.trim()}>{busy ? 'Sending' : 'Send answer'}</button><span className="hq-soft">{one.urgent ? 'They’ll read it in Help. The email only says there’s an answer.' : 'They’ll read it in Help and in their email.'}</span></div>
    </form>
  );
};

const Inbox: React.FC = () => {
  const { data, error, reload } = useAdmin<Message[]>('admin_inbox');
  const [tab, setTab] = useState<Message['status']>('new');
  const [picked, setPicked] = useState(() => new URLSearchParams(window.location.search).get('open') ?? '');
  const list = (data ?? []).filter((one) => one.status === tab);
  const open = list.find((one) => one.id === picked) ?? list[0];
  const pictures = useHelpPictures(open?.files ?? []);
  if (!data) return <><Head title="Inbox" /><Wait error={error} retry={reload} /></>;
  const move = async (one: Message, status: Message['status']) => (await act(adminCall('admin_set_message', { message: one.id, new_status: status }), status === 'done' ? 'Closed' : 'Moved')) && reload();
  const facts: [string, React.ReactNode][] = open ? ([
    ['Gig', open.gig_id && <Link to={`/hq/gigs/${open.gig_id}`}>{open.gig_title}</Link>],
    ['With', open.org_id && open.topic !== 'org_support' && <Link to={`/hq/organisations/${open.org_id}`}>{open.org_name}</Link>],
    ['Page', open.page], ['What broke', open.problem], ['They use', open.device],
  ] as [string, React.ReactNode][]).filter(([, value]) => !!value) : [];
  return (
    <>
      <Head title="Inbox" text="Everyone who asked for help. Anything unsafe comes first." />
      <section className="hq-card">
        <div className="hq-tools"><div className="hq-chips" role="group" aria-label="Show">{TABS.map(([key, label]) => (
          <button key={key} aria-pressed={tab === key} onClick={() => setTab(key)}>{label}<span>{data.filter((one) => one.status === key).length}</span></button>
        ))}</div></div>
        {open ? (
          <div className="hq-mail">
            <ul>{list.map((one) => (
              <li key={one.id}><button className={one.urgent ? 'red' : ''} aria-current={one === open} onClick={() => setPicked(one.id)}><b>{one.name}</b><small>{ago(one.last_at)}</small><span>{one.urgent && one.status === 'new' ? 'Felt unsafe. Answer this first' : subject(one)}</span></button></li>
            ))}</ul>
            <article key={open.id}>
              {open.urgent ? <span className="hq-tag bad">Felt unsafe</span> : <Tag of="calm">{TOPICS[open.topic] ?? open.topic}</Tag>}
              <h2>{subject(open)}</h2>
              <p className="hq-soft">{open.name}, {open.email}{open.account && <>. <Link to={`/hq/people/${open.account}`}>See their account</Link></>}</p>
              <div className="hq-talk">
                <p>{open.message}</p>
                {pictures.length > 0 && <div className="hq-pics">{pictures.map((url, i) => <a key={url} href={url} target="_blank" rel="noreferrer"><img src={url} alt={`Picture ${i + 1} they added`} /></a>)}</div>}
                <small>{dayTime(open.created_at)}</small>
                {open.replies.map((one) => <React.Fragment key={one.id}><p className={one.from_ralvo ? 'us' : ''}>{one.body}</p><small className={one.from_ralvo ? 'us' : ''}>{one.from_ralvo ? one.by ?? 'Ralvo' : open.name.split(' ')[0]}, {dayTime(one.created_at)}</small></React.Fragment>)}
              </div>
              {facts.length > 0 && <><h3>What Ralvo noticed</h3><dl className="hq-noticed">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></>}
              {open.user_id && <Answer one={open} reload={reload} />}
              <div className="hq-actions">
                {!open.user_id && open.kind !== 'ralvo' && <a className="hq-btn go" href={`mailto:${open.email}?subject=${encodeURIComponent('Your message to Ralvo')}&body=${encodeURIComponent(`Hello ${open.name.split(' ')[0]},\n\n\n\nYou wrote:\n${open.message.slice(0, 1200)}`)}`}>Reply by email</a>}
                {open.kind === 'ralvo' && <Link className="hq-btn go" to="/hq/submissions">Open Submissions</Link>}
                {!open.user_id && open.status === 'new' && <button className="hq-btn quiet" onClick={() => move(open, 'waiting')}>Waiting on them</button>}
                {open.status !== 'done' ? <button className="hq-btn quiet" onClick={() => move(open, 'done')}>Close it</button> : <button className="hq-btn quiet" onClick={() => move(open, 'new')}>Open again</button>}
              </div>
            </article>
          </div>
        ) : <Empty title={tab === 'new' ? 'No new messages' : 'Nothing here'} />}
      </section>
    </>
  );
};

export default Inbox;
