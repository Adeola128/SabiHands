// @ts-nocheck
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sendBrevoEmail } from "../_shared/brevo.ts";
import { firstName, invitedToGig } from "../_shared/emails.ts";

export const handle = async (req: Request): Promise<Response> => {
  try {
    const payload = await req.json();

    // Triggered on INSERT to `invitations`
    const { record, type } = payload;
    
    if (type !== "INSERT" || !record || !record.gig_id || !record.volunteer_id) {
       return new Response(JSON.stringify({ error: "Invalid payload" }), { status: 400 });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Get the gig details and org user
    const { data: gigData, error: gigError } = await supabase
      .from('gigs')
      .select('title, organizations(name)')
      .eq('id', record.gig_id)
      .single();

    if (gigError || !gigData) throw new Error("Gig not found");

    const orgName = gigData.organizations?.name || "An organization";

    // Get the volunteer's email and name
    const { data: volUser } = await supabase.from('users').select('email').eq('id', record.volunteer_id).single();
    if (!volUser?.email) throw new Error("Volunteer email not found");

    const { data: volData } = await supabase.from('volunteer_profiles').select('full_name').eq('user_id', record.volunteer_id).single();
    const volunteerName = volData?.full_name || "Volunteer";

    const { subject, html } = invitedToGig(firstName(volunteerName), orgName, gigData.title);

    const result = await sendBrevoEmail(volUser.email, volunteerName, subject, html);

    return new Response(JSON.stringify({ success: true, result }), {
      headers: { "Content-Type": "application/json" },
      status: 200,
    });

  } catch (error: any) {
    console.error("Function error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { "Content-Type": "application/json" },
      status: 500,
    });
  }
};
