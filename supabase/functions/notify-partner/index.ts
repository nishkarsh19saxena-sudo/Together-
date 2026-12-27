import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SignJWT, importPKCS8 } from "https://esm.sh/jose@5";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type"
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: req.headers.get("Authorization")! } } }
    );
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) return new Response("Unauthorized", { status: 401, headers: cors });

    const { partnerId } = await req.json();
    const { data: me } = await supabase.from("profiles").select("pair_id,status").eq("id", user.id).single();
    const { data: partner } = await supabase.from("profiles").select("id,pair_id,status").eq("id", partnerId).single();
    if (!me || !partner || !me.pair_id || me.pair_id !== partner.pair_id || me.status !== "available") {
      return new Response("Not an authorized partner notification", { status: 403, headers: cors });
    }

    const service = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: devices } = await service.from("device_tokens").select("token").eq("user_id", partnerId);
    if (!devices?.length) return new Response(JSON.stringify({ sent: 0 }), { headers: { ...cors, "Content-Type": "application/json" } });

    const account = JSON.parse(Deno.env.get("FIREBASE_SERVICE_ACCOUNT_JSON")!);
    const privateKey = await importPKCS8(account.private_key, "RS256");
    const now = Math.floor(Date.now() / 1000);
    const assertion = await new SignJWT({ scope: "https://www.googleapis.com/auth/firebase.messaging" })
      .setProtectedHeader({ alg: "RS256", typ: "JWT" })
      .setIssuer(account.client_email)
      .setSubject(account.client_email)
      .setAudience("https://oauth2.googleapis.com/token")
      .setIssuedAt(now).setExpirationTime(now + 3600).sign(privateKey);

    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion })
    });
    const oauth = await tokenResponse.json();
    if (!oauth.access_token) throw new Error("Could not authenticate with Firebase.");

    let sent = 0;
    for (const device of devices) {
      const result = await fetch(`https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`, {
        method: "POST",
        headers: { Authorization: `Bearer ${oauth.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ message: {
          token: device.token,
          notification: { title: "They're available ❤️", body: "Your partner is available now." },
        } })
      });
     const responseText = await result.text();

console.log("FCM status:", result.status);
console.log("FCM response:", responseText);

if (result.ok) {
  sent++;
} else if (result.status === 404 || result.status === 400) {
  await service.from("device_tokens").delete().eq("token", device.token);
}
    }
    return new Response(JSON.stringify({ sent }), { headers: { ...cors, "Content-Type": "application/json" } });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500, headers: { ...cors, "Content-Type": "application/json" } });
  }
});
