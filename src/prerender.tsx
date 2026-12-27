import React from 'react';
import { renderToString } from 'react-dom/server';
import { HelmetProvider } from 'react-helmet-async';
import { Route, Routes, StaticRouter } from 'react-router-dom';
import MainLayout from './layouts/MainLayout';
import Home from './pages/Home';
import ForVolunteers from './pages/ForVolunteers';
import ForOrganizations from './pages/ForOrganizations';
import About from './pages/About';
import FAQ from './pages/FAQ';
import Contact from './pages/Contact';
import CertificateVerification from './pages/CertificateVerification';
import Legal from './pages/Legal';
import GuidesDirectory from './pages/public/guides/GuidesDirectory';
import VolunteerNoExperience from './pages/public/guides/VolunteerNoExperience';
import VerifyNGO from './pages/public/guides/VerifyNGO';
import ProgrammaticLandingPage from './pages/public/ProgrammaticLandingPage';
import { AuthProvider } from './contexts/AuthContext';

/** Draws the public Home page at build time, so its words show before any code has arrived. The app takes over when it starts. */
export const home = () =>
  renderToString(
    <React.StrictMode>
      <HelmetProvider>
        <StaticRouter location="/">
          <Routes>
            <Route path="/" element={<MainLayout />}>
              <Route index element={<Home />} />
            </Route>
          </Routes>
        </StaticRouter>
      </HelmetProvider>
    </React.StrictMode>,
  );

/** Every other public page that reads the same for everyone. Search engines and AI assistants often don't run code, so they get the words straight away. */
const PAGES: Record<string, React.ReactElement> = {
  '/volunteers': <ForVolunteers />,
  '/organizations': <ForOrganizations />,
  '/about': <About />,
  '/faq': <FAQ />,
  '/contact': <Contact />,
  '/verify': <CertificateVerification />,
  '/terms': <Legal type="terms" />,
  '/privacy': <Legal type="privacy" />,
  '/guides': <GuidesDirectory />,
  '/guides/volunteer-in-nigeria-with-no-experience': <VolunteerNoExperience />,
  '/guides/verify-ngo': <VerifyNGO />,
  '/volunteer-opportunities/nigeria': <ProgrammaticLandingPage type="nigeria" />,
  '/volunteer-opportunities/ngo/nigeria': <ProgrammaticLandingPage type="ngo" />,
  '/volunteer-opportunities/remote': <ProgrammaticLandingPage type="remote" />,
  '/nysc-volunteer-opportunities': <ProgrammaticLandingPage type="graduate" />,
};
export const paths = Object.keys(PAGES);
export const draw = (path: string) =>
  renderToString(
    <AuthProvider>
      <HelmetProvider>
        <StaticRouter location={path}>
          <Routes>
            <Route path="/" element={<MainLayout />}>
              <Route path={path.slice(1)} element={PAGES[path]} />
            </Route>
          </Routes>
        </StaticRouter>
      </HelmetProvider>
    </AuthProvider>,
  );
