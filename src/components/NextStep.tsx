import React from 'react';
import { Link } from 'react-router-dom';
import type { Step } from '../lib/nextStep';
import { img } from '../redesign/helpers';
import './NextStep.css';

/** The first thing on Home: one thing to do, and one button that does it. */
const NextStep: React.FC<{ step: Step }> = ({ step }) => (
  <section className="next-step rise" aria-label="What to do next">
    <div className="next-words">
      <span className="skin-pill">{step.tag}</span>
      <h2>{step.title}</h2>
      <p>{step.text}</p>
      <div className="next-go">
        <Link to={step.to} className="next-btn">{step.button}</Link>
        {step.also && <Link to={step.also.to} className="next-also">{step.also.label}</Link>}
      </div>
    </div>
    <div className="next-door" aria-hidden="true"><img src={img(step.photo)} alt="" loading="lazy" /></div>
  </section>
);

export default NextStep;
