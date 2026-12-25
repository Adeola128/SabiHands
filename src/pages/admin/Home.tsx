import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { ago, many, useAdmin } from '../../lib/admin';
import type { Overview } from '../../lib/admin';
import { Tick } from '../../redesign/parts';
import { Signups } from './charts';
import { Card, Empty, Face, Head, Numbers, Wait } from './ui';

const JOBS: { key: keyof Overview['todo']; to: string; title: (n: number) => string; text: string }[] = [
  { key: 'reports', to: '/hq/community?tab=reports', title: (n) => `${many(n, 'reported message')} to look at`, text: 'Someone felt unsafe or was spammed.' },
  { key: 'verify', to: '/hq/organisations?show=pending', title: (n) => `${many(n, 'organisation')} waiting to be verified`, text: 'They can’t post a gig until you check them.' },
  { key: 'inbox', to: '/hq/inbox', title: (n) => `${many(n, 'person needs help', 'people need help')}`, text: 'Answer them in the inbox.' },
  { key: 'empty_soon', to: '/hq/gigs?show=soon', title: (n) => `${many(n, 'gig starts', 'gigs start')} within 3 days with nobody accepted`, text: 'Nudge the organisation, or share the gig.' },
  { key: 'waiting', to: '/hq/applications?show=late', title: (n) => `${many(n, 'volunteer has', 'volunteers have')} waited over 3 days for an answer`, text: 'Ask the organisation to decide.' },
  { key: 'unmarked', to: '/hq/gigs?show=unmarked', title: (n) => `${many(n, 'gig')} ended with no attendance marked`, text: 'It was in person, so the organisation has to say who came.' },
  { key: 'work_late', to: '/hq/submissions?show=late', title: (n) => `${many(n, 'piece')} of work waiting over 3 days for a review`, text: 'Ask the organisation to look, or review it yourself.' },
  { key: 'work_missing', to: '/hq/submissions?show=missing', title: (n) => `${many(n, 'volunteer hasn’t', 'volunteers haven’t')} handed in work for a gig that ended`, text: 'Ask if they need more time, or if they stopped.' },
];

const said = (one: Overview['latest'][number]) =>
  one.what === 'joined' ? <><b>{one.who}</b> joined as {one.thing === 'volunteer' ? 'a volunteer' : 'an organisation'}</>
  : one.what === 'applied' ? <><b>{one.who}</b> applied for {one.thing}</>
  : one.what === 'handed_in' ? <><b>{one.who}</b> handed in work for {one.thing}</>
  : one.what === 'posted' ? <><b>{one.who}</b> added the gig {one.thing}</>
  : <><b>{one.who}</b> got a certificate for {one.thing}</>;

const Home: React.FC = () => {
  const { data, error, reload } = useAdmin<Overview>('admin_overview');
  if (!data) return <><Head title="Home" /><Wait error={error} retry={reload} /></>;
  const jobs = JOBS.filter((job) => data.todo[job.key] > 0);
  const change = data.new_week - data.new_before;
  return (
    <>
      <Head title="Home" text={new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Lagos' })} />
      <section className="hq-jobs">
        <h2>{jobs.length ? 'Needs you' : 'Nothing needs you right now'}</h2>
        {jobs.length ? (
          <ul>{jobs.map((job) => (
            <li key={job.key}><Link to={job.to}><b>{data.todo[job.key]}</b><span><strong>{job.title(data.todo[job.key])}</strong><small>{job.text}</small></span><ChevronRight size={22} aria-hidden="true" /></Link></li>
          ))}</ul>
        ) : <p><Tick />Everyone is checked, answered and marked.</p>}
      </section>
      <Numbers of={[
        { label: 'People', value: data.people.toLocaleString('en-NG'), under: `${data.new_week} new this week${change ? `, ${Math.abs(change)} ${change > 0 ? 'more' : 'fewer'} than last week` : ''}`, to: '/hq/people' },
        { label: 'Used Ralvo this week', value: data.active_week.toLocaleString('en-NG'), under: `${data.active_month} in the last 30 days`, to: '/hq/people?show=active' },
        { label: 'Verified organisations', value: data.verified, under: `Out of ${data.organisations}`, to: '/hq/organisations?show=verified' },
        { label: 'Open gigs', value: data.open_gigs, under: `${data.gigs} posted so far`, to: '/hq/gigs?show=open' },
        { label: 'Showed up to a gig', value: data.showed_up, under: `In person, ${many(Number(data.hours), 'hour')} given in all`, to: '/hq/applications?show=came' },
        { label: 'Handed in work', value: data.handed_in, under: `${data.work_approved} approved`, to: '/hq/submissions' },
      ]} />
      <div className="hq-two">
        <Card title="New accounts" text="Each day, last 30 days"><Signups days={data.signups} /></Card>
        <Card title="Just happened">
          {data.latest.length ? (
            <ul className="hq-latest">{data.latest.map((one, i) => (
              <li key={i}><Link to={`/hq/${one.page}/${one.id}`}><Face name={one.who} size={34} /><span>{said(one)}<small>{ago(one.at)}</small></span></Link></li>
            ))}</ul>
          ) : <Empty title="Nothing yet" />}
        </Card>
      </div>
    </>
  );
};

export default Home;
