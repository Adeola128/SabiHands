import { coverFor, letterMark } from '../../redesign/helpers';
import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import LoadingScreen from '../../components/LoadingScreen';
import EmptyState from '../../components/EmptyState';
import { checkInState, gigClock, gigDate, isOver, isRemoteGig } from '../../lib/gigs';
import { MapPin, UploadCloud, Clock, AlertCircle, Award, Star } from 'lucide-react';
import ReviewModal from '../../components/ReviewModal';

type Tab = 'upcoming' | 'completed';

const statusStyles: Record<string, { bg: string; color: string; label: string }> = {
  confirmed: { bg: '#FFF3CD', color: '#6B5200', label: 'You’re in' },
  open:      { bg: '#2BFFA0', color: '#0B1238', label: 'Check-in is open' },
  here:      { bg: '#C9FAE3', color: '#0B5A38', label: 'Checked in' },
  completed: { bg: '#C9FAE3', color: '#0B5A38', label: 'Certificate ready' },
  past:      { bg: '#F3FBF7', color: '#3B4468', label: 'Waiting for the organiser' },
  owed:      { bg: '#FFF4D6', color: '#5C3A00', label: 'Waiting for your work' },
};

const stepLook: React.CSSProperties = { textDecoration: 'none', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' };

/** Skilled gigs finish with work handed in. This is the next thing to do about it, before or after the gig's date. */
const WorkStep: React.FC<{ gig: any }> = ({ gig }) => {
  if (!(gig.remote || gig.type === 'skilled') || gig.certCode) return null;
  const to = `/dashboard/volunteer/gigs/${gig.app_id}/submit`;
  if (!gig.submission) return <Link to={to} className="gig-action" style={{ ...stepLook, background: 'var(--purple-600)', color: 'white', border: 'none' }}><UploadCloud size={16} /> Submit work</Link>;
  if (gig.submission.status === 'rejected') return <Link to={to} className="gig-action" style={{ ...stepLook, background: '#F8D7DA', color: '#721C24', border: '1.5px solid #F5C6CB' }}><AlertCircle size={16} /> Make changes and send again</Link>;
  const approved = gig.submission.status === 'approved';
  return <span className="gig-action" style={{ ...stepLook, background: approved ? '#D2F9E4' : '#F3FBF7', color: approved ? '#06502F' : '#5B6485', border: '1.5px solid #D6E8DF', cursor: 'default' }}><Clock size={16} /> {approved ? 'Work approved, certificate on its way' : 'Work sent, waiting for a review'}</span>;
};

const MyGigs: React.FC = () => {
  const [activeTab, setActiveTab] = useState<Tab>('upcoming');
  const [upcomingGigs, setUpcomingGigs] = useState<any[]>([]);
  const [completedGigs, setCompletedGigs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const { user } = useAuth();
  const [reviewingGig, setReviewingGig] = useState<any | null>(null);

  useEffect(() => {
    const fetchGigs = async () => {
      if (!user) return;
      let { data, error } = await supabase
        .from('applications')
        .select(`
          *,
          gigs (
            id,
            title,
            description,
            location,
            date_start,
            date_end,
            type,
            image_url,
            organizations (
              name,
              user_id,
              logo_url
            )
          ),
          attendance(
            certificates(id, verification_code)
          ),
          submissions(id, status, feedback)
        `)
        .eq('volunteer_id', user.id);

      if (error) {
        console.warn("Error fetching with submissions (did you run the SQL migration?):", error);
        
        // Fallback query without submissions
        const fallback = await supabase
          .from('applications')
          .select(`
            *,
            gigs (
              id,
              title,
              description,
              location,
              date_start,
              date_end,
              type,
              image_url,
              organizations (
                name,
                user_id,
                logo_url
              )
            ),
            attendance(
              certificates(id, verification_code)
            )
          `)
          .eq('volunteer_id', user.id);
          
        if (fallback.error) {
          setErrorMsg(fallback.error.message || JSON.stringify(fallback.error));
        }
        data = fallback.data as any;
      }

      if (data) {
        const upcoming: any[] = [];
        const completed: any[] = [];

        data.forEach((app: any) => {
          if (!app.gigs) return;
          
          // Check if there is a certificate via attendance
          let hasCert = false;
          let certId = null;
          let certCode = null;
          if (app.attendance && app.attendance.length > 0) {
            const att = app.attendance[0];
            if (att.certificates && att.certificates.length > 0) {
              hasCert = true;
              certId = att.certificates[0].id;
              certCode = att.certificates[0].verification_code;
            }
          }
          const isPast = isOver(app.gigs);

          let currentStatus = 'confirmed';
          if (hasCert) {
            currentStatus = 'completed';
          } else if (app.status === 'accepted') {
            currentStatus = isPast ? 'past' : app.checked_in_at ? 'here' : !isRemoteGig(app.gigs) && checkInState(app.gigs) === 'open' ? 'open' : 'confirmed';
          } else if (app.status === 'completed') {
            currentStatus = 'completed';
          }

          const sentWork = Array.isArray(app.submissions) ? app.submissions[0] : app.submissions;
          const owesWork = currentStatus === 'past' && app.gigs.type === 'skilled' && (!sentWork || sentWork.status === 'rejected');

          const mappedGig = {
            id: app.gigs.id,
            app_id: app.id,
            title: app.gigs.title,
            org: app.gigs.organizations?.name || 'Organisation',
            org_id: app.gigs.organizations?.user_id,
            location: app.gigs.location,
            date: gigDate(app.gigs.date_start),
            time: gigClock(app.gigs.date_start),
            status: owesWork ? 'owed' : currentStatus,
            coverImg: coverFor(app.gigs.image_url, app.gigs.id),
            orgImg: app.gigs.organizations?.logo_url || letterMark(app.gigs.organizations?.name),
            remote: isRemoteGig(app.gigs),
            description: app.gigs.description,
            type: app.gigs.type,
            submission: sentWork ?? null,
            certId: certId,
            certCode: certCode
          };

          if (hasCert || app.status === 'completed' || currentStatus === 'past') {
            completed.push(mappedGig);
          } else {
            // ONLY show accepted in My Gigs (pending goes to My Applications)
            if (app.status === 'accepted') {
               upcoming.push(mappedGig);
            }
          }
        });
        
        setUpcomingGigs(upcoming);
        setCompletedGigs(completed);
      }
      setLoading(false);
    };

    fetchGigs();
  }, [user]);

  if (loading) {
    return <LoadingScreen message="Loading your gigs..." fullScreen={false} />;
  }

  if (errorMsg) {
    return <div style={{ padding: '48px', textAlign: 'center', color: 'red' }}>Error loading gigs: {errorMsg}. Please ensure you have run the latest SQL migrations.</div>;
  }

  return (
    <>
      <aside className="context-col after-main">
        <div className="dash-card">
          <div className="dash-card-padding">
            <h2 className="dash-card-title" style={{ fontSize: '16px', marginBottom: '14px' }}>Show</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {([
                ['upcoming', 'Coming up', upcomingGigs.length],
                ['completed', 'Finished', completedGigs.length],
              ] as [Tab, string, number][]).map(([tab, label, count]) => (
                <label key={tab} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '14px', cursor: 'pointer', padding: '8px 0' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <input type="radio" name="show" checked={activeTab === tab} onChange={() => setActiveTab(tab)} style={{ width: '16px', height: '16px', accentColor: 'var(--purple-600)' }} />
                    {label}
                  </span>
                  <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--muted)', backgroundColor: 'var(--paper)', padding: '2px 8px', borderRadius: '99px' }}>{count}</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className="dash-card">
          <div className="dash-card-padding">
            <h2 className="dash-card-title" style={{ fontSize: '16px', marginBottom: '16px' }}>Quick Actions</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <Link to="/dashboard/volunteer/gigs" style={{ display: 'block', textAlign: 'center', width: '100%', padding: '10px 16px', backgroundColor: 'var(--purple-600)', border: 'none', borderRadius: '8px', color: 'var(--white)', fontWeight: 600, fontSize: '14px', textDecoration: 'none' }}>
                Find a gig
              </Link>
              <Link to="/dashboard/volunteer/check-in" style={{ display: 'block', textAlign: 'center', width: '100%', padding: '10px 16px', backgroundColor: 'var(--white)', border: '1.5px solid #D6E8DF', borderRadius: '8px', color: 'var(--ink)', fontWeight: 600, fontSize: '14px', textDecoration: 'none' }}>
                Check in
              </Link>
            </div>
          </div>
        </div>

        <div className="dash-card">
          <div className="dash-card-padding" style={{ textAlign: 'center' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '8px' }}>
              <div style={{ padding: '16px 8px', backgroundColor: 'var(--paper)', borderRadius: '12px' }}>
                <div style={{ fontSize: '24px', fontWeight: 700, color: 'var(--ink)', fontFamily: 'var(--display)' }}>{upcomingGigs.length + completedGigs.length}</div>
                <div style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 500 }}>Total</div>
              </div>
              <div style={{ padding: '16px 8px', backgroundColor: 'var(--paper)', borderRadius: '12px' }}>
                <div style={{ fontSize: '24px', fontWeight: 700, color: 'var(--teal-600)', fontFamily: 'var(--display)' }}>{completedGigs.length}</div>
                <div style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 500 }}>Completed</div>
              </div>
            </div>
          </div>
        </div>
      </aside>

      <div className="main-content">
        <div className="dash-card">
          <div className="dash-card-header" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '0', padding: '0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '20px 24px 0', width: '100%' }}>
              <h2 className="dash-card-title">My Gigs</h2>
              <Link to="/dashboard/volunteer/gigs" className="gig-action" style={{ textDecoration: 'none', fontSize: '13px', padding: '8px 16px' }}>
                Find a gig
              </Link>
            </div>
            <div style={{ display: 'flex', gap: '0', borderBottom: '1px solid #D6E8DF', padding: '0 24px', width: '100%', marginTop: '16px', overflowX: 'auto', whiteSpace: 'nowrap' }}>
              {(['upcoming', 'completed'] as Tab[]).map(tab => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  style={{
                    background: 'none', border: 'none', padding: '10px 20px 12px', fontSize: '14px', fontWeight: 600, cursor: 'pointer',
                    color: activeTab === tab ? 'var(--purple-600)' : 'var(--muted)',
                    borderBottom: `2px solid ${activeTab === tab ? 'var(--purple-600)' : 'transparent'}`,
                    marginBottom: '-1px', transition: 'all 0.15s ease',
                  }}
                >
                  {tab === 'upcoming' ? `Coming up (${upcomingGigs.length})` : `Finished (${completedGigs.length})`}
                </button>
              ))}
            </div>
          </div>

          {activeTab === 'upcoming' ? (
            upcomingGigs.length > 0 ? (
              upcomingGigs.map(gig => (
                <div key={gig.id} className="gig-media-card">
                  <div className="gig-media-cover" style={{ backgroundImage: `url(${gig.coverImg})` }} />
                  <div className="gig-media-body">
                    <div className="gig-media-header">
                      <div>
                        <h3 className="gig-media-title">{gig.title}</h3>
                        <Link to={`/organization/${gig.org_id}`} className="gig-media-org" style={{ textDecoration: 'none' }}>
                          <img src={gig.orgImg} alt={gig.org} />
                          <strong>{gig.org}</strong>
                          <span style={{ color: '#B4D2C5', margin: '0 4px' }}>•</span>
                          <span style={{ color: 'var(--body)' }}>{gig.location}</span>
                        </Link>
                      </div>
                      <div style={{ textAlign: 'right', flexShrink: 0 }}>
                        <span className="tag status" style={{ backgroundColor: statusStyles[gig.status]?.bg || '#D6E8DF', color: statusStyles[gig.status]?.color || '#0B1238' }}>
                          {statusStyles[gig.status]?.label || gig.status}
                        </span>
                        <div style={{ fontSize: '12px', color: 'var(--body)', marginTop: '6px' }}>{gig.date} • {gig.time}</div>
                      </div>
                    </div>
                    <p style={{ color: 'var(--body)', fontSize: '14px', margin: '0 0 16px 0', lineHeight: 1.6, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'pre-wrap' }}>{gig.description}</p>
                    <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                      {!gig.remote && gig.status === 'open' && (
                        <Link to={`/dashboard/volunteer/check-in/${gig.app_id}`} className="gig-action" style={{ background: 'var(--purple-600)', color: 'white', border: 'none', boxShadow: '0 4px 12px rgba(11, 18, 56, 0.25)', textDecoration: 'none', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <MapPin size={16} /> Check in
                        </Link>
                      )}
                      <WorkStep gig={gig} />
                      <Link to={`/dashboard/volunteer/gigs/${gig.id}`} className="gig-action" style={{ background: 'none', border: '1.5px solid #D6E8DF', color: 'var(--purple-600)', textDecoration: 'none', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>View Details</Link>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div style={{ padding: '60px 24px', textAlign: 'center', backgroundColor: 'var(--white)', borderRadius: '16px', border: '1px solid #D6E8DF', margin: '24px 0' }}>
                <div style={{ width: '64px', height: '64px', borderRadius: '50%', backgroundColor: 'var(--purple-50)', color: 'var(--purple-600)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 24px' }}>
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
                </div>
                <h3 style={{ fontSize: '24px', color: 'var(--ink)', fontFamily: 'var(--display)', marginBottom: '12px', fontWeight: 800 }}>No gigs yet</h3>
                <p style={{ color: 'var(--body)', fontSize: '16px', maxWidth: '480px', margin: '0 auto 40px', lineHeight: 1.6 }}>This is how it works:</p>
                
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '24px', textAlign: 'left', maxWidth: '800px', margin: '0 auto 48px' }}>
                  <div style={{ padding: '24px', backgroundColor: '#F3FBF7', borderRadius: '12px', border: '1px solid #D6E8DF' }}>
                    <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--purple-600)', marginBottom: '8px' }}>Step 1</div>
                    <div style={{ fontSize: '16px', fontWeight: 700, color: 'var(--ink)', marginBottom: '8px' }}>Apply</div>
                    <div style={{ fontSize: '14px', color: 'var(--body)', lineHeight: 1.5 }}>Pick a gig and tell them why you’d like to help.</div>
                  </div>
                  <div style={{ padding: '24px', backgroundColor: '#F3FBF7', borderRadius: '12px', border: '1px solid #D6E8DF' }}>
                    <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--teal-600)', marginBottom: '8px' }}>Step 2</div>
                    <div style={{ fontSize: '16px', fontWeight: 700, color: 'var(--ink)', marginBottom: '8px' }}>Hear back</div>
                    <div style={{ fontSize: '14px', color: 'var(--body)', lineHeight: 1.5 }}>The organisation reads your application and answers.</div>
                  </div>
                  <div style={{ padding: '24px', backgroundColor: '#F3FBF7', borderRadius: '12px', border: '1px solid #D6E8DF' }}>
                    <div style={{ fontSize: '14px', fontWeight: 700, color: '#EA580C', marginBottom: '8px' }}>Step 3</div>
                    <div style={{ fontSize: '16px', fontWeight: 700, color: 'var(--ink)', marginBottom: '8px' }}>Do the work</div>
                    <div style={{ fontSize: '14px', color: 'var(--body)', lineHeight: 1.5 }}>Check in when you get there, or send your work if the gig is remote.</div>
                  </div>
                  <div style={{ padding: '24px', backgroundColor: '#F3FBF7', borderRadius: '12px', border: '1px solid #D6E8DF' }}>
                    <div style={{ fontSize: '14px', fontWeight: 700, color: '#F59E0B', marginBottom: '8px' }}>Step 4</div>
                    <div style={{ fontSize: '16px', fontWeight: 700, color: 'var(--ink)', marginBottom: '8px' }}>Get your certificate</div>
                    <div style={{ fontSize: '14px', color: 'var(--body)', lineHeight: 1.5 }}>They confirm you came, and you get a certificate anyone can check.</div>
                  </div>
                </div>

                <Link to="/dashboard/volunteer/gigs" className="btn-primary" style={{ display: 'inline-flex', padding: '12px 32px', fontSize: '16px' }}>
                  Find a gig
                </Link>
              </div>
            )
          ) : (
            completedGigs.length > 0 ? (
              completedGigs.map(gig => (
                <div key={gig.id} className="gig-media-card">
                  <div className="gig-media-cover" style={{ backgroundImage: `url(${gig.coverImg})` }} />
                  <div className="gig-media-body">
                    <div className="gig-media-header">
                      <div>
                        <h3 className="gig-media-title">{gig.title}</h3>
                        <Link to={`/organization/${gig.org_id}`} className="gig-media-org" style={{ textDecoration: 'none' }}>
                          <img src={gig.orgImg} alt={gig.org} />
                          <strong>{gig.org}</strong>
                        </Link>
                      </div>
                      <div style={{ textAlign: 'right', flexShrink: 0 }}>
                        <span className="tag status" style={{ backgroundColor: statusStyles[gig.status]?.bg, color: statusStyles[gig.status]?.color }}>{statusStyles[gig.status]?.label}</span>
                        <div style={{ fontSize: '12px', color: 'var(--body)', marginTop: '6px' }}>{gig.date}</div>
                      </div>
                    </div>
                    <p style={{ color: 'var(--body)', fontSize: '14px', margin: '0 0 16px 0', lineHeight: 1.6, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'pre-wrap' }}>{gig.description}</p>
                    <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                      <WorkStep gig={gig} />
                      {gig.certCode && (
                        <Link to={`/dashboard/volunteer/certificates/${gig.certCode}`} className="gig-action" style={{ background: 'var(--purple-600)', color: 'white', border: 'none', boxShadow: '0 4px 12px rgba(11, 18, 56, 0.25)', textDecoration: 'none', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Award size={16} /> View Certificate
                        </Link>
                      )}
                      <button onClick={() => setReviewingGig(gig)} className="gig-action" style={{ background: '#FFFBEB', color: '#B45309', border: '1.5px solid #FDE68A', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                        <Star size={16} fill="currentColor" /> Rate Org
                      </button>
                      <Link to={`/dashboard/volunteer/gigs/${gig.id}`} className="gig-action" style={{ background: 'none', border: '1.5px solid #D6E8DF', color: 'var(--purple-600)', textDecoration: 'none', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>View Details</Link>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <EmptyState 
                icon={<Award size={48} color="var(--purple-500)" />}
                title="Nothing finished yet"
                description="When you finish a gig, it shows up here with your certificate."
                actionButton={<Link to="/dashboard/volunteer/gigs" style={{ display: 'inline-block', padding: '12px 24px', backgroundColor: 'var(--purple-600)', color: 'white', textDecoration: 'none', borderRadius: '10px', fontWeight: 700, boxShadow: '0 4px 12px rgba(11, 18, 56, 0.3)' }}>Explore Gigs</Link>}
              />
            )
          )}
        </div>
      </div>
      
      {reviewingGig && user && (
        <ReviewModal
          isOpen={!!reviewingGig}
          onClose={() => setReviewingGig(null)}
          gigId={reviewingGig.id}
          reviewerId={user.id}
          revieweeId={reviewingGig.org_id || reviewingGig.app_id}
          orgName={reviewingGig.org}
          onSuccess={() => setReviewingGig(null)}
        />
      )}
    </>
  );
};

export default MyGigs;
