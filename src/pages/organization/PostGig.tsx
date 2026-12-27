import React, { useEffect, useRef, useState } from 'react';
import Wrong from '../../components/help/Wrong';
import { asError, plain } from '../../lib/plain';
import { supabase } from '../../lib/supabase';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../../contexts/AuthContext';
import { uploadImage } from '../../lib/uploadImage';
import { toast } from 'react-hot-toast';
import { briefFields, dateProblem, extraGigFields, gigClock, gigDate, isMissingColumn, repeatDates } from '../../lib/gigs';
import type { Repeat } from '../../lib/gigs';
import { dayValue } from '../../lib/place';
import { generateSlug } from '../../utils/slug';
import { coverForCategory, GIG_COVERS as COVERS } from '../../lib/gigCovers';
import { CATEGORIES } from '../../lib/choices';
import { OWN, OwnChoice, useOwnChoice } from '../../components/OwnChoice';
import { clearKeptGig, fromGigRow, hasContent, keepGig, readKeptGig, type GigForm, type GigQuestion } from '../../lib/gigDrafts';
import { BriefFields } from '../../components/gig/BriefFields';
import LoadingScreen from '../../components/LoadingScreen';
import VerifyNotice from '../../components/VerifyNotice';
import { myOrganisation } from '../../lib/myOrg';
import './PostGig.css';

type Step = 1 | 2 | 3 | 4;

const BLANK: GigForm = {
  title: '', type: 'skilled', category: '', description: '',
  location: '', date: '', time: '', duration: '', volunteers: '', skills: '', remote: false,
  coverImage: coverForCategory(''), coverPicked: false,
  requireResume: 'optional', requireLinkedin: 'optional', requirePortfolio: 'optional', requirePitch: 'optional',
  submissionFormats: ['text'], submissionNotes: '', doneWhen: [], briefFiles: [],
  withChildren: false, repeat: 'no', times: '4',
};
const REPEATS: [Repeat, string][] = [['no', 'Just once'], ['week', 'Every week'], ['two', 'Every 2 weeks'], ['month', 'Every month']];

/** What the folded part says, so nobody has to open it to know */
const asks = (form: GigForm, questions: number) => {
  const list = ([['requireResume', 'CV'], ['requireLinkedin', 'LinkedIn'], ['requirePortfolio', 'portfolio'], ['requirePitch', 'why they want to come']] as const).filter(([key]) => form[key] !== 'off').map(([key, label]) => `${label}${form[key] === 'required' ? ' (needed)' : ''}`);
  if (questions) list.push(`${questions} ${questions === 1 ? 'question' : 'questions'} of yours`);
  const text = list.join(', ') || 'Only their profile';
  return text[0].toUpperCase() + text.slice(1);
};

const PostGig: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  
  const [step, setStep] = useState<Step>(1);
  const [isPublishing, setIsPublishing] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [suggestingHours, setSuggestingHours] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [form, setForm] = useState<GigForm>(BLANK);
  const category = useOwnChoice(form.category, CATEGORIES);
  const [params] = useSearchParams();
  const [draftId, setDraftId] = useState<string | null>(params.get('draft'));
  /** Posting a gig again: everything is copied but the date */
  const again = params.get('draft') ? null : params.get('again');
  const keepAs = draftId ?? (again ? `again-${again}` : null);
  const [copied, setCopied] = useState('');
  const [ready, setReady] = useState(false);
  const [kept, setKept] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [org, setOrg] = useState<{ id: string; name: string; verification_status: string; cac_number: string | null; proof?: unknown } | null>(null);
  const [customQuestions, setCustomQuestions] = useState<GigQuestion[]>([]);
  const finished = useRef(false);
  const verified = org ? org.verification_status === 'verified' : null;

  useEffect(() => {
    if (!user) return;
    void myOrganisation()
      .then(({ data }) => setOrg(data as typeof org));
  }, [user]);

  // Bring back what they typed: from this phone first, then from the draft they saved
  useEffect(() => {
    if (!user) return;
    const open = async () => {
      const here = readKeptGig(user.id, keepAs);
      if (here) {
        setForm({ ...BLANK, ...here.form });
        setCustomQuestions(here.questions);
        setStep(here.step as Step);
        setKept(true);
      } else if (again) {
        const [{ data: row }, { data: questions }] = await Promise.all([
          supabase.from('gigs').select('*').eq('id', again).maybeSingle(),
          supabase.from('gig_questions').select('*').eq('gig_id', again),
        ]);
        if (row) {
          setForm({ ...BLANK, ...fromGigRow(row), date: '' });
          setCustomQuestions((questions ?? []).map((q: any) => ({ id: q.id, text: q.question_text, required: q.is_required })));
          setCopied(row.title);
          setStep(2);
        }
      } else if (draftId) {
        const [{ data: row }, { data: questions }] = await Promise.all([
          supabase.from('gigs').select('*').eq('id', draftId).eq('status', 'draft').maybeSingle(),
          supabase.from('gig_questions').select('*').eq('gig_id', draftId),
        ]);
        if (row) {
          setForm({ ...BLANK, ...fromGigRow(row) });
          setCustomQuestions((questions ?? []).map((q: any) => ({ id: q.id, text: q.question_text, required: q.is_required })));
        } else {
          toast.error('We couldn’t find that draft.');
          setDraftId(null);
        }
      }
      setReady(true);
    };
    void open();
    // Only when the page opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // Keep every change on this phone, so a refresh or a dropped connection loses nothing
  useEffect(() => {
    if (!user || !ready || finished.current) return;
    if (hasContent(form)) keepGig(user.id, keepAs, { form, questions: customQuestions, step });
  }, [user, ready, form, customQuestions, step, keepAs]);

  const update = (field: string, value: string | boolean | string[]) => setForm(prev => {
    const next = { ...prev, [field]: value };
    if (field === 'coverImage') next.coverPicked = true;
    if (field === 'category' && !prev.coverPicked) next.coverImage = coverForCategory(value as string);
    // Someone packing food boxes doesn't need a CV. Only change what nobody chose.
    if (field === 'type' && value !== prev.type) for (const ask of ['requireResume', 'requireLinkedin', 'requirePortfolio'] as const) {
      if (value === 'physical' && prev[ask] === 'optional') next[ask] = 'off';
      if (value === 'skilled' && prev[ask] === 'off') next[ask] = 'optional';
    }
    return next;
  });

  const startAgain = () => {
    if (user) clearKeptGig(user.id, keepAs);
    setForm(BLANK);
    setCopied('');
    setCustomQuestions([]);
    setStep(1);
    setKept(false);
  };

  const goTo = (next: Step) => {
    setStep(next);
    setKept(false);
    setCopied('');
    document.querySelector('.post-gig-main')?.scrollIntoView({ block: 'start' });
  };

  /** Saves the gig and its questions, as a draft or as a live gig. */
  const save = async (status: 'draft' | 'published') => {
    if (!org) throw new Error('We couldn’t find your organisation. Check your connection and try again.');

    const wrongDate = status === 'published' ? dateProblem(form) : '';
    if (wrongDate) throw new Error(wrongDate);

    let dateStart: string | null = null;
    let dateEnd: string | null = null;
    if (form.date) {
      const start = new Date(`${form.date}T${form.time || '09:00'}:00`);
      dateStart = start.toISOString();
      if (form.duration) dateEnd = new Date(start.getTime() + parseInt(form.duration) * 60 * 60 * 1000).toISOString();
    }

    const title = form.title.trim() || 'Untitled gig';
    const gigFields: Record<string, unknown> = {
      organization_id: org.id,
      title,
      description: form.description,
      type: form.type,
      location: form.remote ? 'Remote' : form.location,
      date_start: dateStart,
      date_end: dateEnd,
      status,
      hours_required: parseInt(form.duration) || 0,
      resume_requirement: form.requireResume,
      linkedin_requirement: form.requireLinkedin,
      portfolio_requirement: form.requirePortfolio,
      pitch_requirement: form.requirePitch,
      image_url: form.coverImage,
      submission_formats: form.submissionFormats,
      submission_notes: form.submissionNotes,
    };

    // A repeating gig is one gig for each date, so people can join the days they're free
    const dates = status === 'published' && dateStart && form.type === 'physical' ? repeatDates(new Date(dateStart), form.repeat ?? 'no', parseInt(form.times ?? '1')) : [];
    const series = dates.length > 1 ? draftId ?? crypto.randomUUID() : null;
    if (series) Object.assign(gigFields, { series_id: series, ...(!draftId && { id: series }) });

    // The web address comes from the title, so a draft gets its final one when it goes live
    if (!draftId || status === 'published') {
      const base = generateSlug(title);
      let slug = base;
      for (let n = 1; ; n++) {
        const { data: taken } = await supabase.from('gigs').select('id').eq('slug', slug).maybeSingle();
        if (!taken || taken.id === draftId) break;
        slug = `${base}-${n}`;
      }
      gigFields.slug = slug;
    }

    const write = (row: object) => (draftId
      ? supabase.from('gigs').update(row).eq('id', draftId).select('id').single()
      : supabase.from('gigs').insert(row).select('id').single());

    // Questions go in before a draft goes live, so nobody can apply without seeing them
    const writeQuestions = async (gigId: string) => {
      const { error: clearError } = await supabase.from('gig_questions').delete().eq('gig_id', gigId);
      if (clearError) throw clearError;
      if (!customQuestions.length) return;
      const { error: questionsError } = await supabase.from('gig_questions').insert(customQuestions.map(q => ({ gig_id: gigId, question_text: q.text, is_required: q.required })));
      if (questionsError) throw questionsError;
    };
    if (draftId) await writeQuestions(draftId);
    let { data: gig, error: saveError } = await write({ ...gigFields, ...extraGigFields(form), ...briefFields(form) });
    if (isMissingColumn(saveError)) ({ data: gig, error: saveError } = await write(gigFields));
    if (saveError || !gig) throw saveError ?? new Error('The gig wasn’t saved.');
    if (!draftId) await writeQuestions(gig.id);

    if (series && dateStart) {
      const length = dateEnd ? new Date(dateEnd).getTime() - new Date(dateStart).getTime() : 0;
      const { id: _first, ...same } = { ...gigFields, ...extraGigFields(form), ...briefFields(form) } as Record<string, unknown>;
      const later = dates.slice(1).map((day) => ({ ...same, date_start: day.toISOString(), date_end: length ? new Date(day.getTime() + length).toISOString() : null, slug: `${gigFields.slug}-${day.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }).replace(/\s/g, '-').toLowerCase()}-${series.slice(0, 4)}` }));
      const { data: rest, error: restError } = await supabase.from('gigs').insert(later).select('id');
      if (restError) toast.error(`Only the first date is live. Open it and choose “Post it again” for the others.`);
      else if (customQuestions.length) await supabase.from('gig_questions').insert((rest ?? []).flatMap((one) => customQuestions.map((q) => ({ gig_id: one.id, question_text: q.text, is_required: q.required }))));
    }

    finished.current = true;
    if (user) {
      clearKeptGig(user.id, keepAs);
      clearKeptGig(user.id, null);
    }
    return gig.id as string;
  };

  const handleSaveDraft = async () => {
    setSavingDraft(true);
    setError(null);
    try {
      await save('draft');
      toast.success(verified === false ? 'Draft saved. Publish it once we’ve verified you.' : 'Draft saved. Finish it any time.');
      navigate('/dashboard/org/gigs');
    } catch (err: any) {
      setError(asError(err, 'We couldn’t save your draft.'));
      setSavingDraft(false);
    }
  };

  const handlePublish = async () => {
    setIsPublishing(true);
    setError(null);
    try {
      await save('published');
      const many = form.type === 'physical' && form.repeat !== 'no' ? parseInt(form.times ?? '1') : 1;
      toast.success(many > 1 ? `Your gig is live on ${many} dates!` : 'Your gig is live!');
      navigate('/dashboard/org/gigs');
    } catch (err: any) {
      setError(asError(err, 'We couldn’t publish your gig.'));
      setIsPublishing(false);
    }
  };

  const steps = [
    { n: 1, label: 'Basic Info', desc: 'Title, type, and description' },
    { n: 2, label: 'Requirements', desc: 'Who and what is needed' },
    ...(form.type === 'skilled' ? [{ n: 3, label: 'Submission', desc: 'How work is delivered' }] : []),
    { n: 4, label: 'Review & Publish', desc: 'Preview your gig' },
  ];

  if (!ready) return <LoadingScreen message="Opening your gig" fullScreen={false} />;

  return (
    <div className="post-gig-container">
      
      {/* ── LEFT SIDEBAR (STICKY) ── */}
      <div className="post-gig-sidebar pg-side">
        <div style={{ position: 'absolute', inset: 0, backgroundColor: 'var(--white)', borderRight: '1px solid #D6E8DF' }} />
        
        <div style={{ position: 'relative', padding: '40px 32px', flex: 1, display: 'flex', flexDirection: 'column' }}>
          <Link to="/dashboard/org/gigs" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: 'var(--muted)', textDecoration: 'none', fontSize: '14px', fontWeight: 600, marginBottom: '48px', transition: 'color 0.2s' }} onMouseOver={e => e.currentTarget.style.color = 'var(--ink)'} onMouseOut={e => e.currentTarget.style.color = 'var(--muted)'}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
            Back to gigs
          </Link>

          <h1 style={{ fontSize: '28px', fontFamily: 'var(--display)', color: 'var(--ink)', marginBottom: '8px', lineHeight: 1.2 }}>Create a New Gig</h1>
          <p style={{ fontSize: '15px', color: 'var(--body)', marginBottom: '48px', lineHeight: 1.6 }}>Say what you need. It takes about 3 minutes.</p>

          <p className="pg-mini">Step {steps.findIndex((s) => s.n === step) + 1} of {steps.length}<i aria-hidden="true">{steps.map((s) => <b key={s.n} className={s.n <= step ? 'on' : ''} />)}</i></p>

          {/* Vertical Stepper */}
          <div className="pg-steps" style={{ display: 'flex', flexDirection: 'column', gap: '0' }}>
            {steps.map((s, i) => (
              <div key={s.n} style={{ display: 'flex', gap: '16px', position: 'relative', paddingBottom: i < steps.length - 1 ? '32px' : '0' }}>
                {i < steps.length - 1 && (
                  <div style={{ position: 'absolute', left: '15px', top: '32px', bottom: '8px', width: '2px', backgroundColor: step > s.n ? 'var(--teal-400)' : '#D6E8DF', zIndex: 0, transition: 'background-color 0.3s' }} />
                )}
                
                <div style={{ width: '32px', height: '32px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px', fontWeight: 700, transition: 'all 0.3s', backgroundColor: step > s.n ? 'var(--teal-600)' : step === s.n ? 'var(--purple-600)' : 'transparent', color: step >= s.n ? '#ffffff' : 'var(--muted)', border: step < s.n ? '2px solid #D6E8DF' : 'none', zIndex: 1, boxShadow: step === s.n ? '0 0 0 4px var(--purple-100)' : 'none' }}>
                  {step > s.n ? <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3"><path d="M20 6L9 17l-5-5"/></svg> : i + 1}
                </div>
                
                <div style={{ paddingTop: '4px' }}>
                  <div style={{ fontSize: '15px', fontWeight: 700, color: step >= s.n ? 'var(--ink)' : 'var(--muted)', transition: 'color 0.3s', marginBottom: '4px' }}>{s.label}</div>
                  <div style={{ fontSize: '13px', color: step >= s.n ? 'var(--body)' : 'var(--muted)', transition: 'color 0.3s' }}>{s.desc}</div>
                </div>
              </div>
            ))}
          </div>

          {/* Dynamic Helper Tips */}
          <div className="skin-tip" style={{ backgroundColor: '#F3FBF7', borderRadius: '12px', padding: '16px', border: '1px solid #D6E8DF' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--purple-700)', marginBottom: '8px', fontSize: '12px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
              Quick Tip
            </div>
            <p style={{ fontSize: '13px', color: 'var(--body)', margin: 0, lineHeight: 1.5 }}>
              {step === 1 && "Say the work in the title, like “Register children at a health outreach”. Then say what people will do when they arrive."}
              {step === 2 && "If the work doesn't require physical presence, marking it as 'Remote' opens it up to a nationwide talent pool."}
              {step === 3 && "Determine how volunteers will deliver their completed work so it meets your needs."}
              {step === 4 && "Check your gig the way volunteers will see it, then publish."}
            </p>
          </div>
        </div>
      </div>

      {/* ── RIGHT MAIN CONTENT ── */}
      <div className="post-gig-main">
        {org && verified === false && <VerifyNotice org={org} title="You can’t publish yet" text="Write your gig now and save it as a draft. You can publish it as soon as we’ve verified you." />}
        {kept && (
          <div className="skin-note" role="status">
            <span>We kept what you typed last time.</span>
            <button type="button" onClick={startAgain}>Start again</button>
          </div>
        )}
        {copied && <div className="skin-note" role="status"><span>We copied “{copied}”. Choose the new date and check the rest.</span></div>}
        <AnimatePresence mode="wait">
          
          {/* STEP 1: Basic Info */}
          {step === 1 && (
            <motion.div key="step1" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }} style={{ maxWidth: '640px' }}>
              <h2 style={{ fontSize: '24px', fontFamily: 'var(--display)', color: 'var(--ink)', marginBottom: '32px' }}>Basic Information</h2>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 700, color: 'var(--ink)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Gig Title <span style={{color: 'var(--purple-600)'}}>*</span></label>
                  <input value={form.title} onChange={e => update('title', e.target.value)} placeholder="Pack food boxes for families" style={{ width: '100%', padding: '16px 20px', borderRadius: '12px', border: '2px solid transparent', boxShadow: '0 0 0 1px #D6E8DF', fontSize: '16px', color: 'var(--ink)', outline: 'none', fontFamily: 'var(--sans)', backgroundColor: 'var(--white)', transition: 'all 0.2s' }} onFocus={e => e.currentTarget.style.boxShadow = '0 0 0 2px var(--purple-400)'} onBlur={e => e.currentTarget.style.boxShadow = '0 0 0 1px #D6E8DF'} />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 700, color: 'var(--ink)', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Gig Type <span style={{color: 'var(--purple-600)'}}>*</span></label>
                  <div className="post-gig-type-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                    
                    <button onClick={() => update('type', 'skilled')} style={{ padding: '24px', borderRadius: '16px', border: `2px solid ${form.type === 'skilled' ? 'var(--purple-600)' : 'transparent'}`, boxShadow: form.type === 'skilled' ? '0 8px 20px rgba(11, 18, 56, 0.1)' : '0 0 0 1px #D6E8DF', backgroundColor: form.type === 'skilled' ? 'var(--purple-50)' : 'var(--white)', cursor: 'pointer', textAlign: 'left', transition: 'all 0.2s', position: 'relative', overflow: 'hidden' }}>
                      <div style={{ width: '48px', height: '48px', borderRadius: '12px', backgroundColor: form.type === 'skilled' ? 'var(--purple-600)' : 'var(--paper)', color: form.type === 'skilled' ? 'white' : 'var(--muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '16px', transition: 'all 0.2s' }}>
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>
                      </div>
                      <div style={{ fontSize: '17px', fontWeight: 700, color: 'var(--ink)', marginBottom: '6px' }}>Work people send you</div>
                      <div style={{ fontSize: '14px', color: 'var(--body)', lineHeight: 1.5 }}>Design, writing, data and other work. They do it alone and send it on Ralvo.</div>
                      {form.type === 'skilled' && <div style={{ position: 'absolute', top: '16px', right: '16px', color: 'var(--purple-600)' }}><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg></div>}
                    </button>

                    <button onClick={() => update('type', 'physical')} style={{ padding: '24px', borderRadius: '16px', border: `2px solid ${form.type === 'physical' ? 'var(--purple-600)' : 'transparent'}`, boxShadow: form.type === 'physical' ? '0 8px 20px rgba(11, 18, 56, 0.1)' : '0 0 0 1px #D6E8DF', backgroundColor: form.type === 'physical' ? 'var(--purple-50)' : 'var(--white)', cursor: 'pointer', textAlign: 'left', transition: 'all 0.2s', position: 'relative', overflow: 'hidden' }}>
                      <div style={{ width: '48px', height: '48px', borderRadius: '12px', backgroundColor: form.type === 'physical' ? 'var(--purple-600)' : 'var(--paper)', color: form.type === 'physical' ? 'white' : 'var(--muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '16px', transition: 'all 0.2s' }}>
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>
                      </div>
                      <div style={{ fontSize: '17px', fontWeight: 700, color: 'var(--ink)', marginBottom: '6px' }}>People who come</div>
                      <div style={{ fontSize: '14px', color: 'var(--body)', lineHeight: 1.5 }}>Packing, teaching, events. They check in when they arrive.</div>
                      {form.type === 'physical' && <div style={{ position: 'absolute', top: '16px', right: '16px', color: 'var(--purple-600)' }}><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg></div>}
                    </button>

                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 700, color: 'var(--ink)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Category</label>
                  <select aria-label="Category" value={category.shown} onChange={e => update('category', category.choose(e.target.value))} style={{ width: '100%', padding: '16px 20px', borderRadius: '12px', border: '2px solid transparent', boxShadow: '0 0 0 1px #D6E8DF', fontSize: '16px', color: category.shown ? 'var(--ink)' : 'var(--muted)', outline: 'none', fontFamily: 'var(--sans)', backgroundColor: 'var(--white)', transition: 'all 0.2s', cursor: 'pointer', appearance: 'none', backgroundImage: 'url("data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22292.4%22%20height%3D%22292.4%22%3E%3Cpath%20fill%3D%22%238B87B0%22%20d%3D%22M287%2069.4a17.6%2017.6%200%200%200-13-5.4H18.4c-5%200-9.3%201.8-12.9%205.4A17.6%2017.6%200%200%200%200%2082.2c0%205%201.8%209.3%205.4%2012.9l128%20127.9c3.6%203.6%207.8%205.4%2012.8%205.4s9.2-1.8%2012.8-5.4L287%2095c3.5-3.5%205.4-7.8%205.4-12.8%200-5-1.9-9.2-5.5-12.8z%22%2F%3E%3C%2Fsvg%3E")', backgroundRepeat: 'no-repeat', backgroundPosition: 'right 20px top 50%', backgroundSize: '12px auto' }} onFocus={e => e.currentTarget.style.boxShadow = '0 0 0 2px var(--purple-400)'} onBlur={e => e.currentTarget.style.boxShadow = '0 0 0 1px #D6E8DF'}>
                    <option value="" disabled>Select the most relevant category...</option>
                    {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                    <option value={OWN}>Something else</option>
                  </select>
                  <OwnChoice own={category} label="What is it about?" placeholder="Road safety" onChange={value => update('category', value)} />
                </div>

                <details className="pg-fold pg-cover">
                  <summary><img src={form.coverImage} alt="" /><span><b>Picture</b><small>{form.coverPicked ? 'You chose this one' : 'We picked one that fits. Tap to change it'}</small></span></summary>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: '12px' }}>
                    {COVERS.map(cover => (
                      <button type="button" key={cover} onClick={() => update('coverImage', cover)} style={{ height: '80px', borderRadius: '10px', backgroundImage: `url(${cover})`, backgroundSize: 'cover', backgroundPosition: 'center', border: `3px solid ${form.coverImage === cover ? 'var(--purple-600)' : 'transparent'}`, boxShadow: form.coverImage === cover ? '0 4px 12px rgba(11, 18, 56, 0.2)' : '0 0 0 1px #D6E8DF', cursor: 'pointer', transition: 'all 0.2s', position: 'relative' }}>
                        {form.coverImage === cover && <div style={{ position: 'absolute', top: '4px', right: '4px', width: '20px', height: '20px', backgroundColor: 'var(--purple-600)', color: 'white', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg></div>}
                      </button>
                    ))}
                    {!COVERS.includes(form.coverImage) && (
                      <button type="button" onClick={() => update('coverImage', form.coverImage)} style={{ height: '80px', borderRadius: '10px', backgroundImage: `url(${form.coverImage})`, backgroundSize: 'cover', backgroundPosition: 'center', border: `3px solid var(--purple-600)`, boxShadow: '0 4px 12px rgba(11, 18, 56, 0.2)', cursor: 'pointer', transition: 'all 0.2s', position: 'relative' }}>
                        <div style={{ position: 'absolute', top: '4px', right: '4px', width: '20px', height: '20px', backgroundColor: 'var(--purple-600)', color: 'white', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg></div>
                      </button>
                    )}
                    <label style={{ height: '80px', borderRadius: '10px', backgroundColor: '#F3FBF7', border: '1.5px dashed #B4D2C5', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--purple-600)', transition: 'all 0.2s', position: 'relative' }}>
                      {uploadingCover ? (
                        <span style={{ fontSize: '11px', fontWeight: 600, marginTop: '4px' }}>Uploading...</span>
                      ) : (
                        <>
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                          <span style={{ fontSize: '11px', fontWeight: 600, marginTop: '4px' }}>Upload</span>
                        </>
                      )}
                      <input type="file" accept="image/*" style={{ display: 'none' }} onChange={async (e) => {
                        if (e.target.files && e.target.files[0]) {
                          setUploadingCover(true);
                          try {
                            const url = await uploadImage(e.target.files[0], 'gig-covers');
                            update('coverImage', url);
                          } catch (err: any) {
                            toast.error(plain(err));
                          } finally {
                            setUploadingCover(false);
                          }
                        }
                      }} disabled={uploadingCover} />
                    </label>
                  </div>
                </details>

                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 700, color: 'var(--ink)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Gig Description <span style={{color: 'var(--purple-600)'}}>*</span></label>
                  <textarea value={form.description} onChange={e => update('description', e.target.value)} placeholder="Describe the problem, what the volunteer will do, and the impact they will have..." rows={6} style={{ width: '100%', padding: '16px 20px', borderRadius: '12px', border: '2px solid transparent', boxShadow: '0 0 0 1px #D6E8DF', fontSize: '16px', color: 'var(--ink)', outline: 'none', fontFamily: 'var(--sans)', resize: 'vertical', lineHeight: 1.6, backgroundColor: 'var(--white)', transition: 'all 0.2s' }} onFocus={e => e.currentTarget.style.boxShadow = '0 0 0 2px var(--purple-400)'} onBlur={e => e.currentTarget.style.boxShadow = '0 0 0 1px #D6E8DF'} />
                </div>

                <div className="post-gig-action-bar">
                  <div style={{ display: 'flex', justifyContent: 'flex-end', width: '100%', maxWidth: '640px', margin: '0 auto' }}>
                    <button onClick={() => {
                      if (!form.title.trim()) return toast.error('Please provide a gig title.');
                      if (!form.description.trim()) return toast.error('Please provide a gig description.');
                      if (!form.category.trim()) return toast.error(category.open ? 'Type what the gig is about.' : 'Please select a category.');
                      goTo(2);
                    }} style={{ padding: '14px 40px', backgroundColor: 'var(--purple-600)', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '16px', fontWeight: 700, cursor: 'pointer', boxShadow: '0 6px 20px rgba(11, 18, 56, 0.3)', transition: 'transform 0.2s, box-shadow 0.2s' }} onMouseOver={e => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = '0 8px 24px rgba(11, 18, 56, 0.4)'; }} onMouseOut={e => { e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = '0 6px 20px rgba(11, 18, 56, 0.3)'; }}>
                      Next: Logistics →
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* STEP 2: Logistics */}
          {step === 2 && (
            <motion.div key="step2" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }} style={{ maxWidth: '640px' }}>
              <h2 style={{ fontSize: '24px', fontFamily: 'var(--display)', color: 'var(--ink)', marginBottom: '32px' }}>Logistics & Requirements</h2>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
                
                {/* Timeframe Card */}
                <div style={{ padding: '24px', backgroundColor: 'var(--white)', borderRadius: '16px', boxShadow: '0 0 0 1px #D6E8DF', display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--ink)', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--purple-600)" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                    Timeframe
                  </h3>
                  <div className="post-gig-logistics-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                    <div style={{ gridColumn: '1 / -1' }}>
                      <p style={{ fontSize: '13px', color: 'var(--muted)', margin: '0 0 4px 0', lineHeight: 1.5 }}>
                        {form.type === 'skilled' ? 'Choose a day a little before you really need the work. The gig closes after it.' : 'The gig closes by itself when it’s over.'}
                      </p>
                    </div>
                    <div>
                      <label htmlFor="gig-date" style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--muted)', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{form.type === 'skilled' ? 'Work due' : 'Day'}</label>
                      <input id="gig-date" type="date" min={dayValue(0)} value={form.date} onChange={e => update('date', e.target.value)} style={{ width: '100%', padding: '12px 16px', borderRadius: '10px', border: '1.5px solid #D6E8DF', fontSize: '15px', color: 'var(--ink)', outline: 'none', fontFamily: 'var(--sans)', backgroundColor: '#F3FBF7', transition: 'border-color 0.2s' }} onFocus={e => e.currentTarget.style.borderColor = 'var(--purple-400)'} onBlur={e => e.currentTarget.style.borderColor = '#D6E8DF'} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--muted)', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Time</label>
                      <input type="time" aria-label="Time" value={form.time} onChange={e => update('time', e.target.value)} style={{ width: '100%', padding: '12px 16px', borderRadius: '10px', border: '1.5px solid #D6E8DF', fontSize: '15px', color: 'var(--ink)', outline: 'none', fontFamily: 'var(--sans)', backgroundColor: '#F3FBF7', transition: 'border-color 0.2s' }} onFocus={e => e.currentTarget.style.borderColor = 'var(--purple-400)'} onBlur={e => e.currentTarget.style.borderColor = '#D6E8DF'} />
                    </div>
                  </div>
                  {form.type === 'physical' && (
                    <div className="pg-repeat">
                      <label htmlFor="gig-repeat">Does it repeat?</label>
                      <div>
                        <select id="gig-repeat" value={form.repeat} onChange={(e) => update('repeat', e.target.value)}>{REPEATS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
                        {form.repeat !== 'no' && <select aria-label="How many dates" value={form.times} onChange={(e) => update('times', e.target.value)}>{Array.from({ length: 11 }, (_, i) => i + 2).map((n) => <option key={n} value={n}>{n} times</option>)}</select>}
                      </div>
                      {form.repeat !== 'no' && form.date && <p>{repeatDates(new Date(`${form.date}T12:00:00`), form.repeat ?? 'no', parseInt(form.times ?? '1')).map((day) => day.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })).join(', ')}. Volunteers choose the dates they can come.</p>}
                    </div>
                  )}
                </div>

                <label className={`pg-tick${form.withChildren ? ' on' : ''}`}>
                  <input type="checkbox" checked={!!form.withChildren} onChange={(e) => update('withChildren', e.target.checked)} />
                  <span><b>Volunteers will be with children</b><small>Only people who say they’re 18 or older can apply. Someone from your team must stay with them the whole time, and check their ID on the day.</small></span>
                </label>

                <div className="post-gig-logistics-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' }}>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <label style={{ fontSize: '13px', fontWeight: 700, color: 'var(--ink)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Duration (hours) <span style={{color: 'var(--purple-600)'}}>*</span></label>
                      <button 
                        type="button" 
                        disabled={suggestingHours || !form.title || !form.description}
                        onClick={async () => {
                          setSuggestingHours(true);
                          try {
                            const { data, error } = await supabase.functions.invoke('suggest-hours', {
                              body: { title: form.title, description: form.description, type: form.type }
                            });
                            if (error) throw error;
                            if (data?.hours) update('duration', data.hours.toString());
                            toast.success("Hours suggested based on gig details!");
                          } catch (err: any) {
                            toast.error("Failed to suggest hours");
                          } finally {
                            setSuggestingHours(false);
                          }
                        }}
                        style={{ fontSize: '12px', fontWeight: 600, color: 'var(--purple-600)', background: 'none', border: 'none', cursor: (suggestingHours || !form.title) ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', gap: '4px', opacity: (suggestingHours || !form.title) ? 0.5 : 1 }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/></svg>
                        {suggestingHours ? 'Thinking...' : (
                          <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3l1.9 5.8 1.9-5.8a2 2 0 0 1 1.3-1.3l5.8-1.9-5.8-1.9a2 2 0 0 1-1.3-1.3z"/></svg>
                            Suggest Hours
                          </span>
                        )}
                      </button>
                    </div>
                    <input type="number" min="1" value={form.duration} onChange={e => update('duration', e.target.value)} placeholder="e.g. 4" style={{ width: '100%', padding: '16px 20px', borderRadius: '12px', border: '2px solid transparent', boxShadow: '0 0 0 1px #D6E8DF', fontSize: '16px', color: 'var(--ink)', outline: 'none', fontFamily: 'var(--sans)', backgroundColor: 'var(--white)', transition: 'all 0.2s' }} onFocus={e => e.currentTarget.style.boxShadow = '0 0 0 2px var(--purple-400)'} onBlur={e => e.currentTarget.style.boxShadow = '0 0 0 1px #D6E8DF'} required />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 700, color: 'var(--ink)', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Volunteers Needed</label>
                    <p style={{ fontSize: '14px', color: '#4b5273', margin: '0 0 8px 0', lineHeight: 1.4 }}>You choose who comes, and you can take a few extra.</p>
                    <input type="number" min="1" value={form.volunteers} onChange={e => update('volunteers', e.target.value)} placeholder="e.g. 5" style={{ width: '100%', padding: '16px 20px', borderRadius: '12px', border: '2px solid transparent', boxShadow: '0 0 0 1px #D6E8DF', fontSize: '16px', color: 'var(--ink)', outline: 'none', fontFamily: 'var(--sans)', backgroundColor: 'var(--white)', transition: 'all 0.2s' }} onFocus={e => e.currentTarget.style.boxShadow = '0 0 0 2px var(--purple-400)'} onBlur={e => e.currentTarget.style.boxShadow = '0 0 0 1px #D6E8DF'} />
                  </div>
                </div>

                <div style={{ padding: '24px', backgroundColor: form.remote ? 'var(--teal-50)' : 'var(--white)', borderRadius: '16px', boxShadow: form.remote ? '0 0 0 2px var(--teal-400)' : '0 0 0 1px #D6E8DF', transition: 'all 0.3s' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: form.remote ? '0' : '16px' }}>
                    <h3 style={{ fontSize: '16px', fontWeight: 700, color: form.remote ? 'var(--teal-900)' : 'var(--ink)', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={form.remote ? "var(--teal-600)" : "var(--purple-600)"} strokeWidth="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                      Location
                    </h3>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                      <span style={{ fontSize: '14px', fontWeight: 600, color: form.remote ? 'var(--teal-700)' : 'var(--muted)' }}>Remote Gig</span>
                      <div style={{ width: '40px', height: '24px', borderRadius: '99px', backgroundColor: form.remote ? 'var(--teal-400)' : '#D6E8DF', position: 'relative', transition: 'background-color 0.3s' }}>
                        <div style={{ width: '20px', height: '20px', borderRadius: '50%', backgroundColor: 'white', position: 'absolute', top: '2px', left: form.remote ? '18px' : '2px', transition: 'left 0.3s', boxShadow: '0 1px 3px rgba(11, 18, 56, 0.2)' }} />
                      </div>
                      <input type="checkbox" checked={form.remote} onChange={e => update('remote', e.target.checked)} style={{ display: 'none' }} />
                    </label>
                  </div>
                  
                  <AnimatePresence>
                    {!form.remote && (
                      <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                        <input value={form.location} onChange={e => update('location', e.target.value)} placeholder="e.g. Elegushi Beach, Lekki, Lagos" style={{ width: '100%', padding: '16px 20px', borderRadius: '10px', border: '1.5px solid #D6E8DF', fontSize: '15px', color: 'var(--ink)', outline: 'none', fontFamily: 'var(--sans)', backgroundColor: '#F3FBF7', transition: 'border-color 0.2s' }} onFocus={e => e.currentTarget.style.borderColor = 'var(--purple-400)'} onBlur={e => e.currentTarget.style.borderColor = '#D6E8DF'} />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 700, color: 'var(--ink)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Skills Required (Optional)</label>
                  <input value={form.skills} onChange={e => update('skills', e.target.value)} placeholder="Teaching, first aid, driving" style={{ width: '100%', padding: '16px 20px', borderRadius: '12px', border: '2px solid transparent', boxShadow: '0 0 0 1px #D6E8DF', fontSize: '16px', color: 'var(--ink)', outline: 'none', fontFamily: 'var(--sans)', backgroundColor: 'var(--white)', transition: 'all 0.2s' }} onFocus={e => e.currentTarget.style.boxShadow = '0 0 0 2px var(--purple-400)'} onBlur={e => e.currentTarget.style.boxShadow = '0 0 0 1px #D6E8DF'} />
                  {form.skills && (
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '12px' }}>
                      {form.skills.split(',').filter(s => s.trim()).map((sk, i) => (
                        <span key={i} className="tag skilled">{sk.trim()}</span>
                      ))}
                    </div>
                  )}
                </div>

                <details className="pg-fold">
                  <summary><span><b>What people send you</b><small>{asks(form, customQuestions.length)}</small></span></summary>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                    {/* Standard Fields */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                      <h4 style={{ fontSize: '13px', fontWeight: 700, color: 'var(--ink)', textTransform: 'uppercase', letterSpacing: '0.06em', margin: 0 }}>Standard Fields</h4>
                      {[
                        { id: 'requireResume', label: 'Resume/CV', desc: 'Ask applicants to upload a PDF or document.' },
                        { id: 'requireLinkedin', label: 'LinkedIn Profile', desc: 'Ask applicants for their LinkedIn URL.' },
                        { id: 'requirePortfolio', label: 'Portfolio Link', desc: 'Ask applicants for a link to their work or website.' },
                        { id: 'requirePitch', label: 'Pitch / Cover Letter', desc: 'Ask applicants why they are a good fit.' }
                      ].map(req => (
                        <div key={req.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '16px', borderBottom: '1px solid #D6E8DF' }}>
                          <div>
                            <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)' }}>{req.label}</div>
                            <div style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '2px' }}>{req.desc}</div>
                          </div>
                          <div style={{ display: 'flex', backgroundColor: '#F3FBF7', borderRadius: '8px', padding: '4px', border: '1px solid #D6E8DF' }}>
                            {['off', 'optional', 'required'].map(opt => (
                              <button 
                                type="button"
                                key={opt}
                                onClick={() => update(req.id, opt)}
                                style={{ 
                                  padding: '6px 12px', 
                                  fontSize: '12px', 
                                  fontWeight: 600, 
                                  border: 'none', 
                                  borderRadius: '6px',
                                  cursor: 'pointer',
                                  backgroundColor: (form as any)[req.id] === opt ? (opt === 'off' ? '#FFE4E6' : opt === 'required' ? 'var(--purple-100)' : 'white') : 'transparent',
                                  color: (form as any)[req.id] === opt ? (opt === 'off' ? '#E11D48' : opt === 'required' ? 'var(--purple-700)' : 'var(--ink)') : 'var(--muted)',
                                  boxShadow: (form as any)[req.id] === opt ? '0 1px 3px rgba(11, 18, 56, 0.1)' : 'none',
                                  transition: 'all 0.2s',
                                  textTransform: 'capitalize'
                                }}>
                                {opt}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Custom Questions */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <h4 style={{ fontSize: '13px', fontWeight: 700, color: 'var(--ink)', textTransform: 'uppercase', letterSpacing: '0.06em', margin: 0 }}>Custom Questions</h4>
                        <button 
                          type="button"
                          onClick={() => setCustomQuestions(prev => [...prev, { id: Math.random().toString(36).substring(7), text: '', required: false }])}
                          style={{ fontSize: '12px', fontWeight: 600, color: 'var(--purple-600)', background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                          Add Question
                        </button>
                      </div>
                      
                      {customQuestions.map((q, idx) => (
                        <div key={q.id} style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '16px', backgroundColor: '#F3FBF7', borderRadius: '12px', border: '1px solid #D6E8DF' }}>
                          <div style={{ display: 'flex', gap: '12px' }}>
                            <input 
                              value={q.text}
                              onChange={e => {
                                const newQs = [...customQuestions];
                                newQs[idx].text = e.target.value;
                                setCustomQuestions(newQs);
                              }}
                              placeholder="e.g. Do you have a valid driver's license?"
                              style={{ flex: 1, padding: '12px', borderRadius: '8px', border: '1px solid #D6E8DF', fontSize: '14px', outline: 'none' }}
                              onFocus={e => e.currentTarget.style.borderColor = 'var(--purple-400)'} 
                              onBlur={e => e.currentTarget.style.borderColor = '#D6E8DF'}
                            />
                            <button 
                              type="button"
                              onClick={() => setCustomQuestions(prev => prev.filter((_, i) => i !== idx))}
                              style={{ width: '42px', height: '42px', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFE4E6', color: '#E11D48', border: 'none', borderRadius: '8px', cursor: 'pointer' }}>
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                            </button>
                          </div>
                          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', alignSelf: 'flex-start' }}>
                            <div style={{ width: '32px', height: '20px', borderRadius: '99px', backgroundColor: q.required ? 'var(--purple-600)' : '#D6E8DF', position: 'relative', transition: 'background-color 0.3s' }}>
                              <div style={{ width: '16px', height: '16px', borderRadius: '50%', backgroundColor: 'white', position: 'absolute', top: '2px', left: q.required ? '14px' : '2px', transition: 'left 0.3s', boxShadow: '0 1px 3px rgba(11, 18, 56, 0.2)' }} />
                            </div>
                            <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--muted)' }}>Required Question</span>
                            <input 
                              type="checkbox" 
                              checked={q.required} 
                              onChange={e => {
                                const newQs = [...customQuestions];
                                newQs[idx].required = e.target.checked;
                                setCustomQuestions(newQs);
                              }} 
                              style={{ display: 'none' }} 
                            />
                          </label>
                        </div>
                      ))}
                      
                      {customQuestions.length === 0 && (
                        <div style={{ textAlign: 'center', padding: '24px', border: '1.5px dashed #D6E8DF', borderRadius: '12px', color: 'var(--muted)', fontSize: '13px' }}>
                          No custom questions added. Click "Add Question" to ask applicants specific details.
                        </div>
                      )}
                    </div>
                  </div>
                </details>

                <div className="post-gig-action-bar">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', maxWidth: '640px', margin: '0 auto' }}>
                    <button onClick={() => goTo(1)} style={{ padding: '14px 24px', backgroundColor: 'var(--white)', color: 'var(--body)', border: '1px solid #D6E8DF', borderRadius: '12px', fontSize: '15px', fontWeight: 600, cursor: 'pointer', transition: 'all 0.2s' }} onMouseOver={e => e.currentTarget.style.backgroundColor = '#F3FBF7'} onMouseOut={e => e.currentTarget.style.backgroundColor = 'var(--white)'}>
                      ← Back
                    </button>
                    <button onClick={() => {
                      if (form.type === 'physical' && form.remote) {
                        toast.error('People can’t come to a remote gig. Turn off “Remote Gig”, or go back and choose “Work people send you”.');
                        return;
                      }
                      if (!form.remote && !form.location.trim()) {
                        toast.error('Please enter a location for this gig.');
                        return;
                      }
                      const wrongDate = dateProblem(form);
                      if (wrongDate) {
                        toast.error(wrongDate);
                        document.getElementById('gig-date')?.focus();
                        return;
                      }
                      if (!form.duration) {
                        toast.error('Please provide an estimated duration in hours.');
                        return;
                      }
                      if (!form.volunteers) {
                        toast.error('Please provide the number of volunteers needed.');
                        return;
                      }
                      goTo(form.type === 'skilled' ? 3 : 4);
                    }} style={{ padding: '14px 40px', backgroundColor: 'var(--purple-600)', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '16px', fontWeight: 700, cursor: 'pointer', boxShadow: '0 6px 20px rgba(11, 18, 56, 0.3)', transition: 'transform 0.2s, box-shadow 0.2s' }} onMouseOver={e => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = '0 8px 24px rgba(11, 18, 56, 0.4)'; }} onMouseOut={e => { e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = '0 6px 20px rgba(11, 18, 56, 0.3)'; }}>
                      Next →
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* STEP 3: Submission Requirements (Only for Skilled) */}
          {step === 3 && form.type === 'skilled' && (
            <motion.div key="step3" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }} style={{ maxWidth: '640px' }}>
              <h2 style={{ fontSize: '24px', fontFamily: 'var(--display)', color: 'var(--ink)', marginBottom: '8px' }}>Work Submission Requirements</h2>
              <p style={{ fontSize: '14px', color: 'var(--body)', marginBottom: '32px' }}>How should volunteers submit their completed work for this gig?</p>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
                <div style={{ backgroundColor: 'var(--white)', border: '1px solid #D6E8DF', borderRadius: '16px', padding: '24px' }}>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 700, color: 'var(--ink)', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Allowed Submission Formats <span style={{color: 'var(--purple-600)'}}>*</span></label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '24px' }}>
                    {[
                      { id: 'text', label: 'Text Description', desc: 'Volunteer writes their submission directly in a text box.' },
                      { id: 'file', label: 'File Uploads', desc: 'Volunteer can upload documents, images, PDFs, or SVGs.' },
                      { id: 'link', label: 'External Link', desc: 'Volunteer provides a URL (Google Drive, Figma, GitHub, etc).' }
                    ].map(format => (
                      <label key={format.id} style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', cursor: 'pointer', padding: '12px', borderRadius: '8px', backgroundColor: form.submissionFormats.includes(format.id) ? 'var(--purple-50)' : 'transparent', border: `1px solid ${form.submissionFormats.includes(format.id) ? 'var(--purple-200)' : 'transparent'}`, transition: 'all 0.2s' }}>
                        <div style={{ paddingTop: '2px' }}>
                          <input 
                            type="checkbox" 
                            checked={form.submissionFormats.includes(format.id)} 
                            onChange={e => {
                              if (e.target.checked) {
                                update('submissionFormats', [...form.submissionFormats, format.id]);
                              } else {
                                if (form.submissionFormats.length > 1) {
                                  update('submissionFormats', form.submissionFormats.filter(f => f !== format.id));
                                } else {
                                  toast.error("At least one submission format is required.");
                                }
                              }
                            }} 
                            style={{ width: '18px', height: '18px', accentColor: 'var(--purple-600)', cursor: 'pointer' }}
                          />
                        </div>
                        <div>
                          <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)' }}>{format.label}</div>
                          <div style={{ fontSize: '13px', color: 'var(--muted)', marginTop: '2px' }}>{format.desc}</div>
                        </div>
                      </label>
                    ))}
                  </div>

                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 700, color: 'var(--ink)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Submission Instructions (Optional)</label>
                  <textarea 
                    value={form.submissionNotes} 
                    onChange={e => update('submissionNotes', e.target.value)} 
                    placeholder="e.g. Please upload your final logo as both PNG and SVG. Share the source files via Google Drive link." 
                    rows={4} 
                    style={{ width: '100%', padding: '16px', borderRadius: '12px', border: '1px solid #D6E8DF', fontSize: '14px', color: 'var(--ink)', outline: 'none', fontFamily: 'var(--sans)', resize: 'vertical', lineHeight: 1.6, backgroundColor: '#F3FBF7', transition: 'all 0.2s' }} 
                    onFocus={e => e.currentTarget.style.borderColor = 'var(--purple-400)'} 
                    onBlur={e => e.currentTarget.style.borderColor = '#D6E8DF'} 
                  />
                </div>

                <BriefFields doneWhen={form.doneWhen} files={form.briefFiles} onDoneWhen={(list) => update('doneWhen', list)} onFiles={(change) => setForm((prev) => ({ ...prev, briefFiles: change(prev.briefFiles) }))} />

                <div style={{ marginTop: '32px', borderTop: '1px solid #D6E8DF', paddingTop: '32px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <button onClick={() => goTo(form.type === 'skilled' ? 3 : 2)} style={{ padding: '14px 24px', backgroundColor: 'var(--white)', color: 'var(--body)', border: '1px solid #D6E8DF', borderRadius: '12px', fontSize: '15px', fontWeight: 600, cursor: 'pointer', transition: 'all 0.2s' }} onMouseOver={e => e.currentTarget.style.backgroundColor = '#F3FBF7'} onMouseOut={e => e.currentTarget.style.backgroundColor = 'var(--white)'}>
                    ← Back to Edit
                  </button>
                  <button onClick={() => goTo(4)} style={{ padding: '14px 40px', backgroundColor: 'var(--purple-600)', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '16px', fontWeight: 700, cursor: 'pointer', boxShadow: '0 6px 20px rgba(11, 18, 56, 0.3)', transition: 'transform 0.2s, box-shadow 0.2s' }} onMouseOver={e => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = '0 8px 24px rgba(11, 18, 56, 0.4)'; }} onMouseOut={e => { e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = '0 6px 20px rgba(11, 18, 56, 0.3)'; }}>
                    Next: Review →
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {/* STEP 4: Review */}
          {step === 4 && (
            <motion.div key="step4" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }} style={{ maxWidth: '800px' }}>
              <h2 style={{ fontSize: '24px', fontFamily: 'var(--display)', color: 'var(--ink)', marginBottom: '8px' }}>Review & Publish</h2>
              <p style={{ fontSize: '15px', color: 'var(--body)', marginBottom: '32px' }}>This is exactly how your gig will appear to volunteers in the marketplace.</p>
              
              <div style={{ marginBottom: error ? 24 : 0 }}><Wrong error={error} page="Post a gig" saved="What you wrote is still here." /></div>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
                
                {/* Live Preview Card */}
                <div style={{ padding: '24px', backgroundColor: 'var(--paper)', borderRadius: '16px', border: '1px dashed #B4D2C5' }}>
                  <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '16px', textAlign: 'center' }}>Live Preview</div>
                  
                  {/* Actual Gig Media Card Component rendering user data */}
                  <div className="gig-media-card-horizontal" style={{ backgroundColor: 'white', cursor: 'default', boxShadow: '0 10px 30px rgba(11, 18, 56, 0.05)', border: 'none' }}>
                    <div className="gig-media-cover-horizontal" style={{ backgroundImage: `url(${form.coverImage})` }} />
                    <div className="gig-media-body-horizontal" style={{ padding: '24px' }}>
                      <div className="gig-media-header" style={{ marginBottom: '16px' }}>
                        <div>
                          <h3 className="gig-media-title" style={{ fontSize: '18px', marginBottom: '4px' }}>{form.title || 'Untitled Gig'}</h3>
                          <p className="gig-media-org" style={{ fontSize: '14px', margin: 0 }}>{org?.name || 'Your organisation'}</p>
                        </div>
                      </div>
                      
                      <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap' }}>
                        <span className="tag skilled" style={{ backgroundColor: form.type === 'skilled' ? 'var(--purple-50)' : 'var(--teal-50)', color: form.type === 'skilled' ? 'var(--purple-600)' : 'var(--teal-700)' }}>{form.type === 'skilled' ? 'Send work' : 'Come in person'}</span>
                        {form.category && <span className="tag category">{form.category}</span>}
                        {form.remote && <span className="tag physical">Remote</span>}
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', padding: '16px', backgroundColor: '#F3FBF7', borderRadius: '12px', marginBottom: '20px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: 'var(--body)' }}>
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                          <span style={{ fontWeight: 500 }}>{form.date ? gigDate(`${form.date}T${form.time || '09:00'}:00`) : 'Date to agree'}{form.date && form.time ? `, ${gigClock(`${form.date}T${form.time}:00`)}` : ''}</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: 'var(--body)' }}>
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" strokeWidth="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                          <span style={{ fontWeight: 500 }}>{form.remote ? 'Remote' : (form.location || 'Location TBD')}</span>
                        </div>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto' }}>
                        <div style={{ fontSize: '13px', color: 'var(--muted)' }}>
                          Need: <strong style={{ color: 'var(--ink)' }}>{form.volunteers || '0'}</strong>
                        </div>
                        <div style={{ padding: '8px 24px', backgroundColor: 'var(--purple-600)', color: 'white', borderRadius: '8px', fontSize: '14px', fontWeight: 600 }}>Apply Now</div>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="post-gig-action-bar">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', maxWidth: '640px', margin: '0 auto' }}>
                    <button onClick={() => goTo(form.type === 'skilled' ? 3 : 2)} style={{ padding: '14px 24px', backgroundColor: 'var(--white)', color: 'var(--body)', border: '1px solid #D6E8DF', borderRadius: '12px', fontSize: '15px', fontWeight: 600, cursor: 'pointer', transition: 'all 0.2s' }} onMouseOver={e => e.currentTarget.style.backgroundColor = '#F3FBF7'} onMouseOut={e => e.currentTarget.style.backgroundColor = 'var(--white)'} disabled={isPublishing}>
                      ← Back
                    </button>
                    {verified === false ? (
                      <button type="button" className="gig-action skin-save" onClick={handleSaveDraft} disabled={savingDraft}>{savingDraft ? 'Saving…' : 'Save draft'}</button>
                    ) : (
                    <button onClick={handlePublish} disabled={isPublishing || savingDraft} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '14px 40px', backgroundColor: 'var(--teal-600)', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '16px', fontWeight: 700, cursor: isPublishing ? 'not-allowed' : 'pointer', boxShadow: '0 6px 20px rgba(43, 255, 160, 0.3)', transition: 'all 0.2s', opacity: isPublishing ? 0.7 : 1 }} onMouseOver={e => { if (!isPublishing) { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = '0 8px 24px rgba(43, 255, 160, 0.4)'; } }} onMouseOut={e => { if (!isPublishing) { e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = '0 6px 20px rgba(43, 255, 160, 0.3)'; } }}>
                      {isPublishing ? (
                        <>
                          <svg className="animate-spin" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>
                          Publishing...
                        </>
                      ) : (
                        <>
                          Publish Gig
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="20 6 9 17 4 12"/></svg>
                        </>
                      )}
                    </button>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          )}

        </AnimatePresence>
        {!(step === 4 && verified === false) && (
          <p className="skin-draft">
            Not finished?
            <button type="button" onClick={handleSaveDraft} disabled={savingDraft || isPublishing || !hasContent(form)}>{savingDraft ? 'Saving…' : 'Save draft'}</button>
          </p>
        )}
      </div>
    </div>
  );
};

export default PostGig;
