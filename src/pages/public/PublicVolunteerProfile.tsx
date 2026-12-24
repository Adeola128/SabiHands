import React, { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import Face from '../../components/Face';
import InviteToGigModal from '../../components/InviteToGigModal';
import LoadingScreen from '../../components/LoadingScreen';
import { count, firstName, freeLines, getProfile, hoursOf, inState, list, monthOf, profileTitle, profileUrl, shareLink } from '../../lib/people';
import type { PublicProfile } from '../../lib/people';
import { saveNext } from '../../lib/returnTo';
import { Crumbs } from '../../redesign/PageParts';
import '../../redesign/base.css';
import '../../redesign/landing.css';
import '../../redesign/pages.css';
import '../../redesign/people.css';

/** One short summary: the same words for Google and for a chat preview */
const summary = (one: PublicProfile) => {
  const work = one.work ?? [];
  const orgs = [...new Set(work.map((job) => job.org))].slice(0, 3);
  return [one.headline && `${one.headline.replace(/[.\s]+$/, '')}.`, work.length ? `${count(work.length, 'volunteer gig')} confirmed by ${list(orgs)}.` : `${firstName(one.name)} is ready for a first volunteer gig${one.state ? ` in ${inState(one.state)}` : ''}.`, one.skills?.length && `Good at ${list(one.skills.slice(0, 3))}.`].filter(Boolean).join(' ').slice(0, 300);
};

const Closed: React.FC = () => (
  <div className="rv r-pg">
    <Helmet><title>This page isn’t open | Ralvo</title><meta name="robots" content="noindex" /></Helmet>
    <section className="r-lost">
      <div className="r-in">
        <div className="r-shut" aria-hidden="true"><i /></div>
        <div>
          <h1>This page isn’t open.</h1>
          <p className="r-lead">The link may be wrong, or the person keeps their page private.</p>
          <div className="r-cta">
            <Link className="r-bt r-nv" to="/people">Find people</Link>
            <Link className="r-bt r-ln" to="/">Go to Ralvo</Link>
          </div>
        </div>
      </div>
    </section>
  </div>
);

const PublicVolunteerProfile: React.FC = () => {
  const { slug = '' } = useParams();
  const { user, role, loading } = useAuth();
  const navigate = useNavigate();
  const [one, setOne] = useState<PublicProfile | null | undefined>(undefined);
  const [inviting, setInviting] = useState(false);

  useEffect(() => {
    if (loading) return;
    let old = false;
    setOne(undefined);
    // If it can't load, the page says so by itself. Only a real "no" means the page is closed.
    getProfile(slug, !!user).then((data) => { if (!old) setOne(data); }, () => {});
    return () => { old = true; };
  }, [slug, user?.id, loading]); // eslint-disable-line react-hooks/exhaustive-deps

  if (one === undefined) return <LoadingScreen message="Opening the page" fullScreen />;
  if (one === null) return <Closed />;
  if (one.slug && one.slug !== slug) return <Navigate to={`/volunteer/${one.slug}`} replace />;

  const first = firstName(one.name);
  const work = one.work ?? [];
  const hours = hoursOf(work);
  const free = freeLines(one);
  const isOrg = role === 'organization';
  const invite = () => {
    if (one.id) return setInviting(true);
    if (isOrg) return navigate('/dashboard/org');
    saveNext(`/volunteer/${one.slug}`);
    navigate('/signup?role=org');
  };
  const place = [inState(one.state), one.joined && `On Ralvo since ${monthOf(one.joined)}`].filter(Boolean).join('. ');

  return (
    <div className="rv r-pro">
      <Helmet>
        <title>{profileTitle(one)}</title>
        <meta name="description" content={summary(one)} />
        <link rel="canonical" href={profileUrl(one.slug)} />
        {!one.listed && <meta name="robots" content="noindex" />}
      </Helmet>
      {one.id && <InviteToGigModal isOpen={inviting} onClose={() => setInviting(false)} volunteerId={one.id} volunteerName={one.name} />}
      <div className="r-person">
        <Crumbs trail={[['People', '/people'], ...(one.state ? [[one.state, `/people?in=${encodeURIComponent(one.state)}`] as [string, string]] : [])]} here={one.name} />
        {one.mine && (
          <div className="r-note" role="status">
            <span>{one.open ? 'This is what strangers see.' : 'Only you can see this. Your page is private.'}</span>
            <Link to="/dashboard/volunteer/visibility">{one.open ? 'Change what shows' : 'Let people find me'}</Link>
          </div>
        )}
        <div className="r-cols">
          <div className="r-stack">
            <section className="r-card r-who">
              <div className="r-cover"><img src={one.cover || '/images/redesign/cover.svg'} alt="" /></div>
              <div className="r-id">
                <Face name={one.name} photo={one.photo} alt={one.name} />
                <h1>{one.name}</h1>
                {one.headline && <p className="r-does">{one.headline}</p>}
                {place && <p className="r-quiet" style={{ marginTop: 6 }}>{place}.</p>}
                <div className="r-acts">
                  {one.mine ? <Link className="r-bt r-nv" to="/dashboard/volunteer/settings">Edit my profile</Link> : user && !isOrg ? null : <button type="button" className="r-bt r-nv" onClick={invite}>Invite {first} to a gig</button>}
                  {one.open && <button type="button" className="r-bt r-ln" onClick={() => void shareLink(profileUrl(one.slug), `${one.name} on Ralvo`)}>Share</button>}
                </div>
              </div>
            </section>

            {work.length > 0 ? (
              <section className="r-card">
                <div className="r-headrow"><h2>Confirmed work</h2><span className="r-quiet">{count(work.length, 'gig')}{hours > 0 && `, ${count(hours, 'hour')}`}</span></div>
                {work.map((job, i) => (
                  <article className="r-job" key={job.code ?? i}>
                    <i aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0B1238" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.8 4.8L19 7.5" /></svg></i>
                    <div>
                      <h3>{job.gig}</h3>
                      <p className="r-quiet">{[monthOf(job.on), job.hours ? count(job.hours, 'hour') : ''].filter(Boolean).join(', ')}</p>
                      <p className="r-quiet">Confirmed by <b>{job.org_slug ? <Link to={`/organization/${job.org_slug}`}>{job.org}</Link> : job.org}</b></p>
                      {job.code && <Link className="r-lk2" to={`/verify/${job.code}`}>See the certificate</Link>}
                    </div>
                  </article>
                ))}
              </section>
            ) : one.work && (
              <section className="r-card r-mint">
                <h2>Ready for a first gig</h2>
                <p style={{ marginTop: 8 }}>{free.length ? `${free.join('. ')}.` : `${first} has joined Ralvo and is waiting for the right one.`}</p>
              </section>
            )}

            {one.comments?.slice(0, 3).map((said, i) => (
              <section className="r-card r-navy" key={i}>
                <p style={{ fontSize: 'clamp(20px, 2.6cqw, 25px)', lineHeight: 1.32, fontWeight: 700 }}>“{said.text}”</p>
                <p style={{ marginTop: 14, color: '#C9D3F2', fontSize: 16 }}>{said.org}, about {said.gig}</p>
              </section>
            ))}

            {(one.about || one.why) && (
              <section className="r-card">
                <h2>About {first}</h2>
                {one.about && <p className="r-prosey">{one.about}</p>}
                {one.why && <><h2 style={{ marginTop: 28 }}>Why I volunteer</h2><p className="r-prosey">{one.why}</p></>}
              </section>
            )}

            {(!!one.skills?.length || !!one.causes?.length) && (
              <section className="r-card">
                {!!one.skills?.length && <><h2>Good at</h2><div className="r-chips">{one.skills.map((skill) => <Link key={skill} to={`/people?skill=${encodeURIComponent(skill)}`}>{skill}</Link>)}</div></>}
                {!!one.causes?.length && <><h2 style={{ marginTop: one.skills?.length ? 28 : 0 }}>Cares about</h2><p style={{ marginTop: 10 }}>{one.causes.join(', ')}</p></>}
              </section>
            )}

            {one.education && <section className="r-card"><h2>Education</h2><p className="r-prosey">{one.education}</p></section>}
          </div>

          <aside className="r-stack">
            {work.length > 0 && free.length > 0 && <section className="r-card"><h2>Free to help</h2><div className="r-rows">{free.map((line) => <p key={line}>{line}</p>)}</div></section>}
            <section className="r-card r-mint">
              <h2>How we check</h2>
              <p>A gig shows here only after an organisation we checked confirms the work. Volunteers can’t add one themselves.</p>
              <Link className="r-lk2" to="/verify">Check a certificate</Link>
            </section>
            {!user && (
              <section className="r-card">
                <h2>Build one like this</h2>
                <p style={{ marginBottom: 16 }}>Join free, do one gig, and let someone else say you did it well.</p>
                <Link className="r-bt r-nv r-wide" style={{ minHeight: 52, fontSize: 17, borderRadius: 15 }} to="/signup?role=volunteer">Join free</Link>
              </section>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
};

export default PublicVolunteerProfile;
