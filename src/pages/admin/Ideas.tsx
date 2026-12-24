import React, { useCallback, useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { act } from '../../lib/admin';
import { Ask, Empty, Head, Wait } from './ui';

interface Idea { id: string; title: string; detail: string | null; stage: Stage; impact: number; effort: number; updated_at: string }
type Stage = 'idea' | 'planned' | 'building' | 'shipped';
const STAGES: [Stage, string][] = [['idea', 'Ideas'], ['planned', 'Planned'], ['building', 'Building'], ['shipped', 'Shipped']];
const run = async (work: PromiseLike<{ error: { message: string } | null }>) => {
  const { error } = await work;
  if (error) throw new Error(error.message);
};

const Five: React.FC<{ label: string; value: number; low: string; high: string; onChange: (n: number) => void }> = ({ label, value, low, high, onChange }) => (
  <label>{label}
    <select value={value} onChange={(e) => onChange(Number(e.target.value))}>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}{n === 1 ? `, ${low}` : n === 5 ? `, ${high}` : ''}</option>)}</select>
  </label>
);

const Ideas: React.FC = () => {
  const [ideas, setIdeas] = useState<Idea[] | null>(null);
  const [error, setError] = useState('');
  const [fresh, setFresh] = useState({ title: '', detail: '', impact: 3, effort: 3 });
  const [going, setGoing] = useState<Idea | null>(null);
  const load = useCallback(async () => {
    const { data, error: failed } = await supabase.from('product_ideas').select('*').order('updated_at', { ascending: false });
    if (failed) setError(failed.message);
    else {
      setIdeas(data as Idea[]);
      setError('');
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const change = async (idea: Idea, to: Partial<Idea>) => (await act(run(supabase.from('product_ideas').update({ ...to, updated_at: new Date().toISOString() }).eq('id', idea.id)), 'Saved')) && load();

  return (
    <>
      <Head title="Ideas" text="What to build next. The best value for the least work sits at the top." />
      <form className="hq-card hq-new" onSubmit={async (e) => {
        e.preventDefault();
        const ok = await act(run(supabase.from('product_ideas').insert({ ...fresh, title: fresh.title.trim(), detail: fresh.detail.trim() || null })), 'Idea added');
        if (ok) {
          setFresh({ title: '', detail: '', impact: 3, effort: 3 });
          void load();
        }
      }}>
        <label className="grow">Idea<input value={fresh.title} maxLength={160} onChange={(e) => setFresh({ ...fresh, title: e.target.value })} placeholder="Tell volunteers when a gig opens near them" /></label>
        <Five label="Value" value={fresh.impact} low="small" high="huge" onChange={(impact) => setFresh({ ...fresh, impact })} />
        <Five label="Work" value={fresh.effort} low="a day" high="a month" onChange={(effort) => setFresh({ ...fresh, effort })} />
        <label className="full">Which problem does it solve? How will you know it worked?<textarea rows={2} maxLength={2000} value={fresh.detail} onChange={(e) => setFresh({ ...fresh, detail: e.target.value })} /></label>
        <button className="hq-btn go" disabled={!fresh.title.trim()}>Add idea</button>
      </form>
      {!ideas ? <Wait error={error} retry={load} /> : (
        <div className="hq-board">{STAGES.map(([stage, name]) => {
          const list = ideas.filter((one) => one.stage === stage).sort((a, b) => b.impact / b.effort - a.impact / a.effort);
          return (
            <section key={stage}>
              <h2>{name}<span>{list.length}</span></h2>
              {list.length === 0 && <Empty title="Empty" />}
              {list.map((idea) => (
                <article key={idea.id} className="hq-card">
                  <h3>{idea.title}</h3>
                  {idea.detail && <p>{idea.detail}</p>}
                  <p className="hq-soft">Value {idea.impact}, work {idea.effort}</p>
                  <div><select aria-label={`Stage of ${idea.title}`} value={idea.stage} onChange={(e) => change(idea, { stage: e.target.value as Stage })}>{STAGES.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
                    <button aria-label={`Delete ${idea.title}`} onClick={() => setGoing(idea)}><Trash2 size={18} aria-hidden="true" /></button></div>
                </article>
              ))}
            </section>
          );
        })}</div>
      )}
      <Ask open={!!going} title="Delete this idea?" yes="Delete" danger onClose={() => setGoing(null)} onYes={async () => {
        const ok = await act(run(supabase.from('product_ideas').delete().eq('id', going?.id ?? '')), 'Deleted');
        if (ok) void load();
        return ok;
      }}><p>{going?.title}</p></Ask>
    </>
  );
};

export default Ideas;
