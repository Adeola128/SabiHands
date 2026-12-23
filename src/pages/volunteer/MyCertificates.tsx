import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import LoadingScreen from '../../components/LoadingScreen';
import EmptyState from '../../components/EmptyState';
import { CertificateSheet } from '../../redesign/CertificateSheet';

const day = (value: string) => new Date(value).toLocaleDateString('en-NG', { timeZone: 'Africa/Lagos', day: 'numeric', month: 'long', year: 'numeric' });

const MyCertificates: React.FC = () => {
  const { user } = useAuth();
  const [certificates, setCertificates] = useState<any[]>([]);
  const [totalHours, setTotalHours] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchCerts = async () => {
      if (!user) return;
      const { data } = await supabase
        .from('certificates')
        .select(`
          *,
          gigs(title, type, description, organizations(name, logo_url)),
          attendance(hours)
        `)
        .eq('volunteer_id', user.id)
        .order('issued_at', { ascending: false });

      if (data) {
        setCertificates(data);
        const hours = data.reduce((acc, curr) => acc + (curr.attendance?.hours || 0), 0);
        setTotalHours(hours);
      }
      setLoading(false);
    };
    fetchCerts();
  }, [user]);

  if (loading) return <LoadingScreen message="Opening your certificates" fullScreen />;

  return (
    <div className="a-home">
      <div className="a-top">
        <div>
          <h1>Certificates</h1>
          {certificates.length > 0 && (
            <p>
              {certificates.length} earned{totalHours > 0 && `, for ${totalHours} hours of work`}
            </p>
          )}
        </div>
      </div>

      {certificates.length === 0 ? (
        <EmptyState
          title="Your first certificate goes here"
          description="Finish a gig. When the organisation confirms that you came, your certificate appears on this page."
          actionButton={
            <Link className="a-btn" to="/dashboard/volunteer/gigs">
              Find a gig
            </Link>
          }
        />
      ) : (
        <ul className="a-wall">
          {certificates.map((cert) => (
            <li key={cert.id}>
              <Link to={`/dashboard/volunteer/certificates/${cert.verification_code}`}>
                <div className="a-paper" aria-hidden="true">
                  <CertificateSheet
                    name={cert.recipient_name || user?.user_metadata?.full_name || 'Volunteer'}
                    gig={cert.gigs?.title || 'Ralvo gig'}
                    org={cert.gigs?.organizations?.name || 'Organisation'}
                    orgLogo={cert.gigs?.organizations?.logo_url}
                    hours={Number((Array.isArray(cert.attendance) ? cert.attendance[0] : cert.attendance)?.hours) || 0}
                    date={day(cert.issued_at || cert.created_at)}
                    code={cert.verification_code}
                  />
                </div>
                <b>{cert.gigs?.title || 'Ralvo gig'}</b>
                <span>
                  {cert.gigs?.organizations?.name}, {day(cert.issued_at || cert.created_at)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default MyCertificates;
