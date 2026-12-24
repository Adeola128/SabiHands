// @ts-nocheck
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sendBrevoEmail } from "../_shared/brevo.ts";
import { newGig } from "../_shared/emails.ts";

export const handle = async (req: Request): Promise<Response> => {
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const payload = await req.json();

    const { record, old_record, type } = payload;
    
    if (!record || !record.id || !record.title) {
       return new Response(JSON.stringify({ error: "Invalid payload" }), { status: 400 });
    }

    // Only proceed if it's an INSERT with 'published' status OR an UPDATE that changed status to 'published'
    if (type === "INSERT" && record.status !== "published") {
      return new Response(JSON.stringify({ message: "Gig not published yet" }), { status: 200 });
    }
    if (type === "UPDATE" && (old_record.status === "published" || record.status !== "published")) {
      return new Response(JSON.stringify({ message: "Not a new publish event" }), { status: 200 });
    }

    // Fetch the organization name
    const { data: orgData } = await supabase
      .from('organizations')
      .select('name')
      .eq('id', record.organization_id)
      .single();

    const orgName = orgData?.name || "An organization";

    // Volunteers who still want gig emails, each with their own link to stop them.
    // Supabase hands over at most 1,000 rows at a time, so ask page by page.
    const volunteers: any[] = [];
    for (let from = 0; ; from += 1000) {
      const { data: page, error } = await supabase.rpc('gig_email_people').range(from, from + 999);
      if (error) throw error;
      volunteers.push(...page);
      if (page.length < 1000) break;
    }

    if (volunteers.length === 0) {
      return new Response(JSON.stringify({ message: "No volunteers to notify" }), { status: 200 });
    }

    const gig = {
      id: record.id,
      title: record.title,
      orgName,
      type: record.type,
      location: record.location,
      dateStart: record.date_start,
      hours: record.hours_required,
      description: record.description,
    };

    // Ten at a time, so a long list still finishes in time
    const results: any[] = [];
    const send = async (vol: any) => {
      try {
        const { subject, html } = newGig(gig, vol.token);
        await sendBrevoEmail(vol.email, vol.full_name || "Volunteer", subject, html, { token: vol.token, what: 'gigs' });
        results.push({ email: vol.email, status: 'success' });
      } catch (e: any) {
        console.error(`Failed to send to ${vol.email}:`, e);
        results.push({ email: vol.email, status: 'error', error: e.message });
      }
    };
    const people = volunteers.filter((vol) => vol.email);
    for (let i = 0; i < people.length; i += 10) await Promise.all(people.slice(i, i + 10).map(send));

    return new Response(JSON.stringify({ success: true, notified: results.length, results }), {
      headers: { "Content-Type": "application/json" },
      status: 200,
    });

  } catch (error: any) {
    console.error("Error sending gig notifications:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { "Content-Type": "application/json" },
      status: 500,
    });
  }
};
