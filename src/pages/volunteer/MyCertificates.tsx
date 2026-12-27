import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Certificate, { asDesign, certificateDay } from '../../components/certificate/Certificate';
import { asColour } from '../../components/certificate/colours';
import LoadingScreen from '../../components/LoadingScreen';
import Stuck from '../../components/Stuck';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../lib/supabase';
import '../../redesign/gigpage.css';
import '../organization/org.css';

const one = (value: any) => [value ?? []].flat()[0];

const MyCertificates: React.FC = () => {
  const { user } = useAuth();
  const [list, setList] = useState<any[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    if (!user) return;
    let old = false;
    setFailed(false);
    void supabase.from('certificates').select('*, gigs(title, type, date_start, organizations(name, logo_url)), attendance(hours)').eq('volunteer_id', user.id).order('issued_at', { ascending: false }).then(({ data, error }) => {
      if (old) return;
      if (error) setFailed(true); else setList(data ?? []);
    });
    return () => { old = true; };
  }, [user, tries]);

  if (failed) return <Stuck trouble={navigator.onLine ? 'broken' : 'offline'} retry={() => setTries((n) => n + 1)} tries={tries} />;
  if (!list) return <LoadingScreen message="Loading your certificates" fullScreen={false} />;
  const good = list.filter((cert) => !cert.revoked_at);
  const hours = good.reduce((sum, cert) => sum + Number(one(cert.attendance)?.hours ?? 0), 0);

  return (
    <div className="gp og">
      <header className="og-top"><div><h1>Your certificates</h1>{good.length > 0 && <p>{good.length} so far, for {hours} {hours === 1 ? 'hour' : 'hours'} of help</p>}</div></header>
      {list.length ? (
        <div className="cd-list">
          {list.map((cert) => {
            const gig = one(cert.gigs);
            const org = one(gig?.organizations);
            return (
              <Link key={cert.id} className={`cd-one${cert.revoked_at ? ' off' : ''}`} to={`/dashboard/volunteer/certificates/${cert.verification_code}`}>
                <div className="cd-sheet"><Certificate size="small" design={asDesign(cert.design)} colour={asColour(cert.colour)} words={{ name: cert.recipient_name || 'Volunteer', org: org?.name ?? 'Ralvo', logo: org?.logo_url, gig: gig?.title ?? 'Volunteer work', day: certificateDay(gig, cert.issued_at), hours: Number(one(cert.attendance)?.hours ?? 0), code: cert.verification_code, signer: cert.signer, role: cert.signer_role }} /></div>
                <b>{gig?.title}</b><span>{cert.revoked_at ? 'Cancelled' : `${org?.name}, ${certificateDay(gig, cert.issued_at)}`}</span>
              </Link>
            );
          })}
        </div>
      ) : (
        <section className="og-empty"><h2>Your first one is waiting</h2><p>Finish a gig and the organisation gives you a certificate with your name on it. You can print it, share it and add it to LinkedIn.</p><Link className="gp-btn" to="/dashboard/volunteer/gigs">Find a gig</Link></section>
      )}
    </div>
  );
};

export default MyCertificates;
