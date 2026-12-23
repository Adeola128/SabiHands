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

    // The database decides who is an admin. The role inside the user's own account data can be edited by them.
    const { data: caller } = await supabaseAdmin.from('users').select('role').eq('id', user.id).single();
    if (caller?.role !== 'admin') {
      throw new Error("You must be an administrator to invite new platform admins.");
    }

    const { email } = await req.json();
    if (!email) throw new Error("Missing email address");

    // 2. Create the account and its private link. The link signs them in to choose a password.
    const { data: invite, error: inviteError } = await supabaseAdmin.auth.admin.generateLink({
      type: 'invite',
      email,
      options: { data: { role: 'admin' }, redirectTo: 'https://www.ralvo.com.ng/reset-password' },
    });
    if (inviteError) throw inviteError;

    // 3. Everyone starts as a volunteer, so make this one an admin
    const { error: roleError } = await supabaseAdmin.from('users').update({ role: 'admin' }).eq('id', invite.user.id);
    if (roleError) throw roleError;

    const inviteLink = invite.properties.action_link;
    // 4. Send the email
    await askForEmail("admin-invite", { to: email, link: inviteLink });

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
