// @ts-nocheck
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sendBrevoEmail } from "../_shared/brevo.ts";
import { firstName, weeklyGigs } from "../_shared/emails.ts";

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

    // Open gigs that have not started yet, soonest first
    const now = new Date();

    const { data: recentGigs, error: gigsError } = await supabase
      .from('gigs')
      .select('*, organizations(name)')
      .eq('status', 'published')
      .gte('date_start', now.toISOString())
      .order('date_start', { ascending: true })
      .limit(5);

    if (gigsError || !recentGigs || recentGigs.length === 0) {
      return new Response(JSON.stringify({ message: "No open gigs to recommend" }), { headers: corsHeaders, status: 200 });
    }

    // Fetch all volunteers
    const { data: volunteers, error: volError } = await supabase
      .from('users')
      .select(`
        id,
        email,
        volunteer_profiles (
          full_name
        )
      `)
      .eq('role', 'volunteer');

    if (volError || !volunteers || volunteers.length === 0) {
      return new Response(JSON.stringify({ message: "No volunteers to email" }), { headers: corsHeaders, status: 200 });
    }

    const gigs = recentGigs.map((gig: any) => ({
      id: gig.id,
      title: gig.title,
      orgName: gig.organizations?.name || 'An organisation',
      type: gig.type,
      location: gig.location,
      dateStart: gig.date_start,
    }));

    const results = [];
    for (const vol of volunteers) {
      if (!vol.email) continue;
      
      const profile = Array.isArray(vol.volunteer_profiles) ? vol.volunteer_profiles[0] : vol.volunteer_profiles;
      const name = profile?.full_name || "Volunteer";

      const { subject, html } = weeklyGigs(firstName(name), gigs);

      try {
        await sendBrevoEmail(vol.email, name, subject, html);
        results.push({ email: vol.email, status: 'success' });
      } catch (e: any) {
        console.error(`Failed to send to ${vol.email}:`, e);
        results.push({ email: vol.email, status: 'error', error: e.message });
      }
    }

    return new Response(JSON.stringify({ success: true, processed: volunteers.length, results }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });

  } catch (error: any) {
    console.error("Error sending recommendations:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});

