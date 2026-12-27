import React from 'react';
import QrCode from '../QrCode';

/** The certificate as it will look. Everything is sized from its width, so it stays right on a phone. */
const CertPreview: React.FC<{ name: string; org: string; logo?: string | null; title: string; hours: string }> = ({ name, org, logo, title, hours }) => (
  <div className="og-cert" role="img" aria-label={`Certificate for ${name}, ${hours}`}>
<div style={{ backgroundColor: '#ffffff', position: 'relative', border: '1px solid #D6E8DF', borderRadius: '0.74cqw', boxShadow: '0 20px 40px -10px rgba(11, 18, 56, 0.15)', overflow: 'hidden', aspectRatio: '1.414 / 1', display: 'flex', flexDirection: 'column', fontSize: '1.77cqw' }}>
                        
                        {/* Top-left Geometric Banner */}
                        <div style={{ position: 'absolute', top: 0, left: '5%', width: '15%', height: '45%', zIndex: 0 }}>
                           <svg viewBox="0 0 100 200" preserveAspectRatio="none" style={{ width: '100%', height: '100%' }}>
                             <polygon points="0,0 100,0 100,160 50,200 0,160" fill="var(--purple-900)" />
                             <polygon points="100,140 100,180 80,160" fill="#2BFFA0" />
                           </svg>
                        </div>
                        {/* Bottom-right Geometric Shape */}
                        <div style={{ position: 'absolute', bottom: 0, right: 0, width: '20%', height: '25%', zIndex: 0 }}>
                           <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ width: '100%', height: '100%' }}>
                             <polygon points="100,0 100,100 0,100" fill="#2BFFA0" />
                           </svg>
                        </div>
                        
                        {/* Header: Logos */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', zIndex: 1, padding: '5% 5% 2% 22%', marginBottom: 'auto', position: 'relative' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '1.48cqw' }}>
                             {logo ? (
                               <img src={logo} alt="Org Logo" style={{ maxWidth: '5.55cqw', maxHeight: '5.55cqw', objectFit: 'contain' }} />
                             ) : (
                               <div style={{ width: '5.55cqw', height: '5.55cqw', backgroundColor: 'var(--purple-50)', borderRadius: '0.74cqw', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--purple-700)', fontWeight: 700, fontSize: '1.48cqw' }}>
                                 {org.substring(0,2).toUpperCase()}
                               </div>
                             )}
                             <span style={{ fontSize: '1.62cqw', fontWeight: 600, color: 'var(--ink)' }}>{org}</span>
                          </div>
                          
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.74cqw' }}>
                             <QrCode text="https://www.ralvo.com.ng/verify" label="The code goes here" style={{ width: '7.40cqw', height: '7.40cqw' }} />
                          </div>
                        </div>

                        {/* Title Section */}
                        <div style={{ padding: '0 5% 0 22%', zIndex: 1, position: 'relative' }}>
                          <p style={{ fontFamily: 'var(--display)', fontSize: '2.66cqw', color: 'var(--purple-900)', margin: '0 0 0.74cqw', letterSpacing: '0.05em', fontWeight: 600, textTransform: 'uppercase' }}>Certificate of volunteer service</p>
                        </div>

                        {/* Body Content */}
                        <div style={{ zIndex: 1, display: 'flex', flexDirection: 'column', padding: '2% 5% 2% 22%', position: 'relative' }}>
                          <p style={{ color: 'var(--muted)', fontSize: '1.62cqw', margin: '0 0 0.74cqw', fontWeight: 500 }}>This is to acknowledge</p>
                          
                          <div style={{ fontFamily: 'var(--display)', fontSize: '4.72cqw', color: 'var(--ink)', fontWeight: 600, paddingBottom: '0.74cqw', marginBottom: '1.48cqw', borderBottom: '1px solid #D6E8DF', textAlign: 'left' }}>
                            {name}
                          </div>
                          
                          <p style={{ color: 'var(--muted)', fontSize: '1.62cqw', margin: '0 0 0.37cqw', fontWeight: 500 }}>has successfully completed</p>
                          <div style={{ fontSize: '2.21cqw', color: 'var(--ink)', fontWeight: 600, marginBottom: '0.37cqw', textTransform: 'uppercase' }}>{title}</div>
                          <p style={{ color: 'var(--muted)', fontSize: '1.33cqw', margin: '0 0 1.48cqw', fontWeight: 500 }}>by completing all required volunteer service hours with {org}.</p>
                          
                          <div style={{ borderBottom: '1px solid #D6E8DF', paddingBottom: '0.74cqw', marginBottom: '1.48cqw', display: 'flex', alignItems: 'center' }}>
                             <span style={{ fontSize: '1.33cqw', fontWeight: 600, color: 'var(--ink)' }}>SERVICE HOURS: {hours.toUpperCase()}.</span>
                          </div>
                        </div>

                        {/* Footer */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', zIndex: 1, padding: '0 5% 5% 22%', marginTop: 'auto', position: 'relative' }}>
                          <div style={{ flex: 1, textAlign: 'left' }}>
                            <div style={{ fontSize: '1.62cqw', fontWeight: 700, color: 'var(--ink)' }}>Authorized by Ralvo</div>
                            <div style={{ fontSize: '1.33cqw', color: 'var(--muted)' }}>Verification Partner</div>
                          </div>
                          
                          <div style={{ flex: 1, textAlign: 'center' }}>
                            <div style={{ fontSize: '1.62cqw', fontWeight: 700, color: 'var(--ink)' }}>{new Date().toLocaleDateString('en-NG', { day: 'numeric', month: 'long', year: 'numeric' }).toUpperCase()}</div>
                            <div style={{ fontSize: '1.33cqw', color: 'var(--muted)' }}>Issue Date</div>
                          </div>
                          
                          <div style={{ flex: 1, textAlign: 'right' }}>
                            <div style={{ fontSize: '1.62cqw', fontWeight: 700, color: 'var(--ink)' }}>SH-········</div>
                            <div style={{ fontSize: '1.33cqw', color: 'var(--muted)' }}>Certificate ID</div>
                          </div>
                        </div>
</div>
  </div>
);
export default CertPreview;
