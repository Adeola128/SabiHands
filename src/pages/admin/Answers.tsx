import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { many, percent, useAdmin } from '../../lib/admin';
import { CAUSES, DAYS, DOING, GOALS, HEARD, MODES, NEEDS, ORG_TYPES, PLACES, SKILLS } from '../../lib/choices';
import type { Choice } from '../../lib/choices';
import { Bars } from './charts';
import { Card, Empty, Head, Wait } from './ui';

interface Row { name: string; people: number }
interface Data { volunteers: number; organisations: number; answers: Record<string, { answered: number; rows: Row[] }> }
const RANGES = [['', 'All time'], ['90', '90 days'], ['30', '30 days'], ['7', '7 days']];
const STATES: Choice[] = [...PLACES.filter((one) => !/Abuja/.test(one)), 'Abuja'].map((one) => ({ value: one, label: one }));
const OLD_TYPES: Choice[] = [...ORG_TYPES, { value: 'Non-Profit', label: 'Non-profit' }];

const Question: React.FC<{ about: string; title: string; options: Choice[]; of: number; who: [string, string]; data: Data }> = ({ about, title, options, of, who, data }) => {
  const { answered = 0, rows = [] } = data.answers[about] ?? {};
  const find = (name: string) => options.find((one) => [one.value, one.label].some((word) => word.toLowerCase() === name.toLowerCase()));
  const listed = rows.filter((row) => find(row.name));
  const own = rows.filter((row) => !find(row.name));
  return (
    <Card title={title} text={of ? `${answered} of ${many(of, who[0], who[1])} answered (${percent(answered, of)})` : undefined}>
      {rows.length ? (
        <>
          {listed.length > 0 && <Bars of={answered} rows={listed.slice(0, 12).map((row) => ({ name: find(row.name)!.label, value: row.people }))} />}
          {listed.length > 12 && <p className="hq-soft">And {many(listed.length - 12, 'more answer')} with {listed[12].people} or fewer.</p>}
          {own.length > 0 && (
            <div className="hq-own">
              <h3>In their own words</h3>
              <ul>{own.slice(0, 40).map((row) => <li key={row.name}>{row.name}{row.people > 1 && <b>{row.people}</b>}</li>)}</ul>
              {own.some((row) => row.people > 2) && <p className="hq-soft">Three or more people typed “{own[0].name}”. It may belong on the list.</p>}
            </div>
          )}
        </>
      ) : <Empty title="No answers in this time" />}
    </Card>
  );
};

const AnswersPage: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const days = Number(params.get('days')) || null;
  const { data, error, reload } = useAdmin<Data>('admin_answers', { days });
  const head = (
    <Head title="What people tell us" text="Every answer from joining, and what they typed when nothing on the list fitted.">
      <div className="hq-chips" role="group" aria-label="Time">{RANGES.map(([key, label]) => (
        <button key={key} aria-pressed={String(days ?? '') === key} onClick={() => setParams(key ? { days: key } : {}, { replace: true })}>{label}</button>
      ))}</div>
    </Head>
  );
  if (!data) return <>{head}<Wait error={error} retry={reload} /></>;

  const vol = { data, of: data.volunteers, who: ['volunteer', 'volunteers'] as [string, string] };
  const org = { data, of: data.organisations, who: ['organisation', 'organisations'] as [string, string] };

  return (
    <>
      {head}
      <h2 className="hq-part">Volunteers</h2>
      <div className="hq-two">
        <Question about="goals" title="Why they came" options={GOALS} {...vol} />
        <Question about="causes" title="What they care about" options={CAUSES} {...vol} />
        <Question about="skills" title="What they can do" options={SKILLS} {...vol} />
        <Question about="places" title="Where they are" options={STATES} {...vol} />
        <Question about="doing" title="What they do now" options={DOING} {...vol} />
        <Question about="heard" title="How they heard about Ralvo" options={HEARD} {...vol} />
        <Question about="mode" title="In person or from home" options={[...MODES, { value: 'hybrid', label: 'A mix of both' }]} {...vol} />
        <Question about="free" title="When they’re free" options={DAYS} {...vol} />
      </div>
      <h2 className="hq-part">Organisations</h2>
      <div className="hq-two">
        <Question about="org_type" title="What kind they are" options={OLD_TYPES} {...org} />
        <Question about="org_works_on" title="What they work on" options={CAUSES} {...org} />
        <Question about="org_needs" title="What help they need" options={NEEDS} {...org} />
        <Question about="org_places" title="Where they are" options={STATES} {...org} />
        <Question about="org_heard" title="How they heard about Ralvo" options={HEARD} {...org} />
      </div>
    </>
  );
};
export default AnswersPage;
