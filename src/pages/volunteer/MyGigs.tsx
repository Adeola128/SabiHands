import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { gigDay, gigTime } from '../../lib/publicGigs';
import { gigPhoto } from '../../redesign/helpers';
import LoadingScreen from '../../components/LoadingScreen';
import EmptyState from '../../components/EmptyState';
import ReviewModal from '../../components/ReviewModal';

type Tab = 'upcoming' | 'completed';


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
          id,
          status,
          gigs (
            id,
            title,
            description,
            location,
            date_start,
            hours_required,
            date_end,
            type,
            image_url,
            organizations (
              name,
              user_id
            )
          ),
          attendance(
            certificates(id, verification_code)
          ),
          submissions(id, status)
        `)
        .eq('volunteer_id', user.id);

      if (error) {
        console.warn("Error fetching with submissions (did you run the SQL migration?):", error);
        
        // Fallback query without submissions
        const fallback = await supabase
          .from('applications')
          .select(`
            id,
            status,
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
                user_id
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
          let isPast = false;
          if (app.gigs.date_end) {
            isPast = new Date(app.gigs.date_end) < new Date();
          } else if (app.gigs.date_start) {
            // Assume end of day if end date missing
            const end = new Date(app.gigs.date_start);
            end.setHours(23, 59, 59, 999);
            isPast = end < new Date();
          }

          let currentStatus = 'upcoming';
          if (hasCert) {
            currentStatus = 'completed';
          } else if (app.status === 'accepted') {
            currentStatus = isPast ? 'past' : 'active';
          } else if (app.status === 'completed') {
            currentStatus = 'completed';
          }

          const mappedGig = {
            id: app.gigs.id,
            app_id: app.id,
            title: app.gigs.title,
            org: app.gigs.organizations?.name || 'Organization',
            org_id: app.gigs.organizations?.user_id,
            location: app.gigs.location,
            status: currentStatus,
            coverImg: app.gigs.image_url,
            date_start: app.gigs.date_start,
            hours_required: app.gigs.hours_required,
            description: app.gigs.description,
            type: app.gigs.type,
            submission: app.submissions && app.submissions.length > 0 ? app.submissions[0] : null,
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

  if (loading) return <LoadingScreen message="Opening your gigs" fullScreen />;

  const shown = activeTab === 'upcoming' ? upcomingGigs : completedGigs;

  return (
    <div className="a-home">
      <div className="a-top">
        <h1>My gigs</h1>
        <Link className="a-btn" to="/dashboard/volunteer/gigs">
          Find a gig
        </Link>
      </div>

      <div className="a-pills" role="group" aria-label="Which gigs">
        <button type="button" aria-pressed={activeTab === 'upcoming'} onClick={() => setActiveTab('upcoming')}>
          Coming up {upcomingGigs.length}
        </button>
        <button type="button" aria-pressed={activeTab === 'completed'} onClick={() => setActiveTab('completed')}>
          Finished {completedGigs.length}
        </button>
      </div>

      {errorMsg ? (
        <EmptyState title="We couldn’t load your gigs" description="Check your connection and refresh the page." />
      ) : shown.length === 0 ? (
        <EmptyState
          title={activeTab === 'upcoming' ? 'Nothing coming up' : 'No finished gigs yet'}
          description={
            activeTab === 'upcoming'
              ? 'When an organisation accepts you, the gig shows here with the day, the time and the place.'
              : 'Gigs you’ve done, and their certificates, will show here.'
          }
          actionButton={
            <Link className="a-btn" to="/dashboard/volunteer/applications">
              See my applications
            </Link>
          }
        />
      ) : (
        <ul className="a-list">
          {shown.map((gig) => (
            <li key={gig.app_id} className="a-item">
              <img src={gigPhoto(gig.coverImg, gig.id)} alt="" />
              <div>
                <p className="a-when">
                  {gigDay(gig)}
                  <small>{gigTime(gig)}</small>
                </p>
                <h2>{gig.title}</h2>
                <p>
                  {gig.location?.trim() || 'Place to agree'}. With {gig.org}.
                </p>
                {gig.status === 'past' && <p className="a-tip">The organisation still has to confirm that you came. Then your certificate is sent.</p>}
                {gig.submission?.status === 'pending' && <p className="a-tip">They’re checking the work you handed in.</p>}
                <div className="a-acts">
                  {gig.certCode && (
                    <Link className="a-btn" to={`/dashboard/volunteer/certificates/${gig.certCode}`}>
                      See certificate
                    </Link>
                  )}
                  {gig.type === 'skilled' && !gig.certCode && !gig.submission && (
                    <Link className="a-btn" to={`/dashboard/volunteer/gigs/${gig.app_id}/submit`}>
                      Hand in your work
                    </Link>
                  )}
                  {gig.submission?.status === 'rejected' && (
                    <Link className="a-btn" to={`/dashboard/volunteer/gigs/${gig.app_id}/submit`}>
                      Fix and hand in again
                    </Link>
                  )}
                  <Link className="a-btn a-soft" to={`/dashboard/volunteer/gigs/${gig.id}`}>
                    See the gig
                  </Link>
                  {activeTab === 'completed' && gig.org_id && (
                    <button type="button" className="a-btn a-soft" onClick={() => setReviewingGig(gig)}>
                      Rate {gig.org}
                    </button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {reviewingGig && user && (
        <ReviewModal
          isOpen
          onClose={() => setReviewingGig(null)}
          gigId={reviewingGig.id}
          reviewerId={user.id}
          revieweeId={reviewingGig.org_id}
          orgName={reviewingGig.org}
          onSuccess={() => setReviewingGig(null)}
        />
      )}
    </div>
  );
};

export default MyGigs;
