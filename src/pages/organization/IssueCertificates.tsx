import React, { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import { Link, useParams } from 'react-router-dom';
import { Check } from 'lucide-react';
import LoadingScreen from '../../components/LoadingScreen';
import Stuck from '../../components/Stuck';
import { DESIGNS, asDesign, certificateDay } from '../../components/certificate/Certificate';
import type { Design } from '../../components/certificate/Certificate';
import { asColour, useLogoLook } from '../../components/certificate/colours';
import DesignPicker, { colourName } from '../../components/certificate/DesignPicker';
import { myOrganisation } from '../../lib/myOrg';
import { Back, Face, Stars } from '../../components/gig/parts';
import { useAuth } from '../../contexts/AuthContext';
import { isOver } from '../../lib/gigs';
import { plain } from '../../lib/plain';
import { supabase } from '../../lib/supabase';
import { uploadImage } from '../../lib/uploadImage';
import './org.css';

/** Eight letters and numbers, without the ones people mix up (0 and O, 1 and I) */
const newCode = () => `SH-${Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n % 32]).join('')}`;
const hoursText = (hours: number) => `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
const certificates = (count: number) => `${count} ${count === 1 ? 'certificate' : 'certificates'}`;

const IssueCertificates: React.FC = () => {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const [gig, setGig] = useState<any>(null);
  const [people, setPeople] = useState<any[]>([]);
  const [had, setHad] = useState(0);
  const [off, setOff] = useState<Record<string, boolean>>({});
  const [names, setNames] = useState<Record<string, string>>({});
  const [stars, setStars] = useState<Record<string, number>>({});
  const [words, setWords] = useState<Record<string, string>>({});
  const [looking, setLooking] = useState('');
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [given, setGiven] = useState(0);
  const [design, setDesign] = useState<Design>('glow');
  const [colour, setColour] = useState<string | null>(null);
  const fromLogo = useLogoLook(gig?.organizations?.logo_url).colour;
  const [signer, setSigner] = useState('');
  const [role, setRole] = useState('');
  const [signing, setSigning] = useState(false);

  useEffect(() => {
    let old = false;
    setFailed(false);
    void (async () => {
      const [{ data: row, error }, { data: got, error: gotError }, { data: apps, error: appsError }, { data: mine }] = await Promise.all([
        supabase.from('gigs').select('*, organizations(id, name, logo_url)').eq('id', id).maybeSingle(),
        supabase.from('certificates').select('volunteer_id').eq('gig_id', id),
        supabase.from('applications').select('*, volunteer_profiles(full_name, avatar_url), attendance!inner(id, attended, hours)').eq('gig_id', id).eq('status', 'accepted').eq('attendance.attended', true),
        myOrganisation(),
      ]);
      if (old) return;
      if (error || gotError || appsError || !row || !apps) return setFailed(true);
      const already = new Set((got ?? []).map((one) => one.volunteer_id));
      const ready = apps.filter((app) => app.volunteer_id && !already.has(app.volunteer_id));
      setHad(already.size);
      setNames(Object.fromEntries(ready.map((app) => [app.volunteer_id, [app.volunteer_profiles ?? []].flat()[0]?.full_name || 'Volunteer'])));
      setLooking(ready[0]?.volunteer_id ?? '');
      setPeople(ready);
      // What they chose last time is already chosen
      setDesign(asDesign(mine?.certificate_design));
      setColour(asColour(mine?.certificate_colour));
      setSigner(mine?.certificate_signer ?? '');
      setRole(mine?.certificate_signer_role ?? '');
      setGig(row);
    })();
    return () => { old = true; };
  }, [id, tries]);

  if (failed) return <Stuck trouble={navigator.onLine ? 'broken' : 'offline'} retry={() => setTries((n) => n + 1)} tries={tries} />;
  if (!gig) return <LoadingScreen message="Loading" fullScreen={false} />;

  const org = gig.organizations ?? {};
  const markOf = (app: any) => [app?.attendance ?? []].flat()[0];
  // Each person gets the hours the organisation confirmed for them
  const hoursOf = (app: any): number => markOf(app)?.hours ?? gig.hours_required ?? 0;
  const going = people.filter((app) => !off[app.volunteer_id]);
  const shown = people.find((app) => app.volunteer_id === looking) ?? people[0];

  const addLogo = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setAdding(true);
    try {
      const logo_url = await uploadImage(file, 'org-logos');
      const { error } = await supabase.from('organizations').update({ logo_url }).eq('id', org.id);
      if (error) throw error;
      setGig((was: any) => ({ ...was, organizations: { ...was.organizations, logo_url } }));
    } catch (error) {
      toast.error(plain(error, 'We couldn’t add that logo. Try again.'));
    } finally {
      setAdding(false);
    }
  };

  const give = async () => {
    const noName = going.find((app) => !names[app.volunteer_id]?.trim());
    if (noName) {
      setLooking(noName.volunteer_id);
      return void toast.error('One certificate has no name on it.');
    }
    setBusy(true);
    const { error } = await supabase.from('certificates').insert(going.map((app) => ({
      attendance_id: markOf(app)?.id,
      gig_id: gig.id,
      volunteer_id: app.volunteer_id,
      verification_code: newCode(),
      issued_at: new Date().toISOString(),
      recipient_name: names[app.volunteer_id].trim(),
      design,
      colour,
      signer: signer.trim() || null,
      signer_role: (signer.trim() && role.trim()) || null,
    })));
    if (error) {
      toast.error(plain(error, 'The certificates weren’t given. Try again.'));
      return setBusy(false);
    }
    // Ready for next time. If this fails, the certificates are still out, so they needn't hear about it.
    void supabase.from('organizations').update({ certificate_design: design, certificate_colour: colour, certificate_signer: signer.trim() || null, certificate_signer_role: role.trim() || null }).eq('id', org.id).then(({ error: keepError }) => { if (keepError) console.error(keepError); });
    const rated = going.filter((app) => stars[app.volunteer_id]);
    if (rated.length) {
      const { error: rateError } = await supabase.from('reviews').insert(rated.map((app) => ({ reviewer_id: user!.id, reviewee_id: app.volunteer_id, gig_id: gig.id, rating: stars[app.volunteer_id], comment: words[app.volunteer_id]?.trim() || '' })));
      if (rateError) toast.error('The certificates are out, but your ratings didn’t save.');
    }
    // A gig that is over is finished now. One still going on stays open for the people not marked yet.
    if (isOver(gig)) {
      const { error: endError } = await supabase.from('gigs').update({ status: 'completed' }).eq('id', gig.id);
      if (endError) console.error(endError);
    }
    setBusy(false);
    setGiven(going.length);
    window.scrollTo(0, 0);
  };

  const again = `/dashboard/org/gigs/new?again=${gig.id}`;
  if (given) return (
    <div className="gp og narrow">
      <section className="gp-now done solo"><div>
        <span className="gp-tag">Done</span>
        <h2>{certificates(given)} given</h2>
        <div className="gp-now-text"><p>{given === 1 ? 'They can' : 'They can all'} download it, share it and prove what they did. We’ve told them.</p></div>
      </div></section>
      <div className="gp-stack" style={{ marginTop: 16 }}><Link className="gp-btn mint" to={again}>Post this gig again</Link><Link className="gp-btn light" to="/dashboard/org">Go to Home</Link></div>
    </div>
  );

  return (
    <div className="gp og">
      <Back to={`/dashboard/org/gigs/${id}`}>Back to the gig</Back>
      <header className="og-top"><div><h1>Give certificates</h1><p>{gig.title}</p></div></header>
      {!people.length ? (
        <section className="og-empty">
          <h2>{had ? 'Everyone has theirs' : 'Say who came first'}</h2>
          <p>{had ? `You’ve given ${certificates(had)} for this gig.` : gig.type === 'skilled' ? 'Certificates are for people whose work you approved.' : 'Certificates are for people you marked as there.'}</p>
          <Link className="gp-btn" to={had ? again : gig.type === 'skilled' ? `/dashboard/org/gigs/${id}` : `/dashboard/org/gigs/${id}/attendance`}>{had ? 'Post it again' : gig.type === 'skilled' ? 'Open the gig' : 'Say who came'}</Link>
        </section>
      ) : (
        <div className="og-give">
          <div className="og-list">
            <div className="og-sec"><header><h2>Who gets one</h2></header></div>
            {people.map((app) => {
              const who = app.volunteer_id;
              const on = !off[who];
              return (
                <article key={app.id} className={`og-one${on ? ' on' : ''}`} onFocus={() => setLooking(who)}>
                  <label>
                    <Face name={names[who]} picture={[app.volunteer_profiles ?? []].flat()[0]?.avatar_url} />
                    <div><h2>{names[who]}</h2><p>{hoursText(hoursOf(app))}</p></div>
                    <input type="checkbox" aria-label={`Give ${names[who]} a certificate`} checked={on} onChange={() => { setLooking(who); setOff((was) => ({ ...was, [who]: on })); }} />
                    <span className="og-tick" aria-hidden="true"><Check size={24} strokeWidth={3.6} /></span>
                  </label>
                  {on && (
                    <div className="og-rate">
                      <b>How did they do?</b>
                      <Stars label={`Rate ${names[who]}`} value={stars[who] ?? 0} onChange={(value) => { setLooking(who); setStars((was) => ({ ...was, [who]: was[who] === value ? 0 : value })); }} />
                      {!!stars[who] && <textarea rows={2} maxLength={500} aria-label={`A few words about ${names[who]}`} placeholder="She was early and kept the children calm." value={words[who] ?? ''} onChange={(e) => setWords((was) => ({ ...was, [who]: e.target.value }))} />}
                      <label className="gp-field"><span>Name on the certificate</span><input type="text" maxLength={80} value={names[who]} onChange={(e) => setNames((was) => ({ ...was, [who]: e.target.value }))} /></label>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
          <aside>
            <DesignPicker design={design} colour={colour} onDesign={setDesign} onColour={setColour} words={{ name: names[shown.volunteer_id]?.trim() || 'Their name', org: org.name ?? '', logo: org.logo_url, gig: gig.title, day: certificateDay(gig), hours: hoursOf(shown), signer: signer.trim(), role: role.trim() }} />
            <div className="cp-sign">
              {signing ? (
                <>
                  <div>
                    <label className="gp-field"><span>Who signs it?</span><input type="text" autoFocus maxLength={60} value={signer} onChange={(e) => setSigner(e.target.value)} placeholder="Adaeze Nwosu" /></label>
                    <label className="gp-field"><span>What they do</span><input type="text" maxLength={60} value={role} onChange={(e) => setRole(e.target.value)} placeholder="Programme lead" /></label>
                  </div>
                  <p>Only use someone who said yes.</p><button type="button" className="gp-btn small" onClick={() => setSigning(false)}>Done</button>
                </>
              ) : (
                <><p>{signer.trim() ? <>Signed by <b>{signer.trim()}</b>{role.trim() && `, ${role.trim()}`}</> : 'Add a name to sign it. It looks more official.'}</p><button type="button" className="gp-btn small light" onClick={() => setSigning(true)}>{signer.trim() ? 'Change' : 'Add a name'}</button></>
              )}
            </div>
            <div className="og-logo">
              <i className="og-mark" style={org.logo_url ? { backgroundImage: `url(${org.logo_url})` } : undefined}>{org.logo_url ? '' : org.name?.slice(0, 2).toUpperCase()}</i>
              <span>{org.logo_url ? 'Your logo goes on every one.' : 'Add your logo so people know it’s from you.'}</span>
              <label className="gp-btn small light og-file">{adding ? 'Adding' : org.logo_url ? 'Change' : 'Add logo'}<input type="file" accept="image/*" aria-label="Your logo" disabled={adding} onChange={(e) => void addLogo(e)} /></label>
            </div>
          </aside>
        </div>
      )}
      {people.length > 0 && <div className="og-go"><div role="status"><b>{certificates(going.length)}</b><small>{DESIGNS.find((one) => one.id === design)?.name}, {colourName(colour, fromLogo).toLowerCase()}</small></div><button type="button" className="gp-btn mint" disabled={busy || !going.length} onClick={() => void give()}>{busy ? 'Giving' : 'Give'}</button></div>}
    </div>
  );
};

export default IssueCertificates;
