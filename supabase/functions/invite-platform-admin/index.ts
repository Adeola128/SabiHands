import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sendBrevoEmail } from "../_shared/brevo.ts";
import { adminInvite } from "../_shared/emails.ts";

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
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const authHeader = req.headers.get('Authorization');

    if (!authHeader) throw new Error("No authorization header");

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);
    const supabaseClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY") ?? "", {
        global: { headers: { Authorization: authHeader } },
    });

    // 1. Verify caller is an admin
    const { data: { user }, error: authErr } = await supabaseClient.auth.getUser();
    if (authErr || !user) throw new Error("Unauthorized");

    const { data: callerProfile } = await supabaseAdmin
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();

    // Check if caller is admin (allow if role is admin or if they have special permissions)
    // Sometimes user metadata has role instead of profiles table, checking both.
    const isCallerAdmin = callerProfile?.role === 'admin' || user.user_metadata?.role === 'admin';
    if (!isCallerAdmin) {
      throw new Error("You must be an administrator to invite new platform admins.");
    }

    const { email } = await req.json();
    if (!email) throw new Error("Missing email address");

    // 2. Generate invite link via Supabase Admin API
    const { data: linkData, error: linkErr } = await supabaseAdmin.auth.admin.generateLink({
      type: 'invite',
      email: email,
      options: {
        data: { role: 'admin' } // Set metadata role to admin upon signup
      }
    });

    if (linkErr) throw linkErr;

    // 3. Update the new user's profile to admin if the user was just created
    if (inviteData.user?.id) {
       await supabaseAdmin.from('profiles').update({ role: 'admin' }).eq('id', inviteData.user.id);
    }

    const token = inviteData.invite_token;
    
    // Use Origin header to construct link
    const origin = req.headers.get('origin') || 'https://www.ralvo.com.ng';
    const inviteLink = `${origin}/join-team?admin_token=${token}`;
    const { subject, html } = adminInvite(inviteLink);

    // 4. Send the email using Brevo
    await sendBrevoEmail(email, "Platform Admin", subject, html);

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error: any) {
    console.error("Error inviting admin:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  }
});
