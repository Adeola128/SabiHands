import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import Wrong from '../../components/help/Wrong';
import GigEditor, { STEP_NO } from '../../components/gig/GigEditor';
import LoadingScreen from '../../components/LoadingScreen';
import VerifyNotice from '../../components/VerifyNotice';
import { useAuth } from '../../contexts/AuthContext';
import { asError } from '../../lib/plain';
import { supabase } from '../../lib/supabase';
import { briefFields, dateProblem, extraGigFields, isMissingColumn, repeatDates } from '../../lib/gigs';
import { coverForCategory } from '../../lib/gigCovers';
import { clearKeptGig, fromGigRow, hasContent, keepGig, readKeptGig, type GigForm, type GigQuestion } from '../../lib/gigDrafts';
import { myOrganisation } from '../../lib/myOrg';
import { generateSlug } from '../../utils/slug';

type Step = 1 | 2 | 3 | 4 | 5;

const BLANK: GigForm = {
  title: '', type: 'physical', category: '', description: '',
  location: '', date: '', time: '', duration: '', volunteers: '', skills: '', remote: false,
  coverImage: coverForCategory(''), coverPicked: false,
  requireResume: 'off', requireLinkedin: 'off', requirePortfolio: 'off', requirePitch: 'optional',
  submissionFormats: ['file'], submissionNotes: '', doneWhen: [], briefFiles: [],
  withChildren: false, repeat: 'no', times: '4',
};

const PostGig: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  
  const [step, setStep] = useState<Step>(1);
  const [isPublishing, setIsPublishing] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [form, setForm] = useState<GigForm>(BLANK);
  const [params] = useSearchParams();
  const [draftId, setDraftId] = useState<string | null>(params.get('draft'));
  /** Posting a gig again: everything is copied but the date */
  const again = params.get('draft') ? null : params.get('again');
  const keepAs = draftId ?? (again ? `again-${again}` : null);
  const [copied, setCopied] = useState('');
  const [round, setRound] = useState(0);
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

  const startAgain = () => {
    if (user) clearKeptGig(user.id, keepAs);
    setForm(BLANK);
    setCopied('');
    setCustomQuestions([]);
    setStep(1);
    setKept(false);
    setRound((n) => n + 1);
  };

  const goTo = (next: Step) => {
    setStep(next);
    setKept(false);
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
      const asked = customQuestions.filter((q) => q.text.trim());
      if (!asked.length) return;
      const { error: questionsError } = await supabase.from('gig_questions').insert(asked.map(q => ({ gig_id: gigId, question_text: q.text, is_required: q.required })));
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
      else if (customQuestions.some((q) => q.text.trim())) await supabase.from('gig_questions').insert((rest ?? []).flatMap((one) => customQuestions.filter((q) => q.text.trim()).map((q) => ({ gig_id: one.id, question_text: q.text, is_required: q.required }))));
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

  if (!ready) return <LoadingScreen message="Opening your gig" fullScreen={false} />;

  return (
    <GigEditor
      key={round}
      form={form}
      setForm={setForm}
      questions={customQuestions}
      setQuestions={setCustomQuestions}
      step={STEP_NO[step - 1]}
      setStep={(next) => goTo((STEP_NO.indexOf(next) + 1) as Step)}
      org={org?.name ?? ''}
      heading={copied ? 'Post it again' : 'New gig'}
      back={{ to: '/dashboard/org/gigs', label: 'Your gigs' }}
      canRepeat
      notices={<>
        {org && verified === false && <VerifyNotice org={org} title="You can’t publish yet" text="Write your gig now and save it as a draft. You can publish it as soon as we’ve verified you." />}
        {kept && <div className="skin-note" role="status"><span>We kept what you typed last time.</span><button type="button" onClick={startAgain}>Start again</button></div>}
        {copied && <div className="skin-note" role="status"><span>We copied “{copied}”. Choose the new date and check the rest.</span></div>}
      </>}
      problem={<Wrong error={error} page="Post a gig" saved="What you wrote is still here." />}
      finish={verified === false ? { label: 'Save draft', busy: 'Saving', on: savingDraft, go: () => void handleSaveDraft() } : { label: 'Publish it', busy: 'Publishing', on: isPublishing, go: () => void handlePublish() }}
      draft={{ save: () => (hasContent(form) ? void handleSaveDraft() : void toast.error('Write something first.')), busy: savingDraft }}
    />
  );
};

export default PostGig;
