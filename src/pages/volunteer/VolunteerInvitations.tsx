import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { toast } from 'react-hot-toast';
import EmptyState from '../../components/EmptyState';
import { gigDay } from '../../lib/publicGigs';
import { gigPhoto } from '../../redesign/helpers';
import LoadingScreen from '../../components/LoadingScreen';

const VolunteerInvitations: React.FC = () => {
  const { user } = useAuth();
  const [invitations, setInvitations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    
    const fetchInvitations = async () => {
      const { data } = await supabase
        .from('invitations')
        .select(`
          id,
          status,
          created_at,
          gigs (
            id,
            title,
            date_start,
            organizations (
              id,
              name
            )
          )
        `)
        .eq('volunteer_id', user.id)
        .order('created_at', { ascending: false });
        
      if (data) setInvitations(data);
      setLoading(false);
    };

    fetchInvitations();
  }, [user]);

  const handleAction = async (id: string, gigId: string, action: 'accepted' | 'declined') => {
    try {
      const { error } = await supabase
        .from('invitations')
        .update({ status: action })
        .eq('id', id);
        
      if (error) throw error;
      
      if (action === 'accepted' && user && gigId) {
        // Auto-enroll the volunteer into the gig
        const { error: appError } = await supabase
          .from('applications')
          .insert({
            gig_id: gigId,
            volunteer_id: user.id,
            status: 'accepted'
          });
          
        if (appError && appError.code !== '23505') {
          console.error("Auto-enroll error:", appError);
        }
      }
      
      setInvitations(prev => prev.map(inv => inv.id === id ? { ...inv, status: action } : inv));
      toast.success(`Invitation ${action}!`);
    } catch (err: any) {
      toast.error(err.message || `Failed to ${action} invitation`);
    }
  };

  if (loading) return <LoadingScreen message="Loading invitations..." fullScreen={false} />;

  const pending = invitations.filter(i => i.status === 'pending');
  const past = invitations.filter(i => i.status !== 'pending');

  return (
    <div className="a-home">
      <h1>Invitations</h1>
      {pending.length === 0 && (
        <EmptyState title="No invitations right now" description="When an organisation asks for you by name, it shows here." />
      )}
      {pending.length > 0 && (
        <ul className="a-list">
          {pending.map((inv) => (
            <li key={inv.id} className="a-item">
              <img src={gigPhoto(inv.gigs?.image_url, inv.gigs?.id)} alt="" />
              <div>
                <p className="a-answer">{inv.gigs?.organizations?.name || 'An organisation'} invited you</p>
                <h2>{inv.gigs?.title}</h2>
                {inv.gigs && <p>{gigDay(inv.gigs)}</p>}
                <div className="a-acts">
                  <button type="button" className="a-btn" onClick={() => handleAction(inv.id, inv.gigs?.id, 'accepted')}>
                    Accept
                  </button>
                  <button type="button" className="a-btn a-soft" onClick={() => handleAction(inv.id, inv.gigs?.id, 'declined')}>
                    Say no
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {past.length > 0 && (
        <section className="a-card">
          <h2>Earlier</h2>
          <ul className="a-rows">
            {past.map((inv) => (
              <li key={inv.id}>
                <span>
                  <b>{inv.gigs?.title}</b>
                  {inv.gigs?.organizations?.name}
                </span>
                <span>{inv.status === 'accepted' ? 'You accepted' : 'You said no'}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};

export default VolunteerInvitations;
