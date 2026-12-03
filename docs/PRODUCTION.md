# Putting Avalen into production (web app at app.avalenapp.com)

One server runs the web app and the API at **https://app.avalenapp.com**. Coaches and
clients use the same account in a browser (phone or laptop), the iPhone app and, later,
the Android app. Staging stays where it is for testing; production has its own database,
buckets, keys and secrets and never shares data with staging.

Do the steps in order. Each one says what "done" looks like. Values you paste into
dashboards (keys, tokens) never go into the repository.

Rough monthly cost for the pilot: Render web service Starter (~$7) + PostgreSQL
Basic-256MB (~$6) + backup cron job (a few cents per run) + Cloudflare R2 (free up to
10 GB) + Resend (free up to 3,000 emails). Check Render's pricing page for current prices.

## 1. Cloudflare R2: two private buckets

In Cloudflare → R2:

1. Create bucket **`avalen-production-media`** (location: Europe/EEUR or automatic).
   Leave public access **off**.
2. Create bucket **`avalen-production-backups`**, also private. Under Settings → Object
   lifecycle rules, add a rule that deletes objects after **30 days** (or longer).
3. R2 → Manage API tokens → Create token, twice:
   - one with **Object Read & Write** on `avalen-production-media` only;
   - one with **Object Read & Write** on `avalen-production-backups` only.
   For each, keep the **Access Key ID**, **Secret Access Key** and the **S3 endpoint**
   (`https://<account id>.r2.cloudflarestorage.com`) in your password manager.

Done when: two private buckets and two tokens, each limited to its own bucket.

## 2. Resend: email from avalenapp.com

Skip if staging already sends from a verified `avalenapp.com` domain: production can
use a new API key on the same domain.

1. Resend → Domains → Add `avalenapp.com`, add the DNS records it shows in Cloudflare
   DNS, wait for **Verified**.
2. Resend → API keys → create a key named `avalen-production` with sending access.

Done when: the domain shows Verified and you have the production API key.

## 3. Render: create production from the Blueprint

1. Render → **New → Blueprint** → choose this repository and branch `main`.
2. Set **Blueprint path** to **`render.production.yaml`** (not `render.yaml`, which is
   staging).
3. Render lists what it will create: `avalen-production` (web), `avalen-production-backup`
   (cron) and `avalen-production-db` (PostgreSQL 17, Frankfurt). Fill in each value it
   asks for:

   | Setting | Value |
   | --- | --- |
   | `AVALEN_R2_BUCKET` | `avalen-production-media` |
   | `AVALEN_R2_ENDPOINT` | the S3 endpoint from step 1 |
   | `AVALEN_R2_ACCESS_KEY_ID` / `AVALEN_R2_SECRET_ACCESS_KEY` | the **media** token |
   | `AVALEN_EMAIL_API_KEY` | the Resend production key |
   | `AVALEN_EMAIL_FROM` | `Avalen <no-reply@avalenapp.com>` |
   | `AVALEN_BACKUP_R2_BUCKET` (cron job) | `avalen-production-backups` |
   | `AVALEN_BACKUP_R2_ENDPOINT` (cron job) | the S3 endpoint |
   | `AVALEN_BACKUP_R2_ACCESS_KEY_ID` / `…_SECRET_ACCESS_KEY` (cron job) | the **backups** token |

4. Apply. Render generates `AVALEN_SECRETS_KEY` and `AVALEN_SETUP_TOKEN`. Open the web
   service → Environment, copy **`AVALEN_SECRETS_KEY`** into your password manager now.
   Without it a restored backup can't read stored payment or wearable tokens.
5. The first deploy runs the database migrations. If a setting is missing, the deploy
   fails and the log lists which one (never its value).

Done when: the web service shows **Live** and its `onrender.com` address answers
`/api/health` with `{"status":"ok"}`.

## 4. The address: app.avalenapp.com

1. Render → `avalen-production` → Settings → Custom Domains: `app.avalenapp.com` is
   already listed from the Blueprint. Render shows the DNS record it needs (a CNAME to
   `avalen-production.onrender.com`).
2. Cloudflare → DNS for avalenapp.com → Add record: **CNAME**, name **`app`**, target
   the value Render shows. Proxy status: **DNS only** (grey cloud) for now.
3. Back in Render, click Verify and wait until the domain shows **Verified** and the
   certificate is issued. Leaving the record on DNS only is fine. If you later switch it
   to Proxied, first set Cloudflare → SSL/TLS → Overview to **Full (strict)**.
4. Optional, recommended: send the bare domain to the app until a marketing site exists.
   Cloudflare → Rules → Redirect Rules → "Redirect from root to app":
   when hostname equals `avalenapp.com` (and `www.avalenapp.com`), redirect to
   `https://app.avalenapp.com` with status 301. Add proxied DNS records for `@` and
   `www` (e.g. `AAAA 100::`) so the rule can run.

Done when: https://app.avalenapp.com opens the Avalen sign-in screen with a valid
certificate, and https://app.avalenapp.com/api/health returns `{"status":"ok"}`.

## 5. Check it before anyone uses it

On a phone **and** a laptop, in a private browser window:

- [ ] Create a coach account (name, email, mobile number, password). It opens an empty
      workspace and shows a coach code.
- [ ] In another private window, join with that coach code as a client. The coach sees
      the client, with their email and mobile number on the client's Overview.
- [ ] The client completes the intake, logs a workout, sends a check-in with a photo
      and a voice note. The coach sees each, opens the photo, plays the voice note and
      opens the check-in PDF.
- [ ] "Forgot password?" sends a 6-digit code from no-reply@avalenapp.com and the new
      password works.
- [ ] Sign out on the laptop, sign in again: everything is still there. Sign in to the
      same account on the phone: the same records.
- [ ] Add to Home Screen (iPhone Safari → Share → Add to Home Screen; Android Chrome →
      Install app): the Avalen icon appears and opens full screen.
- [ ] Render → `avalen-production-backup` → Trigger run: it finishes and a file appears
      in `avalen-production-backups`.
- [ ] Delete the test accounts from the app (the account settings' **Delete account**
      section), so the pilot starts clean.

## 6. Releasing an update

1. Test the commit on staging first (Render → `avalen-staging` → Manual Deploy).
2. Then Render → `avalen-production` → Manual Deploy → **Deploy latest commit**.
   Migrations run on start; a failed start leaves the previous version serving.
3. Browsers pick up the new version on their next visit (the page is never cached;
   built files carry new names each release).

## Before the stores (step 2 and 3)

- iPhone and Android store builds point at production:
  `VITE_AVALEN_API_URL=https://app.avalenapp.com pnpm build && pnpm exec cap sync`.
  TestFlight builds for testers can keep pointing at staging.
- The privacy and support pages (`public/privacy.html`, `public/support.html`) still
  need: the operator's legal or trading name, postal address, privacy and support email
  addresses, the "last updated" date, and a decision on the age limit (16) and media
  retention (365 days). The App Store and Google Play both require these pages to be
  complete and public at app.avalenapp.com/privacy.html and /support.html.
