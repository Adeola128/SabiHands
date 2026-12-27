import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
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
  const [activeTab, setActiveTab] = useState<'profile' | 'contact' | 'verification'>(() =>
    new URLSearchParams(window.location.search).get('tab') === 'verification' ? 'verification' : 'profile');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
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
      setMessage(plain(error, 'We couldn’t save that. Your changes are still here, so try again.'));
      setWrong(true);
    } else {
      setSaved(org);
      forget();
      setMessage(activeTab === 'verification' && org.cac_number.trim() && !verified ? 'We have your CAC number. We’ll check it and email you.' : 'Saved');
      if (org.verification_status === 'rejected' && org.cac_number !== saved?.cac_number) {
        setOrg((was) => ({ ...was, verification_status: 'pending' }));
        setSaved({ ...org, verification_status: 'pending' });
      }
    }
    setSaving(false);
  };


  if (loading) return <LoadingScreen message="Loading settings..." fullScreen={false} />;

  return (
    <>
      
      <aside className="context-col">
        <div className="dash-card">
          <div className="dash-card-padding">
            <h2 className="dash-card-title" style={{ fontSize: '15px', marginBottom: '16px' }}>Settings</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {[
                { id: 'profile', label: 'Organisation Profile', icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg> },
                { id: 'contact', label: 'Contact Details', icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg> },
                { id: 'verification', label: 'Get checked', icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg> },
              ].map(t => (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id as any)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '10px',
                    width: '100%', padding: '10px 12px', borderRadius: '8px', border: 'none',
                    backgroundColor: activeTab === t.id ? 'var(--purple-50)' : 'transparent',
                    color: activeTab === t.id ? 'var(--purple-600)' : 'var(--body)',
                    fontWeight: activeTab === t.id ? 700 : 500, fontSize: '14px', cursor: 'pointer',
                    transition: 'all 0.15s ease', textAlign: 'left',
                  }}
                >
                  {t.icon}
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </aside>

      
      <div className="main-content">
        <div className="dash-card">
          <div className="dash-card-header">
            <h2 className="dash-card-title">
              {activeTab === 'profile' && 'Organisation Profile'}
              {activeTab === 'contact' && 'Contact Details'}
              {activeTab === 'verification' && 'Get checked by Ralvo'}
            </h2>
          </div>

          <div style={{ padding: '24px' }}>
            {message && (
              <div role={wrong ? 'alert' : 'status'} style={{ padding: '12px', backgroundColor: wrong ? 'var(--pink-50)' : 'var(--teal-50)', color: wrong ? 'var(--pink-700)' : 'var(--teal-700)', borderRadius: '8px', marginBottom: '24px', fontSize: '14px', fontWeight: 600 }}>
                {message}
              </div>
            )}

            <form id="org-form" onSubmit={handleSubmit}>
              {activeTab === 'profile' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '20px', paddingBottom: '20px', borderBottom: '1px solid #D6E8DF' }}>
                    <div style={{ width: '80px', height: '80px', borderRadius: '50%', backgroundColor: 'var(--purple-100)', color: 'var(--purple-700)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '24px', fontFamily: 'var(--display)', overflow: 'hidden' }}>
                      {org.logo_url ? (
                        <img src={org.logo_url} alt="Logo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : (
                        org.name ? org.name.substring(0, 2).toUpperCase() : 'ORG'
                      )}
                    </div>
                    <div>
                      <label style={{ display: 'inline-block', padding: '8px 16px', backgroundColor: 'var(--white)', border: '1.5px solid #D6E8DF', borderRadius: '8px', fontWeight: 600, fontSize: '13px', cursor: 'pointer', color: 'var(--ink)' }}>
                        {uploadingLogo ? 'Uploading...' : 'Upload Logo'}
                        <input type="file" accept="image/*" style={{ display: 'none' }} onChange={async (e) => {
                          if (e.target.files && e.target.files[0]) {
                            setUploadingLogo(true);
                            try {
                              const url = await uploadImage(e.target.files[0], 'org-logos');
                              setOrg(prev => ({ ...prev, logo_url: url }));
                            } catch (err: any) {
                              setMessage(plain(err));
                              setWrong(true);
                            } finally {
                              setUploadingLogo(false);
                            }
                          }
                        }} disabled={uploadingLogo} />
                      </label>
                      <div style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '8px' }}>JPG, PNG or GIF. Max size 2MB.</div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '20px', paddingBottom: '20px', borderBottom: '1px solid #D6E8DF' }}>
                    <div style={{ flex: 1 }}>
                      <label className="premium-label" style={{ marginBottom: '8px', display: 'block' }}>Cover Image</label>
                      {org.cover_url ? (
                        <div style={{ width: '100%', height: '120px', borderRadius: '12px', backgroundImage: `url(${org.cover_url})`, backgroundSize: 'cover', backgroundPosition: 'center', marginBottom: '12px' }} />
                      ) : (
                        <div style={{ width: '100%', height: '120px', borderRadius: '12px', backgroundColor: '#F3FBF7', border: '1.5px dashed #B4D2C5', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '12px', color: 'var(--muted)', fontSize: '13px' }}>No cover image uploaded</div>
                      )}
                      <label style={{ display: 'inline-block', padding: '8px 16px', backgroundColor: 'var(--white)', border: '1.5px solid #D6E8DF', borderRadius: '8px', fontWeight: 600, fontSize: '13px', cursor: 'pointer', color: 'var(--ink)' }}>
                        {uploadingCover ? 'Uploading...' : 'Upload Cover Image'}
                        <input type="file" accept="image/*" style={{ display: 'none' }} onChange={async (e) => {
                          if (e.target.files && e.target.files[0]) {
                            setUploadingCover(true);
                            try {
                              const url = await uploadImage(e.target.files[0], 'org-covers');
                              setOrg(prev => ({ ...prev, cover_url: url }));
                            } catch (err: any) {
                              setMessage(plain(err));
                              setWrong(true);
                            } finally {
                              setUploadingCover(false);
                            }
                          }
                        }} disabled={uploadingCover} />
                      </label>
                    </div>
                  </div>

                  <div className="premium-form-group">
                    <label className="premium-label">Organisation Name</label>
                    <input name="name" className="premium-input" value={org.name} onChange={handleChange} required />
                  </div>

                  <div className="premium-form-group">
                    <label className="premium-label">Organisation Type</label>
                    <select aria-label="Organisation type" className="premium-input" value={kind.shown} onChange={e => setOrg(prev => ({ ...prev, org_type: kind.choose(e.target.value) }))}>
                      <option value="">Select Type...</option>
                      {ORG_TYPES.map(one => <option key={one.value} value={one.value}>{one.label}</option>)}
                      <option value="Non-Profit">Non-profit</option>
                      <option value={OWN}>Something else</option>
                    </select>
                    <OwnChoice own={kind} label="What kind of organisation are you?" placeholder="Cooperative" onChange={value => setOrg(prev => ({ ...prev, org_type: value }))} />
                  </div>

                  <div className="premium-form-group">
                    <label className="premium-label">About the Organization (Bio)</label>
                    <textarea name="bio" className="premium-input" value={org.bio} onChange={handleChange} placeholder="Describe your organisation's mission and impact..." />
                  </div>
                  
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '16px' }}>
                    <button type="submit" className="btn-primary" disabled={saving}>
                      {saving ? 'Saving...' : 'Save Profile'}
                    </button>
                  </div>
                </div>
              )}

              {activeTab === 'contact' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  <p style={{ margin: 0, fontSize: '15px', lineHeight: 1.5, color: '#3B4468' }}>Only you and the Ralvo team see your email and phone. Volunteers reach you through Messages. Your website and state show on your public page.</p>
                  <div className="grid-2col" style={{ gap: '24px' }}>
                    <div className="premium-form-group">
                      <label className="premium-label">Contact Email</label>
                      <input type="email" name="contact_email" className="premium-input" value={org.contact_email} onChange={handleChange} placeholder="hello@yourorg.org" />
                    </div>
                    <div className="premium-form-group">
                      <label className="premium-label">Contact Phone</label>
                      <input type="tel" name="contact_phone" className="premium-input" value={org.contact_phone} onChange={handleChange} placeholder="+234..." />
                    </div>
                  <Link to="/emails" style={{ color: 'var(--ink)', fontWeight: 700 }}>Choose what we email you</Link>
                  </div>

                  <div className="premium-form-group">
                    <label className="premium-label">Website URL</label>
                    <input type="url" name="website" className="premium-input" value={org.website} onChange={handleChange} placeholder="https://www.yourorg.org" />
                  </div>

                  <div className="premium-form-group">
                    <label className="premium-label">Physical Location (State)</label>
                    <select name="location" className="premium-input" value={org.location} onChange={handleChange} required>
                      <option value="">Select a state...</option>
                      {/* Joining asks for a town, so keep whatever they typed there */}
                      {(saved?.location || org.location) && !NIGERIA_STATES.includes(saved?.location || org.location) && <option value={saved?.location || org.location}>{saved?.location || org.location}</option>}
                      {NIGERIA_STATES.map(state => (
                        <option key={state} value={state}>{state}</option>
                      ))}
                    </select>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '16px' }}>
                    <button type="submit" className="btn-primary" disabled={saving}>
                      {saving ? 'Saving...' : 'Save Contact Info'}
                    </button>
                  </div>
                </div>
              )}

              {activeTab === 'verification' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  {verified ? (
                    <div style={{ padding: '16px', backgroundColor: 'var(--teal-50)', borderRadius: '12px', display: 'flex', alignItems: 'flex-start', gap: '16px', border: '1px solid var(--teal-200)' }}>
                      <div style={{ color: 'var(--teal-600)', marginTop: '2px' }}>
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                      </div>
                      <div>
                        <h3 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--teal-900)', margin: '0 0 4px' }}>Your Organisation is Verified</h3>
                        <p style={{ fontSize: '13px', color: 'var(--teal-900)', margin: 0, opacity: 0.8 }}>We checked your details. Volunteers see a Verified mark beside your name.</p>
                      </div>
                    </div>
                  ) : (
                    <div style={{ padding: '16px', backgroundColor: '#FFF8E7', borderRadius: '12px', display: 'flex', alignItems: 'flex-start', gap: '16px', border: '1px solid #F6E0A6' }}>
                      <div style={{ color: '#D97706', marginTop: '2px' }}>
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                      </div>
                      <div>
                        <h3 style={{ fontSize: '15px', fontWeight: 700, color: '#92400E', margin: '0 0 4px' }}>{org.verification_status === 'rejected' ? 'We couldn’t check you yet' : 'We haven’t checked you yet'}</h3>
                        <p style={{ fontSize: '13px', color: '#92400E', margin: 0, opacity: 0.8 }}>{org.verification_status === 'rejected' && why ? `${why} Fix it here and send it again.` : 'We check everyone before their gigs go out. Choose the way that fits you.'}</p>
                      </div>
                    </div>
                  )}

                  {!verified && (
                    <div className="gp-picks" role="radiogroup" aria-label="How should we check you?">
                      {([['cac', 'We have a CAC number', 'NGOs, companies and registered groups'], ['letter', 'We don’t have one', 'Clubs, CDS groups and community groups. Send a letter instead']] as const).map(([value, label, hint]) => (
                        <label key={value} className={`gp-pick${way === value ? ' on' : ''}`} style={{ position: 'relative' }}><input type="radio" name="how" checked={way === value} onChange={() => { setHow(value); setMessage(''); }} /><span style={{ display: 'grid' }}>{label}<small>{hint}</small></span></label>
                      ))}
                    </div>
                  )}
                  {(verified || way === 'cac') && (
                    <>
                      <div className="premium-form-group">
                        <label className="premium-label" htmlFor="cac_number">CAC number</label>
                        <input id="cac_number" name="cac_number" className="premium-input" value={org.cac_number} onChange={handleChange} placeholder="RC 1234567" />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                        <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Saving...' : verified ? 'Save' : 'Send it to Ralvo'}</button>
                      </div>
                    </>
                  )}
                </div>
              )}

            </form>
            {activeTab === 'verification' && !verified && way === 'letter' && user && <div style={{ marginTop: 20 }}><GroupProof key={proof?.sent_at ?? 'new'} userId={user.id} name={org.name} proof={proof} onSent={(sent) => { setProof(sent); setOrg((was) => ({ ...was, verification_status: 'pending' })); setSaved((was) => was && { ...was, verification_status: 'pending' }); }} /></div>}
            {changed && <Unsaved form="org-form" saving={saving} undo={() => saved && setOrg(saved)} />}
          </div>
        </div>
      </div>
    </>
  );
};

export default OrgSettings;

