import { Link } from 'react-router-dom';
import '../../components/NextStep.css';
import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import LoadingScreen from '../../components/LoadingScreen';

const ImpactDashboard: React.FC = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    totalGigs: 0,
    volunteersReached: 0,
    hoursContributed: 0,
    certificatesIssued: 0,
  });
  const [topSkills, setTopSkills] = useState<{skill: string, pct: number}[]>([]);

  useEffect(() => {
    const fetchImpactData = async () => {
      if (!user) return;

      try {
        // 1. Get organization ID
        const { data: orgData } = await supabase
          .from('organizations')
          .select('id')
          .eq('user_id', user.id)
          .single();

        if (!orgData) {
          setLoading(false);
          return;
        }

        // 2. Fetch Gigs (only published or completed)
        const { data: gigs } = await supabase
          .from('gigs')
          .select('*')
          .eq('organization_id', orgData.id)
          .in('status', ['published', 'completed', 'closed']);

        const gigIds = gigs?.map((g: any) => g.id) || [];
        const totalGigs = gigs?.length || 0;

        const [attended, certificates] = gigIds.length
          ? await Promise.all([
              supabase
                .from('applications')
                .select('gig_id, volunteer_id, attendance!inner(attended, hours)')
                .in('gig_id', gigIds)
                .eq('attendance.attended', true),
              supabase.from('certificates').select('id', { count: 'exact', head: true }).in('gig_id', gigIds),
            ])
          : [{ data: [] }, { count: 0 }];

        // Only people the organisation confirmed, never people who only applied
        const came = (attended.data ?? []) as any[];
        const skillCounts: Record<string, number> = {};
        let hoursContributed = 0;
        for (const one of came) {
          const records = Array.isArray(one.attendance) ? one.attendance : [one.attendance];
          hoursContributed += records.reduce((sum: number, record: any) => sum + (record?.hours || 0), 0);
          const skills = gigs?.find((gig: any) => gig.id === one.gig_id)?.skills_required;
          for (const skill of Array.isArray(skills) ? skills : []) skillCounts[skill] = (skillCounts[skill] || 0) + 1;
        }
        const allSkills = Object.values(skillCounts).reduce((sum, count) => sum + count, 0);
        const skillsArray = Object.entries(skillCounts)
          .map(([skill, count]) => ({ skill, pct: Math.round((count / allSkills) * 100) }))
          .sort((a, b) => b.pct - a.pct)
          .slice(0, 4);

        setStats({
          totalGigs,
          volunteersReached: new Set(came.map((one) => one.volunteer_id)).size,
          hoursContributed,
          certificatesIssued: certificates.count || 0,
        });
        setTopSkills(skillsArray);
      } catch (err) {
        console.error("Error calculating impact data:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchImpactData();
  }, [user]);

  if (loading) return <LoadingScreen message="Calculating your impact..." />;

  return (
    <>
      {/* ── SIDEBAR ── */}
      <aside className="context-col">
        <div className="dash-card">
          <div className="dash-card-padding">
            <h2 className="dash-card-title" style={{ fontSize: '15px', marginBottom: '16px' }}>Skills people used</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {topSkills.map(s => (
                <div key={s.skill}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '6px' }}>
                    <span style={{ fontWeight: 600, color: 'var(--ink)' }}>{s.skill}</span>
                    <span style={{ color: 'var(--muted)' }}>{s.pct}%</span>
                  </div>
                  <div style={{ height: '6px', backgroundColor: 'var(--paper)', borderRadius: '99px', overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${s.pct}%`, backgroundColor: 'var(--teal-600)', borderRadius: '99px', transition: 'width 1s ease-out' }} />
                  </div>
                </div>
              ))}
            </div>
            {topSkills.length === 0 && (
              <p style={{ fontSize: '14px', color: 'var(--body)', margin: 0, lineHeight: 1.5 }}>This fills up after you mark who came to a gig. <Link to="/dashboard/org/gigs" style={{ color: 'var(--ink)', fontWeight: 700, textDecoration: 'underline' }}>See your gigs</Link></p>
            )}
          </div>
        </div>
      </aside>

      {/* ── MAIN CONTENT ── */}
      <div className="main-content first">
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px', marginBottom: '24px' }}>
          
          <div className="dash-card">
            <div className="dash-card-padding" style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
              <div style={{ width: '56px', height: '56px', borderRadius: '12px', backgroundColor: 'var(--purple-50)', color: 'var(--purple-600)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>
              </div>
              <div>
                <div style={{ fontSize: '32px', fontWeight: 700, color: 'var(--ink)', fontFamily: 'var(--display)', lineHeight: 1 }}>{stats.totalGigs}</div>
                <div style={{ fontSize: '14px', color: 'var(--body)', fontWeight: 500, marginTop: '4px' }}>Gigs posted</div>
              </div>
            </div>
          </div>

          <div className="dash-card">
            <div className="dash-card-padding" style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
              <div style={{ width: '56px', height: '56px', borderRadius: '12px', backgroundColor: 'var(--teal-50)', color: 'var(--teal-600)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
              </div>
              <div>
                <div style={{ fontSize: '32px', fontWeight: 700, color: 'var(--ink)', fontFamily: 'var(--display)', lineHeight: 1 }}>{stats.volunteersReached}</div>
                <div style={{ fontSize: '14px', color: 'var(--body)', fontWeight: 500, marginTop: '4px' }}>People who came</div>
              </div>
            </div>
          </div>

          <div className="dash-card">
            <div className="dash-card-padding" style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
              <div style={{ width: '56px', height: '56px', borderRadius: '12px', backgroundColor: 'var(--teal-50)', color: 'var(--teal-600)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
              </div>
              <div>
                <div style={{ fontSize: '32px', fontWeight: 700, color: 'var(--ink)', fontFamily: 'var(--display)', lineHeight: 1 }}>{stats.hoursContributed}</div>
                <div style={{ fontSize: '14px', color: 'var(--body)', fontWeight: 500, marginTop: '4px' }}>Hours they gave</div>
              </div>
            </div>
          </div>

          <div className="dash-card">
            <div className="dash-card-padding" style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
              <div style={{ width: '56px', height: '56px', borderRadius: '12px', backgroundColor: 'var(--purple-50)', color: 'var(--purple-600)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89L17 22l-5-3-5 3 1.523-9.11"/></svg>
              </div>
              <div>
                <div style={{ fontSize: '32px', fontWeight: 700, color: 'var(--ink)', fontFamily: 'var(--display)', lineHeight: 1 }}>{stats.certificatesIssued}</div>
                <div style={{ fontSize: '14px', color: 'var(--body)', fontWeight: 500, marginTop: '4px' }}>Certificates given</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default ImpactDashboard;
