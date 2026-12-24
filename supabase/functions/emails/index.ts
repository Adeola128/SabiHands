// @ts-nocheck
// Every Ralvo email goes out through here: POST /functions/v1/emails/<name>.
// Deploy with verify_jwt = false. The lock is ours: see _shared/guard.ts.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { fromRalvo, notAllowed } from "../_shared/guard.ts";
import { sendBrevoEmail } from "../_shared/brevo.ts";
import { adminInvite, firstName, gigNotice, teamInvite } from "../_shared/emails.ts";
import { handle as auth } from "./auth.ts";
import { handle as applicationAccepted } from "./application-accepted.ts";
import { handle as applicationDeclined } from "./application-declined.ts";
import { handle as certificateIssued } from "./certificate-issued.ts";
import { handle as gigCompleted } from "./gig-completed.ts";
import { handle as newApplication } from "./new-application.ts";
import { handle as newGig } from "./new-gig.ts";
import { handle as newInvitation } from "./new-invitation.ts";
import { handle as onboarding } from "./onboarding.ts";
import { handle as orgVerification } from "./org-verification.ts";
import { handle as recommendations } from "./recommendations.ts";
import { handle as submissionReceived } from "./submission-received.ts";
import { handle as submissionReviewed } from "./submission-reviewed.ts";
import { handle as welcome } from "./welcome.ts";
import { handle as deadlineReminder } from "./deadline-reminder.ts";

const invite = (build: (details: any) => { subject: string; html: string }) => async (req: Request) => {
  const details = await req.json();
  const { subject, html } = build(details);
  await sendBrevoEmail(details.to, "Ralvo team member", subject, html);
  return new Response(JSON.stringify({ success: true }), { headers: { "Content-Type": "application/json" } });
};

/** One short email about a gig in progress. The database sends everything it needs, so nothing is looked up here. */
const notice = async (req: Request) => {
  const details = await req.json();
  const mail = gigNotice({ ...details, name: firstName(details.name) });
  if (!mail || !details.to) return new Response(JSON.stringify({ error: "Nothing to send" }), { status: 400 });
  await sendBrevoEmail(details.to, details.name || "Ralvo member", mail.subject, mail.html);
  return new Response(JSON.stringify({ success: true }), { headers: { "Content-Type": "application/json" } });
};

const emails: Record<string, (req: Request) => Promise<Response>> = {
  "application-accepted": applicationAccepted,
  "application-declined": applicationDeclined,
  "certificate-issued": certificateIssued,
  "gig-completed": gigCompleted,
  "new-application": newApplication,
  "new-gig": newGig,
  "new-invitation": newInvitation,
  "onboarding": onboarding,
  "org-verification": orgVerification,
  "recommendations": recommendations,
  "submission-received": submissionReceived,
  "submission-reviewed": submissionReviewed,
  "welcome": welcome,
  "deadline-reminder": deadlineReminder,
  "gig-notice": notice,
  "team-invite": invite(teamInvite),
  "admin-invite": invite((details) => adminInvite(details.link)),
};

serve(async (req: Request) => {
  const name = new URL(req.url).pathname.split("/").filter(Boolean).pop() ?? "";
  if (name === "auth") return auth(req); // Supabase Auth signs its own calls; auth.ts checks that
  if (!(await fromRalvo(req))) return notAllowed();
  const send = Object.hasOwn(emails, name) ? emails[name] : null;
  if (!send) return new Response(JSON.stringify({ error: "No such email" }), { status: 404 });
  try {
    return await send(req);
  } catch (error: any) {
    console.error(`${name}:`, error);
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }
});
