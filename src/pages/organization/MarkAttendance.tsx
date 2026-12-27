import React, { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Check, Minus, Plus } from 'lucide-react';
import LoadingScreen from '../../components/LoadingScreen';
import Stuck from '../../components/Stuck';
import { Back, Face } from '../../components/gig/parts';
import { useAuth } from '../../contexts/AuthContext';
import { gigClock, gigDate, isOver } from '../../lib/gigs';
import { plain } from '../../lib/plain';
import { supabase } from '../../lib/supabase';
import './org.css';

const saved = (app: any) => [app.attendance ?? []].flat()[0];
const nameOf = (app: any) => [app.volunteer_profiles ?? []].flat()[0]?.full_name || 'Volunteer';

const MarkAttendance: React.FC = () => {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [gig, setGig] = useState<any>(null);
  const [people, setPeople] = useState<any[]>([]);
  const [came, setCame] = useState<Record<string, boolean>>({});
  const [hours, setHours] = useState<Record<string, number>>({});
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let old = false;
    setFailed(false);
    void (async () => {
      const [{ data: row, error }, { data: apps, error: appsError }] = await Promise.all([
        supabase.from('gigs').select('*').eq('id', id).maybeSingle(),
        supabase.from('applications').select('*, volunteer_profiles(full_name, avatar_url), attendance(id, attended, hours)').eq('gig_id', id).eq('status', 'accepted'),
      ]);
      if (old) return;
      if (error || appsError || !row || !apps) return setFailed(true);
      // Checked in, or already marked. Never assume someone came.
      setCame(Object.fromEntries(apps.map((app) => [app.id, saved(app) ? !!saved(app).attended : !!app.checked_in_at])));
      setHours(Object.fromEntries(apps.map((app) => [app.id, saved(app)?.hours || row.hours_required || 1])));
      setPeople(apps.sort((a, b) => Number(!!b.checked_in_at) - Number(!!a.checked_in_at) || nameOf(a).localeCompare(nameOf(b))));
      setGig(row);
    })();
    return () => { old = true; };
  }, [id, tries]);

  if (failed) return <Stuck trouble={navigator.onLine ? 'broken' : 'offline'} retry={() => setTries((n) => n + 1)} tries={tries} />;
  if (!gig) return <LoadingScreen message="Loading" fullScreen={false} />;

  const over = isOver(gig);
  const count = people.filter((app) => came[app.id]).length;
  const everyone = count === people.length;

  const save = async () => {
    // While the gig is still on, only the people ticked are saved. The rest may be on their way.
    const settled = people.filter((app) => came[app.id] || over || saved(app));
    if (!settled.length) return void toast.error('Tick the people who came first.');
    setSaving(true);
    const { error } = await supabase.from('attendance').upsert(settled.map((app) => ({
      ...(saved(app) && { id: saved(app).id }),
      application_id: app.id,
      confirmed_by: user!.id,
      attended: !!came[app.id],
      hours: hours[app.id],
      confirmed_at: new Date().toISOString(),
    })), { defaultToNull: false });
    setSaving(false);
    if (error) return void toast.error(plain(error, 'We couldn’t save that. Your ticks are still here, so try again.'));
    toast.success('Saved');
    navigate(count ? `/dashboard/org/gigs/${id}/certificates` : `/dashboard/org/gigs/${id}`);
  };
  const change = (app: any, by: number) => setHours((was) => ({ ...was, [app.id]: Math.max(1, Math.min(200, was[app.id] + by)) }));

  return (
    <div className="gp og">
      <Back to={`/dashboard/org/gigs/${id}`}>Back to the gig</Back>
      <header className="og-top"><div><h1>Who came?</h1><p>{gig.title}{gig.date_start ? `, ${gigDate(gig.date_start)}` : ''}</p></div></header>
      {!people.length ? (
        <section className="og-empty"><h2>Nobody is in yet</h2><p>People you accept show up here on the day.</p><Link className="gp-btn" to={`/dashboard/org/gigs/${id}/applicants`}>See who applied</Link></section>
      ) : (
        <>
          <div className="og-bar">
            <p>{people.some((app) => app.checked_in_at) ? 'People who checked in are already ticked. ' : ''}Tick everyone you saw.{!over && ' You can come back and tick more later.'}</p>
            <button type="button" className="gp-btn small light" onClick={() => setCame(Object.fromEntries(people.map((app) => [app.id, !everyone])))}>{everyone ? 'Untick all' : 'Everyone came'}</button>
          </div>
          <div className="og-came">
            {people.map((app) => {
              const on = !!came[app.id];
              const name = nameOf(app);
              return (
                <article key={app.id} className={`og-one${on ? ' on' : ''}`}>
                  <label>
                    <Face name={name} picture={[app.volunteer_profiles ?? []].flat()[0]?.avatar_url} />
                    <div><h2>{name}</h2><p className={app.checked_in_at ? 'in' : ''}>{app.checked_in_at ? `Checked in at ${gigClock(app.checked_in_at)}` : 'Didn’t check in on Ralvo'}</p></div>
                    <input type="checkbox" aria-label={`${name} came`} checked={on} onChange={() => setCame((was) => ({ ...was, [app.id]: !on }))} />
                    <span className="og-tick" aria-hidden="true"><Check size={24} strokeWidth={3.6} /></span>
                  </label>
                  {on && (
                    <div className="og-hrs"><span>Hours they did</span><div>
                      <button type="button" aria-label={`Fewer hours for ${name}`} disabled={hours[app.id] <= 1} onClick={() => change(app, -1)}><Minus size={19} aria-hidden="true" /></button>
                      <output>{hours[app.id]}</output>
                      <button type="button" aria-label={`More hours for ${name}`} onClick={() => change(app, 1)}><Plus size={19} aria-hidden="true" /></button>
                    </div></div>
                  )}
                </article>
              );
            })}
          </div>
          <div className="og-go"><div role="status"><b>{count} of {people.length} came</b><small>Next, their certificates</small></div><button type="button" className="gp-btn mint" disabled={saving} onClick={() => void save()}>{saving ? 'Saving' : 'Save'}</button></div>
        </>
      )}
    </div>
  );
};

export default MarkAttendance;
