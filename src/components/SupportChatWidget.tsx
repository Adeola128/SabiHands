import React, { useState } from 'react';
import { useLocation, Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { sendMessage } from '../lib/contact';

const EXCLUDED_ROUTES = [
  '/login', '/signup', '/forgot-password', '/reset-password',
  '/dashboard/messages', '/verify-contact', '/onboarding', '/hq-login', '/hq', '/join-team'
];

const THEME_COLOR = '#0B1238';

// Reusable SVG Icons
const Icons = {
  Send: () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginLeft: '2px' }}><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>,
  Message: () => <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path></svg>,
  Close: () => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>,
  CloseSmall: () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>,
  Hide: () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"></path><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"></path><line x1="2" y1="2" x2="22" y2="22"></line></svg>,
  Back: () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>,
  User: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>,
  SupportAvatar: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"></path><path d="M2 12h20"></path></svg>,
  MenuIcon: () => <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: 'white' }}><circle cx="12" cy="12" r="10"></circle><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"></path><path d="M2 12h20"></path></svg>,
  ChevronRight: () => <svg style={{ marginLeft: 'auto', color: '#5B6485' }} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>,
  ExternalLink: () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#5B6485" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>,
  AlertTriangle: () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#EF4444" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>,
  
  // Topic Icons
  Onboarding: () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#1E2F86" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>,
  Billing: () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0B7A4B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="5" width="20" height="14" rx="2" ry="2"></rect><line x1="2" y1="10" x2="22" y2="10"></line></svg>,
  TechSupport: () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#1E2F86" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>,
  GettingStarted: () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#F59E0B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>,
  UsingPlatform: () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#1E2F86" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"></polygon><polyline points="2 17 12 22 22 17"></polyline><polyline points="2 12 12 17 22 12"></polyline></svg>,
};

const SupportChatWidget: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [about, setAbout] = useState('Help');
  const [currentView, setCurrentView] = useState<'menu' | 'chat'>('menu');
  const [text, setText] = useState('');
  const [state, setState] = useState<'writing' | 'sending' | 'sent' | 'failed'>('writing');
  const { user } = useAuth();
  const location = useLocation();

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!text.trim() || !user?.email) return;
    setState('sending');
    try {
      await sendMessage({
        name: user.user_metadata?.full_name || user.email,
        email: user.email,
        topic: user.user_metadata?.role === 'organization' ? 'org_support' : 'volunteer_support',
        message: `${about}: ${text}`,
      });
      setText('');
      setState('sent');
    } catch (error) {
      console.error('Could not send the message', error);
      setState('failed');
    }
  };

  const handleHideWidget = () => {
    setIsOpen(false);
  };

  // Public pages point to /contact instead: messages typed here are only kept in the visitor's own browser
  const isExcludedRoute = !location.pathname.startsWith('/dashboard') || EXCLUDED_ROUTES.some(route => location.pathname.startsWith(route));

  if (isExcludedRoute) {
    return null;
  }

  return (
    <>
      <style>
        {`
          .support-btn:hover {
            transform: scale(1.05) translateY(-5px) !important;
            box-shadow: 0 15px 30px -5px rgba(11, 18, 56, 0.4) !important;
          }
          .chat-bubble-user {
            border-bottom-right-radius: 4px !important;
          }
          .chat-bubble-support {
            border-bottom-left-radius: 4px !important;
          }
          .menu-item:hover {
            background-color: #F3FBF7 !important;
            transform: translateX(4px);
          }
          .quick-reply-btn:hover {
            background-color: #F3FBF7;
            border-color: ${THEME_COLOR};
          }
          
          /* Custom scrollbar for chat area to make it cleaner and stop background scrolling */
          .chat-scroll-area {
            overscroll-behavior: contain;
            -webkit-overflow-scrolling: touch;
          }
          .chat-scroll-area::-webkit-scrollbar {
            width: 6px;
          }
          .chat-scroll-area::-webkit-scrollbar-track {
            background: transparent;
          }
          .chat-scroll-area::-webkit-scrollbar-thumb {
            background: #D6E8DF;
            border-radius: 10px;
          }
          .chat-scroll-area::-webkit-scrollbar-thumb:hover {
            background: #5B6485;
          }
        `}
      </style>

      {/* Floating Button */}
      <div
        className="support-open"
        style={{
          position: 'fixed',
          bottom: '24px',
          right: '24px',
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          transition: 'transform 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275)',
          transform: isOpen ? 'scale(0)' : 'scale(1)',
          pointerEvents: isOpen ? 'none' : 'auto',
        }}
      >
        <button 
          className="support-btn"
          onClick={() => { setIsOpen(true); setCurrentView('menu'); }}
          style={{
            width: '60px',
            height: '60px',
            borderRadius: '50%',
            backgroundColor: THEME_COLOR,
            color: 'white',
            border: 'none',
            boxShadow: '0 10px 25px -5px rgba(11, 18, 56, 0.3)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275)',
          }}
          title="Get help"
        >
          <Icons.Message />
        </button>
      </div>

      {/* Main Widget Container */}
      <div 
        style={{
          position: 'fixed',
          bottom: '24px',
          right: '24px',
          width: '360px',
          height: '620px',
          maxWidth: 'calc(100vw - 48px)',
          maxHeight: 'calc(100vh - 48px)',
          backgroundColor: currentView === 'menu' ? THEME_COLOR : '#F3FBF7',
          borderRadius: '24px',
          boxShadow: '0 25px 50px -12px rgba(11, 18, 56, 0.25), 0 0 0 1px rgba(11, 18, 56, 0.05)',
          zIndex: 10000,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          transition: 'opacity 0.3s ease, transform 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275), background-color 0.3s ease',
          opacity: isOpen ? 1 : 0,
          transform: isOpen ? 'translateY(0) scale(1)' : 'translateY(40px) scale(0.9)',
          pointerEvents: isOpen ? 'auto' : 'none',
          overscrollBehavior: 'contain',
        }}
        onWheel={(e) => e.stopPropagation()}
        onTouchMove={(e) => e.stopPropagation()}
      >
        {/* --- MENU VIEW --- */}
        {currentView === 'menu' && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '24px', overflowY: 'auto' }}>
            {/* Menu Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', color: 'white' }}>
              <Icons.MenuIcon />
              <div style={{ display: 'flex', gap: '8px' }}>
                <button 
                  onClick={handleHideWidget}
                  title="Close"
                  style={{ background: 'transparent', border: 'none', color: 'rgba(255,255,255,0.7)', cursor: 'pointer', padding: '8px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s' }}
                  onMouseOver={(e) => { e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.1)'; e.currentTarget.style.color = 'white'; }}
                  onMouseOut={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; e.currentTarget.style.color = 'rgba(255,255,255,0.7)'; }}
                >
                  <Icons.Hide />
                </button>
                <button 
                  onClick={() => setIsOpen(false)}
                  title="Close Window"
                  style={{ background: 'rgba(255,255,255,0.1)', border: 'none', color: 'white', cursor: 'pointer', padding: '8px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'background-color 0.2s' }}
                  onMouseOver={(e) => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.2)'}
                  onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.1)'}
                >
                  <Icons.CloseSmall />
                </button>
              </div>
            </div>
            
            <h2 style={{ color: 'white', fontFamily: 'var(--display)', fontSize: '24px', fontWeight: 700, margin: '24px 0 8px 0', letterSpacing: '-0.02em' }}>
              Need help?
            </h2>
            <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: '15px', margin: '0 0 32px 0', flexShrink: 0 }}>
              Send a message or read the answers people ask for most.
            </p>

            <div className="chat-scroll-area" style={{ display: 'flex', flexDirection: 'column', gap: '16px', overflowY: 'auto', paddingRight: '4px', paddingBottom: '20px', overscrollBehavior: 'contain' }}>
              {/* Chat Card */}
              <div style={{ backgroundColor: 'white', borderRadius: '16px', overflow: 'hidden', boxShadow: '0 4px 6px -1px rgba(11, 18, 56, 0.1)', flexShrink: 0 }}>
                <div style={{ padding: '16px', fontWeight: 600, fontSize: '16px', color: '#0B1238', borderBottom: '1px solid #F3FBF7' }}>
                  Send us a message
                </div>
                <div>
                  {[
                    { label: 'Something is wrong or unsafe', icon: <Icons.AlertTriangle /> },
                    { label: 'Getting started', icon: <Icons.Onboarding /> },
                    { label: 'Plans and payments', icon: <Icons.Billing /> },
                    { label: 'Something isn’t working', icon: <Icons.TechSupport /> }
                  ].map(item => (
                    <div 
                      key={item.label}
                      className="menu-item"
                      onClick={() => { setAbout(item.label); setState('writing'); setCurrentView('chat'); }}
                      style={{ padding: '16px', display: 'flex', alignItems: 'center', gap: '16px', cursor: 'pointer', borderBottom: '1px solid #F3FBF7', transition: 'all 0.2s', backgroundColor: 'white' }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '32px', height: '32px', borderRadius: '8px', backgroundColor: '#F3FBF7' }}>
                        {item.icon}
                      </div>
                      <span style={{ fontSize: '15px', color: '#3B4468', fontWeight: 500 }}>{item.label}</span>
                      <Icons.ChevronRight />
                    </div>
                  ))}
                </div>
              </div>

              {/* KB Card */}
              <div style={{ backgroundColor: 'white', borderRadius: '16px', overflow: 'hidden', boxShadow: '0 4px 6px -1px rgba(11, 18, 56, 0.1)', flexShrink: 0 }}>
                <div style={{ padding: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #F3FBF7' }}>
                  <div style={{ fontWeight: 600, fontSize: '16px', color: '#0B1238' }}>Quick answers</div>
                  <Icons.ExternalLink />
                </div>
                <div>
                  {[
                    { label: 'Getting started', icon: <Icons.GettingStarted /> },
                    { label: 'Using Ralvo', icon: <Icons.UsingPlatform /> },
                    { label: 'Your account', icon: <Icons.Billing /> } // Reused Billing icon
                  ].map(item => (
                    <div 
                      key={item.label}
                      className="menu-item"
                      onClick={() => window.location.href = '/faq'}
                      style={{ padding: '16px', display: 'flex', alignItems: 'center', gap: '16px', cursor: 'pointer', borderBottom: '1px solid #F3FBF7', transition: 'all 0.2s', backgroundColor: 'white' }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '32px', height: '32px', borderRadius: '8px', backgroundColor: '#F3FBF7' }}>
                        {item.icon}
                      </div>
                      <span style={{ fontSize: '15px', color: '#3B4468', fontWeight: 500 }}>{item.label}</span>
                    </div>
                  ))}
                  <div 
                    onClick={() => window.location.href = '/faq'}
                    className="menu-item"
                    style={{ padding: '16px', textAlign: 'center', color: '#1E2F86', fontSize: '14px', fontWeight: 600, cursor: 'pointer', transition: 'background-color 0.2s', backgroundColor: 'white' }}>
                    See all the questions
                  </div>
                </div>
              </div>

              {/* Contact Card */}
              <div 
                className="menu-item"
                onClick={() => window.location.href = '/contact'}
                style={{ backgroundColor: 'white', borderRadius: '16px', padding: '18px 16px', fontWeight: 600, fontSize: '16px', color: '#0B1238', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', boxShadow: '0 4px 6px -1px rgba(11, 18, 56, 0.1)', transition: 'all 0.2s', flexShrink: 0 }}
              >
                Contact us
                <Icons.ChevronRight />
              </div>
            </div>
            
            <div style={{ textAlign: 'center', marginTop: 'auto', fontSize: '12px', color: 'rgba(255,255,255,0.5)', paddingTop: '10px', flexShrink: 0 }}>
              Powered by <span style={{ fontWeight: 600, color: 'white' }}>Ralvo</span>
            </div>
          </div>
        )}

        {/* --- CHAT VIEW --- */}
        {currentView === 'chat' && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', backgroundColor: '#F3FBF7', height: '100%' }}>
            {/* Header */}
            <div style={{ 
              backgroundColor: THEME_COLOR, 
              padding: '20px', 
              color: 'white', 
              display: 'flex', 
              alignItems: 'center',
              justifyContent: 'space-between',
              borderBottomLeftRadius: '24px',
              borderBottomRightRadius: '24px',
              boxShadow: '0 4px 10px rgba(11, 18, 56, 0.1)',
              position: 'relative',
              zIndex: 2,
              flexShrink: 0
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <button 
                  onClick={() => setCurrentView('menu')}
                  title="Back to Menu"
                  style={{ background: 'rgba(255,255,255,0.1)', border: 'none', color: 'white', cursor: 'pointer', padding: '8px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'background-color 0.2s' }}
                  onMouseOver={(e) => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.2)'}
                  onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.1)'}
                >
                  <Icons.Back />
                </button>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '16px' }}>{about}</div>
                  <div style={{ fontSize: '13px', opacity: 0.8, marginTop: '2px' }}>
                    We answer by email
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button 
                  onClick={handleHideWidget}
                  title="Close"
                  style={{ background: 'transparent', border: 'none', color: 'rgba(255,255,255,0.7)', cursor: 'pointer', padding: '8px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s' }}
                  onMouseOver={(e) => { e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.1)'; e.currentTarget.style.color = 'white'; }}
                  onMouseOut={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; e.currentTarget.style.color = 'rgba(255,255,255,0.7)'; }}
                >
                  <Icons.Hide />
                </button>
              </div>
            </div>

            <div className="chat-scroll-area" style={{ flex: 1, padding: '24px 20px', overflowY: 'auto' }}>
              {state === 'sent' ? (
                <div role="status" style={{ padding: '22px', borderRadius: '18px', background: '#2BFFA0', color: '#0B1238' }}>
                  <strong style={{ display: 'block', fontSize: '18px', marginBottom: '6px' }}>We got it.</strong>
                  <span style={{ fontSize: '15px', lineHeight: 1.5 }}>We’ll write back to {user?.email}.</span>
                </div>
              ) : (
                <form onSubmit={send} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <label htmlFor="help-text" style={{ fontSize: '15px', fontWeight: 600, color: '#0B1238' }}>What happened?</label>
                  <textarea
                    id="help-text"
                    rows={7}
                    maxLength={3500}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    style={{ padding: '14px 16px', borderRadius: '14px', border: '1.5px solid #B4D2C5', background: 'white', fontSize: '16px', lineHeight: 1.5, fontFamily: 'inherit', resize: 'vertical', color: '#0B1238' }}
                  />
                  <p style={{ margin: 0, fontSize: '14px', lineHeight: 1.5, color: '#3B4468' }}>
                    We’ll answer at {user?.email}. <Link to="/privacy" style={{ color: '#0B1238' }}>How we use your details</Link>
                  </p>
                  {state === 'failed' && (
                    <p role="alert" style={{ margin: 0, fontSize: '15px', lineHeight: 1.5, color: '#B42318' }}>
                      That didn’t send, so your message is still here. Try again, or{' '}
                      <a href="https://www.linkedin.com/company/ralvo1/" target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>write to us on LinkedIn</a>.
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={!text.trim() || state === 'sending'}
                    style={{ padding: '16px', borderRadius: '14px', border: 'none', background: text.trim() ? '#2BFFA0' : '#D6E8DF', color: '#0B1238', fontWeight: 800, fontSize: '16px', cursor: text.trim() ? 'pointer' : 'default' }}
                  >
                    {state === 'sending' ? 'Sending' : 'Send'}
                  </button>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
};

export default SupportChatWidget;

