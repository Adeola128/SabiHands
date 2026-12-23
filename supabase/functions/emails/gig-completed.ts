// @ts-nocheck
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sendBrevoEmail } from "../_shared/brevo.ts";
import { gigEnded } from "../_shared/emails.ts";

export const handle = async (req: Request): Promise<Response> => {
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Gigs that ended between one and eight days ago. Older ones are left alone: a month-old gig
    // should not suddenly get a "who showed up?" email.
    const DAY = 24 * 60 * 60 * 1000;
    const oneDayAgo = new Date(Date.now() - DAY);
    const eightDaysAgo = new Date(Date.now() - 8 * DAY);
    
    // Using a cron job for this
    const { data: completedGigs, error: gigsError } = await supabase
      .from('gigs')
      .select('*, organizations(name, user_id)')
      .lt('date_end', oneDayAgo.toISOString())
      .gte('date_end', eightDaysAgo.toISOString())
      .in('status', ['published', 'in-progress']);

    if (gigsError || !completedGigs || completedGigs.length === 0) {
      return new Response(JSON.stringify({ message: "No completed gigs to process" }), { status: 200 });
    }

    const results = [];
    
    for (const gig of completedGigs) {
      const orgUserId = gig.organizations?.user_id;
      if (!orgUserId) continue;

      const { data: orgUser } = await supabase.from('users').select('email').eq('id', orgUserId).single();
      if (!orgUser?.email) continue;

      const orgName = gig.organizations?.name || "Organization";
      const { subject, html } = gigEnded({ orgName, gigTitle: gig.title, gigId: gig.id });

      try {
        await sendBrevoEmail(orgUser.email, orgName, subject, html);
        results.push({ email: orgUser.email, gigId: gig.id, status: 'success' });
        
        // Optionally update gig status to 'completed' so we don't email again
        await supabase.from('gigs').update({ status: 'completed' }).eq('id', gig.id);
      } catch (e: any) {
        console.error(`Failed to send for gig ${gig.id}:`, e);
        results.push({ email: orgUser.email, gigId: gig.id, status: 'error', error: e.message });
      }
    }

    return new Response(JSON.stringify({ success: true, processed: results.length, results }), {
      headers: { "Content-Type": "application/json" },
      status: 200,
    });

  } catch (error: any) {
    console.error("Error processing completed gigs:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { "Content-Type": "application/json" },
      status: 500,
    });
  }
};
