import React from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '../redesign/parts';
import './Footer.css'; // Shared: other pages still use some of these classes
import '../redesign/landing.css';

const Footer: React.FC = () => (
  <div className="rv">
    <footer>
      <div className="r-in r-fo">
        <div>
          <Link to="/">
            <Logo tone="light" />
          </Link>
          <p style={{ marginTop: 16, maxWidth: 260 }}>Real volunteer work. Real proof. All over Nigeria.</p>
          <p style={{ marginTop: 16 }}>© {new Date().getFullYear()} Ralvo</p>
        </div>
        <div>
          <b>Volunteers</b>
          <Link to="/volunteers">For volunteers</Link>
          <Link to="/volunteer-opportunities/nigeria">Gigs in Nigeria</Link>
          <Link to="/volunteer-opportunities/remote">Remote gigs</Link>
          <Link to="/nysc-volunteer-opportunities">NYSC and graduates</Link>
        </div>
        <div>
          <b>Organisations</b>
          <Link to="/organizations">For organisations</Link>
          <Link to="/people">Find volunteers</Link>
          <Link to="/membership">Prices</Link>
          <Link to="/verify">Check a certificate</Link>
          <Link to="/guides/verify-ngo">How to check an NGO</Link>
        </div>
        <div>
          <b>Ralvo</b>
          <Link to="/about">About</Link>
          <Link to="/guides">Guides</Link>
          <Link to="/faq">Questions</Link>
          <Link to="/contact">Contact</Link>
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Terms</Link>
        </div>
      </div>
    </footer>
  </div>
);

export default Footer;
