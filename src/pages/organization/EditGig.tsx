import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import GigEditor from '../../components/gig/GigEditor';
import type { EditorStep } from '../../components/gig/GigEditor';
import Wrong from '../../components/help/Wrong';
import LoadingScreen from '../../components/LoadingScreen';
import Stuck from '../../components/Stuck';
import { asError } from '../../lib/plain';
import { supabase } from '../../lib/supabase';
import { briefFields, extraGigFields } from '../../lib/gigs';
import { fromGigRow } from '../../lib/gigDrafts';
import type { GigForm, GigQuestion } from '../../lib/gigDrafts';

const EditGig: React.FC = () => {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState<GigForm | null>(null);
  const [questions, setQuestions] = useState<GigQuestion[]>([]);
  const [org, setOrg] = useState('');
  const [oldDay, setOldDay] = useState('');
  const [step, setStep] = useState<EditorStep>('check');
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let old = false;
    setFailed(false);
    void (async () => {
      const [{ data: gig, error: gigError }, { data: asked }] = await Promise.all([
        supabase.from('gigs').select('*, organizations(name)').eq('id', id).maybeSingle(),
        supabase.from('gig_questions').select('*').eq('gig_id', id),
      ]);
      if (old) return;
      if (gigError || !gig) return setFailed(true);
      if (gig.status === 'draft') return void navigate(`/dashboard/org/gigs/new?draft=${id}`, { replace: true });
      const now = fromGigRow(gig) as GigForm;
      // Older gigs kept their length only as an end time
      if (!now.duration && gig.date_start && gig.date_end) now.duration = String(Math.round((Date.parse(gig.date_end) - Date.parse(gig.date_start)) / 3600000));
      setOrg((gig as any).organizations?.name ?? '');
      setOldDay(`${now.date} ${now.time}`);
      setQuestions((asked ?? []).map((q) => ({ id: q.id, text: q.question_text, required: q.is_required })));
      setForm(now);
    })();
    return () => { old = true; };
  }, [id, tries, navigate]);

  if (failed) return <Stuck trouble={navigator.onLine ? 'broken' : 'offline'} retry={() => setTries((n) => n + 1)} tries={tries} />;
  if (!form) return <LoadingScreen message="Opening your gig" fullScreen={false} />;

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const start = form.date ? new Date(`${form.date}T${form.time || '09:00'}:00`) : null;
      const hours = parseInt(form.duration, 10) || 0;
      const { error: gigError } = await supabase.from('gigs').update({
        title: form.title.trim(),
        description: form.description,
        type: form.type,
        location: form.remote ? 'Remote' : form.location,
        date_start: start?.toISOString() ?? null,
        date_end: start && hours ? new Date(start.getTime() + hours * 3600000).toISOString() : null,
        hours_required: hours,
        resume_requirement: form.requireResume,
        linkedin_requirement: form.requireLinkedin,
        portfolio_requirement: form.requirePortfolio,
        pitch_requirement: form.requirePitch,
        image_url: form.coverImage,
        submission_formats: form.submissionFormats,
        submission_notes: form.submissionNotes,
        ...extraGigFields(form),
        ...briefFields(form),
      }).eq('id', id).select('id').single();
      if (gigError) throw gigError;

      // Questions people already answered keep their id, so their answers stay with them
      const asked = questions.filter((q) => q.text.trim());
      if (asked.length) {
        const { error: askError } = await supabase.from('gig_questions').upsert(asked.map((q) => ({ id: q.id, gig_id: id, question_text: q.text, is_required: q.required })));
        if (askError) throw askError;
      }
      const old = supabase.from('gig_questions').delete().eq('gig_id', id);
      const { error: oldError } = await (asked.length ? old.not('id', 'in', `(${asked.map((q) => q.id).join(',')})`) : old);
      if (oldError) throw oldError;

      toast.success('Saved');
      navigate(`/dashboard/org/gigs/${id}`);
    } catch (problem) {
      setError(asError(problem, 'We couldn’t save your changes.'));
      setSaving(false);
    }
  };

  return (
    <GigEditor
      form={form}
      setForm={setForm as React.Dispatch<React.SetStateAction<GigForm>>}
      questions={questions}
      setQuestions={setQuestions}
      step={step}
      setStep={setStep}
      org={org}
      heading="Edit your gig"
      back={{ to: `/dashboard/org/gigs/${id}`, label: 'Back to the gig' }}
      oldDay={oldDay}
      notices={step === 'check' ? <p className="ge-note">If you change the day, the place or the work, we’ll ask the people you accepted if it’s still okay.</p> : null}
      problem={<Wrong error={error} page="Edit a gig" saved="What you wrote is still here." />}
      finish={{ label: 'Save changes', busy: 'Saving', on: saving, go: () => void save() }}
    />
  );
};

export default EditGig;
