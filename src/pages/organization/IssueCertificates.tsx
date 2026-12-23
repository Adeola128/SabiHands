import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { uploadImage } from '../../lib/uploadImage';
import { CertificateSheet } from '../../redesign/CertificateSheet';
import LoadingScreen from '../../components/LoadingScreen';

const StarRating: React.FC<{ rating: number, onChange: (rating: number) => void }> = ({ rating, onChange }) => {
  return (
    <div style={{ display: 'flex', gap: '4px', cursor: 'pointer' }}>
      {[1, 2, 3, 4, 5].map(star => (
        <svg 
          key={star} 
          onClick={() => onChange(star)}
          width="16" height="16" viewBox="0 0 24 24" 
          fill={star <= rating ? "#FFC107" : "none"} 
          stroke={star <= rating ? "#FFC107" : "var(--muted)"} 
          strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
        >
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
        </svg>
      ))}
    </div>
  );
};

const IssueCertificates: React.FC = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const [issued, setIssued] = useState(false);
  const [issuing, setIssuing] = useState(false);
  const [gig, setGig] = useState<any>(null);
  const [attendees, setAttendees] = useState<any[]>([]);
  const [allIssued, setAllIssued] = useState(false);
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [comments, setComments] = useState<Record<string, string>>({});
  const [names, setNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [previewId, setPreviewId] = useState<string | null>(null);
  
  const [uploadingLogo, setUploadingLogo] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      if (!id) return;
      
      const { data: gigData } = await supabase
        .from('gigs')
        .select(`
          *,
          organizations(id, name, logo_url)
        `)
        .eq('id', id)
        .single();
      
      if (gigData) setGig(gigData);

      // Fetch existing certificates to prevent re-issuing
      const { data: existingCerts } = await supabase
        .from('certificates')
        .select('volunteer_id')
        .eq('gig_id', id);
        
      const issuedVolunteerIds = new Set(existingCerts?.map(c => c.volunteer_id) || []);

      const { data: attendanceData } = await supabase
        .from('applications')
        .select(`
          *,
          volunteer_profiles(full_name),
          attendance!inner(id, attended)
        `)
        .eq('gig_id', id)
        .eq('status', 'accepted')
        .eq('attendance.attended', true);

      if (attendanceData) {
        // Filter out those who already have a certificate
        const eligibleAttendees = attendanceData.filter(app => {
          return app.volunteer_id && !issuedVolunteerIds.has(app.volunteer_id);
        });
        
        setAttendees(eligibleAttendees);
        
        if (attendanceData.length > 0 && eligibleAttendees.length === 0) {
           setAllIssued(true);
        }

        const initialNames: Record<string, string> = {};
        for (const app of eligibleAttendees) {
          const profiles = app.volunteer_profiles;
          const profile = Array.isArray(profiles) ? profiles[0] : profiles;
          let name = profile?.full_name;
          
          if (!name && app.volunteer_id) {
            const { data: vp } = await supabase.from('volunteer_profiles').select('full_name').eq('user_id', app.volunteer_id).maybeSingle();
            if (vp?.full_name) name = vp.full_name;
          }
          
          if (app.volunteer_id) {
            initialNames[app.volunteer_id] = name || 'Volunteer';
          }
        }
        setNames(initialNames);
        if (eligibleAttendees.length > 0) {
          setPreviewId(eligibleAttendees[0].volunteer_id || null);
        }
      }
      setLoading(false);
    };
    fetchData();
  }, [id]);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!gig || !gig.organizations || !e.target.files || !e.target.files[0]) return;
    setUploadingLogo(true);
    try {
      const url = await uploadImage(e.target.files[0], 'org-logos');
      
      // Update organization record
      await supabase
        .from('organizations')
        .update({ logo_url: url })
        .eq('id', gig.organizations.id);
        
      // Update local state
      setGig((prev: any) => ({
        ...prev,
        organizations: { ...prev.organizations, logo_url: url }
      }));
    } catch (err: any) {
      alert(`Failed to upload logo: ${err.message}`);
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleIssue = async () => {
    if (!gig || attendees.length === 0) return;
    setIssuing(true);
    
    // Generate certificates
    const certificates = attendees.map(app => {
      const volId = app.volunteer_id;
      const attendanceId = app.attendance?.[0]?.id || app.attendance?.id;
      return {
        attendance_id: attendanceId,
        gig_id: gig.id,
        volunteer_id: volId,
        verification_code: `SH-${Math.random().toString(36).substring(2, 8).toUpperCase()}`,
        issued_at: new Date().toISOString(),
        recipient_name: volId ? (names[volId] || 'Volunteer') : 'Volunteer'
      };
    });

    const { error: certError } = await supabase
      .from('certificates')
      .insert(certificates);

    if (certError) {
      alert('Failed to issue certificates');
      setIssuing(false);
      return;
    }

    // Insert Reviews
    if (user && gig.organizations?.id) {
      const reviewRecords = attendees
        .map(a => {
          const application = Array.isArray(a.applications) ? a.applications[0] : a.applications;
          return { a, volId: application?.volunteer_id };
        })
        .filter(({ volId }) => volId && ratings[volId])
        .map(({ volId }) => ({
          reviewer_id: user.id, // Orgs use user_id to write reviews? Wait, auth.users(id) is the reviewer. We'll use user.id.
          reviewee_id: volId,
          gig_id: gig.id,
          rating: ratings[volId!],
          comment: comments[volId!] || ''
        }));

      if (reviewRecords.length > 0) {
        await supabase.from('reviews').insert(reviewRecords);
      }
    }

    // Update gig status
    await supabase
      .from('gigs')
      .update({ status: 'completed' })
      .eq('id', gig.id);

    setIssuing(false);
    setIssued(true);
  };

  if (loading) return <LoadingScreen message="Loading..." fullScreen={true} />;
  if (!gig) return <div style={{ padding: '48px', textAlign: 'center' }}>Gig not found.</div>;

  return (
    <>
      {/* â”€â”€ SIDEBAR â”€â”€ */}
      <aside className="context-col">
        <div className="dash-card">
          <div className="dash-card-padding">
            <h2 className="dash-card-title" style={{ fontSize: '17px', marginBottom: '16px' }}>Certificate Details</h2>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--muted)', marginBottom: '4px' }}>Gig Name</div>
                <div style={{ fontSize: '16px', color: 'var(--ink)', fontWeight: 600 }}>{gig.title}</div>
              </div>
              
              <div>
                <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--muted)', marginBottom: '4px' }}>Hours to award</div>
                <div style={{ fontSize: '16px', color: 'var(--ink)', fontWeight: 600 }}>{attendees.length > 0 ? attendees[0].hours : 0} hours</div>
              </div>

              <div>
                <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--muted)', marginBottom: '4px' }}>Recipients</div>
                <div style={{ fontSize: '16px', color: 'var(--ink)', fontWeight: 600 }}>{attendees.length} volunteers</div>
              </div>
            </div>
          </div>
        </div>
        
        <div className="dash-card">
          <div className="dash-card-padding">
            <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--ink)', marginBottom: '12px' }}>Organization Logo</h3>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
              <div style={{ width: '48px', height: '48px', borderRadius: '14px', backgroundColor: 'var(--purple-50)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', border: '1px solid #DCEFE6' }}>
                {gig.organizations?.logo_url ? (
                  <img src={gig.organizations.logo_url} alt="Logo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  <span style={{ fontWeight: 700, color: 'var(--purple-600)', fontSize: '17px' }}>{gig.organizations?.name?.substring(0,2).toUpperCase()}</span>
                )}
              </div>
              <div style={{ flex: 1 }}>
                <label style={{ display: 'inline-block', padding: '6px 12px', backgroundColor: 'var(--white)', border: '1.5px solid #DCEFE6', borderRadius: '12px', fontWeight: 600, fontSize: '15px', cursor: 'pointer', color: 'var(--ink)' }}>
                  {uploadingLogo ? 'Uploading...' : 'Upload Logo'}
                  <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleLogoUpload} disabled={uploadingLogo} />
                </label>
              </div>
            </div>
            <p style={{ fontSize: '15px', color: 'var(--muted)', margin: 0 }}>This logo will appear on all certificates issued by your organization.</p>
          </div>
        </div>

        <div className="dash-card">
          <div className="dash-card-padding">
            <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--ink)', marginBottom: '8px' }}>How it works</h3>
            <p style={{ fontSize: '15px', color: 'var(--body)', lineHeight: 1.5, margin: 0 }}>
              Each certificate gets its own code. Anyone can scan it, or type the code on Ralvo, to see that it’s real.
            </p>
          </div>
        </div>

        <Link to={`/dashboard/org/gigs/${gig.id}/attendance`} style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--muted)', textDecoration: 'none', fontSize: '16px', fontWeight: 600, padding: '8px 0' }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
          Back to Attendance
        </Link>
      </aside>

      {/* â”€â”€ MAIN CONTENT â”€â”€ */}
      <div className="main-content">
        <AnimatePresence mode="wait">
          {!issued ? (
            <motion.div key="preview" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
              <div className="dash-card">
                <div className="dash-card-header" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '12px' }}>
                  <h2 className="dash-card-title">Issue Certificates</h2>
                  <p style={{ fontSize: '16px', color: 'var(--body)', margin: 0 }}>Review the list of recipients and the certificate preview before issuing.</p>
                </div>
                
                {allIssued && attendees.length === 0 ? (
                   <div style={{ padding: '48px', textAlign: 'center' }}>
                     <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '64px', height: '64px', borderRadius: '50%', backgroundColor: 'var(--teal-50)', color: 'var(--teal-600)', marginBottom: '16px' }}>
                       <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                     </div>
                     <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--ink)', marginBottom: '8px' }}>All Certificates sent.</h3>
                     <p style={{ fontSize: '16px', color: 'var(--body)' }}>All attendees for this gig have already been issued their certificates.</p>
                   </div>
                ) : (
                  <div style={{ display: 'flex', gap: '24px', padding: '24px', flexWrap: 'wrap' }}>
                    {/* Left col: Recipients */}
                    <div style={{ flex: '1 1 250px' }}>
                      <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--ink)', marginBottom: '16px', }}>Recipients</h3>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        {attendees.length === 0 && <div style={{ fontSize: '15px', color: 'var(--muted)' }}>No attendees marked present.</div>}
                        {attendees.map(app => {
                          const volId = app.volunteer_id || app.id;
                          const name = names[volId] || 'Volunteer';
                          const initials = name.split(' ').map((n: string) => n[0]).join('').substring(0, 2).toUpperCase();
                          const isPreview = previewId === volId;
                          return (
                          <div key={app.id} onClick={() => setPreviewId(volId)} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px', backgroundColor: isPreview ? 'var(--purple-50)' : 'var(--paper)', borderRadius: '16px', border: `1px solid ${isPreview ? 'var(--purple-400)' : '#DCEFE6'}`, cursor: 'pointer', transition: 'all 0.2s' }}>
                            <div style={{ width: '32px', height: '32px', borderRadius: '50%', backgroundColor: 'var(--purple-100)', color: 'var(--purple-700)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '15px', fontFamily: 'var(--display)', flexShrink: 0 }}>
                              {initials}
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
                              <input 
                                type="text" 
                                value={names[volId] || ''}
                                onChange={(e) => setNames(prev => ({ ...prev, [volId]: e.target.value }))}
                                onClick={(e) => { e.stopPropagation(); setPreviewId(volId); }}
                                onFocus={() => setPreviewId(volId)}
                                style={{ fontSize: '16px', fontWeight: 600, color: 'var(--ink)', border: '1px solid transparent', borderBottom: '1px solid #DCEFE6', outline: 'none', background: 'transparent', padding: '2px 0', width: '100%' }}
                                placeholder="Certificate Name"
                              />
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px' }}>
                                <span style={{ fontSize: '14px', color: 'var(--muted)' }}>Rate volunteer:</span>
                                <div onClick={(e) => { e.stopPropagation(); setPreviewId(volId); }}>
                                  <StarRating 
                                    rating={ratings[volId] || 0} 
                                    onChange={(score) => setRatings(prev => ({ ...prev, [volId]: score }))} 
                                  />
                                </div>
                              </div>
                              {ratings[volId] ? (
                                <textarea
                                  placeholder="Leave a short review (optional)"
                                  value={comments[volId] || ''}
                                  onChange={(e) => setComments(prev => ({ ...prev, [volId]: e.target.value }))}
                                  onClick={(e) => { e.stopPropagation(); setPreviewId(volId); }}
                                  onFocus={() => setPreviewId(volId)}
                                  style={{ marginTop: '8px', padding: '8px', fontSize: '15px', border: '1px solid #DCEFE6', borderRadius: '10px', resize: 'vertical', minHeight: '40px', width: '100%', fontFamily: 'var(--sans)' }}
                                />
                              ) : null}
                            </div>
                            <div style={{ marginLeft: 'auto', color: 'var(--teal-600)' }}>
                              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="20 6 9 17 4 12"/></svg>
                            </div>
                          </div>
                        )})}
                      </div>
                    </div>

                    {/* Right col: Preview */}
                    <div style={{ flex: '2 1 400px' }}>
                      <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--ink)', marginBottom: '16px', }}>Preview</h3>
                      
                      <div className="a-paper">
                        <CertificateSheet
                          name={(previewId && names[previewId]) || 'Volunteer’s name'}
                          gig={gig.title}
                          org={gig.organizations?.name || 'Your organisation'}
                          orgLogo={gig.organizations?.logo_url}
                          hours={Number(attendees[0]?.hours) || 0}
                          date={new Date().toLocaleDateString('en-NG', { day: 'numeric', month: 'long', year: 'numeric' })}
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div style={{ padding: '24px', backgroundColor: '#EFFFF7', borderTop: '1px solid #DCEFE6', borderBottomLeftRadius: '16px', borderBottomRightRadius: '16px', display: 'flex', justifyContent: 'flex-end' }}>
                  <button onClick={handleIssue} disabled={issuing || attendees.length === 0} style={{ padding: '14px 32px', backgroundColor: 'var(--purple-600)', color: 'white', border: 'none', borderRadius: '16px', fontWeight: 700, fontSize: '17px', cursor: 'pointer', boxShadow: 'none', opacity: (issuing || attendees.length === 0) ? 0.7 : 1 }}>
                    {issuing ? 'Issuing...' : `Issue ${attendees.length} Certificates`}
                  </button>
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.div key="success" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}>
              <div className="dash-card">
                <div style={{ background: 'linear-gradient(135deg, var(--purple-900) 0%, var(--purple-600) 100%)', padding: '64px 32px', textAlign: 'center', borderRadius: '26px', position: 'relative', overflow: 'hidden' }}>
                  <div style={{ position: 'absolute', top: '-40px', right: '-40px', width: '200px', height: '200px', borderRadius: '50%', background: 'rgba(255,255,255,0.05)' }} />
                  <div style={{ position: 'absolute', bottom: '-50px', left: '-20px', width: '160px', height: '160px', borderRadius: '50%', background: 'rgba(45,212,191,0.1)' }} />

                  <div style={{ position: 'relative', width: '80px', height: '80px', borderRadius: '50%', background: 'linear-gradient(135deg, var(--teal-400), var(--teal-600))', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 24px', boxShadow: 'none' }}>
                    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3"><path d="M20 6L9 17l-5-5"/></svg>
                  </div>
                  
                  <h1 style={{ fontSize: '32px', fontFamily: 'var(--display)', color: 'white', marginBottom: '12px', position: 'relative' }}>
                    Certificates sent.
                  </h1>
                  <p style={{ fontSize: '17px', color: 'rgba(255,255,255,0.8)', lineHeight: 1.6, maxWidth: '400px', margin: '0 auto 32px', position: 'relative' }}>
                    {attendees.length} volunteers have received their verified certificates and logged their hours.
                  </p>

                  <div style={{ position: 'relative', display: 'flex', gap: '16px', justifyContent: 'center' }}>
                    <Link to="/dashboard/org/gigs" style={{ padding: '14px 28px', backgroundColor: 'white', color: 'var(--purple-900)', borderRadius: '16px', fontWeight: 700, fontSize: '17px', textDecoration: 'none' }}>
                      Back to Gigs
                    </Link>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
};

export default IssueCertificates;

