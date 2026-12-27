import React from 'react';
import { BrowserRouter, Navigate, Routes, Route, useParams } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import MainLayout from './layouts/MainLayout';
import LoadingScreen from './components/LoadingScreen';
import ErrorBoundary from './components/ErrorBoundary';
import NetBar from './components/NetBar';
import { lazyPage } from './lib/lazyPage';
import Home from './pages/Home';
const MinimalProfileLayout = lazyPage(() => import('./layouts/MinimalProfileLayout'));

const ForVolunteers = lazyPage(() => import('./pages/ForVolunteers'));
const ForOrganizations = lazyPage(() => import('./pages/ForOrganizations'));
const Community = lazyPage(() => import('./pages/Community'));
const About = lazyPage(() => import('./pages/About'));
const CertificateVerification = lazyPage(() => import('./pages/CertificateVerification'));
const FAQ = lazyPage(() => import('./pages/FAQ'));
const Contact = lazyPage(() => import('./pages/Contact'));
const Legal = lazyPage(() => import('./pages/Legal'));
const NotFound = lazyPage(() => import('./pages/NotFound'));

const Login = lazyPage(() => import('./pages/auth/Login'));
const Signup = lazyPage(() => import('./pages/auth/Signup'));
const ForgotPassword = lazyPage(() => import('./pages/auth/ForgotPassword'));
const ResetPassword = lazyPage(() => import('./pages/auth/ResetPassword'));
const VerifyContact = lazyPage(() => import('./pages/auth/VerifyContact'));
const VolunteerOnboarding = lazyPage(() => import('./pages/auth/VolunteerOnboarding'));
const OrganizationOnboarding = lazyPage(() => import('./pages/auth/OrganizationOnboarding'));
const OrgVerificationPending = lazyPage(() => import('./pages/auth/OrgVerificationPending'));
const JoinTeam = lazyPage(() => import('./pages/auth/JoinTeam'));

const DashboardLayout = lazyPage(() => import('./layouts/DashboardLayout'));
const DashboardRedirect = lazyPage(() => import('./components/DashboardRedirect'));
const VolunteerDashboard = lazyPage(() => import('./pages/volunteer/VolunteerDashboard'));
const BrowseGigs = lazyPage(() => import('./pages/volunteer/BrowseGigs'));
const MyApplications = lazyPage(() => import('./pages/volunteer/MyApplications'));
const VolunteerInvitations = lazyPage(() => import('./pages/volunteer/VolunteerInvitations'));
const ApplyGig = lazyPage(() => import('./pages/volunteer/ApplyGig'));
const GigDetail = lazyPage(() => import('./pages/volunteer/GigDetail'));
const MyGigs = lazyPage(() => import('./pages/volunteer/MyGigs'));
const GigCheckIn = lazyPage(() => import('./pages/volunteer/GigCheckIn'));
const WhoCanSeeMe = lazyPage(() => import('./pages/volunteer/WhoCanSeeMe'));
const FindMe = lazyPage(() => import('./pages/volunteer/FindMe'));
const FindPeople = lazyPage(() => import('./pages/public/FindPeople'));
const MyCertificates = lazyPage(() => import('./pages/volunteer/MyCertificates'));
const CertificateDetail = lazyPage(() => import('./pages/volunteer/CertificateDetail'));
const VolunteerProfile = lazyPage(() => import('./pages/volunteer/VolunteerProfile'));
const EditProfile = lazyPage(() => import('./pages/volunteer/EditProfile'));
const GigPage = lazyPage(() => import('./pages/volunteer/GigPage'));
const OrgDashboard = lazyPage(() => import('./pages/organization/OrgDashboard'));
const ManageGigs = lazyPage(() => import('./pages/organization/ManageGigs'));
const PostGig = lazyPage(() => import('./pages/organization/PostGig'));
const EditGig = lazyPage(() => import('./pages/organization/EditGig'));
const VolunteerWork = lazyPage(() => import('./pages/organization/VolunteerWork'));
const OrgGigDetail = lazyPage(() => import('./pages/organization/OrgGigDetail'));
const ReviewApplicants = lazyPage(() => import('./pages/organization/ReviewApplicants'));
const VolunteerDetailOrg = lazyPage(() => import('./pages/organization/VolunteerDetailOrg'));
const MarkAttendance = lazyPage(() => import('./pages/organization/MarkAttendance'));
const IssueCertificates = lazyPage(() => import('./pages/organization/IssueCertificates'));
const OrgSettings = lazyPage(() => import('./pages/organization/OrgSettings'));
const TeamMembers = lazyPage(() => import('./pages/organization/TeamMembers'));
const ImpactDashboard = lazyPage(() => import('./pages/organization/ImpactDashboard'));
const Notifications = lazyPage(() => import('./pages/Notifications'));
const Help = lazyPage(() => import('./pages/help/Help'));
const HelpQuestion = lazyPage(() => import('./pages/help/HelpQuestion'));
const Messages = lazyPage(() => import('./pages/Messages'));
const OrganizationProfile = lazyPage(() => import('./pages/organization/OrganizationProfile'));
const PublicVolunteerProfile = lazyPage(() => import('./pages/public/PublicVolunteerProfile'));
const PublicOrganizationProfile = lazyPage(() => import('./pages/public/PublicOrganizationProfile'));
const PublicGigDetail = lazyPage(() => import('./pages/public/PublicGigDetail'));
const ProgrammaticLandingPage = lazyPage(() => import('./pages/public/ProgrammaticLandingPage'));
const GuidesDirectory = lazyPage(() => import('./pages/public/guides/GuidesDirectory'));
const VolunteerNoExperience = lazyPage(() => import('./pages/public/guides/VolunteerNoExperience'));
const VerifyNGO = lazyPage(() => import('./pages/public/guides/VerifyNGO'));

const AdminLogin = lazyPage(() => import('./pages/auth/AdminLogin'));
const AdminLayout = lazyPage(() => import('./layouts/AdminLayout'));
const HqHome = lazyPage(() => import('./pages/admin/Home'));
const HqPeople = lazyPage(() => import('./pages/admin/People'));
const HqPerson = lazyPage(() => import('./pages/admin/PersonPage'));
const HqOrganisations = lazyPage(() => import('./pages/admin/Organisations'));
const HqOrganisation = lazyPage(() => import('./pages/admin/OrganisationPage'));
const HqGigs = lazyPage(() => import('./pages/admin/Gigs'));
const HqGig = lazyPage(() => import('./pages/admin/GigPage'));
const HqApplications = lazyPage(() => import('./pages/admin/Applications'));
const HqSubmissions = lazyPage(() => import('./pages/admin/Submissions'));
const HqCertificates = lazyPage(() => import('./pages/admin/Certificates'));
const HqInbox = lazyPage(() => import('./pages/admin/Inbox'));
const HqCommunity = lazyPage(() => import('./pages/admin/Community'));
const HqAnswers = lazyPage(() => import('./pages/admin/Answers'));
const HqProduct = lazyPage(() => import('./pages/admin/Product'));
const HqEmails = lazyPage(() => import('./pages/admin/Emails'));
const EmailChoices = lazyPage(() => import('./pages/EmailChoices'));
const HqIdeas = lazyPage(() => import('./pages/admin/Ideas'));
const HqAdmins = lazyPage(() => import('./pages/admin/Admins'));
const HqProblems = lazyPage(() => import('./pages/admin/Problems'));
const HqActivity = lazyPage(() => import('./pages/admin/Activity'));

const PermissionDenied = lazyPage(() => import('./pages/system/PermissionDenied'));
const Maintenance = lazyPage(() => import('./pages/system/Maintenance'));

/** Addresses in emails we already sent keep working */
const OldLink: React.FC<{ to: (params: Record<string, string | undefined>) => string }> = ({ to }) => <Navigate to={to(useParams())} replace />;

// The page they asked for starts loading together with its frame, not after it
if (typeof window !== 'undefined') {
  const path = window.location.pathname.replace(/\/$/, '');
  if (path.startsWith('/dashboard')) void import('./layouts/DashboardLayout').catch(() => {});
  if (path === '/dashboard/volunteer') void import('./pages/volunteer/VolunteerDashboard').catch(() => {});
  if (path === '/dashboard/org') void import('./pages/organization/OrgDashboard').catch(() => {});
}

const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <React.Suspense fallback={<LoadingScreen cover message="Opening Ralvo" />}>
        <Routes>
          <Route path="/" element={<MainLayout />}>
          <Route index element={<Home />} />

          <Route path="volunteers" element={<ForVolunteers />} />
          <Route path="organizations" element={<ForOrganizations />} />
          <Route path="membership" element={<Navigate to="/organizations" replace />} />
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
          <Route path="locations/:location/volunteer-opportunities" element={<ProgrammaticLandingPage type="location" />} />
          <Route path="people" element={<FindPeople />} />
          <Route path="skills/:skill" element={<ProgrammaticLandingPage type="skill" />} />

          {/* Practical Guides */}
          <Route path="opportunities" element={<Navigate to="/volunteer-opportunities/nigeria" replace />} />
          <Route path="guides" element={<GuidesDirectory />} />
          <Route path="guides/volunteer-in-nigeria-with-no-experience" element={<VolunteerNoExperience />} />
          <Route path="guides/verify-ngo" element={<VerifyNGO />} />

          <Route path="*" element={<NotFound />} />
        </Route>

        {/* Dynamic Layout for Community (Checks auth internally) */}
        <Route path="/community" element={<MinimalProfileLayout />}>
          <Route index element={<div className="public-community"><Community /></div>} />
        </Route>

        {/* Public Entity Profiles (Minimal Header) */}
        <Route path="/" element={<MinimalProfileLayout />}>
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
        <Route path="/find-me" element={<FindMe />} />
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
          <Route path="visibility" element={<WhoCanSeeMe />} />
          <Route path="settings" element={<EditProfile />} />
          <Route path="rewards" element={<Navigate to="/dashboard/volunteer" replace />} />
        </Route>

        {/* Global Dashboard Routes */}
        <Route path="/dashboard" element={<DashboardLayout />}>
          <Route index element={<DashboardRedirect />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="messages" element={<Messages />} />
          <Route path="help" element={<Help />} />
          <Route path="help/:id" element={<HelpQuestion />} />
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
          <Route path="problems" element={<HqProblems />} />
          <Route path="activity" element={<HqActivity />} />
          {/* Addresses the old HQ used */}
          <Route path="org-verification" element={<Navigate to="/hq/organisations?show=pending" replace />} />
          <Route path="users" element={<Navigate to="/hq/people" replace />} />
          <Route path="gig-moderation" element={<Navigate to="/hq/gigs" replace />} />
          <Route path="support" element={<Navigate to="/hq/inbox" replace />} />
          <Route path="answers" element={<HqAnswers />} />
          <Route path="reports" element={<Navigate to="/hq/product" replace />} />
        </Route>

        {/* System Routes */}
        <Route path="/403" element={<PermissionDenied />} />
        <Route path="/maintenance" element={<Maintenance />} />
      </Routes>
        </React.Suspense>
      <Toaster 
        position="top-center"
        containerStyle={{ top: 'calc(84px + env(safe-area-inset-top))' }}
        toastOptions={{ 
          duration: 4000, 
          success: { iconTheme: { primary: '#2BFFA0', secondary: '#0B1238' } },
          style: { borderRadius: '16px', padding: '14px 18px', background: '#0B1238', color: '#fff', fontWeight: 600, boxShadow: '0 14px 34px -10px rgba(11, 18, 56, 0.5)' }
        }} 
      />
        <NetBar />
      </BrowserRouter>
    </ErrorBoundary>
  );
};

export default App;
