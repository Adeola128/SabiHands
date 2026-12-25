import React, { useState } from 'react';
import { FileText, UploadCloud, X } from 'lucide-react';
import Wrong from '../help/Wrong';
import { readFile, uploadWork } from '../../lib/place';

/** Adds files one by one and keeps their names. Used by volunteers sending work and organisations adding a brief. */
export const FilePicker: React.FC<{ files: string[]; onChange: (change: (files: string[]) => string[]) => void; folder: string; onBusy?: (busy: boolean) => void; label?: string }> = ({ files, onChange, folder, onBusy, label = 'Add files' }) => {
  const [doing, setDoing] = useState('');
  const [over, setOver] = useState(false);
  const [problem, setProblem] = useState<unknown>(null);
  const add = async (picked: File[]) => {
    if (!picked.length || doing) return;
    setProblem(null);
    onBusy?.(true);
    for (const file of picked) {
      setDoing(file.name);
      try {
        const address = await uploadWork(file, folder);
        onChange((all) => [...all, address]);
      } catch (error) {
        setProblem(error);
      }
    }
    setDoing('');
    onBusy?.(false);
  };
  return (
    <div className="gp-files">
      {files.map((address, i) => {
        const file = readFile(address, i);
        return <div className="gp-file" key={address}><FileText size={19} aria-hidden="true" /><span>{file.name}</span>{file.size && <small>{file.size}</small>}<button type="button" aria-label={`Remove ${file.name}`} onClick={() => onChange((all) => all.filter((one) => one !== address))}><X size={19} aria-hidden="true" /></button></div>;
      })}
      <label className={`gp-drop${over ? ' over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void add([...e.dataTransfer.files]); }}>
        <UploadCloud size={26} aria-hidden="true" />
        <span role="status">{doing ? `Adding ${doing}` : files.length ? 'Add another file' : label}</span>
        <small>PDF, pictures, Word or zip, up to 25 MB each</small>
        <input type="file" multiple disabled={!!doing} onChange={(e) => { void add([...(e.target.files ?? [])]); e.target.value = ''; }} />
      </label>
      <Wrong error={problem} page="Add a file" />
    </div>
  );
};
