// @ts-nocheck
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sendBrevoEmail } from "../_shared/brevo.ts";
import { deadlineReminder, firstName } from "../_shared/emails.ts";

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
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Get gigs that are active and have upcoming deadlines (within 48h)
    const now = new Date();
    const in48Hours = new Date(now.getTime() + 48 * 60 * 60 * 1000);
    const in24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    const { data: gigs, error: gigsError } = await supabase
      .from('gigs')
      .select('id, title, date_end, organization_id')
      .eq('status', 'published')
      .lte('date_end', in48Hours.toISOString())
      .gt('date_end', now.toISOString());

    if (gigsError) throw gigsError;

    let emailsSent = 0;

    for (const gig of gigs || []) {
      const gigDeadline = new Date(gig.date_end);
      const is24h = gigDeadline.getTime() <= in24Hours.getTime();
      const reminderType = is24h ? '24h' : '48h';

      // Get accepted applications that haven't received this specific reminder
      const { data: applications, error: appError } = await supabase
        .from('applications')
        .select(`
          id, 
          email_reminders_sent, 
          volunteer_id,
          profiles:profiles!volunteer_id (full_name, email)
        `)
        .eq('gig_id', gig.id)
        .eq('status', 'accepted');

      if (appError) continue;

      for (const app of applications || []) {
        const sentReminders = Array.isArray(app.email_reminders_sent) ? app.email_reminders_sent : [];
        if (sentReminders.includes(reminderType)) continue;

        const volunteerEmail = app.profiles?.email;
        const volunteerName = app.profiles?.full_name || 'Volunteer';

        if (!volunteerEmail) continue;

        const { subject, html } = deadlineReminder({
          name: firstName(volunteerName),
          gigTitle: gig.title,
          gigId: gig.id,
          hoursLeft: is24h ? 24 : 48,
          ends: gig.date_end,
        });

        try {
          await sendBrevoEmail(volunteerEmail, volunteerName, subject, html);
          
          // Update database
          await supabase
            .from('applications')
            .update({ email_reminders_sent: [...sentReminders, reminderType] })
            .eq('id', app.id);
            
          emailsSent++;
        } catch (emailError) {
          console.error("Failed to send email to", volunteerEmail, emailError);
        }
      }
    }

    return new Response(JSON.stringify({ success: true, emailsSent }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error: any) {
    console.error("Error triggering reminders:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 400,
    });
  }
});
