import React from 'react';
import { Link } from 'react-router-dom';
import '../redesign/base.css';
import '../redesign/landing.css';
import '../redesign/pages.css';

const ErrorPage: React.FC = () => (
  <div className="rv r-pg">
    <section className="r-lost r-whole">
      <div className="r-in">
        <div className="r-shut" aria-hidden="true">
          <i />
        </div>
        <div>
          <h1>This door is stuck.</h1>
          <p className="r-lead">Something went wrong on our side. Refresh the page to try again.</p>
          <div className="r-cta">
            <button type="button" className="r-bt r-nv" onClick={() => window.location.reload()}>
              Refresh
            </button>
            <Link className="r-bt r-ln" to="/">
              Go home
            </Link>
          </div>
        </div>
      </div>
    </section>
  </div>
);

export default ErrorPage;
