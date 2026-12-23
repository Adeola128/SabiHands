// @ts-nocheck
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sendBrevoEmail } from "../_shared/brevo.ts";
import { finishProfile, firstName } from "../_shared/emails.ts";

export const handle = async (req: Request): Promise<Response> => {
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Runs once a day. Only new volunteers with an unfinished profile hear from us, at most twice:
    // a day after they join, and once more at least three days later. Then we stop.
    const DAY = 24 * 60 * 60 * 1000;
    const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();

    const { data: users, error } = await supabase
      .from('users')
      .select('id, email')
      .eq('role', 'volunteer')
      .lt('created_at', ago(1))
      .gte('created_at', ago(14));
    if (error) throw new Error(`Failed to fetch volunteers: ${error.message}`);

    const ids = (users || []).map((u: any) => u.id);
    const { data: profiles, error: profileError } = await supabase
      .from('volunteer_profiles').select('user_id, full_name, interests, bio').in('user_id', ids);
    if (profileError) throw new Error(`Failed to fetch profiles: ${profileError.message}`);
    const { data: sent, error: sentError } = await supabase
      .from('email_log').select('user_id, sent_at').eq('kind', 'finish_profile').in('user_id', ids);
    if (sentError) throw new Error(`Failed to fetch sent emails: ${sentError.message}`);

    const profileOf = new Map((profiles || []).map((v: any) => [v.user_id, v]));
    const targets = (users || []).filter((u: any) => {
      const before = (sent || []).filter((row: any) => row.user_id === u.id);
      if (before.length >= 2 || before.some((row: any) => Date.parse(row.sent_at) > Date.parse(ago(3)))) return false;
      const profile: any = profileOf.get(u.id);
      return !profile?.interests?.length || !profile?.bio;
    });

    const results = [];
    for (const target of targets) {
      if (!target.email) continue;
      
      const name = (profileOf.get(target.id) as any)?.full_name || "Volunteer";

      const { subject, html } = finishProfile(firstName(name));

      try {
        // Written down first, so a problem later can never mean the same email every day
        const { error: logError } = await supabase.from('email_log').insert({ user_id: target.id, kind: 'finish_profile' });
        if (logError) throw logError;
        await sendBrevoEmail(target.email, name, subject, html);
        results.push({ email: target.email, status: 'success' });
      } catch (e: any) {
        console.error(`Failed to send to ${target.email}:`, e);
        results.push({ email: target.email, status: 'error', error: e.message });
      }
    }

    return new Response(JSON.stringify({ success: true, processed: targets.length, results }), {
      headers: { "Content-Type": "application/json" },
      status: 200,
    });

  } catch (error: any) {
    console.error("Error running onboarding check:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { "Content-Type": "application/json" },
      status: 500,
    });
  }
};
