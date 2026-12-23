import React from 'react';

/** Messages from the contact page and the in-app help box land in one table, read in the Supabase dashboard. */
const SupportDisputes: React.FC = () => (
  <div style={{ maxWidth: '760px', margin: '0 auto' }}>
    <h1 style={{ fontSize: '28px', fontWeight: 700, color: '#0B1238', margin: '0 0 8px', fontFamily: 'var(--display)' }}>Support messages</h1>
    <div className="admin-card" style={{ marginTop: '24px', fontSize: '16px', lineHeight: 1.6, color: '#0B1238' }}>
      <p style={{ margin: '0 0 12px' }}>
        Every message from the contact page and the in-app help box is saved in Supabase, in the <strong>contact_messages</strong> table.
      </p>
      <p style={{ margin: 0 }}>Open the Supabase dashboard, then Table Editor, then contact_messages. Reply to people from your own email.</p>
    </div>
  </div>
);

export default SupportDisputes;
