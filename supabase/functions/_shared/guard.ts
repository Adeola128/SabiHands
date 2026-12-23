// These functions are reachable by anyone on the internet, so each one first checks that the call
// came from Ralvo's own database, which keeps a random key in its vault, or from another of our functions.
export async function fromRalvo(req: Request): Promise<boolean> {
  const candidate = req.headers.get("x-ralvo-key");
  if (!candidate) return false;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (service && candidate === service) return true;
  const answer = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/rpc/is_email_key`, {
    method: "POST",
    headers: { apikey: service, Authorization: `Bearer ${service}`, "Content-Type": "application/json" },
    body: JSON.stringify({ candidate }),
  });
  if (!answer.ok) {
    console.error("Could not check the email key:", answer.status);
    return false;
  }
  return (await answer.json()) === true;
}

export const notAllowed = () =>
  new Response(JSON.stringify({ error: "Not allowed" }), { status: 401, headers: { "Content-Type": "application/json" } });

// For our other functions: ask the emails function to send one
export async function askForEmail(name: string, details: Record<string, unknown>): Promise<void> {
  const answer = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/emails/${name}`, {
    method: "POST",
    headers: { "x-ralvo-key": Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", "Content-Type": "application/json" },
    body: JSON.stringify(details),
  });
  if (!answer.ok) throw new Error("The invite was saved, but the email could not be sent.");
}
