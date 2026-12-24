import '../../components/NextStep.css';
import { toast } from 'react-hot-toast';
import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { supabase } from '../../lib/supabase';
import LoadingScreen from '../../components/LoadingScreen';
import './VolunteerPages.css';
// @ts-ignore

const CertificateDetail: React.FC = () => {
  const { id } = useParams(); // This is the verification_code
  const certIdDisplay = id ? id.toUpperCase() : '';
  const [cert, setCert] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const handleCopy = () => {
    if (cert && cert.code) {
      navigator.clipboard.writeText(`https://www.ralvo.com.ng/verify/${cert.code}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDownloadPDF = async () => {
    const element = document.getElementById('certificate-node');
    if (!element) return;
    try {
      const [{ toJpeg }, { jsPDF }] = await Promise.all([import('html-to-image'), import('jspdf')]);
      const picture = { pixelRatio: 2400 / element.offsetWidth, quality: 0.95, backgroundColor: '#ffffff', style: { borderRadius: '0', boxShadow: 'none', border: '0' } };
      // Safari leaves out fonts and pictures the first time, so the second one is the one we keep.
      await toJpeg(element, picture);
      const page = await toJpeg(element, picture);
      const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });
      pdf.addImage(page, 'JPEG', 0, 0, 297, 210);
      pdf.save(`Ralvo-certificate-${cert.name.trim().replace(/\s+/g, '-')}.pdf`);
    } catch (error) {
      console.error('Could not make the PDF', error);
      toast.error('The PDF didn’t work. Try again.');
    }
  };

  useEffect(() => {
    const fetchCert = async () => {
      if (!id) return;
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
      
      let query = supabase
        .from('certificates')
        .select(`
          *,
          gigs(title, type, organizations(name, logo_url)),
          attendance(hours)
        `);
        
      if (isUuid) {
        query = query.eq('id', id);
      } else {
        query = query.eq('verification_code', id);
      }
      
      const { data, error } = await query.single();
      
      if (error) {
         console.error("Certificate fetch error:", error);
         setFetchError(error.message || JSON.stringify(error));
      }

      if (data) {
        let certName = data.recipient_name;
        if (!certName && data.volunteer_id) {
           const { data: vp } = await supabase.from('volunteer_profiles').select('full_name').eq('user_id', data.volunteer_id).maybeSingle();
           if (vp?.full_name) certName = vp.full_name;
        }
        
        const gig = Array.isArray(data.gigs) ? data.gigs[0] : data.gigs;
        const org = gig?.organizations ? (Array.isArray(gig.organizations) ? gig.organizations[0] : gig.organizations) : null;
        const attendance = Array.isArray(data.attendance) ? data.attendance[0] : data.attendance;

        setCert({
          name: certName || 'Volunteer',
          gig: gig?.title,
          org: org?.name,
          org_logo: org?.logo_url,
          date: new Date(data.issued_at).toLocaleDateString('en-NG', { day: 'numeric', month: 'long', year: 'numeric' }).toUpperCase(),
          type: gig?.type,
          hours: attendance?.hours || 0,
          code: data.verification_code,
          cancelled: !!data.revoked_at
        });
      }
      setLoading(false);
    };
    fetchCert();
  }, [id]);

  if (loading) return <LoadingScreen message="Loading certificate details..." fullScreen={true} />;
  if (fetchError) return <div style={{ padding: '48px 20px', textAlign: 'center' }}><h2>We couldn’t find that certificate</h2><p style={{ margin: '12px 0 20px' }}>Check the link, or open it from your list.</p><Link to="/dashboard/volunteer/certificates" style={{ fontWeight: 700, textDecoration: 'underline', color: 'var(--ink)' }}>See my certificates</Link></div>;
  if (!cert) return <div style={{ padding: '48px', textAlign: 'center' }}>Certificate not found.</div>;
  if (cert.cancelled) return <div style={{ padding: '48px', textAlign: 'center' }}>This certificate was cancelled, so it can’t be shared or downloaded. Contact us if you think that’s a mistake.</div>;

  const linkedIn = `https://www.linkedin.com/profile/add?${new URLSearchParams({
    startTask: 'CERTIFICATION_NAME',
    name: `Volunteer: ${cert.gig}`,
    organizationName: 'Ralvo',
    certUrl: `https://www.ralvo.com.ng/verify/${cert.code}`,
    certId: cert.code || '',
  })}`;

  return (
    <>
      
      <aside className="context-col">
        <div className="dash-card">
          <div className="dash-card-padding">
            <h2 className="dash-card-title" style={{ fontSize: '16px', marginBottom: '16px' }}>Certificate Info</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {[
                { label: 'Certificate ID', value: certIdDisplay, mono: true },
                { label: 'Issued to', value: cert.name },
                { label: 'Organisation', value: cert.org },
                { label: 'Issue Date', value: cert.date },
                { label: 'Hours Logged', value: `${cert.hours} hours` },
              ].map(row => (
                <div key={row.label}>
                  <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--muted)', marginBottom: '4px' }}>{row.label}</div>
                  <div style={{ fontSize: '15px', color: 'var(--ink)', fontWeight: 500, fontFamily: row.mono ? 'monospace' : 'inherit' }}>{row.value}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="dash-card">
          <div className="dash-card-padding">
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', backgroundColor: '#E2FCF0', color: 'var(--teal-700)', padding: '6px 12px', borderRadius: '99px', fontSize: '13px', fontWeight: 700, marginBottom: '12px' }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M20 6L9 17l-5-5"/></svg>
              Verified
            </div>
            <p style={{ fontSize: '13px', color: 'var(--body)', lineHeight: 1.6, marginBottom: '0' }}>
              Anyone can check this certificate on Ralvo with its code.
            </p>
          </div>
        </div>

        <div className="dash-card">
          <div className="dash-card-padding">
            <h2 className="dash-card-title" style={{ fontSize: '16px', marginBottom: '16px' }}>Share</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <a
                href={linkedIn}
                target="_blank"
                rel="noreferrer"
                style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 16px', backgroundColor: '#0B1238', color: 'white', border: 'none', borderRadius: '8px', fontWeight: 600, fontSize: '14px', cursor: 'pointer', width: '100%' }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.79-1.75-1.764s.784-1.764 1.75-1.764 1.75.79 1.75 1.764-.783 1.764-1.75 1.764zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z"/></svg>
                Add to LinkedIn
              </a>
              <button
                onClick={handleCopy}
                style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 16px', backgroundColor: copied ? '#E2FCF0' : 'var(--paper)', color: copied ? 'var(--teal-700)' : 'var(--ink)', border: '1.5px solid #D6E8DF', borderRadius: '8px', fontWeight: 600, fontSize: '14px', cursor: 'pointer', width: '100%', transition: 'all 0.2s ease' }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
                {copied ? 'Copied!' : 'Copy Verify Link'}
              </button>
              <button
                onClick={handleDownloadPDF}
                style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 16px', backgroundColor: 'var(--paper)', color: 'var(--ink)', border: '1.5px solid #D6E8DF', borderRadius: '8px', fontWeight: 600, fontSize: '14px', cursor: 'pointer', width: '100%' }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
                Download PDF
              </button>
            </div>
          </div>
        </div>

        <Link to="/dashboard/volunteer/certificates" style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--muted)', textDecoration: 'none', fontSize: '14px', fontWeight: 600, padding: '8px 0' }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
          Back to Certificates
        </Link>
      </aside>

      {/* ── MAIN CONTENT: The Certificate ── */}
      <div className="main-content first">
        <motion.div
          style={{ containerType: 'inline-size' }}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 50 }}
        >
          {/* Outer certificate frame */}
          <div id="certificate-node" style={{ backgroundColor: '#ffffff', position: 'relative', border: '1px solid #D6E8DF', borderRadius: '8px', boxShadow: '0 30px 60px -15px rgba(11, 18, 56, 0.15)', overflow: 'hidden', aspectRatio: '1.414 / 1', display: 'flex', flexDirection: 'column' }}>
            
            {/* Top-left Geometric Banner */}
            <div style={{ position: 'absolute', top: 0, left: '5%', width: '15%', height: '45%', zIndex: 0 }}>
               <svg viewBox="0 0 100 200" preserveAspectRatio="none" style={{ width: '100%', height: '100%' }}>
                 <polygon points="0,0 100,0 100,160 50,200 0,160" fill="var(--purple-900)" />
                 <polygon points="100,140 100,180 80,160" fill="#2BFFA0" />
               </svg>
               <img src="/images/redesign/ralvo-light.svg" alt="Ralvo" style={{ position: 'absolute', top: '16%', left: '14%', width: '72%' }} />
            </div>
            {/* Bottom-right Geometric Shape */}
            <div style={{ position: 'absolute', bottom: 0, right: 0, width: '20%', height: '25%', zIndex: 0 }}>
               <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ width: '100%', height: '100%' }}>
                 <polygon points="100,0 100,100 0,100" fill="#2BFFA0" />
               </svg>
            </div>
            
            {/* Header: Logos */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', zIndex: 1, padding: '5% 5% 2% 22%', marginBottom: 'auto', position: 'relative' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '1.702cqw' }}>
                 {cert.org_logo ? (
                   <img src={cert.org_logo} alt="Org Logo" style={{ maxWidth: '6.383cqw', maxHeight: '6.383cqw', objectFit: 'contain' }} />
                 ) : (
                   <div style={{ width: '6.383cqw', height: '6.383cqw', backgroundColor: 'var(--purple-50)', borderRadius: '0.851cqw', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--purple-700)', fontWeight: 700, fontSize: '1.915cqw' }}>
                     {cert.org?.substring(0,2).toUpperCase()}
                   </div>
                 )}
                 <span style={{ fontSize: '2.043cqw', fontWeight: 600, color: 'var(--ink)' }}>{cert.org || 'Organisation Name'}</span>
              </div>
              
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.851cqw' }}>
                 <img src={`https://api.qrserver.com/v1/create-qr-code/?size=100x100&data=https://www.ralvo.com.ng/verify/${cert.code}`} alt="QR code" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} style={{ width: '8.511cqw', height: '8.511cqw' }} />
              </div>
            </div>

            {/* Title Section */}
            <div style={{ padding: '0 5% 0 22%', zIndex: 1, position: 'relative' }}>
              <h1 style={{ fontFamily: 'var(--display)', fontSize: '3.064cqw', color: 'var(--purple-900)', margin: '0 0 0.851cqw', letterSpacing: '0.05em', fontWeight: 600, textTransform: 'uppercase' }}>CERTIFICATE OF VOLUNTEER SERVICE</h1>
            </div>

            {/* Body Content */}
            <div style={{ zIndex: 1, display: 'flex', flexDirection: 'column', padding: '2% 5% 2% 22%', position: 'relative' }}>
              <p style={{ color: 'var(--muted)', fontSize: '1.872cqw', margin: '0 0 0.851cqw', fontWeight: 500 }}>This is to acknowledge</p>
              
              <div style={{ fontFamily: 'var(--display)', fontSize: '5.447cqw', lineHeight: 1.15, color: 'var(--ink)', fontWeight: 900, fontStretch: '118%', letterSpacing: '-0.04em', paddingBottom: '0.851cqw', marginBottom: '1.702cqw', borderBottom: '2px solid #D6E8DF', textAlign: 'left' }}>
                {cert.name}
              </div>
              
              <p style={{ color: 'var(--muted)', fontSize: '1.872cqw', margin: '0 0 0.426cqw', fontWeight: 500 }}>has successfully completed</p>
              <div style={{ fontSize: '2.553cqw', color: 'var(--ink)', fontWeight: 600, marginBottom: '0.426cqw', textTransform: 'uppercase' }}>{cert.gig}</div>
              <p style={{ color: 'var(--muted)', fontSize: '1.532cqw', margin: '0 0 1.702cqw', fontWeight: 500 }}>by completing all required volunteer service hours with {cert.org}.</p>
              
              <div style={{ borderBottom: '2px solid #D6E8DF', paddingBottom: '0.851cqw', marginBottom: '1.702cqw', display: 'flex', alignItems: 'center' }}>
                 <span style={{ fontSize: '1.532cqw', fontWeight: 600, color: 'var(--ink)' }}>SERVICE HOURS: {cert.hours} HOURS.</span>
              </div>
            </div>

            {/* Footer */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', zIndex: 1, padding: '0 5% 5% 22%', marginTop: 'auto', position: 'relative' }}>
              <div style={{ flex: 1, textAlign: 'left' }}>
                <div style={{ fontSize: '1.872cqw', fontWeight: 700, color: 'var(--ink)' }}>Authorized by Ralvo</div>
                <div style={{ fontSize: '1.532cqw', color: 'var(--muted)' }}>Verification Partner</div>
              </div>
              
              <div style={{ flex: 1, textAlign: 'center' }}>
                <div style={{ fontSize: '1.872cqw', fontWeight: 700, color: 'var(--ink)' }}>{cert.date}</div>
                <div style={{ fontSize: '1.532cqw', color: 'var(--muted)' }}>Issue Date</div>
              </div>
              
              <div style={{ flex: 1, textAlign: 'right' }}>
                <div style={{ fontSize: '1.872cqw', fontWeight: 700, color: 'var(--ink)' }}>{certIdDisplay}</div>
                <div style={{ fontSize: '1.532cqw', color: '#0B1238' }}>Certificate ID</div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </>
  );
};

export default CertificateDetail;

