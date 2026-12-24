import React, { useState } from 'react';
import { initialsOf } from '../lib/people';
import '../redesign/people.css';

/** Someone's photo, or their initials when there is none or it won't load */
const Face: React.FC<{ name: string; photo?: string | null; alt?: string }> = ({ name, photo, alt = '' }) => {
  const [broken, setBroken] = useState('');
  return photo && broken !== photo ? <img className="r-face" src={photo} alt={alt} onError={() => setBroken(photo)} /> : <span className="r-face" aria-hidden="true">{initialsOf(name)}</span>;
};

export default Face;
