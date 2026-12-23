import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { gigDay, gigTime, hasEnded, isRemote } from '../../lib/publicGigs';
import { useAuth } from '../../contexts/AuthContext';
import LoadingScreen from '../../components/LoadingScreen';
import { GigTile } from '../../redesign/GigTile';
import { img } from '../../redesign/helpers';

const DONE = ['completed', 'certified'];
const GOALS = [
  { title: 'First five gigs', target: 5 },
  { title: 'Community champion', target: 10 },
  { title: 'Local hero', target: 25 },
];

/** Why this gig was picked, in a few words. */
const reason = (gig: any) =>
  gig.matchedSkills?.length ? `Uses your ${gig.matchedSkills[0].toLowerCase()}` : gig.locationFit ? (isRemote(gig) ? 'Do it from home' : 'Near you') : gig.openToAllSkills ? 'Open to everyone' : 'See the gig';

/** What volunteers still have to add before their profile is complete. */
const missing = (profile: any) =>
  [!profile?.avatar_url && 'a photo', !profile?.bio && 'a few words about you', !profile?.skills?.length && 'your skills'].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' and $1');

const VolunteerDashboard: React.FC = () => {
  const { user } = useAuth();
  const [profile, setProfile] = useState<any>(null);
  const [applications, setApplications] = useState<any[]>([]);
  const [certificates, setCertificates] = useState(0);
  const [recommended, setRecommended] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchDashboardData = async () => {
      if (!user) return;
      try {
        const [{ data: profileData }, { data: applied }, { count }, { data: gigsData }] = await Promise.all([
          supabase.from('volunteer_profiles').select('*').eq('user_id', user.id).single(),
          supabase.from('applications').select('id, status, gigs(id, title, location, date_start, date_end, hours_required, organizations(name))').eq('volunteer_id', user.id),
          supabase.from('certificates').select('*', { count: 'exact', head: true }).eq('volunteer_id', user.id),
          supabase.from('gigs').select('*, organizations(name)').eq('status', 'published').order('created_at', { ascending: false }).limit(40),
        ]);

        setProfile(profileData);
        setApplications(applied ?? []);
        setCertificates(count ?? 0);

        const already = new Set((applied ?? []).map((a: any) => a.gigs?.id));
        const picked = (gigsData ?? [])
          .filter((g: any) => g.title?.length >= 5 && g.description?.length >= 20 && !hasEnded(g) && !already.has(g.id))
          .map((g: any) => {
            let score = 0;
            let matchedSkills: string[] = [];
            // Skill match (70%)
            const rawGigSkills = Array.isArray(g.skills_required) ? g.skills_required : [];
            const gigSkills = rawGigSkills.filter((s: string) => s && s.trim().length > 0);
            
            let rawVolSkills: string[] = [];
            if (typeof profileData?.skills === 'string') {
              rawVolSkills = profileData.skills.split(',');
            } else if (Array.isArray(profileData?.skills)) {
              rawVolSkills = profileData.skills;
            }
            const volSkills = rawVolSkills.map((s: string) => s.trim()).filter(s => s.length > 0);
              
            let openToAllSkills = false;

            if (gigSkills.length > 0) {
              if (volSkills.length > 0) {
                matchedSkills = gigSkills.filter((s: string) => volSkills.includes(s));
                score += (matchedSkills.length / gigSkills.length) * 70;
              } else {
                score += 0;
              }
            } else {
              // No specific skills listed for the gig
              if (g.type === 'skilled') {
                score += 0; // It's a skilled gig, but skills are missing. Cannot assume match.
              } else {
                score += 70; // Physical/event gig with no skills is open to all
                openToAllSkills = true;
              }
            }
            
            // Location match (30%)
            let locationFit = false;
            if (g.location === 'Remote' || g.location?.toLowerCase() === profileData?.state?.toLowerCase()) {
              score += 30;
              locationFit = true;
            }
            
            return {
              ...g,
              matchScore: Math.round(score),
              matchedSkills,
              locationFit,
              openToAllSkills
            };
          })
          .sort((a: any, b: any) => b.matchScore - a.matchScore)
          .slice(0, 4);
        setRecommended(picked);
      } catch (error) {
        console.error('Could not load the home screen', error);
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, [user]);

  if (loading) return <LoadingScreen message="Opening your home" fullScreen />;

  const done = applications.filter((a) => DONE.includes(a.status));
  const hours = done.reduce((sum, a) => sum + (Number(a.gigs?.hours_required) || 0), 0);
  const waiting = applications.filter((a) => a.status === 'pending').length;
  const next = applications
    .filter((a) => a.status === 'accepted' && a.gigs && !hasEnded(a.gigs))
    .map((a) => a.gigs)
    .sort((a, b) => (a.date_start ?? '9').localeCompare(b.date_start ?? '9'))[0];

  const goal = GOALS.find(({ target }) => done.length < target);
  const progress = goal ? done.length / goal.target : 1;
  const firstName = (profile?.full_name || user?.user_metadata?.full_name || '').trim().split(' ')[0];
  const todo = missing(profile);

  return (
    <div className="a-home">
      <section className="a-hello">
        <div className="a-say">
          <h1>Hi{firstName && ` ${firstName}`}.</h1>
          {next ? (
            <div className="a-next">
              <p>Next up</p>
              <b>{next.title}</b>
              <p>
                {gigDay(next)}. {gigTime(next)}
                {gigTime(next) && '. '}
                {isRemote(next) ? 'Remote' : next.location?.trim()}
              </p>
              <div className="a-acts">
                <Link className="a-btn" to={`/dashboard/volunteer/gigs/${next.id}`}>
                  See the details
                </Link>
                <Link className="a-btn a-soft" to="/dashboard/volunteer/my-gigs">
                  My gigs
                </Link>
              </div>
            </div>
          ) : (
            <div className="a-next">
              <b>
                {waiting > 0
                  ? `${waiting} ${waiting === 1 ? 'application is' : 'applications are'} waiting for an answer.`
                  : done.length
                    ? 'Ready for another one?'
                    : 'Your first gig is behind this door.'}
              </b>
              <div className="a-acts">
                <Link className="a-btn" to="/dashboard/volunteer/gigs">
                  Find a gig
                </Link>
                {waiting > 0 && (
                  <Link className="a-btn a-soft" to="/dashboard/volunteer/applications">
                    See applications
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>
        <div className="a-door" style={{ '--p': progress } as React.CSSProperties} aria-hidden="true">
          <div className="a-hole">
            <img src={img('pair')} alt="" />
          </div>
          <div className="a-leaf" />
        </div>
      </section>

      <section className="a-stats" aria-label="What you have done">
        <Link className="a-stat" to="/dashboard/volunteer/my-gigs">
          <b>{done.length}</b>
          {done.length === 1 ? 'Gig done' : 'Gigs done'}
        </Link>
        <div className="a-stat">
          <b>{hours}</b>
          {hours === 1 ? 'Hour given' : 'Hours given'}
        </div>
        <Link className="a-stat" to="/dashboard/volunteer/certificates">
          <b>{certificates}</b>
          {certificates === 1 ? 'Certificate' : 'Certificates'}
        </Link>
      </section>

      <section className="a-goal">
        <p>
          <span>{goal ? goal.title : 'You’ve opened every door so far.'}</span>
          <span>{goal ? `${done.length} of ${goal.target} gigs` : `${done.length} gigs`}</span>
        </p>
        <div>
          <i style={{ width: `${progress * 100}%` }} />
        </div>
      </section>

      {todo && (
        <section className="a-card a-nudge">
          <div>
            <h2>Finish your profile</h2>
            <p>Organisations look at it before they choose. Add {todo}.</p>
          </div>
          <Link className="a-btn" to="/dashboard/volunteer/settings">
            Add them
          </Link>
        </section>
      )}

      <div className="a-head">
        <h2>Picked for you</h2>
        <Link to="/dashboard/volunteer/gigs">See all gigs</Link>
      </div>
      {recommended.length > 0 ? (
        <div className="rv a-tiles">
          <div className="r-gg r-all">
            {recommended.map((gig) => (
              <GigTile key={gig.id} gig={gig} to={`/dashboard/volunteer/gigs/${gig.id}`} note={reason(gig)} />
            ))}
          </div>
        </div>
      ) : (
        <div className="a-card a-none">
          <div className="a-shut" aria-hidden="true" />
          <h2>No open gigs right now</h2>
          <p>New ones appear here as soon as an organisation posts them.</p>
        </div>
      )}
    </div>
  );
};

export default VolunteerDashboard;
