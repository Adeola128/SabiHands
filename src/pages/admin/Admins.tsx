import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { act, ago, day, useAdmin } from '../../lib/admin';
import type { PersonRow } from '../../lib/admin';
import { Ask, Card, Head, Wait, Who } from './ui';

const Admins: React.FC = () => {
  const { data, error, reload } = useAdmin<PersonRow[]>('admin_people');
  const [email, setEmail] = useState('');
  const [asking, setAsking] = useState(false);
  const admins = useMemo(() => data?.filter((one) => one.kind === 'admin') ?? [], [data]);
  const known = data?.find((one) => one.email.toLowerCase() === email.trim().toLowerCase());
  return (
    <>
      <Head title="Admins" text="Admins can see everyone’s details and delete accounts. Keep this list short." />
      {!data ? <Wait error={error} retry={reload} /> : (
        <div className="hq-two wide">
          <Card title={admins.length === 1 ? '1 admin' : `${admins.length} admins`}>
            <ul className="hq-rows">{admins.map((one) => <li key={one.id}><Link to={`/hq/people/${one.id}`}><Who name={one.name} under={one.email} src={one.avatar} /></Link><small>Last here {ago(one.last_seen).toLowerCase()}, joined {day(one.joined)}</small></li>)}</ul>
          </Card>
          <Card title="Add an admin" text="For someone new to Ralvo. We’ll email them a way in.">
            <form className="hq-form" onSubmit={(e) => { e.preventDefault(); setAsking(true); }}>
              <label>Their email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
              {known ? <p className="hq-tell">They already have an account. <Link to={`/hq/people/${known.id}`}>Open it</Link> to make them an admin.</p> : <button className="hq-btn go" disabled={!email.trim()}>Invite</button>}
            </form>
          </Card>
        </div>
      )}
      <Ask open={asking} title={`Give ${email} full control?`} yes="Invite as admin" type={email.trim()} onClose={() => setAsking(false)} onYes={async () => {
        const ok = await act(supabase.functions.invoke('invite-platform-admin', { body: { email: email.trim() } }).then(({ data: sent, error: failed }) => {
          if (failed || sent?.error) throw new Error(sent?.error ?? 'The invitation didn’t send. Try again.');
        }), 'Invitation sent');
        if (ok) {
          setEmail('');
          void reload();
        }
        return ok;
      }}><p>They’ll be able to open every account, delete people and add other admins.</p></Ask>
    </>
  );
};

export default Admins;
