import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { supabase } from '../../lib/supabase';
import LoadingScreen from '../../components/LoadingScreen';
import EmptyState from '../../components/EmptyState';
import { CertificateSheet, certificateLink } from '../../redesign/CertificateSheet';

const CertificateDetail: React.FC = () => {
  const { id } = useParams(); // This is the verification_code
  const [cert, setCert] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const handleCopy = () => {
    if (cert && cert.code) {
      navigator.clipboard.writeText(certificateLink(cert.code));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDownloadPDF = async () => {
    const element = document.getElementById('certificate-node');
    if (!element) return;
    setSaving(true);
    try {
      const [{ toJpeg }, { jsPDF }] = await Promise.all([import('html-to-image'), import('jspdf')]);
      const picture = { pixelRatio: 2400 / element.offsetWidth, quality: 0.95, backgroundColor: '#ffffff', style: { borderRadius: '0', boxShadow: 'none' } };
      // Safari leaves out fonts and pictures the first time, so the second one is the one we keep.
      await toJpeg(element, picture);
      const page = await toJpeg(element, picture);
      const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });
      pdf.addImage(page, 'JPEG', 0, 0, 297, 210);
      pdf.link(0, 0, 297, 210, { url: certificateLink(cert.code) });
      pdf.save(`Ralvo-certificate-${cert.name.trim().replace(/\s+/g, '-')}.pdf`);
    } catch (error) {
      console.error('Could not make the PDF', error);
      toast.error('The PDF didn’t work. Try again.');
    } finally {
      setSaving(false);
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
          gig: gig?.title || 'Ralvo gig',
          org: org?.name || 'Organisation',
          org_logo: org?.logo_url,
          date: new Date(data.issued_at || data.created_at).toLocaleDateString('en-NG', { day: 'numeric', month: 'long', year: 'numeric' }),
          issued: new Date(data.issued_at || data.created_at),
          type: gig?.type,
          hours: attendance?.hours || 0,
          code: data.verification_code
        });
      }
      setLoading(false);
    };
    fetchCert();
  }, [id]);

  if (loading) return <LoadingScreen message="Opening your certificate" fullScreen />;
  if (!cert) {
    return (
      <div className="a-home">
        <EmptyState
          title={fetchError ? 'We couldn’t open this certificate' : 'There’s no certificate here'}
          description={fetchError ? 'Check your connection and refresh the page.' : 'It may have been removed, or the link may be wrong.'}
          actionButton={
            <Link className="a-btn" to="/dashboard/volunteer/certificates">
              My certificates
            </Link>
          }
        />
      </div>
    );
  }

  const link = certificateLink(cert.code);
  const linkedIn = `https://www.linkedin.com/profile/add?${new URLSearchParams({
    startTask: 'CERTIFICATION_NAME',
    name: `Volunteer: ${cert.gig}`,
    organizationName: 'Ralvo',
    issueYear: String(cert.issued.getFullYear()),
    issueMonth: String(cert.issued.getMonth() + 1),
    certUrl: link,
    certId: cert.code,
  })}`;

  return (
    <div className="a-home">
      <div className="a-top">
        <div>
          <Link className="a-more-link" to="/dashboard/volunteer/certificates">
            All certificates
          </Link>
          <h1>{cert.gig}</h1>
        </div>
      </div>
      <div className="a-paper">
        <CertificateSheet id="certificate-node" name={cert.name} gig={cert.gig} org={cert.org} orgLogo={cert.org_logo} hours={cert.hours} date={cert.date} code={cert.code} />
      </div>
      <div className="a-acts">
        <a className="a-btn" href={linkedIn} target="_blank" rel="noreferrer">
          Add to LinkedIn
        </a>
        <button type="button" className="a-btn a-soft" onClick={handleDownloadPDF} disabled={saving}>
          {saving ? 'Making the PDF' : 'Download PDF'}
        </button>
        <button type="button" className="a-btn a-soft" onClick={handleCopy}>
          {copied ? 'Link copied' : 'Copy the link'}
        </button>
      </div>
      <p>Anyone who scans the code or opens the link can see that this certificate is real.</p>
    </div>
  );
};

export default CertificateDetail;
