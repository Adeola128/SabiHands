// @ts-nocheck
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sendBrevoEmail } from "../_shared/brevo.ts";
import { firstName, welcome } from "../_shared/emails.ts";

export const handle = async (req: Request): Promise<Response> => {
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const payload = await req.json();

    // Expected payload from Database Webhook on insert to `volunteer_profiles`
    const { record, type } = payload;
    
    if (type !== "INSERT" || !record || !record.user_id) {
       return new Response(JSON.stringify({ error: "Invalid payload" }), { status: 400 });
    }

    const { user_id, full_name } = record;

    // Fetch the user's email from the users table
    const { data: userData, error: userError } = await supabase
      .from('users')
      .select('email')
      .eq('id', user_id)
      .single();

    if (userError || !userData) {
      console.error("Error fetching user email:", userError);
      return new Response(JSON.stringify({ error: "User email not found" }), { status: 500 });
    }

    const email = userData.email;

    const { subject, html } = welcome(firstName(full_name));

    const result = await sendBrevoEmail(email, full_name || email, subject, html);

    return new Response(JSON.stringify({ success: true, result }), {
      headers: { "Content-Type": "application/json" },
      status: 200,
    });

  } catch (error: any) {
    console.error("Error sending welcome email:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { "Content-Type": "application/json" },
      status: 500,
    });
  }
};
