import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { CalendarDays, Check, ChevronLeft, Clock, HandHeart, Laptop, MapPin, Minus, Pencil, Plus, Trash2, UploadCloud, Users } from 'lucide-react';
import { dateProblem, gigClock, gigDate, repeatDates } from '../../lib/gigs';
import type { Repeat } from '../../lib/gigs';
import { dayValue } from '../../lib/place';
import { CATEGORIES, SKILLS, inWords } from '../../lib/choices';
import { GIG_COVERS, coverForCategory } from '../../lib/gigCovers';
import type { GigForm, GigQuestion } from '../../lib/gigDrafts';
import { uploadImage } from '../../lib/uploadImage';
import { plain } from '../../lib/plain';
import { Pick, usePick } from '../Pick';
import { BriefFields } from './BriefFields';
import '../../redesign/gigpage.css';
import './GigEditor.css';

export type EditorStep = 'what' | 'when' | 'who' | 'work' | 'check';
/** The number we keep on the phone for each step. "work" only shows for work people send in. */
export const STEP_NO: EditorStep[] = ['what', 'when', 'who', 'work', 'check'];
const REPEATS: [Repeat, string][] = [['no', 'Just once'], ['week', 'Every week'], ['two', 'Every 2 weeks'], ['month', 'Every month']];
const TITLES: Record<EditorStep, [string, string]> = {
  what: ['What do you need?', 'Say it the way you’d tell a friend.'],
  when: ['When and where?', 'People decide by this first.'],
  who: ['Who do you need?', 'You choose from everyone who applies.'],
  work: ['What should they send?', 'Be clear here and you’ll ask for fewer changes.'],
  check: ['Check it', 'This is what volunteers will see.'],
};
const CATS = CATEGORIES.map((one) => ({ value: one, label: one }));
const FORMATS = [['file', 'Files', 'Documents, pictures or a PDF'], ['link', 'A link', 'Google Drive, Figma or a website'], ['text', 'Words', 'They write it on Ralvo']] as const;
const SENDS = [['requirePitch', 'Why they want to come'], ['requireResume', 'A CV'], ['requireLinkedin', 'LinkedIn'], ['requirePortfolio', 'Examples of their work']] as const;

const Count: React.FC<{ id: string; value: string; onChange: (value: string) => void; most: number; unit: [string, string] }> = ({ id, value, onChange, most, unit }) => {
  const now = parseInt(value, 10) || 0;
  return (
    <div className="ge-count">
      <button type="button" aria-label="Less" disabled={now <= 1} onClick={() => onChange(String(now - 1))}><Minus size={20} aria-hidden="true" /></button>
      <input id={id} type="text" inputMode="numeric" value={value} placeholder="0" onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 4))} onBlur={() => now > most && onChange(String(most))} />
      <span>{now === 1 ? unit[0] : unit[1]}</span>
      <button type="button" aria-label="More" disabled={now >= most} onClick={() => onChange(String(now + 1))}><Plus size={20} aria-hidden="true" /></button>
    </div>
  );
};

const Ask: React.FC<{ id?: string; label: string; hint?: string; wrong?: string; children: React.ReactNode }> = ({ id, label, hint, wrong, children }) => (
  <div className={`ge-ask${wrong ? ' bad' : ''}`}>
    {id ? <label htmlFor={id}>{label}</label> : <h2>{label}</h2>}
    {hint && <p className="ge-hint">{hint}</p>}
    {children}
    {wrong && <p className="ge-wrong" role="alert">{wrong}</p>}
  </div>
);

/** What volunteers see in their list, filling in as the form does */
const Preview: React.FC<{ form: GigForm; org: string; category: string }> = ({ form, org, category }) => {
  const start = form.date ? `${form.date}T${form.time || '09:00'}:00` : '';
  return (
    <article className="ge-card" aria-label="How volunteers will see it">
      <div className="ge-pic" style={{ backgroundImage: `url(${form.coverImage})` }}>{form.withChildren && <span>18 and older</span>}</div>
      <div className="ge-card-in">
        <h3>{form.title.trim() || 'Your title goes here'}</h3>
        <p className="ge-org">{org || 'Your organisation'} <span><Check size={13} strokeWidth={3.4} aria-hidden="true" />Verified</span></p>
        <ul>
          <li><CalendarDays size={17} aria-hidden="true" />{start ? `${gigDate(start)}${form.type === 'physical' ? `, ${gigClock(start)}` : ''}` : 'The day'}</li>
          <li><MapPin size={17} aria-hidden="true" />{form.remote ? 'Remote' : form.location.trim() || 'The place'}</li>
          {form.duration && <li><Clock size={17} aria-hidden="true" />About {form.duration} {form.duration === '1' ? 'hour' : 'hours'}</li>}
          {form.volunteers && <li><Users size={17} aria-hidden="true" />{form.volunteers} {form.volunteers === '1' ? 'place' : 'places'}</li>}
        </ul>
        {form.description.trim() && <p className="ge-about">{form.description.trim()}</p>}
        {category && <span className="gp-chip">{category}</span>}
      </div>
    </article>
  );
};

interface Props {
  form: GigForm;
  setForm: React.Dispatch<React.SetStateAction<GigForm>>;
  questions: GigQuestion[];
  setQuestions: React.Dispatch<React.SetStateAction<GigQuestion[]>>;
  step: EditorStep;
  setStep: (step: EditorStep) => void;
  org: string;
  heading: string;
  back: { to: string; label: string };
  /** The day it had before, so an old gig can still have its words fixed */
  oldDay?: string;
  canRepeat?: boolean;
  notices?: React.ReactNode;
  problem?: React.ReactNode;
  finish: { label: string; busy: string; on: boolean; go: () => void };
  draft?: { save: () => void; busy: boolean };
}

/** Posting and editing a gig are the same few questions */
const GigEditor: React.FC<Props> = ({ form, setForm, questions, setQuestions, step, setStep, org, heading, back, oldDay, canRepeat, notices, problem, finish, draft }) => {
  const steps = STEP_NO.filter((one) => one !== 'work' || form.type === 'skilled');
  const at = Math.max(0, steps.indexOf(step));
  const now = steps[at];
  const [tried, setTried] = useState<EditorStep | null>(null);
  const [uploading, setUploading] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const cats = usePick(CATS, form.category ? [form.category] : [], true);
  const skills = usePick(SKILLS, form.skills.split(',').map((one) => one.trim()).filter(Boolean));
  const category = cats.all[0] ?? '';
  const skillText = skills.all.join(', ');
  const update = (change: Partial<GigForm>) => setForm((was) => ({ ...was, ...change }));

  // The tap-to-choose answers live in their own box, so copy them over when they change
  useEffect(() => { setForm((was) => (was.category === category ? was : { ...was, category, ...(!was.coverPicked && { coverImage: coverForCategory(category) }) })); }, [category, setForm]);
  useEffect(() => { setForm((was) => (was.skills === skillText ? was : { ...was, skills: skillText })); }, [skillText, setForm]);

  const kind = (type: 'physical' | 'skilled') => setForm((was) => {
    if (was.type === type) return was;
    // Someone packing food boxes doesn't need a CV. Only change what nobody chose.
    const asks = Object.fromEntries((['requireResume', 'requireLinkedin', 'requirePortfolio'] as const).map((key) => [key, type === 'physical' ? (was[key] === 'optional' ? 'off' : was[key]) : was[key] === 'off' ? 'optional' : was[key]]));
    return { ...was, ...asks, type, remote: type === 'skilled' };
  });

  const sameDay = oldDay === `${form.date} ${form.time}`;
  const gaps = useMemo<Record<EditorStep, Record<string, string>>>(() => ({
    what: {
      ...(form.title.trim().length < 4 && { 'ge-title': 'Give it a short title.' }),
      ...(!form.description.trim() && { 'ge-about': 'Say what people will do.' }),
      ...(!category && { 'ge-cat': 'Pick the one that fits best.' }),
    },
    when: {
      ...(!sameDay && dateProblem(form) && { 'gig-date': dateProblem(form) }),
      ...(!form.remote && !form.location.trim() && { 'ge-place': 'Where should people come?' }),
      ...(!parseInt(form.duration, 10) && { 'ge-hours': 'About how many hours?' }),
    },
    who: { ...(!parseInt(form.volunteers, 10) && { 'ge-people': 'How many people?' }) },
    work: {},
    check: {},
  }), [form, category, sameDay]);
  const wrong = (id: string) => (tried === now ? gaps[now][id] : undefined);

  const go = (to: EditorStep) => {
    setTried(null);
    setStep(to);
    requestAnimationFrame(() => { window.scrollTo(0, 0); top.current?.focus({ preventScroll: true }); });
  };
  const stopAt = (which: EditorStep) => {
    const first = Object.keys(gaps[which])[0];
    setTried(which);
    requestAnimationFrame(() => { const box = document.getElementById(first); box?.focus({ preventScroll: true }); (box?.closest('.ge-ask') ?? box)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); });
  };
  const next = () => {
    if (Object.keys(gaps[now]).length) return stopAt(now);
    if (now !== 'check') return go(steps[at + 1]);
    const unfinished = steps.find((one) => Object.keys(gaps[one]).length);
    if (unfinished) {
      setStep(unfinished);
      return stopAt(unfinished);
    }
    finish.go();
  };

  const upload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      update({ coverImage: await uploadImage(file, 'gig-covers'), coverPicked: true });
    } catch (error) {
      toast.error(plain(error));
    } finally {
      setUploading(false);
    }
  };

  const covers = GIG_COVERS.includes(form.coverImage) ? GIG_COVERS : [form.coverImage, ...GIG_COVERS];
  const saturday = (new Date().getDay() === 6 ? 7 : 6 - new Date().getDay());
  const quick: [string, string][] = [['This Saturday', dayValue(saturday)], ['Next Saturday', dayValue(saturday + 7)]];
  const dates = form.date && form.repeat && form.repeat !== 'no' ? repeatDates(new Date(`${form.date}T12:00:00`), form.repeat, parseInt(form.times ?? '1', 10)) : [];
  const [title, sub] = TITLES[now];
  const change = (to: EditorStep, label: string) => <button type="button" className="ge-change" onClick={() => go(to)} aria-label={`Change ${label}`}><Pencil size={16} aria-hidden="true" />Change</button>;
  const sends = SENDS.filter(([key]) => form[key] !== 'off').map(([key, label]) => `${label}${form[key] === 'required' ? ' (needed)' : ''}`);

  return (
    <div className="gp ge">
      <div className="ge-top">
        <Link className="gp-back" to={back.to}><ChevronLeft size={20} strokeWidth={2.6} aria-hidden="true" />{back.label}</Link>
        {draft && <button type="button" className="gp-link" disabled={draft.busy || finish.on} onClick={draft.save}>{draft.busy ? 'Saving' : 'Save draft'}</button>}
      </div>
      {notices}
      <div className="ge-grid">
        <div className="ge-main">
          <div className="ge-bar" role="img" aria-label={`Step ${at + 1} of ${steps.length}`}>{steps.map((one, i) => <i key={one} className={i <= at ? 'on' : ''} />)}</div>
          <header className="ge-head" ref={top} tabIndex={-1}><p>{heading}, step {at + 1} of {steps.length}</p><h1>{title}</h1><span>{sub}</span></header>

          {now === 'what' && (
            <>
              <div className="ge-kinds" role="radiogroup" aria-label="What kind of help?">
                {([['physical', 'People who come', 'Packing, teaching, events', HandHeart], ['skilled', 'Work people send you', 'Design, writing, data', Laptop]] as const).map(([type, label, hint, Icon]) => (
                  <label key={type} className={form.type === type ? 'on' : ''}><input type="radio" name="kind" checked={form.type === type} onChange={() => kind(type)} /><i><Icon size={26} aria-hidden="true" /></i><span><b>{label}</b><small>{hint}</small></span><em aria-hidden="true"><Check size={16} strokeWidth={3.6} /></em></label>
                ))}
              </div>
              <Ask id="ge-title" label="Title" wrong={wrong('ge-title')}><input id="ge-title" type="text" maxLength={90} value={form.title} onChange={(e) => update({ title: e.target.value })} placeholder={form.type === 'physical' ? 'Pack food boxes for families' : 'Design a flyer for our book drive'} /></Ask>
              <Ask id="ge-about" label="What will they do?" wrong={wrong('ge-about')}><textarea id="ge-about" rows={5} maxLength={3000} value={form.description} onChange={(e) => update({ description: e.target.value })} placeholder={form.type === 'physical' ? 'You’ll pack rice and oil into boxes with 10 other people. We’ll show you how. Lunch is on us.' : 'We need a one-page flyer for our book drive. We’ll send you the words and our logo.'} /></Ask>
              <Ask label="What is it about?" wrong={wrong('ge-cat')}><div id="ge-cat" tabIndex={-1}><Pick label="What is it about?" pick={cats} ask="What is it about?" placeholder="Road safety" /></div></Ask>
              <Ask label="Picture" hint="We pick one that fits. Your own photo works better.">
                <div className="ge-covers">
                  {covers.map((cover) => <button type="button" key={cover} aria-label="Use this picture" aria-pressed={form.coverImage === cover} style={{ backgroundImage: `url(${cover})` }} onClick={() => update({ coverImage: cover, coverPicked: true })}>{form.coverImage === cover && <Check size={18} strokeWidth={3.4} aria-hidden="true" />}</button>)}
                  <label className="ge-up"><UploadCloud size={22} aria-hidden="true" />{uploading ? 'Adding' : 'Your photo'}<input type="file" accept="image/*" disabled={uploading} onChange={(e) => void upload(e)} /></label>
                </div>
              </Ask>
            </>
          )}

          {now === 'when' && (
            <>
              <Ask id="gig-date" label={form.type === 'skilled' ? 'When do you need it?' : 'Which day?'} hint={form.type === 'skilled' ? 'Pick a day a little before you really need it.' : undefined} wrong={wrong('gig-date')}>
                {form.type === 'physical' && <div className="ge-quick">{quick.map(([label, day]) => <button key={day} type="button" aria-pressed={form.date === day} onClick={() => update({ date: day })}>{label}</button>)}</div>}
                <div className="ge-two">
                  <input id="gig-date" type="date" min={dayValue(0)} value={form.date} onChange={(e) => update({ date: e.target.value })} />
                  {form.type === 'physical' && <input type="time" aria-label="Start time" value={form.time} onChange={(e) => update({ time: e.target.value })} />}
                </div>
                {form.type === 'physical' && form.date && !form.time && <p className="ge-hint">We’ll say 9am until you choose a time.</p>}
              </Ask>
              {canRepeat && form.type === 'physical' && (
                <Ask label="Does it repeat?">
                  <div className="ge-quick" role="group" aria-label="Does it repeat?">{REPEATS.map(([value, label]) => <button key={value} type="button" aria-pressed={(form.repeat ?? 'no') === value} onClick={() => update({ repeat: value })}>{label}</button>)}</div>
                  {form.repeat !== 'no' && <Count id="ge-times" value={form.times ?? '4'} most={12} unit={['date', 'dates']} onChange={(times) => update({ times })} />}
                  {dates.length > 1 && <p className="ge-dates">{dates.map((day) => <span key={day.toISOString()}>{day.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>)}</p>}
                  {dates.length > 1 && <p className="ge-hint">Volunteers pick the dates they can come.</p>}
                </Ask>
              )}
              <Ask id="ge-place" label="Where?" wrong={wrong('ge-place')}>
                {form.type === 'skilled' && <div className="ge-quick" role="group" aria-label="Where?"><button type="button" aria-pressed={form.remote} onClick={() => update({ remote: true })}>From anywhere</button><button type="button" aria-pressed={!form.remote} onClick={() => update({ remote: false })}>At our place</button></div>}
                {!form.remote && <input id="ge-place" type="text" maxLength={160} value={form.location} onChange={(e) => update({ location: e.target.value })} placeholder="Bodija Market, Ibadan" />}
              </Ask>
              <Ask id="ge-hours" label={form.type === 'skilled' ? 'About how much work is it?' : 'How long?'} hint="These hours go on their certificate." wrong={wrong('ge-hours')}><Count id="ge-hours" value={form.duration} most={200} unit={['hour', 'hours']} onChange={(duration) => update({ duration })} /></Ask>
            </>
          )}

          {now === 'who' && (
            <>
              <Ask id="ge-people" label="How many people?" hint="You can accept a few extra later." wrong={wrong('ge-people')}><Count id="ge-people" value={form.volunteers} most={2000} unit={['person', 'people']} onChange={(volunteers) => update({ volunteers })} /></Ask>
              <label className={`ge-tick${form.withChildren ? ' on' : ''}`}><input type="checkbox" checked={!!form.withChildren} onChange={(e) => update({ withChildren: e.target.checked })} /><span><b>They’ll be with children</b><small>Only people who say they’re 18 or older can apply. Someone from your team must stay with them the whole time, and check their ID on the day.</small></span></label>
              <Ask label="Skills that help" hint="Leave it empty if anyone can do it."><Pick label="Skills that help" pick={skills} ask="What else helps?" placeholder="Sign language" /></Ask>
              <Ask label="What should they send when they apply?" hint="Their profile always comes with it. Ask for less and more people apply.">
                <div className="ge-sends">{SENDS.map(([key, label]) => (
                  <div key={key} role="group" aria-label={label}><b>{label}</b><span>{(['off', 'optional', 'required'] as const).map((value) => <button key={value} type="button" aria-pressed={form[key] === value} onClick={() => update({ [key]: value })}>{value === 'off' ? 'No' : value === 'optional' ? 'If they like' : 'Must'}</button>)}</span></div>
                ))}</div>
              </Ask>
              <Ask label="Your own questions" hint="For example: can you stay until 2pm?">
                {questions.map((q, i) => (
                  <div className="ge-q" key={q.id}>
                    <input type="text" maxLength={200} aria-label={`Question ${i + 1}`} value={q.text} onChange={(e) => setQuestions((was) => was.map((one) => (one.id === q.id ? { ...one, text: e.target.value } : one)))} />
                    <button type="button" aria-label={`Remove question ${i + 1}`} onClick={() => setQuestions((was) => was.filter((one) => one.id !== q.id))}><Trash2 size={19} aria-hidden="true" /></button>
                    <label><input type="checkbox" checked={q.required} onChange={(e) => setQuestions((was) => was.map((one) => (one.id === q.id ? { ...one, required: e.target.checked } : one)))} />They must answer</label>
                  </div>
                ))}
                <div><button type="button" className="gp-btn small light" onClick={() => setQuestions((was) => [...was, { id: crypto.randomUUID(), text: '', required: false }])}><Plus size={18} aria-hidden="true" />Add a question</button></div>
              </Ask>
            </>
          )}

          {now === 'work' && (
            <>
              <Ask label="How can they send it?">
                <div className="gp-picks">{FORMATS.map(([value, label, hint]) => {
                  const on = form.submissionFormats.includes(value);
                  return <label key={value} className={`gp-pick${on ? ' on' : ''}`}><span style={{ display: 'grid' }}>{label}<small>{hint}</small></span><input type="checkbox" checked={on} onChange={() => (on && form.submissionFormats.length === 1 ? toast.error('Keep at least one.') : update({ submissionFormats: on ? form.submissionFormats.filter((one) => one !== value) : [...form.submissionFormats, value] }))} />{on && <Check size={20} strokeWidth={3.2} aria-hidden="true" />}</label>;
                })}</div>
              </Ask>
              <BriefFields doneWhen={form.doneWhen} files={form.briefFiles} onDoneWhen={(doneWhen) => update({ doneWhen })} onFiles={(alter) => setForm((was) => ({ ...was, briefFiles: alter(was.briefFiles) }))} />
              <Ask id="ge-notes" label="Anything else about sending it?" hint="You can leave this empty."><textarea id="ge-notes" rows={3} maxLength={1000} value={form.submissionNotes} onChange={(e) => update({ submissionNotes: e.target.value })} placeholder="Send a version we can print and one for WhatsApp." /></Ask>
            </>
          )}

          {now === 'check' && (
            <>
              <div className="ge-small"><Preview form={form} org={org} category={category} /></div>
              {problem}
              <dl className="ge-sum">
                <div><dt>What</dt><dd><b>{form.title}</b><span>{form.type === 'physical' ? 'People who come' : 'Work people send you'}, {category.toLowerCase()}</span></dd>{change('what', 'what you need')}</div>
                <div><dt>When</dt><dd><b>{form.date ? gigDate(`${form.date}T12:00:00`) : 'Not chosen'}{form.type === 'physical' && `, ${gigClock(`${form.date || '2027-01-01'}T${form.time || '09:00'}:00`)}`}</b><span>{dates.length > 1 ? `And ${dates.length - 1} more ${dates.length === 2 ? 'date' : 'dates'}, until ${dates.at(-1)!.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}. ` : ''}{form.duration} {form.duration === '1' ? 'hour' : 'hours'}{dates.length > 1 ? ' each time' : ''}</span></dd>{change('when', 'when and where')}</div>
                <div><dt>Where</dt><dd><b>{form.remote ? 'From anywhere' : form.location}</b></dd>{change('when', 'the place')}</div>
                <div><dt>Who</dt><dd><b>{form.volunteers} {form.volunteers === '1' ? 'person' : 'people'}{form.withChildren ? ', 18 and older' : ''}</b><span>{skills.all.length ? `${inWords(skills.all, SKILLS).join(', ')} helps` : 'Anyone can do it'}</span></dd>{change('who', 'who you need')}</div>
                <div><dt>They send</dt><dd><b>{sends.join(', ') || 'Only their profile'}</b>{questions.length > 0 && <span>{questions.length} {questions.length === 1 ? 'question' : 'questions'} from you</span>}</dd>{change('who', 'what they send')}</div>
              </dl>
            </>
          )}
        </div>
        <aside className="ge-side"><p>How volunteers see it</p><Preview form={form} org={org} category={category} /></aside>
      </div>

      <div className="ge-go">
        {at > 0 && <button type="button" className="gp-btn light" disabled={finish.on} onClick={() => go(steps[at - 1])}>Back</button>}
        <button type="button" className={`gp-btn${now === 'check' ? ' mint' : ''}`} disabled={finish.on || uploading} onClick={next}>{now === 'check' ? (finish.on ? finish.busy : finish.label) : 'Next'}</button>
      </div>
    </div>
  );
};

export default GigEditor;
