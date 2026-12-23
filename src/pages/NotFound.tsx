import React from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import '../redesign/pages.css';

const NotFound: React.FC = () => (
  <div className="rv r-pg">
    <Helmet>
      <title>Page not found | Ralvo</title>
      <meta name="robots" content="noindex" />
    </Helmet>
    <section className="r-lost">
      <div className="r-in">
        <div className="r-shut" aria-hidden="true">
          <i />
        </div>
        <div>
          <h1>Wrong door.</h1>
          <p className="r-lead">This page doesn’t exist, or it has moved.</p>
          <div className="r-cta">
            <Link className="r-bt r-nv" to="/">
              Go home
            </Link>
            <Link className="r-bt r-ln" to="/volunteer-opportunities/nigeria">
              See open gigs
            </Link>
          </div>
        </div>
      </div>
    </section>
  </div>
);

export default NotFound;
