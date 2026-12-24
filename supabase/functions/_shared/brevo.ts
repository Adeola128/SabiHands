import { toText } from "./emails.ts";

export const sendBrevoEmail = async (
  toEmail: string,
  toName: string,
  subject: string,
  htmlContent: string,
  /** Shows an unsubscribe button beside our name in Gmail and Yahoo */
  stop?: { token?: string | null; what: "tips" | "gigs" | "news" }
) => {
  const apiKey = Deno.env.get("BREVO_API_KEY");

  if (!apiKey) {
    throw new Error("BREVO_API_KEY is not set in the environment.");
  }

  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "Accept": "application/json",
      "Content-Type": "application/json",
      "api-key": apiKey,
    },
    body: JSON.stringify({
      sender: {
        name: "Ralvo",
        email: "partnership@oratora.com.ng",
      },
      to: [
        {
          email: toEmail,
          name: toName,
        },
      ],
      subject: subject,
      htmlContent: htmlContent,
      textContent: toText(htmlContent),
      ...(stop?.token && {
        headers: {
          "List-Unsubscribe": `<${Deno.env.get("SUPABASE_URL")}/functions/v1/emails/stop?t=${encodeURIComponent(stop.token)}&what=${stop.what}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
      }),
    }),
  });

  if (!response.ok) {
    const errorData = await response.text();
    throw new Error(`Failed to send email via Brevo: ${errorData}`);
  }

  return await response.json();
};

