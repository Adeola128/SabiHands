// @ts-nocheck
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sendBrevoEmail } from "../_shared/brevo.ts";
import { workReceived } from "../_shared/emails.ts";

export const handle = async (req: Request): Promise<Response> => {
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const payload = await req.json();

    const { record, type } = payload;
    
    if (type !== "INSERT" || !record || !record.gig_id || !record.volunteer_id) {
       return new Response(JSON.stringify({ error: "Invalid payload" }), { status: 400 });
    }

    const { gig_id, volunteer_id } = record;

    // Fetch Gig and Org Email
    const { data: gigData, error: gigError } = await supabase
      .from('gigs')
      .select('title, organizations(name, user_id)')
      .eq('id', gig_id)
      .single();

    if (gigError || !gigData) {
      throw new Error("Gig not found");
    }

    const orgUserId = gigData.organizations?.user_id;
    const orgName = gigData.organizations?.name || "Organization";
    
    // Fetch Org Email
    const { data: orgUser } = await supabase.from('users').select('email').eq('id', orgUserId).single();
    if (!orgUser?.email) {
      throw new Error("Org user email not found");
    }

    // Fetch Volunteer Name
    const { data: volData } = await supabase.from('volunteer_profiles').select('full_name').eq('user_id', volunteer_id).single();
    const volunteerName = volData?.full_name || "A volunteer";

    const { subject, html } = workReceived({ orgName, volunteerName, gigTitle: gigData.title, gigId: gig_id });

    const result = await sendBrevoEmail(orgUser.email, orgName, subject, html);

    return new Response(JSON.stringify({ success: true, result }), {
      headers: { "Content-Type": "application/json" },
      status: 200,
    });

  } catch (error: any) {
    console.error("Error sending email:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { "Content-Type": "application/json" },
      status: 500,
    });
  }
};
