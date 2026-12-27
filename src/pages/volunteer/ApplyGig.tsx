import { Logo } from '../../redesign/parts';
import Wrong from '../../components/help/Wrong';
import { asError } from '../../lib/plain';
import React, { useState, useEffect, useRef } from 'react';
import { Link, useParams } from 'react-router-dom';
import { idOrSlug } from '../../lib/ids';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { useDraft } from '../../lib/draft';
import { cvProblem, uploadCv } from '../../lib/cv';
import { toast } from 'react-hot-toast';
import LoadingScreen from '../../components/LoadingScreen';
import './ApplyGig.css';

const ApplyGig: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  
  const [gig, setGig] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [pitch, setPitch] = useState('');
  const [linkedin, setLinkedin] = useState('');
  const [portfolio, setPortfolio] = useState('');

  const [questions, setQuestions] = useState<any[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});

  useEffect(() => {
    const fetchData = async () => {
      if (!id || !user) return;
      try {
        const { data: gigResult, error: gigError } = await supabase
          .from('gigs')
          .select('*, organizations(user_id, name, logo_url)')
          .eq(idOrSlug(id), id)
          .single();

        if (gigError) throw gigError;
        setGig(gigResult);

        const [profileResult, questionsResult] = await Promise.all([
          supabase.from('volunteer_profiles').select('full_name, adult_at').eq('user_id', user.id).single(),
          supabase.from('gig_questions').select('*').eq('gig_id', gigResult.id)
        ]);

        if (profileResult.data) setProfile(profileResult.data);
        if (questionsResult.data) {
          setQuestions(questionsResult.data);
          const initAnswers: Record<string, string> = {};
          questionsResult.data.forEach(q => initAnswers[q.id] = '');
          setAnswers(initAnswers);
        }
      } catch (err: any) {
        console.error("Error fetching gig:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [id, user]);

  // What they write is kept on their phone until it is sent
  const written = pitch.trim() || linkedin.trim() || portfolio.trim() || Object.values(answers).some((one) => one.trim());
  const forget = useDraft(!loading && user && gig ? `apply:${user.id}:${gig.id}` : null, written && !showSuccess ? { pitch, linkedin, portfolio, answers } : null, (kept) => {
    setPitch(kept.pitch ?? '');
    setLinkedin(kept.linkedin ?? '');
    setPortfolio(kept.portfolio ?? '');
    setAnswers((now) => Object.fromEntries(Object.keys(now).map((key) => [key, kept.answers?.[key] ?? now[key]])));
  });
  // If sending stops half way, trying again carries on from there
  const sentFile = useRef<{ file: File; url: string } | null>(null);
  const sentId = useRef<string | null>(null);

  const handleDragOver = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const [wrongFile, setWrongFile] = useState('');
  const pickCv = (file?: File) => {
    if (!file) return;
    const wrong = cvProblem(file);
    setWrongFile(wrong);
    if (!wrong) setSelectedFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDragging(false);
    pickCv(e.dataTransfer.files?.[0]);
  };

  const [problem, setProblem] = useState<Error | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [askToAgree, setAskToAgree] = useState(false);
  const [adult, setAdult] = useState(false);
  const askAge = !!gig?.with_children && !profile?.adult_at;
  // What the organisation asked for and hasn't got yet, in the order it appears on the page
  const [tried, setTried] = useState(false);
  const org = gig?.organizations?.name || 'The organisation';
  const gaps: Record<string, string> = {};
  if (gig?.pitch_requirement === 'required' && !pitch.trim()) gaps['f-why'] = 'Write a sentence or two here.';
  if (gig?.portfolio_requirement === 'required' && !portfolio.trim()) gaps['f-portfolio'] = `${org} asked for a link to your work.`;
  if (gig?.linkedin_requirement === 'required' && !linkedin.trim()) gaps['f-linkedin'] = `${org} asked for your LinkedIn link.`;
  if (gig?.resume_requirement === 'required' && !selectedFile) gaps['f-file'] = `${org} asked for your CV. Add it here.`;
  questions.forEach((q) => { if (q.is_required && !answers[q.id]?.trim()) gaps[`f-q-${q.id}`] = `${org} needs an answer to this.`; });
  if (askAge && !adult) gaps['f-adult'] = 'This gig is with children, so it’s only for people who are 18 or older.';
  const missing = (field: string) => tried && gaps[field] ? <p id={`${field}-gap`} className="field-gap">{gaps[field]}</p> : null;
  const mark = (field: string) => (tried && gaps[field] ? { 'aria-invalid': true, 'aria-describedby': `${field}-gap` } : {});
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    pickCv(e.target.files?.[0]);
    e.target.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !gig?.id) return;
    // Nobody's details go to an organisation without a clear yes, or without what it asked for
    const first = Object.keys(gaps)[0] ?? (agreed ? '' : 'f-consent');
    if (first) {
      setTried(true);
      setAskToAgree(!agreed);
      const field = document.getElementById(first);
      field?.focus({ preventScroll: true });
      field?.closest('.field, .consent')?.scrollIntoView({ block: 'center' });
      return;
    }
    setIsSubmitting(true);
    setProblem(null);
    
    try {
      let cv_url = null;
      if (selectedFile) {
        if (sentFile.current?.file !== selectedFile) sentFile.current = { file: selectedFile, url: await uploadCv(user.id, selectedFile) };
        cv_url = sentFile.current.url;
      }

      if (askAge) {
        const { error: ageError } = await supabase.rpc('i_am_adult');
        if (ageError) throw ageError;
      }

      if (!sentId.current) {
      const { data: appData, error: insertError } = await supabase
        .from('applications')
        .insert({
          gig_id: gig.id,
          volunteer_id: user.id,
          status: 'pending',
          pitch: gig?.pitch_requirement !== 'off' ? pitch : null,
          resume_url: cv_url,
          linkedin_url: gig?.linkedin_requirement !== 'off' ? linkedin : null,
          portfolio_url: gig?.portfolio_requirement !== 'off' ? portfolio : null
        })
        .select()
        .single();
        
      if (insertError) throw insertError;
      sentId.current = appData.id;
      }

      if (questions.length > 0) {
        const answersToInsert = questions.map(q => ({
          application_id: sentId.current,
          question_id: q.id,
          answer_text: answers[q.id] || ''
        }));
        const { error: ansError } = await supabase.from('application_answers').insert(answersToInsert);
        if (ansError) throw ansError;
      }
      
      forget();
      setShowSuccess(true);
    } catch (err: any) {
      if (err.code === '23505') {
        forget();
        toast.error('You’ve already applied for this gig. See it under Applications.');
      } else {
        setProblem(asError(err, 'Not sent yet. Try again.'));
      }
      setIsSubmitting(false);
    }
  };

  if (loading) return <LoadingScreen message="Loading..." fullScreen={true} />;
  
  if (!gig) {
    return (
      <div className="apply-page-wrapper">
        <div style={{ padding: '80px', textAlign: 'center' }}>
          <h2>This gig isn’t here any more</h2>
          <p style={{ margin: '12px 0 24px' }}>It may have closed, or the link is wrong.</p>
          <Link to="/dashboard/volunteer/gigs" className="hq-link" style={{ fontWeight: 700, textDecoration: 'underline' }}>See open gigs</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="apply-page-wrapper">
      
      <nav className="apply-nav">
        <div className="apply-nav-inner">
          <Logo height={30} />
          <Link to={`/gig/${gig.slug || gig.id}`} className="apply-nav-back">← Back to gig</Link>
        </div>
      </nav>

      <div className="apply-layout">

        {/* Left column: Gig Summary */}
        <aside className="gig-card">
          <div className="org">
            {gig.organizations?.logo_url && <img src={gig.organizations.logo_url} alt={gig.organizations?.name} />}
            Posted by {gig.organizations?.name || 'Organisation'}
          </div>
          <h1>{gig.title}</h1>

          <div className="gig-meta">
            <div className="gig-meta-row">
              <span className="dot" style={{ background: '#1E2F86' }}></span>
              <div><span className="label">Type</span><span className="value">{gig.type === 'skilled' ? 'Skilled' : 'Physical'}</span></div>
            </div>
            <div className="gig-meta-row">
              <span className="dot" style={{ background: '#0B7A4B' }}></span>
              <div><span className="label">Location</span><span className="value">{gig.location || 'Remote'}</span></div>
            </div>
            <div className="gig-meta-row">
              <span className="dot" style={{ background: '#A8ECCE' }}></span>
              <div><span className="label">Commitment</span><span className="value">{gig.hours_required ? `${gig.hours_required} Hours` : 'Flexible'}</span></div>
            </div>
          </div>

          <p className="gig-desc" style={{ whiteSpace: 'pre-wrap' }}>{gig.description}</p>
        </aside>

        {/* Right column: Application Form */}
        <main className="form-card">
          {!showSuccess ? (
            <div id="form-view">
              <h2>Apply for this gig</h2>
              <p className="lede">Takes about 3 minutes. Organisations typically review applications within a few days.</p>

              <form onSubmit={handleSubmit} noValidate>

                <div className="fieldset">
                  <div className="fieldset-title">Your details</div>
                  <div className="apply-row">
                    <div className="field">
                      <label htmlFor="f-name">Full name</label>
                      <input type="text" id="f-name" value={profile?.full_name || user?.user_metadata?.full_name || ''} disabled />
                    </div>
                    <div className="field">
                      <label htmlFor="f-email">Email address</label>
                      <input type="email" id="f-email" value={user?.email || ''} disabled />
                    </div>
                  </div>
                </div>

                {gig?.pitch_requirement !== 'off' && (
                  <div className="fieldset">
                    <div className="fieldset-title">Tell {gig.organizations?.name || 'them'} about you</div>
                    <div className="field">
                      <label htmlFor="f-why">
                        Why does this gig interest you? 
                        {gig?.pitch_requirement === 'optional' && <span className="optional">Optional</span>}
                      </label>
                      <textarea 
                        id="f-why" 
                        {...mark('f-why')}
                        maxLength={500} 
                        placeholder="A couple of sentences is plenty." 
                        required={gig?.pitch_requirement === 'required'}
                        value={pitch}
                        onChange={(e) => setPitch(e.target.value)}
                      ></textarea>
                      <div className="char-count">{pitch.length}/500</div>
                      {missing('f-why')}
                    </div>
                  </div>
                )}

                {(gig?.resume_requirement !== 'off' || gig?.linkedin_requirement !== 'off' || gig?.portfolio_requirement !== 'off') && (
                  <div className="fieldset">
                    <div className="fieldset-title">Links & Attachments</div>
                    
                    {gig?.portfolio_requirement !== 'off' && (
                      <div className="field">
                        <label htmlFor="f-portfolio">
                          Portfolio or writing sample 
                          {gig?.portfolio_requirement === 'optional' && <span className="optional">Optional</span>}
                        </label>
                        <input 
                          type="url" 
                          id="f-portfolio" 
                          {...mark('f-portfolio')}
                          placeholder="https://..." 
                          value={portfolio}
                          onChange={(e) => setPortfolio(e.target.value)}
                          required={gig?.portfolio_requirement === 'required'}
                        />
                        <p className="help">A link to anything you've built, written, or created.</p>
                        {missing('f-portfolio')}
                      </div>
                    )}
                    
                    {gig?.linkedin_requirement !== 'off' && (
                      <div className="field">
                        <label htmlFor="f-linkedin">
                          LinkedIn Profile 
                          {gig?.linkedin_requirement === 'optional' && <span className="optional">Optional</span>}
                        </label>
                        <input 
                          type="url" 
                          id="f-linkedin" 
                          {...mark('f-linkedin')}
                          placeholder="https://linkedin.com/in/..." 
                          value={linkedin}
                          onChange={(e) => setLinkedin(e.target.value)}
                          required={gig?.linkedin_requirement === 'required'}
                        />
                        {missing('f-linkedin')}
                      </div>
                    )}

                    {gig?.resume_requirement !== 'off' && (
                      <div className="field">
                        <label>
                          Attach a résumé 
                          {gig?.resume_requirement === 'optional' && <span className="optional">Optional</span>}
                        </label>
                        
                        {!selectedFile ? (
                          <label 
                            className={`file-drop ${isDragging ? 'dragging' : ''}${tried && gaps['f-file'] ? ' gap' : ''}`}
                            onDragOver={handleDragOver}
                            onDragLeave={handleDragLeave}
                            onDrop={handleDrop}
                          >
                            <input 
                              type="file" 
                              id="f-file" 
                              {...mark('f-file')}
                              accept=".pdf,.doc,.docx"
                              onChange={handleFileChange}
                            />
                            <div className="fd-text">Click to upload or drag & drop</div>
                            <div className="fd-sub">PDF or Word, up to 5 MB</div>
                          </label>
                        ) : (
                          <div className="file-selected">
                            <div className="file-info">
                              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
                              <div className="file-info-text">
                                <span className="file-name">{selectedFile.name}</span>
                                <span className="file-size">{(selectedFile.size / 1024 / 1024).toFixed(2)} MB</span>
                              </div>
                            </div>
                            <button type="button" className="file-remove-btn" onClick={() => setSelectedFile(null)}>
                              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                            </button>
                          </div>
                        )}
                        {wrongFile ? <p className="field-gap" role="alert">{wrongFile}</p> : missing('f-file')}
                        <p className="help">Only {gig.organizations?.name || 'this organisation'}, you and the Ralvo team can open it.</p>
                      </div>
                    )}
                  </div>
                )}

                {questions.length > 0 && (
                  <div className="fieldset">
                    <div className="fieldset-title">Organisation Questions</div>
                    {questions.map((q) => (
                      <div className="field" key={q.id}>
                        <label htmlFor={`f-q-${q.id}`}>
                          {q.question_text}
                          {!q.is_required && <span className="optional">Optional</span>}
                        </label>
                        <input 
                          type="text" 
                          id={`f-q-${q.id}`}
                          {...mark(`f-q-${q.id}`)}
                          placeholder="Your answer..." 
                          value={answers[q.id] || ''} 
                          onChange={e => setAnswers(prev => ({ ...prev, [q.id]: e.target.value }))} 
                          required={q.is_required} 
                        />
                        {missing(`f-q-${q.id}`)}
                      </div>
                    ))}
                  </div>
                )}

                {askAge && (
                  <>
                    <div className={`consent${tried && !adult ? ' ask' : ''}`}>
                      <input type="checkbox" id="f-adult" checked={adult} onChange={(e) => setAdult(e.target.checked)} {...mark('f-adult')} />
                      <label htmlFor="f-adult">I’m 18 or older. This gig is with children, and {gig.organizations?.name || 'the organisation'} may ask to see my ID on the day.</label>
                    </div>
                    {missing('f-adult')}
                  </>
                )}

                <div className={`consent${askToAgree ? ' ask' : ''}`}>
                  <input
                    type="checkbox"
                    id="f-consent"
                    required
                    checked={agreed}
                    onChange={(e) => { setAgreed(e.target.checked); if (e.target.checked) setAskToAgree(false); }}
                    aria-invalid={askToAgree}
                    aria-describedby={askToAgree ? 'f-consent-ask' : undefined}
                  />
                  <label htmlFor="f-consent">
                    I consent to share my application details and profile with <strong>{gig.organizations?.name || 'the receiving organisation'}</strong> for volunteer screening. I understand this data will be used to contact me regarding this opportunity, and I may withdraw my application or request data deletion at any time via my dashboard.
                  </label>
                </div>

                {askToAgree && <p id="f-consent-ask" className="consent-ask" role="alert">Tick the box first, so we can send your application to {gig.organizations?.name || 'the organisation'}.</p>}

                <div style={{ marginTop: problem ? 20 : 0 }}><Wrong error={problem} page="Apply for a gig" saved="Your words are saved on this phone." /></div>
                <div className="submit-row">
                  <button type="submit" className="btn-submit" disabled={isSubmitting}>
                    {isSubmitting ? (
                      <>
                        <svg className="apply-spinner" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>
                        Submitting...
                      </>
                    ) : (
                      <>Submit application →</>
                    )}
                  </button>
                  <p className="submit-note">You'll receive an email confirmation once the organisation reviews your application.</p>
                </div>

              </form>
            </div>
          ) : (
            <div className="success-view">
              <div className="ic">
                <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 12l2 2 4-4"></path><circle cx="12" cy="12" r="10"></circle></svg>
              </div>
              <h2>Application sent</h2>
              <p>{gig.organizations?.name || 'The organisation'} has received your application for {gig.title}. You'll hear back from them shortly.</p>
              <Link to="/dashboard/volunteer/gigs" className="btn-secondary">Browse more gigs</Link>
            </div>
          )}
        </main>

      </div>
    </div>
  );
};

export default ApplyGig;
