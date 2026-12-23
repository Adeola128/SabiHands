// @ts-nocheck
import { Webhook } from "https://esm.sh/standardwebhooks@1.0.0";
import { sendBrevoEmail } from "../_shared/brevo.ts";
import { accountChanged, accountInvite, changeEmail, confirmEmail, resetPassword, securityCode, signInCode } from "../_shared/emails.ts";

export const handle = async (req: Request): Promise<Response> => {
  try {
    // Only Supabase Auth may ask for these. It signs every call with this secret; without it, nothing is sent.
    const secret = Deno.env.get("SEND_EMAIL_HOOK_SECRET");
    if (!secret) throw new Error("SEND_EMAIL_HOOK_SECRET is not set");
    const body = await req.text();
    let payload: any;
    try {
      payload = new Webhook(secret.replace("v1,whsec_", "")).verify(body, Object.fromEntries(req.headers));
    } catch {
      return new Response(JSON.stringify({ error: "Not allowed" }), { status: 401 });
    }
    // Never log the payload: it holds live codes and links.
    const { user, email_data } = payload;
    
    if (!user || !user.email || !email_data) {
      console.error("Invalid payload structure");
      return new Response(JSON.stringify({ error: "Invalid payload" }), { status: 400 });
    }

    const name = user.user_metadata?.full_name || user.email;
    const action = email_data.email_action_type;

    const verifyLink = (tokenHash: string) =>
      `${Deno.env.get("SUPABASE_URL")}/auth/v1/verify?${new URLSearchParams({
        token: tokenHash,
        type: action,
        redirect_to: email_data.redirect_to || email_data.site_url || "https://www.ralvo.com.ng",
      })}`;

    if (action === "email_change") {
      // Supabase names these the wrong way round on purpose: token_hash_new belongs to the
      // current address, token_hash belongs to the new one.
      if (email_data.token_hash_new) {
        const current = changeEmail(verifyLink(email_data.token_hash_new), user.new_email);
        await sendBrevoEmail(user.email, name, current.subject, current.html);
      }
      const next = changeEmail(verifyLink(email_data.token_hash), user.new_email);
      await sendBrevoEmail(user.new_email || user.email, name, next.subject, next.html);
    } else {
      const { subject, html } = buildEmail(action, email_data.token, verifyLink(email_data.token_hash));
      await sendBrevoEmail(user.email, name, subject, html);
    }

    // IMPORTANT: The Auth hook MUST return a 200 response for Supabase Auth to proceed.
    return new Response(JSON.stringify({ success: true }), {
      headers: { "Content-Type": "application/json" },
      status: 200,
    });

  } catch (error: any) {
    console.error("Error in auth-send-email hook:", error);
    // Even if it fails, returning 500 will abort the auth flow, returning the error to the user frontend
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { "Content-Type": "application/json" },
      status: 500,
    });
  }
};

function buildEmail(action: string, token: string, link: string) {
  switch (action) {
    case "signup":
      return confirmEmail(token);
    case "recovery":
      return resetPassword(link);
    case "magiclink":
    case "email":
      return signInCode(token, link);
    case "invite":
      return accountInvite(link);
    case "reauthentication":
      return securityCode(token);
    default:
      if (action?.endsWith("_notification")) return accountChanged(action);
      throw new Error(`No email designed for: ${action}`);
  }
}
