import '../../components/NextStep.css';
import React, { useEffect, useState } from 'react';
import { plain } from '../../lib/plain';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { toast } from 'react-hot-toast';
import LoadingScreen from '../../components/LoadingScreen';
import ConfirmModal from '../../components/ConfirmModal';

const VolunteerInvitations: React.FC = () => {
  const { user } = useAuth();
  const [invitations, setInvitations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  /** The invitation we're asking someone's age for */
  const [asking, setAsking] = useState<string | null>(null);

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
            with_children,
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
    const invited = invitations.find((one) => one.id === id)?.gigs;
    try {
      if (action === 'accepted' && invited?.with_children) {
        const { data: me } = await supabase.from('volunteer_profiles').select('adult_at').eq('user_id', user!.id).maybeSingle();
        if (!me?.adult_at) {
          if (asking !== id) return setAsking(id);
          const { error: ageError } = await supabase.rpc('i_am_adult');
          if (ageError) throw ageError;
        }
      }
      setAsking(null);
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
      toast.error(plain(err, `Failed to ${action} invitation`));
    }
  };

  const askedFor = invitations.find((one) => one.id === asking);

  if (loading) return <LoadingScreen message="Loading invitations..." fullScreen={false} />;

  const pending = invitations.filter(i => i.status === 'pending');
  const past = invitations.filter(i => i.status !== 'pending');

  return (
    <div style={{ maxWidth: '800px', margin: '0 auto', padding: '24px', width: '100%' }}>
      <ConfirmModal isOpen={!!askedFor} title="Are you 18 or older?" message="This gig is with children, so it’s only for adults. The organisation may ask to see your ID on the day." confirmText="I’m 18 or older" cancelText="Not yet" calm onCancel={() => setAsking(null)} onConfirm={() => askedFor && void handleAction(askedFor.id, askedFor.gigs?.id, 'accepted')} />
      <div style={{ marginBottom: '32px' }}>
        <h1 style={{ fontSize: '28px', fontFamily: 'var(--display)', color: 'var(--ink)', marginBottom: '8px' }}>Gig Invitations</h1>
        <p style={{ color: 'var(--body)' }}>Manage invitations from organisations asking you to join their gigs.</p>
      </div>

      <div className="dash-card" style={{ marginBottom: '32px' }}>
        <div className="dash-card-header">
          <h2 className="dash-card-title">Pending Invitations</h2>
        </div>
        <div style={{ padding: '0 24px 24px' }}>
          {pending.length === 0 ? (
             <div className="empty-go">
               <h3>No invitations yet</h3>
               <p>Organisations invite people whose skills fit their gig. A full profile helps them find you.</p>
               <Link className="gig-action" to="/dashboard/volunteer/settings">Finish my profile</Link>
             </div>
          ) : (
             <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
               {pending.map(inv => (
                 <div key={inv.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', padding: '16px', backgroundColor: 'var(--paper)', border: '1px solid var(--border)', borderRadius: '12px' }}>
                   <div>
                     <h3 style={{ margin: '0 0 8px', fontSize: '18px', color: 'var(--ink)' }}>{inv.gigs?.title}</h3>
                     <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px', fontSize: '14px', color: 'var(--body)' }}>
                       <Link to={`/organization/${inv.gigs?.organizations?.id}`} style={{ color: 'var(--purple-600)', textDecoration: 'none', fontWeight: 600 }}>
                         {inv.gigs?.organizations?.name}
                       </Link>
                       <span>|</span>
                       <span>Date: {inv.gigs?.date_start ? new Date(inv.gigs.date_start).toLocaleDateString("en-NG", { timeZone: "Africa/Lagos" }) : 'TBD'}</span>
                     </div>
                   </div>
                    <div style={{ display: 'flex', gap: '12px' }}>
                      <button onClick={() => handleAction(inv.id, inv.gigs?.id, 'declined')} style={{ padding: '8px 16px', backgroundColor: 'transparent', border: '1px solid var(--border)', borderRadius: '8px', cursor: 'pointer', fontWeight: 600 }}>Decline</button>
                      <button onClick={() => handleAction(inv.id, inv.gigs?.id, 'accepted')} style={{ padding: '8px 16px', backgroundColor: 'var(--teal-600)', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 600 }}>Accept</button>
                    </div>
                 </div>
               ))}
             </div>
          )}
        </div>
      </div>

      {past.length > 0 && (
        <div className="dash-card">
          <div className="dash-card-header">
            <h2 className="dash-card-title">Past Invitations</h2>
          </div>
          <div style={{ padding: '0 24px 24px' }}>
             <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
               {past.map(inv => (
                 <div key={inv.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px', backgroundColor: '#F3FBF7', border: '1px solid var(--border)', borderRadius: '12px', opacity: 0.8 }}>
                   <div>
                     <h3 style={{ margin: '0 0 4px', fontSize: '16px', color: 'var(--ink)' }}>{inv.gigs?.title}</h3>
                     <div style={{ fontSize: '13px', color: 'var(--muted)' }}>
                       {inv.gigs?.organizations?.name}
                     </div>
                   </div>
                   <div>
                     <span style={{ padding: '4px 12px', backgroundColor: inv.status === 'accepted' ? '#C9FAE3' : '#F8D7DA', color: inv.status === 'accepted' ? '#0B5A38' : '#721C24', borderRadius: '99px', fontSize: '12px', fontWeight: 600, textTransform: 'capitalize' }}>
                       {inv.status}
                     </span>
                   </div>
                 </div>
               ))}
             </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default VolunteerInvitations;
