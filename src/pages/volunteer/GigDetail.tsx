import { coverFor } from '../../redesign/helpers';
import './VolunteerPages.css';
import React, { useEffect, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { toast } from 'react-hot-toast';
import { getPlaces, gigClock, gigDate, isOver, isRemoteGig, placesLeft, postedAgo } from '../../lib/gigs';
import { letterMark } from '../../redesign/helpers';
import LoadingScreen from '../../components/LoadingScreen';
import { MoreDates, WithChildren } from '../../components/gig/MoreDates';
import ShareGigButton from '../../components/ShareGigButton';

const ANSWERS: Record<string, string> = {
  pending: 'You applied. They haven’t answered yet.',
  accepted: 'You’re in! They accepted you.',
  declined: 'They chose other volunteers this time.',
};

const GigDetail: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [gig, setGig] = useState<any>(null);
  const [taken, setTaken] = useState<number | null>(null);
  const [myStatus, setMyStatus] = useState('');
  const [myId, setMyId] = useState('');
  const [loading, setLoading] = useState(true);
  const [isMessaging, setIsMessaging] = useState(false);

  useEffect(() => {
    const fetchGig = async () => {
      if (!id) return;
      
      const { data } = await supabase
        .from('gigs')
        .select(`
          *,
          organizations (
            user_id,
            name,
            slug,
            org_type,
            bio,
            logo_url,
            verification_status,
            checked_as
          )
        `)
        .eq('id', id)
        .single();
        
      if (data) setGig(data);
      setLoading(false);
      if (!data) return;

      const [places, mine] = await Promise.all([
        getPlaces([data.id]),
        user
          ? supabase.from('applications').select('id, status').eq('gig_id', data.id).eq('volunteer_id', user.id).limit(1)
          : Promise.resolve({ data: [] }),
      ]);
      if (places) setTaken(places[data.id] ?? 0);
      setMyStatus(mine.data?.[0]?.status ?? '');
      setMyId(mine.data?.[0]?.id ?? '');
    };

    fetchGig();
  }, [id, user]);

  if (loading) return <LoadingScreen message="Loading gig details..." fullScreen={true} />;
  if (!gig) return <div style={{ padding: '48px', textAlign: 'center' }}>This gig isn’t here any more. <Link to="/dashboard/volunteer/gigs">See open gigs</Link></div>;

  const handleMessageOrganization = async () => {
    if (!user || !gig?.organizations?.user_id) return;
    setIsMessaging(true);
    try {
      const orgUserId = gig.organizations.user_id;
      // Check if conversation already exists. Two people share one chat
      const { data: existing } = await supabase
        .from('conversations')
        .select('id')
        .or(`and(user1_id.eq.${user.id},user2_id.eq.${orgUserId}),and(user1_id.eq.${orgUserId},user2_id.eq.${user.id})`)
        .limit(1);

      if (existing && existing.length > 0) {
        navigate(`/dashboard/messages?chat=${existing[0].id}`);
      } else {
        // Create new conversation
        const { data: chat, error } = await supabase
          .from('conversations')
          .insert({
            user1_id: user.id,
            user2_id: orgUserId,
            gig_id: gig.id
          }).select('id').single();
        
        if (error) throw error;
        navigate(`/dashboard/messages?chat=${chat.id}`);
      }
    } catch (err: any) {
      if (err.message && err.message.includes('Rate limit')) {
        toast.error("You have reached your daily limit for new conversations.");
      } else {
        toast.error("Failed to start conversation.");
      }
    } finally {
      setIsMessaging(false);
    }
  };

  const remote = isRemoteGig(gig);
  const org = gig.organizations;
  const accepted = myStatus === 'accepted';
  const over = !accepted && (isOver(gig) || gig.status !== 'published');
  const places = placesLeft(gig.volunteers_needed, taken);
  const full = places === 'All places taken';
  const applied = !!ANSWERS[myStatus];
  const skills: string[] = Array.isArray(gig.skills_required) ? gig.skills_required : [];

  return (
    <>
      {/* ── SIDEBAR ── */}
      <aside className="context-col after-main">
        {/* Apply */}
        <div className="dash-card">
          <div className="dash-card-padding">
            <h3 style={{ fontSize: '20px', color: 'var(--ink)', fontWeight: 700, margin: '0 0 6px', fontFamily: 'var(--display)' }}>
              {over ? 'This gig is closed' : applied ? ANSWERS[myStatus] : full ? 'All places are taken' : 'Want to go?'}
            </h3>
            <p style={{ fontSize: '14px', color: 'var(--body)', margin: '0 0 18px', lineHeight: 1.5 }}>
              {over
                ? 'It has ended or the organisation closed it.'
                : applied
                  ? accepted ? 'Everything you need for it is on your gig page.' : 'You can follow it from your applications.'
                  : full
                    ? 'You can still message them and ask if a place opens.'
                    : places || 'Tell them who you are and why you’d like to help.'}
            </p>

            {!!gig.volunteers_needed && taken !== null && !over && (
              <div style={{ height: '8px', backgroundColor: '#D6E8DF', borderRadius: '4px', overflow: 'hidden', marginBottom: '20px' }} role="img" aria-label={places}>
                <div style={{ width: `${Math.min(100, (taken / gig.volunteers_needed) * 100)}%`, height: '100%', background: '#2BFFA0' }} />
              </div>
            )}

            {applied || over ? (
              <Link to={applied ? (accepted ? `/dashboard/volunteer/my-gigs/${myId}` : '/dashboard/volunteer/applications') : '/dashboard/volunteer/gigs'} className="gig-action" style={{ width: '100%', marginBottom: '12px' }}>
                {applied ? (accepted ? 'Open your gig page' : 'See my application') : 'See open gigs'}
              </Link>
            ) : (
              !full && (
                <Link to={`/dashboard/volunteer/gigs/${gig.id}/apply`} className="gig-action" style={{ width: '100%', marginBottom: '12px' }}>
                  Apply for this gig
                </Link>
              )
            )}
            <ShareGigButton gigId={gig.id} title={gig.title} buttonText="Send to a friend" />
          </div>
        </div>

        {/* Date & Time */}
        <div className="dash-card">
          <div className="dash-card-padding">
            <h3 style={{ fontSize: '15px', fontWeight: 600, color: 'var(--ink)', marginBottom: '16px' }}>When &amp; Where</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {[
                { icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>, label: 'Date', value: gigDate(gig.date_start) },
                { icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>, label: 'Time', value: [gig.date_start && `${gigClock(gig.date_start)}${gig.date_end && gigDate(gig.date_end) === gigDate(gig.date_start) ? ` to ${gigClock(gig.date_end)}` : ''}`, gig.hours_required ? `${gig.hours_required} ${gig.hours_required === 1 ? 'hour' : 'hours'}` : ''].filter(Boolean).join(', ') || 'The organisation will tell you' },
                { icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>, label: 'Location', value: remote ? 'Remote, from anywhere' : gig.location?.trim() || 'Ask the organisation' },
              ].map(item => (
                <div key={item.label} style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                  <div style={{ width: '32px', height: '32px', borderRadius: '8px', backgroundColor: 'var(--paper)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--purple-600)', flexShrink: 0 }}>
                    {item.icon}
                  </div>
                  <div>
                    <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--muted)', marginBottom: '2px' }}>{item.label}</div>
                    <div style={{ fontSize: '14px', fontWeight: 500, color: 'var(--ink)' }}>{item.value}</div>
                  </div>
                </div>
              ))}
            </div>
            <MoreDates gig={gig} to={(one) => `/dashboard/volunteer/gigs/${one.id}`} />
          </div>
        </div>

        {/* Organisation */}
        <div className="dash-card">
          <div className="dash-card-padding">
            <h3 style={{ fontSize: '15px', fontWeight: 600, color: 'var(--ink)', marginBottom: '16px' }}>Who it’s with</h3>
            <Link to={`/organization/${org?.slug || gig.organization_id}`} style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px', textDecoration: 'none' }}>
              <img src={org?.logo_url || letterMark(org?.name)} alt="" style={{ width: '44px', height: '44px', borderRadius: '12px', objectFit: 'cover', flexShrink: 0 }} />
              <div>
                <div style={{ fontWeight: 700, color: 'var(--ink)', fontSize: '15px' }}>{org?.name?.trim() || 'Organisation'}</div>
                {org?.org_type && <div style={{ fontSize: '13px', color: 'var(--muted)' }}>{org.org_type}</div>}
              </div>
            </Link>
            {org?.bio && (
              <p style={{ fontSize: '14px', color: 'var(--body)', lineHeight: 1.6, marginBottom: '12px', whiteSpace: 'pre-wrap', display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                {org.bio}
              </p>
            )}
            {org?.verification_status === 'verified' ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '14px', color: '#0B7A4B', fontWeight: 600 }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6L9 17l-5-5"/></svg>
                {org.checked_as === 'group' ? 'Checked by Ralvo with a letter and a call' : 'Checked by Ralvo'}
              </div>
            ) : (
              <p style={{ margin: 0, fontSize: '14px', color: 'var(--body)' }}>We haven’t checked this organisation yet. Ask questions before you go.</p>
            )}

            {user && gig.organizations?.user_id !== user.id && (
              <button 
                onClick={handleMessageOrganization}
                disabled={isMessaging}
                style={{ width: '100%', marginTop: '16px', padding: '10px', backgroundColor: 'var(--paper)', border: '1px solid var(--border)', borderRadius: '8px', color: 'var(--ink)', fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', cursor: 'pointer', opacity: isMessaging ? 0.7 : 1 }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path></svg>
                {isMessaging ? 'Starting...' : 'Ask a question'}
              </button>
            )}
          </div>
        </div>

        <Link to="/dashboard/volunteer/gigs" style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--muted)', textDecoration: 'none', fontSize: '14px', fontWeight: 600, padding: '8px 0' }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
          Back to all gigs
        </Link>
      </aside>

      {/* ── MAIN CONTENT ── */}
      <div className="main-content">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 60 }}
        >
          {/* Hero cover */}
          <div className="dash-card" style={{ marginBottom: '24px', overflow: 'hidden', padding: 0 }}>
            <div style={{ height: 'clamp(230px, 34vw, 320px)', backgroundImage: `url(${coverFor(gig.image_url, gig.id)})`, backgroundSize: 'cover', backgroundPosition: 'center 8%', position: 'relative' }}>
              <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to bottom, transparent 25%, rgba(11, 18, 56, 0.88) 100%)' }} />
              <div style={{ position: 'absolute', bottom: '24px', left: '24px', right: '24px' }}>
                <div style={{ display: 'inline-block', padding: '5px 12px', backgroundColor: '#2BFFA0', color: '#0B1238', borderRadius: '99px', fontSize: '13px', fontWeight: 700, marginBottom: '12px' }}>
                  {postedAgo(gig.created_at)}
                </div>
                <h1 style={{ fontSize: '28px', fontFamily: 'var(--display)', color: 'var(--white)', margin: 0, lineHeight: 1.2, textShadow: '0 2px 8px rgba(11, 18, 56, 0.3)' }}>
                  {gig.title}
                </h1>
              </div>
            </div>

            {/* Tags row */}
            <div style={{ padding: '16px 24px', display: 'flex', gap: '8px', flexWrap: 'wrap', borderBottom: '1px solid #D6E8DF' }}>
              {gig.date_start && <span className="tag physical" style={{ backgroundColor: '#0B1238', color: '#2BFFA0' }}>{gig.type === 'skilled' ? `Due ${gigDate(gig.date_start)}` : `${gigDate(gig.date_start)}, ${gigClock(gig.date_start)}`}</span>}
              <span className={`tag ${gig.type === 'skilled' ? 'skilled' : 'physical'}`}>{gig.type === 'skilled' ? 'Uses a skill' : 'Hands-on'}</span>
              {gig.category && <span className="tag category">{gig.category}</span>}
              <span className="tag physical" style={{ backgroundColor: '#F3FBF7', color: '#0B1238' }}>
                {remote ? 'Remote' : gig.location?.trim() || 'Nigeria'}
              </span>
            </div>
          </div>

          {/* Main body card */}
          <div className="dash-card">
            <div className="dash-card-padding">
              <WithChildren gig={gig} />
              <h2 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--ink)', marginBottom: '16px' }}>What you’ll do</h2>
              <p style={{ color: 'var(--body)', lineHeight: 1.7, marginBottom: '16px', fontSize: '15px', whiteSpace: 'pre-wrap' }}>
                {gig.description}
              </p>
              {skills.length > 0 && (
                <>
                  <h2 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--ink)', margin: '28px 0 12px' }}>Skills that help</h2>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {skills.map((skill) => <span key={skill} className="tag skilled">{skill}</span>)}
                  </div>
                </>
              )}
              <h2 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--ink)', margin: '28px 0 12px' }}>What you get</h2>
              <p style={{ color: 'var(--body)', lineHeight: 1.7, margin: 0, fontSize: '15px' }}>
                When the organisation confirms you did it, they give you a certificate with a code. Anyone can check it online.
              </p>
            </div>
          </div>
        </motion.div>
      </div>

      {/* On a phone the way in stays in reach */}
      {!applied && !over && !full && (
        <div className="apply-bar">
          <div><b>{gig.date_start ? gigDate(gig.date_start) : 'Day to agree'}</b><span>{places || (remote ? 'Remote' : gig.location)}</span></div>
          <Link to={`/dashboard/volunteer/gigs/${gig.id}/apply`}>Apply</Link>
        </div>
      )}
    </>
  );
};

export default GigDetail;
