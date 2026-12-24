import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { act, adminCall, ago, dayTime, useAdmin } from '../../lib/admin';
import { Empty, Head, Tag, Wait } from './ui';

interface Message { id: string; name: string; email: string; topic: string; message: string; status: 'new' | 'waiting' | 'done'; created_at: string; user_id: string | null }
const TOPICS: Record<string, string> = { volunteer_support: 'Help for a volunteer', org_support: 'Help for an organisation', billing: 'Billing', partnership: 'Partnership', other: 'Something else' };
const TABS = [['new', 'New'], ['waiting', 'Waiting on them'], ['done', 'Done']] as const;

const Inbox: React.FC = () => {
  const { data, error, reload } = useAdmin<Message[]>('admin_inbox');
  const [tab, setTab] = useState<Message['status']>('new');
  const [picked, setPicked] = useState('');
  if (!data) return <><Head title="Inbox" /><Wait error={error} retry={reload} /></>;
  const list = data.filter((one) => one.status === tab);
  const open = list.find((one) => one.id === picked) ?? list[0];
  const move = async (one: Message, status: Message['status']) => (await act(adminCall('admin_set_message', { message: one.id, new_status: status }), status === 'done' ? 'Marked done' : 'Moved')) && reload();
  return (
    <>
      <Head title="Inbox" text="What people send from the contact page. Replies go from your own email." />
      <section className="hq-card">
        <div className="hq-tools"><div className="hq-chips" role="group" aria-label="Show">{TABS.map(([key, label]) => (
          <button key={key} aria-pressed={tab === key} onClick={() => setTab(key)}>{label}<span>{data.filter((one) => one.status === key).length}</span></button>
        ))}</div></div>
        {open ? (
          <div className="hq-mail">
            <ul>{list.map((one) => (
              <li key={one.id}><button aria-current={one === open} onClick={() => setPicked(one.id)}><b>{one.name}</b><small>{ago(one.created_at)}</small><span>{one.message}</span></button></li>
            ))}</ul>
            <article>
              <Tag of="calm">{TOPICS[open.topic] ?? open.topic}</Tag>
              <h2>{open.name}</h2>
              <p className="hq-soft">{open.email}, {dayTime(open.created_at)}{open.user_id && <>. <Link to={`/hq/people/${open.user_id}`}>See their account</Link></>}</p>
              <p className="hq-long">{open.message}</p>
              <div className="hq-actions">
                <a className="hq-btn go" href={`mailto:${open.email}?subject=${encodeURIComponent('Your message to Ralvo')}&body=${encodeURIComponent(`Hello ${open.name.split(' ')[0]},\n\n\n\nYou wrote:\n${open.message.slice(0, 1200)}`)}`}>Reply by email</a>
                {open.status !== 'waiting' && <button className="hq-btn quiet" onClick={() => move(open, 'waiting')}>Waiting on them</button>}
                {open.status !== 'done' ? <button className="hq-btn" onClick={() => move(open, 'done')}>Mark done</button> : <button className="hq-btn quiet" onClick={() => move(open, 'new')}>Open again</button>}
              </div>
            </article>
          </div>
        ) : <Empty title={tab === 'new' ? 'No new messages' : 'Nothing here'} />}
      </section>
    </>
  );
};

export default Inbox;
