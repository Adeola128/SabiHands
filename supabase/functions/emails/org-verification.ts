// @ts-nocheck
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sendBrevoEmail } from "../_shared/brevo.ts";
import { orgNotVerified, orgVerified } from "../_shared/emails.ts";

export const handle = async (req: Request): Promise<Response> => {
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const payload = await req.json();

    const { record, old_record, type } = payload;
    
    if (type !== "UPDATE" || !record || !record.user_id) {
       return new Response(JSON.stringify({ error: "Invalid payload" }), { status: 400 });
    }

    // Only notify if verification_status has changed from pending to verified or rejected
    if (record.verification_status === old_record?.verification_status) {
      return new Response(JSON.stringify({ message: "No verification status change detected" }), { status: 200 });
    }

    if (record.verification_status !== 'verified' && record.verification_status !== 'rejected') {
      return new Response(JSON.stringify({ message: "Verification status is not verified or rejected" }), { status: 200 });
    }

    const { name, user_id, rejection_reason } = record;

    // Fetch Org Owner Info
    const { data: orgUser } = await supabase.from('users').select('email').eq('id', user_id).single();
    if (!orgUser?.email) {
      throw new Error("Organization user email not found");
    }

    const { subject, html } = record.verification_status === 'verified'
      ? orgVerified(name)
      : orgNotVerified(name, rejection_reason);

    const result = await sendBrevoEmail(orgUser.email, name, subject, html);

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
