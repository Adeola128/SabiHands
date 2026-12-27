import React, { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import { Link, useParams } from 'react-router-dom';
import { Copy, Download, Maximize2, Share2 } from 'lucide-react';
import BigCertificate from '../../components/certificate/BigCertificate';
import Certificate, { asDesign, certificateDay } from '../../components/certificate/Certificate';
import { asColour } from '../../components/certificate/colours';
import type { CertificateWords } from '../../components/certificate/Certificate';
import { Back } from '../../components/gig/parts';
import LoadingScreen from '../../components/LoadingScreen';
import Stuck from '../../components/Stuck';
import { supabase } from '../../lib/supabase';
import '../../components/certificate/DesignPicker.css';
import '../organization/org.css';

const one = <T,>(value: T | T[] | null | undefined): T | undefined => [value ?? []].flat()[0] as T | undefined;

const CertificateDetail: React.FC = () => {
  const { id = '' } = useParams(); // The certificate's id or its code. Only the code is ever shown.
  const [cert, setCert] = useState<any>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'none' | 'failed'>('loading');
  const [tries, setTries] = useState(0);
  const [making, setMaking] = useState(false);
  const [big, setBig] = useState(false);

  useEffect(() => {
    let old = false;
    void (async () => {
      const isId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
      const { data, error } = await supabase.from('certificates').select('*, gigs(title, type, date_start, organizations(name, logo_url)), attendance(hours)').eq(isId ? 'id' : 'verification_code', id).maybeSingle();
      if (old) return;
      setCert(data);
      setState(error ? 'failed' : data ? 'ready' : 'none');
    })();
    return () => { old = true; };
  }, [id, tries]);

  if (state === 'loading') return <LoadingScreen message="Opening your certificate" fullScreen={false} />;
  if (state === 'failed') return <Stuck trouble={navigator.onLine ? 'broken' : 'offline'} retry={() => setTries((n) => n + 1)} tries={tries} />;
  if (state === 'none' || cert.revoked_at) return (
    <div className="gp og"><Back to="/dashboard/volunteer/certificates">Your certificates</Back><section className="og-empty"><h2>{state === 'none' ? 'We couldn’t find that certificate' : 'This certificate was cancelled'}</h2><p>{state === 'none' ? 'Check the link, or open it from your list.' : 'It can’t be shared or downloaded. Contact us if you think that’s a mistake.'}</p><Link className="gp-btn" to={state === 'none' ? '/dashboard/volunteer/certificates' : '/dashboard/help'}>{state === 'none' ? 'See your certificates' : 'Get help'}</Link></section></div>
  );

  const gig = one<any>(cert.gigs);
  const org = one<any>(gig?.organizations);
  const design = asDesign(cert.design);
  const colour = asColour(cert.colour);
  const words: CertificateWords = { name: cert.recipient_name || 'Volunteer', org: org?.name ?? 'Ralvo', logo: org?.logo_url, gig: gig?.title ?? 'Volunteer work', day: certificateDay(gig, cert.issued_at), hours: Number(one<any>(cert.attendance)?.hours ?? 0), code: cert.verification_code, signer: cert.signer, role: cert.signer_role };
  const link = `https://www.ralvo.com.ng/verify/${cert.verification_code}`;
  const linkedIn = `https://www.linkedin.com/profile/add?${new URLSearchParams({ startTask: 'CERTIFICATION_NAME', name: `Volunteer: ${words.gig}`, organizationName: 'Ralvo', certUrl: link, certId: cert.verification_code })}`;

  const download = async () => {
    if (making) return;
    setMaking(true);
    try {
      // The PDF is made from its own copy, always the same size, so one saved on a phone prints like one saved on a computer
      const [{ toJpeg }, { jsPDF }] = await Promise.all([import('html-to-image'), import('jspdf'), new Promise((go) => { setTimeout(go, 80); })]);
      const sheet = document.getElementById('certificate-sheet')!;
      await Promise.all([document.fonts.ready, ...[...sheet.querySelectorAll('img')].map((one) => one.decode().catch(() => undefined))]);
      const picture = { pixelRatio: 2, quality: 0.88, backgroundColor: '#ffffff' };
      // Safari leaves out fonts and pictures the first time, so the second one is the one we keep.
      await toJpeg(sheet, picture);
      const page = await toJpeg(sheet, picture);
      const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });
      pdf.addImage(page, 'JPEG', 0, 0, 297, 210);
      pdf.save(`Ralvo-certificate-${words.name.trim().replace(/\s+/g, '-')}.pdf`);
    } catch (error) {
      console.error('Could not make the PDF', error);
      toast.error('The PDF didn’t work. Try again.');
    } finally {
      setMaking(false);
    }
  };
  const copy = () => void navigator.clipboard.writeText(link).then(() => toast.success('Link copied'), () => toast.error('We couldn’t copy it. Press and hold the link instead.'));
  const share = () => void navigator.share({ title: `My certificate from ${words.org}`, url: link }).catch(() => undefined);

  return (
    <div className="gp og">
      <Back to="/dashboard/volunteer/certificates">Your certificates</Back>
      <header className="og-top"><div><h1>{words.gig}</h1><p>{words.org}, {words.day}</p></div></header>
      <div className="cd">
        <div className="cd-sheet" onClick={() => setBig(true)}><Certificate design={design} colour={colour} words={words} /></div>
        <div className="gp-stack">
          <button type="button" className="gp-btn mint" disabled={making} onClick={() => void download()}><Download size={20} aria-hidden="true" />{making ? 'Making your PDF' : 'Download PDF'}</button>
          <a className="gp-btn" href={linkedIn} target="_blank" rel="noreferrer">Add to LinkedIn</a>
          <div className="og-pair cd-two">
            {'share' in navigator ? <button type="button" className="gp-btn light" onClick={share}><Share2 size={18} aria-hidden="true" />Share</button> : <button type="button" className="gp-btn light" onClick={copy}><Copy size={18} aria-hidden="true" />Copy link</button>}
            <button type="button" className="gp-btn light" onClick={() => setBig(true)}><Maximize2 size={18} aria-hidden="true" />See it big</button>
          </div>
          <section className="gp-card">
            <h2>Anyone can check it</h2>
            <p className="gp-soft">They scan the square on it, or type the code on Ralvo.</p>
            <dl className="gp-facts"><div><dt>Code</dt><dd>{cert.verification_code}</dd></div>{words.hours > 0 && <div><dt>Time</dt><dd>{words.hours} {words.hours === 1 ? 'hour' : 'hours'}</dd></div>}</dl>
            <button type="button" className="gp-btn small light" onClick={copy}><Copy size={17} aria-hidden="true" />Copy its link</button>
          </section>
        </div>
      </div>
      {making && <div className="cd-print" aria-hidden="true"><Certificate id="certificate-sheet" size="print" design={design} colour={colour} words={words} /></div>}
      {big && <BigCertificate design={design} colour={colour} words={words} onClose={() => setBig(false)} />}
    </div>
  );
};

export default CertificateDetail;
