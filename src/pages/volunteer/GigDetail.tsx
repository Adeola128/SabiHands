import React, { useEffect, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { toast } from 'react-hot-toast';
import { gigDay, gigTime, hasEnded, isRemote } from '../../lib/publicGigs';
import { gigPhoto } from '../../redesign/helpers';
import { Tick } from '../../redesign/parts';
import EmptyState from '../../components/EmptyState';
import LoadingScreen from '../../components/LoadingScreen';
import ShareGigButton from '../../components/ShareGigButton';

const ANSWERS: Record<string, string> = {
  pending: 'You’ve applied. The organisation hasn’t answered yet.',
  accepted: 'You’re on the team. See you there.',
  declined: 'They chose other people this time.',
  rejected: 'They chose other people this time.',
  completed: 'You’ve done this one.',
  certified: 'You’ve done this one, and your certificate is ready.',
};

const GigDetail: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [gig, setGig] = useState<any>(null);
  const [application, setApplication] = useState<string | null>(null);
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
            org_type,
            logo_url,
            slug,
            verification_status
          )
        `)
        .eq('id', id)
        .single();
        
      if (data) setGig(data);
      if (user) {
        const { data: applied } = await supabase.from('applications').select('status').eq('gig_id', id).eq('volunteer_id', user.id).neq('status', 'withdrawn').limit(1);
        setApplication(applied?.[0]?.status ?? null);
      }
      setLoading(false);
    };

    fetchGig();
  }, [id, user]);

  if (loading) return <LoadingScreen message="Opening the gig" fullScreen={true} />;
  if (!gig) {
    return (
      <div className="a-home">
        <EmptyState
          title="This gig is closed"
          description="The organisation may have found its team, or taken it down."
          actionButton={
            <Link className="a-btn" to="/dashboard/volunteer/gigs">
              See open gigs
            </Link>
          }
        />
      </div>
    );
  }

  const handleMessageOrganization = async () => {
    if (!user || !gig?.organizations?.user_id) return;
    setIsMessaging(true);
    try {
      const orgUserId = gig.organizations.user_id;
      // Check if conversation already exists for this gig
      const { data: existing } = await supabase
        .from('conversations')
        .select('id')
        .eq('gig_id', gig.id)
        .or(`and(user1_id.eq.${user.id},user2_id.eq.${orgUserId}),and(user1_id.eq.${orgUserId},user2_id.eq.${user.id})`)
        .limit(1);

      if (existing && existing.length > 0) {
        navigate('/dashboard/messages'); // In a real app we'd pass the active ID
      } else {
        // Create new conversation
        const { error } = await supabase
          .from('conversations')
          .insert({
            user1_id: user.id,
            user2_id: orgUserId,
            gig_id: gig.id
          });
        
        if (error) throw error;
        navigate('/dashboard/messages');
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

  const org = gig.organizations;
  const remote = isRemote(gig);
  const ended = hasEnded(gig);
  const needs = [
    ['CV', gig.resume_requirement],
    ['LinkedIn profile', gig.linkedin_requirement],
    ['Portfolio', gig.portfolio_requirement],
  ].filter(([, rule]) => rule && rule !== 'not_required');
  const skills: string[] = Array.isArray(gig.skills_required) ? gig.skills_required.filter(Boolean) : [];

  return (
    <div className="a-home">
      <div>
        <Link className="a-more-link" to="/dashboard/volunteer/gigs">
          All gigs
        </Link>
        <h1>{gig.title}</h1>
      </div>
      <div className="a-gig">
        <div className="a-gig-text">
          <img className="a-photo" src={gigPhoto(gig.image_url, gig.id)} alt="" />
          <h2>What you’ll do</h2>
          <p className="a-pre">{gig.description || 'The organisation has not added a description yet.'}</p>
          {(needs.length > 0 || skills.length > 0) && (
            <>
              <h2>What they ask for</h2>
              <ul>
                {needs.map(([label, rule]) => (
                  <li key={label}>
                    {label} ({rule})
                  </li>
                ))}
                {skills.length > 0 && <li>Skills: {skills.join(', ')}</li>}
              </ul>
            </>
          )}
          <h2>What you get</h2>
          <p>When the gig is done and the organisation confirms that you came, you get a certificate with its own code.</p>
        </div>

        <aside>
          <div className="a-when-card">
            <p className="a-when">
              {gigDay(gig)}
              <small>{gigTime(gig) || 'Hours to agree'}</small>
            </p>
            <dl>
              <div>
                <dt>Where</dt>
                <dd>{remote ? 'Remote' : gig.location?.trim() || 'To agree'}</dd>
              </div>
              <div>
                <dt>Kind of work</dt>
                <dd>{gig.type === 'skilled' ? 'Skilled' : 'Hands-on'}</dd>
              </div>
              {gig.volunteers_needed > 0 && (
                <div>
                  <dt>People needed</dt>
                  <dd>{gig.volunteers_needed}</dd>
                </div>
              )}
            </dl>
            {application ? (
              <p className="a-state">{ANSWERS[application] ?? 'You’ve applied for this one.'}</p>
            ) : ended ? (
              <p className="a-state">This gig has ended.</p>
            ) : (
              <Link className="a-btn a-mint" to={`/dashboard/volunteer/gigs/${gig.id}/apply`}>
                Apply
              </Link>
            )}
          </div>
          {org && (
            <div className="a-card a-who">
              <Link to={`/organization/${org.slug || org.user_id}`}>
                {org.logo_url ? <img src={org.logo_url} alt="" /> : <i aria-hidden="true">{org.name?.trim().charAt(0)}</i>}
                <span>
                  <b>{org.name}</b>
                  {org.org_type || 'Organisation'}
                  {org.verification_status === 'verified' && (
                    <small>
                      <Tick size={20} /> Verified
                    </small>
                  )}
                </span>
              </Link>
              <button type="button" className="a-btn a-soft" onClick={handleMessageOrganization} disabled={isMessaging}>
                {isMessaging ? 'Opening' : 'Send a message'}
              </button>
              <ShareGigButton gigId={gig.id} slug={gig.slug} title={gig.title} buttonText="Share this gig" variant="outline" />
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};

export default GigDetail;
