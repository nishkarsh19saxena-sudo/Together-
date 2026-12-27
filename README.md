# Together — private availability app

A deliberately small two-person app:
- Pair two accounts with a one-time code.
- Each person has only `available` or `busy`.
- Status changes sync through Supabase Realtime.
- The partner receives a push notification when someone changes from busy to available.
- The last status is stored and is not reset when the app closes.

## 1. Create Supabase project
1. Create a project at https://supabase.com.
2. Open **SQL Editor** and run `supabase/schema.sql`.
3. In Project Settings → API, copy the Project URL and anon/public key.
4. In Authentication → Providers, enable Email. For quick testing, you may disable email confirmations temporarily; turn them back on before real use.
5. In Database → Replication, ensure `profiles` is enabled for Realtime if the SQL publication command did not enable it.

## 2. Create Firebase project for Android web push
1. Create a project at https://console.firebase.google.com.
2. Add a Web App and copy its config into `.env` (see `.env.example`).
3. In Project Settings → Cloud Messaging → Web Push certificates, generate a key pair and set `VITE_FIREBASE_VAPID_KEY`.
4. Replace the `YOUR_...` values in `public/firebase-messaging-sw.js` with the same Firebase web app config.
5. In Firebase → Project Settings → Service accounts, generate a private key. Keep this JSON private.

## 3. Configure and run locally
```bash
cp .env.example .env
# Fill in all values
npm install
npm run dev
```
Open the local URL in Chrome. Create an account for each person and pair them using the code.

## 4. Configure push notifications
Deploy the Edge Function:
```bash
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase functions deploy notify-partner
```
Set function secrets (paste the entire Firebase service-account JSON as one value):
```bash
supabase secrets set FIREBASE_SERVICE_ACCOUNT_JSON='{"type":"service_account",...}'
```
The function also needs the normal Supabase environment variables. Supabase provides `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to deployed Edge Functions.

## 5. Deploy the PWA
Deploy the Vite app to Vercel (or another HTTPS host):
```bash
npm run build
```
Import the repository into Vercel and add all `.env` values as environment variables. Redeploy after setting them. Push notifications require HTTPS.

On each Android phone:
1. Open the deployed HTTPS URL in Chrome.
2. Sign in, then tap **Enable notifications** and allow notifications.
3. Use Chrome's menu → **Add to Home screen** (or **Install app**).

## Important notes
- Notifications are sent only for the `busy` → `available` transition.
- Browser push is permission-based. Both users must enable it on their own phone.
- Android battery restrictions, browser settings, and network conditions can delay delivery.
- Keep Firebase service-account JSON and the Supabase service-role key out of frontend code and Git.
- The pairing SQL is a starter implementation. Before public release, add rate limits for invite creation and consider an explicit unpair flow.
