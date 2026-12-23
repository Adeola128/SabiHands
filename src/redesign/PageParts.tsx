import React from 'react';
import { Link } from 'react-router-dom';
import { img } from './helpers';

/** A person standing in Ralvo's doorway. */
export const Doorway: React.FC<{ photo: string; alt: string; className?: string }> = ({ photo, alt, className = '' }) => (
  <div className={`r-arch ${className}`}>
    <img src={img(photo)} alt={alt} />
  </div>
);

/** Where this page sits: Home, then its parents, then itself. */
export const Crumbs: React.FC<{ trail?: [label: string, to: string][]; here: string }> = ({ trail = [], here }) => (
  <nav aria-label="Breadcrumb" className="r-crumbs">
    <Link to="/">Home</Link>
    {trail.map(([label, to]) => (
      <Link key={to} to={to}>
        {label}
      </Link>
    ))}
    <span aria-current="page">{here}</span>
  </nav>
);

export const Questions: React.FC<{ items: string[][]; openFirst?: boolean }> = ({ items, openFirst = false }) => (
  <div>
    {items.map(([question, answer], i) => (
      <details key={question} open={openFirst && i === 0}>
        <summary>{question}</summary>
        <p>{answer}</p>
      </details>
    ))}
  </div>
);

/** The last thing on a page: one line and one button. */
export const Closing: React.FC<{ title: string; text: string; to: string; label: string; tone?: 'navy' | 'mint' }> = ({
  title,
  text,
  to,
  label,
  tone = 'navy',
}) => (
  <section className={`r-close r-${tone}`}>
    <div className="r-in">
      <div>
        <h2>{title}</h2>
        <p className="r-lead">{text}</p>
      </div>
      <Link className={`r-bt ${tone === 'navy' ? 'r-mt' : 'r-nv'}`} to={to}>
        {label}
      </Link>
    </div>
  </section>
);
