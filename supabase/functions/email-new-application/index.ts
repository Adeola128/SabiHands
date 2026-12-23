// @ts-nocheck
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sendBrevoEmail } from "../_shared/brevo.ts";
import { newApplication } from "../_shared/emails.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const payload = await req.json();
    console.log("Webhook payload:", payload);

    // This webhook triggers on INSERT to `applications`
    const { record, type } = payload;
    
    if (type !== "INSERT" || !record || !record.gig_id || !record.volunteer_id) {
       return new Response(JSON.stringify({ error: "Invalid payload" }), { headers: corsHeaders, status: 400 });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Get the gig details and org user
    const { data: gigData, error: gigError } = await supabase
      .from('gigs')
      .select('title, organizations(name, user_id)')
      .eq('id', record.gig_id)
      .single();

    if (gigError || !gigData) throw new Error("Gig not found");

    const orgName = gigData.organizations?.name || "Organization";
    const orgUserId = gigData.organizations?.user_id;

    if (!orgUserId) throw new Error("Org user not found");

    // Get the org's email
    const { data: orgUser } = await supabase.from('users').select('email').eq('id', orgUserId).single();
    if (!orgUser?.email) throw new Error("Organization email not found");

    // Get the volunteer's name
    const { data: volData } = await supabase.from('volunteer_profiles').select('full_name').eq('user_id', record.volunteer_id).single();
    const volunteerName = volData?.full_name || "A volunteer";

    const { subject, html } = newApplication({ orgName, volunteerName, gigTitle: gigData.title, gigId: record.gig_id });

    const result = await sendBrevoEmail(orgUser.email, orgName, subject, html);

    return new Response(JSON.stringify({ success: true, result }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });

  } catch (error: any) {
    console.error("Function error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
