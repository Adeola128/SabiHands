// @ts-nocheck
import { sendBrevoEmail } from "../_shared/brevo.ts";
import { applicationAccepted, firstName, niceDate } from "../_shared/emails.ts";

export const handle = async (req: Request): Promise<Response> => {
  try {
    const payload = await req.json();

    const { volunteer_email, volunteer_name, gig_title, org_name, gig_date, gig_location, gig_url, skilled, due, answer_by } = payload;

    if (!volunteer_email || !gig_title || !org_name) {
      throw new Error("Missing required fields in payload");
    }

    const { subject, html } = applicationAccepted({
      name: firstName(volunteer_name),
      gigTitle: gig_title,
      orgName: org_name,
      date: niceDate(gig_date, true) || gig_date,
      location: gig_location,
      url: gig_url,
      skilled,
      due,
      answerBy: answer_by,
    });

    const result = await sendBrevoEmail(volunteer_email, volunteer_name, subject, html);

    return new Response(JSON.stringify({ success: true, result }), {
      headers: { "Content-Type": "application/json" },
      status: 200,
    });

  } catch (error: any) {
    console.error("Function error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { "Content-Type": "application/json" },
      status: 400,
    });
  }
};
