import React from 'react';
import { BrowserRouter, Navigate, Routes, Route, useParams } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import MainLayout from './layouts/MainLayout';
import MinimalProfileLayout from './layouts/MinimalProfileLayout';
import LoadingScreen from './components/LoadingScreen';
import ErrorBoundary from './components/ErrorBoundary';
import Home from './pages/Home';

import ForVolunteers from './pages/ForVolunteers';
import ForOrganizations from './pages/ForOrganizations';
import Community from './pages/Community';
import CommunityLayoutWrapper from './layouts/CommunityLayoutWrapper';
import Membership from './pages/Membership';
import About from './pages/About';
import CertificateVerification from './pages/CertificateVerification';
import FAQ from './pages/FAQ';
import Contact from './pages/Contact';
import Legal from './pages/Legal';
import NotFound from './pages/NotFound';
import ErrorPage from './pages/ErrorPage';

import Login from './pages/auth/Login';
import Signup from './pages/auth/Signup';
import ForgotPassword from './pages/auth/ForgotPassword';
import ResetPassword from './pages/auth/ResetPassword';
import VerifyContact from './pages/auth/VerifyContact';
import VolunteerOnboarding from './pages/auth/VolunteerOnboarding';
import OrganizationOnboarding from './pages/auth/OrganizationOnboarding';
import OrgVerificationPending from './pages/auth/OrgVerificationPending';
import JoinTeam from './pages/auth/JoinTeam';

const DashboardLayout = React.lazy(() => import('./layouts/DashboardLayout'));
const DashboardRedirect = React.lazy(() => import('./components/DashboardRedirect'));
const VolunteerDashboard = React.lazy(() => import('./pages/volunteer/VolunteerDashboard'));
const BrowseGigs = React.lazy(() => import('./pages/volunteer/BrowseGigs'));
const MyApplications = React.lazy(() => import('./pages/volunteer/MyApplications'));
const VolunteerInvitations = React.lazy(() => import('./pages/volunteer/VolunteerInvitations'));
const ApplyGig = React.lazy(() => import('./pages/volunteer/ApplyGig'));
const GigDetail = React.lazy(() => import('./pages/volunteer/GigDetail'));
const MyGigs = React.lazy(() => import('./pages/volunteer/MyGigs'));
const GigCheckIn = React.lazy(() => import('./pages/volunteer/GigCheckIn'));
const MyCertificates = React.lazy(() => import('./pages/volunteer/MyCertificates'));
const CertificateDetail = React.lazy(() => import('./pages/volunteer/CertificateDetail'));
const VolunteerProfile = React.lazy(() => import('./pages/volunteer/VolunteerProfile'));
const EditProfile = React.lazy(() => import('./pages/volunteer/EditProfile'));
const GigPage = React.lazy(() => import('./pages/volunteer/GigPage'));
const OrgDashboard = React.lazy(() => import('./pages/organization/OrgDashboard'));
const ManageGigs = React.lazy(() => import('./pages/organization/ManageGigs'));
const PostGig = React.lazy(() => import('./pages/organization/PostGig'));
const EditGig = React.lazy(() => import('./pages/organization/EditGig'));
const VolunteerWork = React.lazy(() => import('./pages/organization/VolunteerWork'));
const OrgGigDetail = React.lazy(() => import('./pages/organization/OrgGigDetail'));
const ReviewApplicants = React.lazy(() => import('./pages/organization/ReviewApplicants'));
const VolunteerDetailOrg = React.lazy(() => import('./pages/organization/VolunteerDetailOrg'));
const MarkAttendance = React.lazy(() => import('./pages/organization/MarkAttendance'));
const IssueCertificates = React.lazy(() => import('./pages/organization/IssueCertificates'));
const OrgSettings = React.lazy(() => import('./pages/organization/OrgSettings'));
const TeamMembers = React.lazy(() => import('./pages/organization/TeamMembers'));
const ImpactDashboard = React.lazy(() => import('./pages/organization/ImpactDashboard'));
const Notifications = React.lazy(() => import('./pages/Notifications'));
const Messages = React.lazy(() => import('./pages/Messages'));
const OrganizationProfile = React.lazy(() => import('./pages/organization/OrganizationProfile'));
import PublicVolunteerProfile from './pages/public/PublicVolunteerProfile';
import PublicOrganizationProfile from './pages/public/PublicOrganizationProfile';
import PublicGigDetail from './pages/public/PublicGigDetail';
import ProgrammaticLandingPage from './pages/public/ProgrammaticLandingPage';
import GuidesDirectory from './pages/public/guides/GuidesDirectory';
import VolunteerNoExperience from './pages/public/guides/VolunteerNoExperience';
import VerifyNGO from './pages/public/guides/VerifyNGO';

import AdminLogin from './pages/auth/AdminLogin';
const AdminLayout = React.lazy(() => import('./layouts/AdminLayout'));
const HqHome = React.lazy(() => import('./pages/admin/Home'));
const HqPeople = React.lazy(() => import('./pages/admin/People'));
const HqPerson = React.lazy(() => import('./pages/admin/PersonPage'));
const HqOrganisations = React.lazy(() => import('./pages/admin/Organisations'));
const HqOrganisation = React.lazy(() => import('./pages/admin/OrganisationPage'));
const HqGigs = React.lazy(() => import('./pages/admin/Gigs'));
const HqGig = React.lazy(() => import('./pages/admin/GigPage'));
const HqApplications = React.lazy(() => import('./pages/admin/Applications'));
const HqSubmissions = React.lazy(() => import('./pages/admin/Submissions'));
const HqCertificates = React.lazy(() => import('./pages/admin/Certificates'));
const HqInbox = React.lazy(() => import('./pages/admin/Inbox'));
const HqCommunity = React.lazy(() => import('./pages/admin/Community'));
const HqProduct = React.lazy(() => import('./pages/admin/Product'));
const HqEmails = React.lazy(() => import('./pages/admin/Emails'));
const EmailChoices = React.lazy(() => import('./pages/EmailChoices'));
const HqIdeas = React.lazy(() => import('./pages/admin/Ideas'));
const HqAdmins = React.lazy(() => import('./pages/admin/Admins'));
const HqActivity = React.lazy(() => import('./pages/admin/Activity'));

import PermissionDenied from './pages/system/PermissionDenied';
import Maintenance from './pages/system/Maintenance';

const SupportChatWidget = React.lazy(() => import('./components/SupportChatWidget'));

/** Addresses in emails we already sent keep working */
const OldLink: React.FC<{ to: (params: Record<string, string | undefined>) => string }> = ({ to }) => <Navigate to={to(useParams())} replace />;

const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <React.Suspense fallback={<LoadingScreen cover message="Opening Ralvo" />}>
        <Routes>
          <Route path="/" element={<MainLayout />} errorElement={<ErrorPage />}>
          <Route index element={<Home />} />

          <Route path="volunteers" element={<ForVolunteers />} />
          <Route path="organizations" element={<ForOrganizations />} />
          <Route path="membership" element={<Membership />} />
          <Route path="about" element={<About />} />
          <Route path="verify" element={<CertificateVerification />} />
          <Route path="verify/:code" element={<CertificateVerification />} />
          <Route path="faq" element={<FAQ />} />
          <Route path="contact" element={<Contact />} />
          <Route path="emails" element={<EmailChoices />} />
          <Route path="terms" element={<Legal type="terms" />} />
          <Route path="privacy" element={<Legal type="privacy" />} />
          
          {/* Programmatic SEO Hubs */}
          <Route path="volunteer-opportunities/nigeria" element={<ProgrammaticLandingPage type="nigeria" />} />
          <Route path="volunteer-opportunities/ngo/nigeria" element={<ProgrammaticLandingPage type="ngo" />} />
          <Route path="volunteer-opportunities/remote" element={<ProgrammaticLandingPage type="remote" />} />
          <Route path="nysc-volunteer-opportunities" element={<ProgrammaticLandingPage type="graduate" />} />
          <Route path="nysc-volunteer-opportunities" element={<ProgrammaticLandingPage type="graduate" />} />
          <Route path="locations/:location/volunteer-opportunities" element={<ProgrammaticLandingPage type="location" />} />
          <Route path="skills/:skill" element={<ProgrammaticLandingPage type="skill" />} />

          {/* Practical Guides */}
          <Route path="opportunities" element={<Navigate to="/volunteer-opportunities/nigeria" replace />} />
          <Route path="guides" element={<GuidesDirectory />} />
          <Route path="guides/volunteer-in-nigeria-with-no-experience" element={<VolunteerNoExperience />} />
          <Route path="guides/verify-ngo" element={<VerifyNGO />} />

          <Route path="*" element={<NotFound />} />
        </Route>

        {/* Dynamic Layout for Community (Checks auth internally) */}
        <Route path="/community" element={<CommunityLayoutWrapper />} />

        {/* Public Entity Profiles (Minimal Header) */}
        <Route path="/" element={<MinimalProfileLayout />} errorElement={<ErrorPage />}>
          <Route path="volunteer/:slug" element={<PublicVolunteerProfile />} />
          <Route path="organization/:id" element={<PublicOrganizationProfile />} />
          <Route path="org/:id" element={<PublicOrganizationProfile />} />
          <Route path="gig/:id" element={<PublicGigDetail />} />
        </Route>

        {/* Auth & Onboarding Routes (Standalone full-screen) */}
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/signup/volunteer" element={<Navigate to="/signup?role=volunteer" replace />} />
        <Route path="/signup/organization" element={<Navigate to="/signup?role=org" replace />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/verify-contact" element={<VerifyContact />} />
        <Route path="/onboarding/volunteer" element={<VolunteerOnboarding />} />
        <Route path="/onboarding/organization" element={<OrganizationOnboarding />} />
        <Route path="/onboarding/pending" element={<OrgVerificationPending />} />
        <Route path="/join-team" element={<JoinTeam />} />

        {/* Dashboard Routes - Volunteer */}
        <Route path="/dashboard/volunteer" element={<DashboardLayout role="volunteer" />}>
          <Route index element={<VolunteerDashboard />} />
          <Route path="gigs" element={<BrowseGigs />} />
          <Route path="gigs/:id" element={<GigDetail />} />
          <Route path="gigs/:id/apply" element={<ApplyGig />} />
          <Route path="applications" element={<MyApplications />} />
          <Route path="invitations" element={<VolunteerInvitations />} />
          <Route path="my-gigs" element={<MyGigs />} />
          <Route path="my-gigs/:applicationId" element={<GigPage />} />
          <Route path="gigs/:applicationId/submit" element={<OldLink to={({ applicationId }) => `/dashboard/volunteer/my-gigs/${applicationId}?do=send`} />} />
          <Route path="check-in" element={<GigCheckIn />} />
          <Route path="check-in/:applicationId" element={<GigCheckIn />} />
          <Route path="certificates" element={<MyCertificates />} />
          <Route path="certificates/:id" element={<CertificateDetail />} />
          <Route path="profile" element={<VolunteerProfile />} />
          <Route path="settings" element={<EditProfile />} />
          <Route path="rewards" element={<Navigate to="/dashboard/volunteer" replace />} />
        </Route>

        {/* Global Dashboard Routes */}
        <Route path="/dashboard" element={<DashboardLayout />}>
          <Route index element={<DashboardRedirect />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="messages" element={<Messages />} />
          <Route path="community" element={<Community />} />
          <Route path="community/recommendations" element={<Navigate to="/dashboard/community" replace />} />
          <Route path="organization/profile" element={<OrganizationProfile />} />
        </Route>

        {/* Dashboard Routes - Organisation */}
        <Route path="/dashboard/org" element={<DashboardLayout role="organization" />}>
          <Route index element={<OrgDashboard />} />
          <Route path="gigs" element={<ManageGigs />} />
          <Route path="gigs/new" element={<PostGig />} />
          <Route path="gigs/:id" element={<OrgGigDetail />} />
          <Route path="gigs/:id/edit" element={<EditGig />} />
          <Route path="gigs/:id/submissions" element={<OldLink to={({ id }) => `/dashboard/org/gigs/${id}`} />} />
          <Route path="gigs/:id/volunteers/:applicationId" element={<VolunteerWork />} />
          <Route path="gigs/:id/applicants" element={<ReviewApplicants />} />
          <Route path="gigs/:id/attendance" element={<MarkAttendance />} />
          <Route path="gigs/:id/certificates" element={<IssueCertificates />} />
          <Route path="volunteers/:id" element={<VolunteerDetailOrg />} />
          <Route path="settings" element={<OrgSettings />} />
          <Route path="team" element={<TeamMembers />} />
          <Route path="impact" element={<ImpactDashboard />} />
        </Route>

        {/* Dashboard Routes - Internal Admin */}
        <Route path="/hq-login" element={<AdminLogin />} />
        <Route path="/hq" element={<AdminLayout />}>
          <Route index element={<HqHome />} />
          <Route path="people" element={<HqPeople />} />
          <Route path="people/:id" element={<HqPerson />} />
          <Route path="organisations" element={<HqOrganisations />} />
          <Route path="organisations/:id" element={<HqOrganisation />} />
          <Route path="gigs" element={<HqGigs />} />
          <Route path="gigs/:id" element={<HqGig />} />
          <Route path="applications" element={<HqApplications />} />
          <Route path="submissions" element={<HqSubmissions />} />
          <Route path="certificates" element={<HqCertificates />} />
          <Route path="inbox" element={<HqInbox />} />
          <Route path="community" element={<HqCommunity />} />
          <Route path="product" element={<HqProduct />} />
          <Route path="ideas" element={<HqIdeas />} />
          <Route path="emails" element={<HqEmails />} />
          <Route path="admins" element={<HqAdmins />} />
          <Route path="activity" element={<HqActivity />} />
          {/* Addresses the old HQ used */}
          <Route path="org-verification" element={<Navigate to="/hq/organisations?show=pending" replace />} />
          <Route path="users" element={<Navigate to="/hq/people" replace />} />
          <Route path="gig-moderation" element={<Navigate to="/hq/gigs" replace />} />
          <Route path="support" element={<Navigate to="/hq/inbox" replace />} />
          <Route path="reports" element={<Navigate to="/hq/product" replace />} />
        </Route>

        {/* System Routes */}
        <Route path="/403" element={<PermissionDenied />} />
        <Route path="/maintenance" element={<Maintenance />} />
      </Routes>
        </React.Suspense>
      <Toaster 
        position="bottom-right"
        containerStyle={{ bottom: 96 }} 
        toastOptions={{ 
          duration: 4000, 
          style: { borderRadius: '12px', padding: '16px', color: 'var(--ink)' }
        }} 
      />
        <React.Suspense fallback={null}><SupportChatWidget /></React.Suspense>
      </BrowserRouter>
    </ErrorBoundary>
  );
};

export default App;
