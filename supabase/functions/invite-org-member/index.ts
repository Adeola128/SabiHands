import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sendBrevoEmail } from "../_shared/brevo.ts";
import { teamInvite } from "../_shared/emails.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const authHeader = req.headers.get('Authorization')!;

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { email, role, organizationId } = await req.json();

    if (!email || !role || !organizationId) {
      throw new Error("Missing required fields");
    }

    const { data: inviteData, error: inviteError } = await supabase
      .from('organization_members')
      .insert({
        organization_id: organizationId,
        invited_email: email.toLowerCase().trim(),
        role: role,
        status: 'pending'
      })
      .select('invite_token')
      .single();

    if (inviteError) {
      if (inviteError.code === '23505') {
        throw new Error("This email has already been invited or is a member of the organization.");
      }
      throw inviteError;
    }

    const { data: orgData } = await supabase
      .from('organizations')
      .select('name')
      .eq('id', organizationId)
      .single();
      
    const orgName = orgData?.name || 'an organization';
    const token = inviteData.invite_token;

    // Use Origin header to construct link
    const origin = req.headers.get('origin') || 'https://www.ralvo.com.ng';
    const inviteLink = `${origin}/join-team?token=${token}`;
    const { subject, html } = teamInvite({ orgName, role, link: inviteLink });

    await sendBrevoEmail(email, "Team Member", subject, html);

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error: any) {
    console.error("Error inviting member:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  }
});
