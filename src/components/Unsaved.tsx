import React from 'react';
import './Stuck.css';

/** Sits at the bottom while a form has changes that aren't saved yet. They're kept on the device until saved or undone. */
const Unsaved: React.FC<{ form: string; saving: boolean; undo: () => void }> = ({ form, saving, undo }) => (
  <div className="unsaved" role="status">
    <span>Save your changes?</span>
    <button type="button" onClick={undo} disabled={saving}>Undo</button>
    <button type="button" className="go" disabled={saving} onClick={() => (document.getElementById(form) as HTMLFormElement | null)?.requestSubmit()}>{saving ? 'Saving' : 'Save'}</button>
  </div>
);

export default Unsaved;
