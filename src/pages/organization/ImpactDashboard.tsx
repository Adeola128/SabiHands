import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import LoadingScreen from '../../components/LoadingScreen';
import EmptyState from '../../components/EmptyState';

interface Gig {
  id: string;
  hours_required: number | null;
  skills_required: string[] | null;
  date_start: string | null;
  created_at: string;
}

const yearOf = (gig: Gig) => new Date(gig.date_start || gig.created_at).getFullYear();

const ImpactDashboard: React.FC = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [gigs, setGigs] = useState<Gig[]>([]);
  const [finished, setFinished] = useState<{ gig_id: string; volunteer_id: string }[]>([]);
  const [certificates, setCertificates] = useState<{ gig_id: string }[]>([]);
  const [year, setYear] = useState<number | null>(null);

  useEffect(() => {
    const load = async () => {
      if (!user) return;
      try {
        const { data: org, error: orgError } = await supabase.from('organizations').select('id').eq('user_id', user.id).single();
        if (orgError) throw orgError;

        const { data: posted, error: gigError } = await supabase
          .from('gigs')
          .select('id, hours_required, skills_required, date_start, created_at')
          .eq('organization_id', org.id)
          .in('status', ['published', 'active', 'completed']);
        if (gigError) throw gigError;
        setGigs(posted ?? []);

        const ids = (posted ?? []).map((gig) => gig.id);
        if (ids.length === 0) return;
        const [done, certs] = await Promise.all([
          supabase.from('applications').select('gig_id, volunteer_id').in('gig_id', ids).in('status', ['completed', 'certified']),
          supabase.from('certificates').select('gig_id').in('gig_id', ids),
        ]);
        if (done.error) throw done.error;
        if (certs.error) throw certs.error;
        setFinished(done.data ?? []);
        setCertificates(certs.data ?? []);
      } catch (error) {
        console.error('Could not load the impact numbers', error);
        setFailed(true);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [user]);

  const years = useMemo(() => [...new Set(gigs.map(yearOf))].sort((a, b) => b - a), [gigs]);

  const { people, hours, posted, given, skills } = useMemo(() => {
    const shown = new Map(gigs.filter((gig) => year === null || yearOf(gig) === year).map((gig) => [gig.id, gig]));
    const work = finished.filter((item) => shown.has(item.gig_id));
    const counts = new Map<string, number>();
    work.forEach((item) => (shown.get(item.gig_id)?.skills_required ?? []).forEach((skill) => counts.set(skill, (counts.get(skill) ?? 0) + 1)));
    return {
      people: new Set(work.map((item) => item.volunteer_id)).size,
      hours: work.reduce((sum, item) => sum + (shown.get(item.gig_id)?.hours_required || 0), 0),
      posted: shown.size,
      given: certificates.filter((item) => shown.has(item.gig_id)).length,
      skills: [...counts].sort((a, b) => b[1] - a[1]).slice(0, 5),
    };
  }, [gigs, finished, certificates, year]);

  if (loading) return <LoadingScreen message="Adding up your impact" fullScreen />;
  if (failed || gigs.length === 0) {
    return (
      <div className="a-home">
        <h1>Impact</h1>
        <EmptyState
          title={failed ? 'We couldn’t load your numbers' : 'Nothing to count yet'}
          description={failed ? 'Check your connection and refresh the page.' : 'Post a gig. When volunteers finish it, their hours show here.'}
          actionButton={
            failed ? undefined : (
              <Link className="a-btn" to="/dashboard/org/gigs/new">
                Post a gig
              </Link>
            )
          }
        />
      </div>
    );
  }

  return (
    <div className="a-home">
      <h1>Impact</h1>
      {years.length > 1 && (
        <div className="a-pills" role="group" aria-label="Year">
          {[null, ...years].map((option) => (
            <button key={option ?? 'all'} type="button" aria-pressed={year === option} onClick={() => setYear(option)}>
              {option ?? 'All time'}
            </button>
          ))}
        </div>
      )}
      <section className="a-impact">
        <b>{hours.toLocaleString('en-NG')}</b>
        <p>{hours === 1 ? 'hour' : 'hours'} given by volunteers who finished your gigs</p>
      </section>
      <section className="a-stats" aria-label="Your numbers">
        <div className="a-stat">
          <b>{people}</b>
          {people === 1 ? 'Volunteer finished' : 'Volunteers finished'}
        </div>
        <div className="a-stat">
          <b>{given}</b>
          {given === 1 ? 'Certificate given' : 'Certificates given'}
        </div>
        <div className="a-stat">
          <b>{posted}</b>
          {posted === 1 ? 'Gig posted' : 'Gigs posted'}
        </div>
      </section>
      {skills.length > 0 && (
        <section className="a-card">
          <h2>Skills people used</h2>
          <ul className="a-rows">
            {skills.map(([skill, count]) => (
              <li key={skill}>
                <span>
                  <b>{skill}</b>
                  {count === 1 ? 'Used once' : `Used ${count} times`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};

export default ImpactDashboard;
