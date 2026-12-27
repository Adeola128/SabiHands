import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { Check } from 'lucide-react';
import { img } from '../../redesign/helpers';
import '../../redesign/gigpage.css';
import './org.css';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../lib/supabase';
import { useDraft } from '../../lib/draft';
import { plain } from '../../lib/plain';
import Unsaved from '../../components/Unsaved';
import { uploadImage } from '../../lib/uploadImage';
import { ORG_TYPES } from '../../lib/choices';
import { OWN, OwnChoice, useOwnChoice } from '../../components/OwnChoice';
import { NIGERIA_STATES } from '../../utils/constants';
import { myOrganisation } from '../../lib/myOrg';
import GroupProof from '../../components/GroupProof';
import type { Proof } from '../../components/GroupProof';
import { checkCac } from '../../lib/cac';
import LoadingScreen from '../../components/LoadingScreen';

const OrgSettings: React.FC = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'profile' | 'contact' | 'verification'>(() => {
    const tab = new URLSearchParams(window.location.search).get('tab');
    return tab === 'verification' || tab === 'contact' ? tab : 'profile';
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<'' | 'logo_url' | 'cover_url'>('');
  const [message, setMessage] = useState('');
  const [wrong, setWrong] = useState(false);
  const [why, setWhy] = useState('');

  // Form State
  const [org, setOrg] = useState({
    name: '',
    bio: '',
    org_type: '',
    website: '',
    contact_email: '',
    contact_phone: '',
    location: '',
    logo_url: '',
    cover_url: '',
    cac_number: '',
    verification_status: 'pending'
  });

  useEffect(() => {
    if (!user) return;
    
    const fetchOrg = async () => {
      const { data, error } = await myOrganisation();
      if (error) return; // the page says it didn’t load: an empty form here could wipe the page

      if (data) {
        const now = {
          name: data.name || '',
          bio: data.bio || '',
          org_type: data.org_type || '',
          website: data.website || '',
          contact_email: data.contact_email || user.email || '',
          contact_phone: data.contact_phone || '',
          location: data.location || '',
          logo_url: data.logo_url || '',
          cover_url: data.cover_url || '',
          cac_number: data.cac_number || '',
          verification_status: data.verification_status || 'pending'
        };
        setOrg(now);
        setSaved(now);
        setProof(data.proof ?? null);
        setWhy(data.rejection_reason || '');
      } else {
        // Create if missing from metadata
        const metadata = user.user_metadata || {};
        const newOrg = {
          user_id: user.id,
          name: metadata.full_name || '',
          org_type: metadata.org_type || '',
        };
        await supabase.from('organizations').insert(newOrg);
        setOrg(prev => {
          const now = { ...prev, ...newOrg };
          setSaved(now);
          return now;
        });
      }
      setLoading(false);
    };

    fetchOrg();
  }, [user]);

  // Changes stay on this device until they are saved or undone, even if the page closes
  const [saved, setSaved] = useState<typeof org | null>(null);
  const changed = !!saved && JSON.stringify(saved) !== JSON.stringify(org);
  const forget = useDraft(saved && user ? `org:${user.id}` : null, changed ? org : null, (kept) => setOrg((now) => ({ ...now, ...kept })));

  const [proof, setProof] = useState<Proof | null>(null);
  /** How they want to be checked. A letter is for groups that aren't registered. */
  const [how, setHow] = useState<'cac' | 'letter' | null>(null);
  const way = how ?? (proof && !org.cac_number ? 'letter' : 'cac');
  const verified = org.verification_status === 'verified';

  const kind = useOwnChoice(org.org_type, [...ORG_TYPES.map(one => one.value), 'Non-Profit']);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setOrg(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const notCac = org.cac_number !== saved?.cac_number ? checkCac(org.cac_number) : '';
    if (notCac) {
      setMessage(notCac);
      setWrong(true);
      return;
    }
    setSaving(true);
    setMessage('');
    setWrong(false);

    const formattedData = {
      name: org.name,
      bio: org.bio,
      org_type: org.org_type,
      website: org.website,
      contact_email: org.contact_email,
      contact_phone: org.contact_phone,
      location: org.location,
      logo_url: org.logo_url,
      cover_url: org.cover_url,
      cac_number: org.cac_number,
    };

    const { error } = await supabase
      .from('organizations')
      .update(formattedData)
      .eq('user_id', user.id);

    if (error) {
      toast.error(plain(error, 'We couldn’t save that. Your changes are still here, so try again.'));
    } else {
      setSaved(org);
      forget();
      if (activeTab === 'verification' && org.cac_number.trim() && !verified) setMessage('We have your CAC number. We’ll check it and email you.');
      else toast.success('Saved');
      if (org.verification_status === 'rejected' && org.cac_number !== saved?.cac_number) {
        setOrg((was) => ({ ...was, verification_status: 'pending' }));
        setSaved({ ...org, verification_status: 'pending' });
      }
    }
    setSaving(false);
  };


  if (loading) return <LoadingScreen message="Loading settings..." fullScreen={false} />;

  const addPicture = async (event: React.ChangeEvent<HTMLInputElement>, field: 'logo_url' | 'cover_url') => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploading(field);
    try {
      const url = await uploadImage(file, field === 'logo_url' ? 'org-logos' : 'org-covers');
      setOrg((was) => ({ ...was, [field]: url }));
    } catch (problem) {
      toast.error(plain(problem));
    } finally {
      setUploading('');
    }
  };
  const open = (tab: typeof activeTab) => { setActiveTab(tab); setMessage(''); };
  const status = verified ? ['Verified', 'good'] : org.verification_status === 'rejected' ? ['Needs a fix', 'warn'] : ['Not checked yet', 'warn'];

  return (
    <div className="gp og">
      <header className="og-top"><h1>Settings</h1><Link className="gp-btn small light" to="/dashboard/organization/profile">See your page</Link></header>
      <div className="og-tabs" role="group" aria-label="Settings">
        {([['profile', 'Your page'], ['contact', 'Contact'], ['verification', 'Get checked']] as const).map(([tab, label]) => <button key={tab} type="button" aria-pressed={activeTab === tab} onClick={() => open(tab)}>{tab === 'verification' && verified ? 'Verified' : label}</button>)}
      </div>
      <div className="og-set">
        {message && <p role={wrong ? 'alert' : 'status'} className={wrong ? 'gp-error' : 'og-ok'}>{message}</p>}
        <form id="org-form" onSubmit={handleSubmit} className="gp-stack">
          {activeTab === 'profile' && (
            <>
              <section className="og-face" aria-label="Your pictures">
                <div className="og-cover" style={{ backgroundImage: `url(${org.cover_url || img('ngo')})` }}><label className="gp-btn small light og-file">{uploading === 'cover_url' ? 'Adding' : 'Change cover'}<input type="file" accept="image/*" aria-label="Cover picture" disabled={!!uploading} onChange={(e) => void addPicture(e, 'cover_url')} /></label></div>
                <div className="og-id">
                  <i className="og-mark" style={org.logo_url ? { backgroundImage: `url(${org.logo_url})` } : undefined}>{org.logo_url ? '' : org.name.slice(0, 2).toUpperCase()}</i>
                  <strong>{org.name || 'Your organisation'}</strong>
                  <label className="gp-btn small light og-file">{uploading === 'logo_url' ? 'Adding' : org.logo_url ? 'Change logo' : 'Add your logo'}<input type="file" accept="image/*" aria-label="Logo" disabled={!!uploading} onChange={(e) => void addPicture(e, 'logo_url')} /></label>
                </div>
              </section>
              <section className="gp-card">
                <div className="gp-field"><label htmlFor="name">Name</label><input type="text" id="name" name="name" maxLength={120} value={org.name} onChange={handleChange} required /></div>
                <div className="gp-field">
                  <label htmlFor="org_type">What kind of organisation?</label>
                  <select id="org_type" value={kind.shown} onChange={(e) => setOrg((was) => ({ ...was, org_type: kind.choose(e.target.value) }))}>
                    <option value="">Choose one</option>
                    {ORG_TYPES.map((one) => <option key={one.value} value={one.value}>{one.label}</option>)}
                    <option value="Non-Profit">Non-profit</option>
                    <option value={OWN}>Something else</option>
                  </select>
                  <OwnChoice own={kind} label="What kind of organisation are you?" placeholder="Cooperative" onChange={(value) => setOrg((was) => ({ ...was, org_type: value }))} />
                </div>
                <div className="gp-field"><label htmlFor="bio">What you do</label><small>Volunteers read this before they apply.</small><textarea id="bio" name="bio" rows={5} maxLength={2000} value={org.bio} onChange={handleChange} placeholder="We run a free reading club for children in Bodija every Saturday." /></div>
              </section>
            </>
          )}

          {activeTab === 'contact' && (
            <>
              <section className="gp-card">
                <div><h2>On your page</h2></div>
                <div className="gp-field">
                  <label htmlFor="location">Where you are</label>
                  <select id="location" name="location" value={org.location} onChange={handleChange} required>
                    <option value="">Choose a state</option>
                    {/* Joining asks for a town, so keep whatever they typed there */}
                    {(saved?.location || org.location) && !NIGERIA_STATES.includes(saved?.location || org.location) && <option value={saved?.location || org.location}>{saved?.location || org.location}</option>}
                    {NIGERIA_STATES.map((state) => <option key={state} value={state}>{state}</option>)}
                  </select>
                </div>
                <div className="gp-field"><label htmlFor="website">Website</label><small>Leave it empty if you don’t have one.</small><input type="url" id="website" name="website" value={org.website} onChange={handleChange} onBlur={() => org.website.trim() && !/^https?:\/\//i.test(org.website) && setOrg((was) => ({ ...was, website: `https://${was.website.trim()}` }))} placeholder="https://www.example.org" /></div>
              </section>
              <section className="gp-card">
                <div><h2>Only for you and Ralvo</h2><p className="gp-soft">Volunteers never see these. They reach you through Messages.</p></div>
                <div className="og-pair">
                  <div className="gp-field"><label htmlFor="contact_email">Email</label><input type="email" id="contact_email" name="contact_email" autoComplete="email" value={org.contact_email} onChange={handleChange} placeholder="hello@example.org" /></div>
                  <div className="gp-field"><label htmlFor="contact_phone">Phone</label><input type="tel" id="contact_phone" name="contact_phone" autoComplete="tel" value={org.contact_phone} onChange={handleChange} placeholder="0803 123 4567" /></div>
                </div>
                <div><Link className="gp-link" style={{ padding: 0 }} to="/emails">Choose what we email you</Link></div>
              </section>
            </>
          )}

          {activeTab === 'verification' && (
            <>
              <section className={`gp-now solo ${verified ? 'you' : 'warn'}`}><div>
                <span className="gp-tag">{status[0]}</span>
                <h2>{verified ? 'You’re verified' : org.verification_status === 'rejected' ? 'We couldn’t check you yet' : 'Let’s get you verified'}</h2>
                <div className="gp-now-text"><p>{verified ? 'We checked your details. Volunteers see a Verified mark beside your name.' : org.verification_status === 'rejected' && why ? `${why} Fix it here and send it again.` : 'We check everyone before their gigs go out, so volunteers know you’re real. Choose the way that fits you.'}</p></div>
              </div></section>
              {!verified && (
                <div className="gp-picks" role="radiogroup" aria-label="How should we check you?">
                  {([['cac', 'We have a CAC number', 'NGOs, companies and registered groups'], ['letter', 'We don’t have one', 'Clubs, CDS groups and community groups. Send a letter instead']] as const).map(([value, label, hint]) => (
                    <label key={value} className={`gp-pick${way === value ? ' on' : ''}`} style={{ position: 'relative' }}><span style={{ display: 'grid' }}>{label}<small>{hint}</small></span><input type="radio" name="how" checked={way === value} onChange={() => { setHow(value); setMessage(''); }} />{way === value && <Check size={21} strokeWidth={3.2} aria-hidden="true" />}</label>
                  ))}
                </div>
              )}
              {(verified ? !!org.cac_number : way === 'cac') && (
                <section className="gp-card">
                  <div className="gp-field"><label htmlFor="cac_number">CAC number</label><input type="text" id="cac_number" name="cac_number" value={org.cac_number} onChange={handleChange} placeholder="RC 1234567" /></div>
                  {!verified && <button type="submit" className="gp-btn" disabled={saving}>{saving ? 'Sending' : 'Send it to Ralvo'}</button>}
                </section>
              )}
            </>
          )}
        </form>
            {activeTab === 'verification' && !verified && way === 'letter' && user && <div style={{ marginTop: 20 }}><GroupProof key={proof?.sent_at ?? 'new'} userId={user.id} name={org.name} proof={proof} onSent={(sent) => { setProof(sent); setOrg((was) => ({ ...was, verification_status: 'pending' })); setSaved((was) => was && { ...was, verification_status: 'pending' }); }} /></div>}
        {changed && (activeTab !== 'verification' || verified) && <Unsaved form="org-form" saving={saving} undo={() => saved && setOrg(saved)} />}
      </div>
    </div>
  );
};

export default OrgSettings;
