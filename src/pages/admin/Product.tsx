import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { many, percent, useAdmin, wait } from '../../lib/admin';
import { Bars, Cohorts, Months } from './charts';
import type { Cohort } from './charts';
import { Card, Empty, Head, Wait } from './ui';

interface Product {
  funnel: Record<'joined' | 'confirmed' | 'profile' | 'applied' | 'accepted' | 'did' | 'certified', number>;
  months: { month: string; joined: number; active: number; applied: number; gigs: number; showed_up: number; work_approved: number }[];
  in_person: { accepted: number; showed_up: number };
  work: { accepted: number; handed_in: number; approved: number; to_review: number; changes: number; review_hours: number | null };
  cohorts: Cohort[]; days_to_apply: number | null; hours_to_reply: number | null; never_answered: number; places: number; places_filled: number; gigs: number; gigs_no_applicants: number;
  applications: number; repeat: number;
  interests: { name: string; people: number }[]; categories: { name: string; gigs: number; open: number }[]; locations: { name: string; people: number }[];
}
const STEPS = [['joined', 'Joined'], ['confirmed', 'Confirmed their email'], ['profile', 'Finished their profile'], ['applied', 'Applied for a gig'], ['accepted', 'Got accepted'], ['did', 'Did the work'], ['certified', 'Got a certificate']] as const;
const FIX: Record<string, string> = {
  confirmed: 'Look at the code email: is it arriving, and is it quick?', applied: 'Look at supply: are there open gigs near them that fit what they care about?',
  accepted: 'Look at organisations: are they answering, and how fast?', did: 'Look at “Turning up” and “Handing in work” below to see which kind of gig loses people.', certified: 'Look at organisations: they may not know they have to issue it.',
};
const RANGES = [['', 'All time'], ['90', '90 days'], ['30', '30 days'], ['7', '7 days']];

const ProductPage: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const days = Number(params.get('days')) || null;
  const { data, error, reload } = useAdmin<Product>('admin_product', { days });
  const head = (
    <Head title="Product numbers" text="Is Ralvo getting volunteers to real work, and where do they stop?">
      <div className="hq-chips" role="group" aria-label="Time">{RANGES.map(([key, label]) => (
        <button key={key} aria-pressed={String(days ?? '') === key} onClick={() => setParams(key ? { days: key } : {}, { replace: true })}>{label}</button>
      ))}</div>
    </Head>
  );
  if (!data) return <>{head}<Wait error={error} retry={reload} /></>;

  // People can apply without finishing their profile, so it isn't a step they have to pass
  const path = STEPS.filter(([key]) => key !== 'profile');
  const lost = path.slice(1).map(([key, label], i) => ({ key, label, gone: data.funnel[path[i][0]] - data.funnel[key], before: data.funnel[path[i][0]] })).filter((one) => one.gone > 0).sort((a, b) => b.gone - a.gone)[0];
  const now = data.months[data.months.length - 1];
  const last = data.months[data.months.length - 2];
  const line = (key: 'joined' | 'active' | 'applied' | 'gigs' | 'showed_up' | 'work_approved') => data.months.map((one) => ({ month: one.month, value: one[key] }));

  return (
    <>
      {head}
      <section className="hq-star">
        <div><h2>Gigs volunteers finished this month</h2><p>The one number to grow. It moves when someone turns up in person, or has the work they handed in approved.</p>
          <p className="hq-split"><span><b>{now.showed_up}</b> showed up</span><span><b>{now.work_approved}</b> had work approved</span></p></div>
        <p className="hq-big"><b>{now.showed_up + now.work_approved}</b><small>{last.showed_up + last.work_approved} last month</small></p>
      </section>
      <div className="hq-two">
        <Card title="Where volunteers stop" text={data.funnel.joined ? `Of the ${many(data.funnel.joined, 'volunteer')} who joined` : undefined}>
          {data.funnel.joined ? (
            <>
              <Bars of={data.funnel.joined} rows={STEPS.map(([key, name]) => ({ name, value: data.funnel[key], under: key === 'joined' ? undefined : percent(data.funnel[key], data.funnel.joined) }))} />
              {lost && <p className="hq-tell"><b>Biggest drop: {many(lost.gone, 'person', 'people')} of {lost.before} stopped before “{lost.label}”.</b> {FIX[lost.key]}</p>}
            </>
          ) : <Empty title="Nobody joined in this time" />}
        </Card>
        <Card title="How well matching works">
          <dl className="hq-measures">
            <div><dt>Joining to first application</dt><dd>{data.days_to_apply === null ? 'None yet' : wait(data.days_to_apply * 24)}</dd><small>Half the volunteers who applied were quicker.</small></div>
            <div><dt>Organisations’ reply time</dt><dd>{wait(data.hours_to_reply)}</dd><small>Half the answers came quicker. {data.never_answered ? `${many(data.never_answered, 'application was', 'applications were')} never answered.` : 'None left unanswered.'}</small></div>
            <div><dt>Places filled</dt><dd>{percent(data.places_filled, data.places)}</dd><small>{data.places ? `${data.places_filled} of ${data.places} places` : 'No gig in this time says how many it needs.'}</small></div>
            <div><dt>Gigs nobody applied for</dt><dd>{data.gigs ? `${data.gigs_no_applicants} of ${data.gigs}` : 'None yet'}</dd><small>{data.gigs ? `${(data.applications / data.gigs).toFixed(1)} applications for each gig.` : 'No gigs in this time.'}</small></div>
            <div><dt>Applications</dt><dd>{data.applications}</dd><small>In this time.</small></div>
            <div><dt>Volunteered more than once</dt><dd>{data.repeat}</dd><small>All time. The best sign people value it.</small></div>
          </dl>
        </Card>
      </div>
      <div className="hq-two">
        <Card title="Turning up" text="Hands-on gigs that have ended">
          {data.in_person.accepted ? <Bars of={data.in_person.accepted} rows={[{ name: 'Accepted', value: data.in_person.accepted }, { name: 'Showed up', value: data.in_person.showed_up, under: percent(data.in_person.showed_up, data.in_person.accepted) }]} /> : <Empty title="Nobody accepted onto a hands-on gig that has ended" />}
        </Card>
        <Card title="Handing in work" text="Skilled gigs" end={<Link className="hq-btn quiet" to="/hq/submissions">See submissions</Link>}>
          {data.work.accepted ? (
            <>
              <Bars of={data.work.accepted} rows={[{ name: 'Accepted', value: data.work.accepted }, { name: 'Handed in work', value: data.work.handed_in, under: percent(data.work.handed_in, data.work.accepted) }, { name: 'Had it approved', value: data.work.approved, under: percent(data.work.approved, data.work.accepted) }]} />
              <p className="hq-tell">{data.work.to_review} waiting for a review, {data.work.changes} sent back for changes. {data.work.review_hours === null ? 'No reviews yet.' : `Half the reviews take less than ${wait(data.work.review_hours)}.`}</p>
            </>
          ) : <Empty title="Nobody accepted onto a skilled gig yet" />}
        </Card>
      </div>
      <Card title="Month by month" text="Last six months. This month isn’t finished.">
        <div className="hq-small">
          <Months title="New volunteers" rows={line('joined')} /><Months title="People who used Ralvo" rows={line('active')} /><Months title="New gigs" rows={line('gigs')} /><Months title="Applications" rows={line('applied')} /><Months title="Showed up" rows={line('showed_up')} /><Months title="Work approved" rows={line('work_approved')} />
        </div>
        <p className="hq-soft">Ralvo started counting daily visits when this page launched. Before that it only knows when each person joined and last signed in, so earlier months of “People who used Ralvo” are too low.</p>
      </Card>
      <Card title="Do they come back?" text="The share of each month’s new volunteers who opened Ralvo again.">{data.cohorts.length ? <Cohorts rows={data.cohorts} /> : <Empty title="No volunteers yet" />}</Card>
      <div className="hq-three">
        <Card title="What volunteers care about" text="Demand">{data.interests.length ? <Bars rows={data.interests.map((one) => ({ name: one.name, value: one.people }))} /> : <Empty title="Nobody has chosen yet" />}</Card>
        <Card title="What gigs are about" text="Supply">{data.categories.length ? <Bars rows={data.categories.map((one) => ({ name: one.name, value: one.gigs, under: `${one.open} open now` }))} /> : <Empty title="No gigs yet" />}</Card>
        <Card title="Where volunteers are">{data.locations.length ? <Bars rows={data.locations.map((one) => ({ name: one.name, value: one.people }))} /> : <Empty title="Nobody has said yet" />}</Card>
      </div>
    </>
  );
};

export default ProductPage;
