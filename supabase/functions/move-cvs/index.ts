// @ts-nocheck
// Runs once, called by Ralvo's own database with the email key. Remove it when the CVs have moved.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { fromRalvo, notAllowed } from "../_shared/guard.ts";
import { run } from "./core.ts";

serve(async (req: Request) => {
  if (!(await fromRalvo(req))) return notAllowed();
  try {
    const { step, files } = await req.json();
    return new Response(JSON.stringify(await run(step, Deno.env.get("SUPABASE_URL"), Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"), files)), { headers: { "Content-Type": "application/json" } });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500, headers: { "Content-Type": "application/json" } });
  }
});
