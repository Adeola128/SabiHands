import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { toast } from 'react-hot-toast';
import LoadingScreen from '../../components/LoadingScreen';
import EmptyState from '../../components/EmptyState';
import ConfirmModal from '../../components/ConfirmModal';
import { gigDay } from '../../lib/publicGigs';
import { gigPhoto } from '../../redesign/helpers';

const FILTERS = [
  ['all', 'All'],
  ['pending', 'Waiting'],
  ['answered', 'Answered'],
];
const ANSWERS: Record<string, string> = {
  pending: 'Waiting for an answer',
  accepted: 'You’re in',
  declined: 'Not this time',
  rejected: 'Not this time',
  withdrawn: 'You withdrew',
  completed: 'Done',
  certified: 'Done, with a certificate',
};

const MyApplications: React.FC = () => {
  const { user } = useAuth();
  const [applications, setApplications] = useState<any[]>([]);
  const [filter, setFilter] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [withdrawModalOpen, setWithdrawModalOpen] = useState(false);
  const [withdrawAppId, setWithdrawAppId] = useState<string | null>(null);

  useEffect(() => {
    const fetchApplications = async () => {
      if (!user) return;
      const { data } = await supabase
        .from('applications')
        .select(`
          *,
          gigs (
            id,
            title,
            image_url,
            date_start,
            organizations (
              name
            )
          )
        `)
        .eq('volunteer_id', user.id)
        .neq('status', 'accepted')
        .order('applied_at', { ascending: false });
        
      if (data) setApplications(data);
      setLoading(false);
    };

    fetchApplications();
  }, [user]);

  const handleConfirmWithdraw = async () => {
    if (!withdrawAppId) return;
    setProcessingId(withdrawAppId);
    
    const { error } = await supabase
      .from('applications')
      .update({ status: 'withdrawn' })
      .eq('id', withdrawAppId);
      
    if (!error) {
      setApplications(prev => prev.map(a => a.id === withdrawAppId ? { ...a, status: 'withdrawn' } : a));
      toast.success("Application withdrawn successfully.");
      setWithdrawModalOpen(false);
    } else {
      toast.error("Failed to withdraw application.");
    }
    
    setProcessingId(null);
    setWithdrawAppId(null);
  };

  const shown = applications.filter((app) => filter === 'all' || (filter === 'pending' ? app.status === 'pending' : app.status !== 'pending'));

  return (
    <div className="a-home">
      <h1>Applications</h1>

      <div className="a-pills" role="group" aria-label="Which applications">
        {FILTERS.map(([value, label]) => (
          <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <LoadingScreen message="Opening your applications" />
      ) : shown.length === 0 ? (
        <EmptyState
          title={filter === 'pending' ? 'Nothing is waiting' : 'No applications here'}
          description="When you apply for a gig, you can follow the answer on this page. Gigs you’re accepted for move to My gigs."
          actionButton={
            <Link className="a-btn" to="/dashboard/volunteer/gigs">
              Find a gig
            </Link>
          }
        />
      ) : (
        <ul className="a-list">
          {shown.map((app) => (
            <li key={app.id} className="a-item">
              <img src={gigPhoto(app.gigs?.image_url, app.gigs?.id)} alt="" />
              <div>
                <p className={`a-answer is-${app.status}`}>{ANSWERS[app.status] ?? app.status}</p>
                <h2>{app.gigs?.title ?? 'A gig that was removed'}</h2>
                <p>
                  {app.gigs && `${gigDay(app.gigs)}. `}
                  {app.gigs?.organizations?.name && `With ${app.gigs.organizations.name}. `}
                  {app.applied_at && `You applied on ${new Date(app.applied_at).toLocaleDateString('en-GB', { timeZone: 'Africa/Lagos', day: 'numeric', month: 'short' })}.`}
                </p>
                <div className="a-acts">
                  {app.gigs && (
                    <Link className="a-btn a-soft" to={`/dashboard/volunteer/gigs/${app.gigs.id}`}>
                      See the gig
                    </Link>
                  )}
                  {app.status === 'pending' && (
                    <button
                      type="button"
                      className="a-btn a-soft"
                      disabled={processingId === app.id}
                      onClick={() => {
                        setWithdrawAppId(app.id);
                        setWithdrawModalOpen(true);
                      }}
                    >
                      Withdraw
                    </button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <ConfirmModal 
        isOpen={withdrawModalOpen}
        title="Withdraw this application?"
        message="The organisation won’t consider you for this gig any more. You can’t undo this."
        confirmText="Withdraw"
        onConfirm={handleConfirmWithdraw}
        onCancel={() => {
          setWithdrawModalOpen(false);
          setWithdrawAppId(null);
        }}
        isProcessing={processingId === withdrawAppId}
      />
    </div>
  );
};

export default MyApplications;
