import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { askForEmail } from "../_shared/guard.ts";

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

    // Always our own address: a caller could fake the Origin header and send people to another site
    const inviteLink = `https://www.ralvo.com.ng/join-team?token=${token}`;
    await askForEmail("team-invite", { to: email, orgName, role, link: inviteLink });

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
