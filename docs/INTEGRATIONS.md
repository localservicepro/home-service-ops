# Setting up the integrations: the full guide

This guide sets up every outside service Home Service Ops uses, click by click. Each section says what the integration does, what you need before you start, every address to paste (written out in full), every secret to copy, how to test it, and what to check if it doesn't work.

**Contents**

0. [Before you start](#0-before-you-start)
1. [Email (Resend)](#1-email-resend)
2. [Stripe: plans and client card payments](#2-stripe-plans-and-client-card-payments)
3. [Square](#3-square-card-payments-as-an-alternative-to-stripe)
4. [GoCardless](#4-gocardless-becs-direct-debit)
5. [Xero](#5-xero-invoices-and-payments-in-the-businesss-books)
   - 5b. [QuickBooks Online](#5b-quickbooks-online-invoices-and-payments-in-the-businesss-books)
6. [LeadConnector / GoHighLevel](#6-leadconnector--gohighlevel)
7. [Google: sign-in, Calendar, Business Profile, Maps](#7-google-sign-in-calendar-business-profile-and-maps)
8. [Dispatch map and routing](#8-dispatch-map-and-routing)
9. [myCRMSIM (SMS)](#9-mycrmsim-sms-from-each-businesss-own-number)
10. [Push notifications (Firebase)](#10-push-notifications-firebase)
11. [Sales Brain](#11-sales-brain)
12. [Supabase sign-in addresses](#12-supabase-sign-in-addresses)
13. [Automatic deploys from GitHub](#13-automatic-deploys-from-github)
14. [Checklists](#14-checklists)

---

## 0. Before you start

### The two addresses

| What | Address |
| --- | --- |
| The web app (what businesses and crews use) | `https://home.localservicepro.com.au` |
| The API (what Stripe, Google, Square and the others talk to) | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api` |

Every callback and webhook in this guide uses the **API** address, written out in full. Don't swap in `home.localservicepro.com.au` for those. That domain only passes `/api/integrations/…` (Sales Brain) through to the API. Anything else, such as `https://home.localservicepro.com.au/api/stripe/webhook`, just loads the app's home page, and the provider gets the wrong answer.

After a business connects something or pays, they always land back on `https://home.localservicepro.com.au`.

### Where every key goes: Supabase secrets

Every integration key is a **Supabase Edge Function secret**. Never put them in Vercel, GitHub (except the two in section 13), the code, or a chat message. Anything in a `VITE_` Vercel variable ends up inside the website's JavaScript, where anyone can read it.

**How to add a secret:**

1. Open the project's secrets page: <https://supabase.com/dashboard/project/gcuzmuztikisxsmkgtbi/functions/secrets>. You can also get there from supabase.com → project **gcuzmuztikisxsmkgtbi** → left sidebar **Edge Functions** → **Secrets**.
2. Click **Add new secret**.
3. **Name:** type it exactly as written in this guide, in capitals with underscores (for example `STRIPE_SECRET_KEY`).
4. **Value:** paste the value with no spaces or quotes around it.
5. Click **Save**.

Secrets work from the next request; nothing needs redeploying. To change one, edit it on the same page.

Until an integration's secrets are set, its card in **Settings → Integrations** says it isn't set up yet. Nothing else is affected, so you can do the sections in any order.

### Test first, then live

Stripe, Square and GoCardless each have a test (sandbox) mode and a live mode, with **separate** keys, client IDs and webhooks. Set each one up in test mode, try it, then repeat in live mode and replace the secrets with the live values. Businesses that connected in test mode must connect again in live mode.

### Suggested order

1. Email (section 1): quotes, invoices, invites and password resets depend on it.
2. Supabase sign-in addresses (section 12).
3. Stripe (section 2): your own subscription income, and card payments for clients.
4. Google (section 7).
5. Everything else, as you need it.

---

## 1. Email (Resend)

**What it does:** sends quotes, invoices, crew invites, review requests and password resets. Emails come from `"<Business name>" <hello@home.localservicepro.com.au>`, and replies go to the business's own email address.

**You need:** the resend.com account, and access to the DNS settings for `localservicepro.com.au`. That's wherever the `home` record pointing at Vercel was added: your domain registrar, Cloudflare and so on. It isn't Vercel.

### Steps

1. **Add the secrets** in Supabase:

   | Secret | Value |
   | --- | --- |
   | `RESEND_API_KEY` | The Resend API key ("Home Service Ops (Supabase api function)", send-only, limited to `home.localservicepro.com.au`). If you need a new one: resend.com → **API Keys** → **Create API key** → permission **Sending access** → domain `home.localservicepro.com.au`. |
   | `EMAIL_DOMAIN` | Optional. Leave it unset; the default is `home.localservicepro.com.au`. |

2. **Add the DNS records** at your DNS host. The **Name** is the part before `.localservicepro.com.au`. Some hosts want the full name instead, such as `resend._domainkey.home.localservicepro.com.au`.

   | Type | Name | Value | Priority |
   | --- | --- | --- | --- |
   | TXT | `resend._domainkey.home` | `p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQDGCU1oJRCJait6xTcyikS6GqBit++bykyi35a+Fk/lj/9e81hj3JcT1CBJ3VoMYWPBuHsyya2NeY5bxQdwpFj48B2JUXlwGOAPtVJhh8M0O5LynLIyGUvfgBmMuIdQebhfxLogiuG44jy5qiQ23iUL6UK0Wi9p7+qwt/kAIO3UrwIDAQAB` | |
   | MX | `send.home` | `feedback-smtp.ap-northeast-1.amazonses.com` | 10 |
   | TXT | `send.home` | `v=spf1 include:amazonses.com ~all` | |
   | CNAME | `rsend.home` | `send.forge.rmta.net` | |
   | TXT (recommended) | `_dmarc.home` | `v=DMARC1; p=none; rua=mailto:info@localservicepro.com.au` | |

   These don't touch the `home` record that points the app at Vercel, or the root domain's own email.

3. **Verify:** go to resend.com → **Domains** → `home.localservicepro.com.au` → **Verify DNS records**. It's ready when every row is green, usually within minutes; DNS can take up to a few hours.

### Test

In the app, send a quote to your own Gmail. It should arrive from `"<Business name>" <hello@home.localservicepro.com.au>`, and replying should go to the business's email.

### If it doesn't work

| What you see | Fix |
| --- | --- |
| "Email isn't set up" in the app | `RESEND_API_KEY` is missing or misspelt. |
| Resend shows the domain as not verified | A DNS record is missing or has the wrong name. Check whether your host wants the short name or the full name. |
| Emails land in spam | Add the DMARC record, and wait a day for the domain to build a reputation. |

---

## 2. Stripe: plans and client card payments

> **A simpler two-part Stripe guide (our account, and customers connecting) is in [STRIPE-SETUP.md](./STRIPE-SETUP.md).** This section is the short version.

Stripe is used two ways, both from **your** Stripe account:

| | Who pays | Who receives | Stripe account |
| --- | --- | --- | --- |
| **Plans:** Solo $49 a month, Team $129 a month (AUD) | Each business using the app | Local Service Pro | Yours |
| **Pay-now links** for jobs | The business's customers | The business, directly | The business's own, connected to yours through Stripe Connect |

The app takes no cut of job payments. Each business pays Stripe's normal fees on its own account.

**You need:** an activated Stripe account for Local Service Pro (ABN, bank account and ID).

**Addresses for this section** (copy exactly):

| Use | Address |
| --- | --- |
| Connect OAuth redirect | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/stripe/callback` |
| Webhook: your account (plans) | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/stripe/billing_webhook` |
| Webhook: connected accounts (job payments) | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/stripe/webhook` |

The links below go to test mode. For live mode, remove `/test` from the link, or switch the **Test mode** toggle off at the top of the dashboard. On newer accounts, test mode is called a **sandbox**: pick it from the account menu at the top left.

### Part A: your account (plans)

**A1. Business details.**
- In **Settings → Business → Account details**, finish activation: legal name, ABN, address, owner ID, and the bank account for payouts. Country **Australia**, currency **AUD**.
- In **Settings → Business → Public details**: business name "Local Service Pro", a support email and phone, and the statement descriptor (for example `LOCALSERVICEPRO`). The descriptor is what appears on card statements.
- In **Settings → Branding** (<https://dashboard.stripe.com/settings/branding>): logo, icon and brand colour. These show on checkout pages, invoices and receipts.

**A3. Secret key.**
1. Open **Developers → API keys** (<https://dashboard.stripe.com/test/apikeys>).
2. Under **Standard keys**, click **Reveal test key** next to **Secret key** and copy it. It starts with `sk_test_` (`sk_live_` in live mode).
3. Add it in Supabase as **`STRIPE_SECRET_KEY`**.

Don't use the publishable key (`pk_…`) or a restricted key (`rk_…`).

**A4. Plans: nothing to create.** The first time someone picks a plan, the app creates the products and monthly prices itself:

| Plan | Price | Lookup key |
| --- | --- | --- |
| Home Service Ops — Solo | $49 a month, AUD | `hso_solo_monthly_aud` |
| Home Service Ops — Team | $129 a month, AUD | `hso_team_monthly_aud` |

If you'd rather create them by hand, the lookup keys must match exactly. New businesses get a **14-day free trial**; if they subscribe early, they keep the rest of it.

**A5. Customer portal.**
1. Open **Settings → Billing → Customer portal** (<https://dashboard.stripe.com/test/settings/billing/portal>).
2. Turn **on**: **Payment methods** (customers can update their card), **Invoice history**, and **Customer information** (billing address, email).
3. Turn **off**: **Cancel subscriptions** and **Switch plans**. The app does both itself, and it asks the owner why they're cancelling.
4. Set the **Business information** links (terms and privacy) if Stripe asks.
5. Click **Save**. Live mode needs this saved once too, or **Manage billing** and **Update card** fail.

**A6. Webhook for your account (plans).**
1. Open **Developers → Webhooks** (<https://dashboard.stripe.com/test/webhooks>) and click **Add destination**. On older dashboards the button says **Add endpoint**.
2. **Events from:** choose **Your account**.
3. **Events:** search for and tick each of these seven:
   - `checkout.session.completed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `invoice.paid`
   - `invoice.payment_failed`
   - `charge.refunded`
4. Click **Continue**, choose **Webhook endpoint**, then **Continue**.
5. **Endpoint URL:** paste exactly:
   ```
   https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/stripe/billing_webhook
   ```
6. **Description:** "Home Service Ops – plans". Click **Create destination**.
7. On the endpoint's page, under **Signing secret**, click **Reveal** and copy it (`whsec_…`).
8. Add it in Supabase as **`STRIPE_BILLING_WEBHOOK_SECRET`**.

### Part B: client connections (Stripe Connect)

**B1. Turn on Connect.**
1. Open **Connect** (<https://dashboard.stripe.com/test/connect/accounts/overview>) and click **Get started**.
2. Choose to build a **platform**.
3. Complete the **platform profile**: say that your platform lets home-service businesses take card payments from their own customers, into their own Stripe accounts.

**B2. Connect branding.** In **Settings → Connect → Branding** (<https://dashboard.stripe.com/settings/connect>), set the business name "Local Service Pro", the icon, and the brand colour. Businesses see these on the "Connect with Stripe" screen.

**B3. OAuth sign-in.**
1. Open **Settings → Connect → Onboarding options → OAuth** (<https://dashboard.stripe.com/settings/connect/onboarding-options/oauth>).
2. Turn on **OAuth for Standard accounts**.
3. Under **Redirects**, click **Add URI** and paste exactly:
   ```
   https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/stripe/callback
   ```
4. Copy the **Test mode client ID** (`ca_…`). Live mode has its own client ID, shown on the same page in live mode.
5. Add it in Supabase as **`STRIPE_CLIENT_ID`**.

If your account doesn't offer OAuth, tell the developer: the app can switch to Stripe-hosted onboarding instead.

**B4. Webhook for connected accounts (job payments).** This marks jobs Paid the moment the customer pays.
1. **Developers → Webhooks** (<https://dashboard.stripe.com/test/webhooks>) → **Add destination**.
2. **Events from:** choose **Connected accounts**. On older dashboards, tick **Listen to events on Connected accounts**. This is the important part: these payments happen in the businesses' Stripe accounts, not yours.
3. **Events:** tick both:
   - `checkout.session.completed`
   - `checkout.session.async_payment_succeeded`
4. **Continue** → **Webhook endpoint** → **Continue**.
5. **Endpoint URL:** paste exactly:
   ```
   https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/stripe/webhook
   ```
6. **Description:** "Home Service Ops – job payments". Click **Create destination**.
7. **Signing secret** → **Reveal** → copy it (`whsec_…`).
8. Add it in Supabase as **`STRIPE_WEBHOOK_SECRET`**.

The step A6 and B4 addresses look almost the same. A6 ends in `/billing_webhook` and listens to **your account**; B4 ends in `/webhook` and listens to **connected accounts**. Each has its own signing secret.

### Part C: secrets summary

| Secret | From step | Looks like |
| --- | --- | --- |
| `STRIPE_SECRET_KEY` | A3 | `sk_test_…` / `sk_live_…` |
| `STRIPE_BILLING_WEBHOOK_SECRET` | A6 | `whsec_…` |
| `STRIPE_CLIENT_ID` | B3 | `ca_…` |
| `STRIPE_WEBHOOK_SECRET` | B4 | `whsec_…` |

Once `STRIPE_SECRET_KEY` and `STRIPE_CLIENT_ID` are set, the Stripe card in **Settings → Integrations** stops saying "isn't set up for this app yet".

### Part D: test (test mode)

Test cards: `4242 4242 4242 4242` always works. `4000 0000 0000 0341` saves but fails when charged. Use any future expiry date, any CVC and any postcode.

1. **Subscribing:**
   - In the app, sign in as an owner and go to **Settings → Plan & billing → choose Solo**.
   - Pay with `4242…`. You should land back in the app with the plan showing.
   - In Stripe, **Customers** shows the business, and **Subscriptions** shows Solo as trialing or active.
2. **Changes:** in the app, switch to **Team**, use **Update card** (Stripe's page opens), **Cancel** (it asks for a reason and shows an end date), then **Resume**.
3. **A failed payment:**
   - Subscribe a second test business with `4000 0000 0000 0341`.
   - In Stripe, open its subscription and end the trial now (**Actions → Update subscription → Trial → End trial**).
   - The app shows the plan as past due.
4. **A business connecting:**
   - Go to **Settings → Integrations → Connect with Stripe**. A Stripe window opens: create or choose a test account and click **Connect**. It comes back with "Stripe connected".
   - Open any job with a price and mark it **Done**. Then click **Collect payment** → **Card payment** → **Create $… payment link**. Open the link and pay with `4242…`.
   - Within seconds the job turns **Paid**, and the office gets a "payment received" alert.
5. **Webhooks:** in **Developers → Webhooks**, open each endpoint. Recent deliveries show **200**.

### Part E: go live

1. Switch the dashboard to **live mode**.
2. Repeat **A3, A5, A6, B3 and B4**. Live mode has its own secret key, client ID, two webhooks and two signing secrets.
3. Replace all four Supabase secrets with the live values.
4. Businesses that connected in test mode connect again.
5. Make one small real payment, for example a $1 job, then refund it from Stripe.

### Part F: what to send your clients

> **Take card payments in Home Service Ops**
> 1. Go to **Settings → Integrations** and click **Connect with Stripe**.
> 2. Sign in to your Stripe account, or create one (you'll need your ABN, ID and bank account).
> 3. Click **Connect**. That's it.
>
> To get paid for a job, open it once it's **Done** → **Collect payment** → **Card payment** → **Create payment link**, then text or copy the link to your customer. The job is marked paid automatically when they pay. The money goes straight to your Stripe account, at Stripe's standard fees.

### If it doesn't work

| What you see | Fix |
| --- | --- |
| "Stripe isn't set up for this app yet" | `STRIPE_SECRET_KEY` or `STRIPE_CLIENT_ID` is missing. |
| Stripe says "Invalid redirect URI" on connect | The B3 redirect doesn't match character for character, or it was added in the other mode. |
| "That Stripe account is already connected to another business" | One Stripe account can link to only one business in the app. |
| Webhook deliveries show **400** | The signing secret in Supabase belongs to the other endpoint, or to the other mode. |
| **Manage billing** or **Update card** fails in live mode | The customer portal hasn't been saved in live mode (A5). |
| A job stays "awaiting payment" after the customer paid | The B4 webhook is missing, or it was set to "your account" instead of "connected accounts". The app still catches it when someone opens the job. |
| The plan doesn't update after checkout | The A6 webhook is missing. The app catches up within about 10 minutes anyway. |

---

## 3. Square: card payments, as an alternative to Stripe

**What it does:** the same pay-now links as Stripe, for businesses that use Square. Each business picks Stripe or Square in **Settings → Payments**.

**Addresses:**

| Use | Address |
| --- | --- |
| OAuth redirect | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/square/callback` |
| Webhook | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/square/webhook` |

### Steps

1. Go to <https://developer.squareup.com/apps> and click **+** (Create an application). Name it "Home Service Ops".
2. Use the toggle at the top of the app's page to choose **Sandbox** (test first) or **Production**. Each has its own settings.
3. **Credentials:**
   - Copy the **Application ID** → secret **`SQUARE_APP_ID`**. If it starts with `sandbox-`, the app uses Square's sandbox automatically.
   - Copy the **Application secret** (click **Show**) → secret **`SQUARE_APP_SECRET`**.
4. **OAuth** (left menu): set the **Redirect URL** to the address below, then click **Save**. Square allows only one.
   ```
   https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/square/callback
   ```
5. **Webhooks → Subscriptions → Add subscription:**
   - **Name:** "Home Service Ops"
   - **URL:** paste the address below exactly, with no trailing slash. Square signs messages using this exact address.
     ```
     https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/square/webhook
     ```
   - **Events:** `payment.created` and `payment.updated`
   - Save, then copy the **Signature key** → secret **`SQUARE_WEBHOOK_SIGNATURE_KEY`**.

When businesses connect, the app asks Square for these permissions: `ORDERS_READ`, `ORDERS_WRITE`, `PAYMENTS_READ`, `PAYMENTS_WRITE` and `MERCHANT_PROFILE_READ`.

### Test

1. In **Settings → Payments**, choose **Square**.
2. In **Settings → Integrations**, click **Connect Square** and sign in to a sandbox seller account.
3. On a job marked **Done**, click **Collect payment** → **Card payment** → create the link, and pay it with Square's sandbox card `4111 1111 1111 1111`.
4. The job turns Paid.

| What you see | Fix |
| --- | --- |
| Square says the redirect doesn't match | Step 4's URL is wrong, or it was set in the other environment. |
| Payments don't mark jobs Paid | The webhook URL isn't exact, or the signature key is from a different subscription. |

---

## 4. GoCardless: BECS direct debit

**What it does:** lets a business collect from customers by direct debit from their bank account.

**Addresses:**

| Use | Address |
| --- | --- |
| Partner app redirect | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/gocardless/callback` |
| Webhook | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/gocardless/webhook` |

GoCardless needs a **partner** app. Live use needs GoCardless's approval; sandbox works straight away.

### Steps

1. Sign up at <https://manage-sandbox.gocardless.com> (sandbox). Later, use <https://manage.gocardless.com> for live.
2. Go to **Developers → Create → Partner app**:
   - **Name:** "Home Service Ops"
   - **Redirect URL:**
     ```
     https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/gocardless/callback
     ```
3. Copy:
   - the **Client ID** → secret **`GOCARDLESS_CLIENT_ID`**
   - the **Client secret** → secret **`GOCARDLESS_CLIENT_SECRET`**
4. Add the secret **`GOCARDLESS_ENVIRONMENT`** with the value `sandbox`. After approval, change it to `live` and use the live partner app's ID and secret.
5. Go to **Developers → Create → Webhook endpoint**:
   - **Name:** "Home Service Ops"
   - **URL:**
     ```
     https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/gocardless/webhook
     ```
   - Copy the **Secret** → secret **`GOCARDLESS_WEBHOOK_SECRET`**.

### Test

1. In **Settings → Integrations**, click **Connect GoCardless** and sign in with a sandbox account.
2. On a job marked **Done**, click **Collect payment** → **Direct debit** and complete the mandate with sandbox bank details.
3. The payment shows as pending, then paid.

---

## 5. Xero: invoices and payments in the business's books

**What it does:** sends a business's invoices and payments into its Xero.

**Addresses:**

| Use | Address |
| --- | --- |
| Redirect URI | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/xero/callback` |
| Webhook delivery URL | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/xero/webhook` |

### Steps

1. Go to <https://developer.xero.com/app/manage> → **New app**:
   - **App name:** "Home Service Ops"
   - **Integration type:** **Web app**
   - **Company or application URL:** `https://home.localservicepro.com.au`
   - **Redirect URI:**
     ```
     https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/xero/callback
     ```
2. Open the app's **Configuration**:
   - Copy the **Client id** → secret **`XERO_CLIENT_ID`**.
   - Click **Generate a secret** and copy it straight away → secret **`XERO_CLIENT_SECRET`**.
3. **Scopes:** if the portal asks, tick `openid`, `profile`, `email`, `offline_access`, `accounting.invoices`, `accounting.payments`, `accounting.contacts` and `accounting.settings.read`.
4. **Webhooks** tab:
   - **Delivery URL:**
     ```
     https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/xero/webhook
     ```
   - **Events:** **Invoices** (create and update).
   - Copy the **Webhooks key** → secret **`XERO_WEBHOOK_KEY`**, and **save the secret in Supabase first**.
   - Then click **Save** in Xero and **Send "Intent to receive"**. It turns green when the app answers correctly.
5. Xero's free developer tier allows up to 5 connected organisations. Beyond that you need their paid partner plan.

In the app, each business chooses **Invoice & collect in Xero** or **Record paid jobs**.

| What you see | Fix |
| --- | --- |
| "Intent to receive" fails | `XERO_WEBHOOK_KEY` wasn't saved in Supabase before clicking, or it's from a different app. |

---

## 5b. QuickBooks Online: invoices and payments in the business's books

**What it does:** the same as Xero, for businesses on QuickBooks Online. Each business picks **Invoice & collect in QuickBooks** (finished jobs become QuickBooks invoices, QuickBooks emails them, and payment there marks the job Paid) or **Record paid jobs only** (paid jobs become invoices with the payment applied).

**Addresses:**

| Use | Address |
| --- | --- |
| Redirect URI | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/qbo/callback` |
| Webhook endpoint URL | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/qbo/webhook` |

### Steps

1. Sign up at <https://developer.intuit.com> with Local Service Pro's details. You get a free **sandbox** QuickBooks company to test with.
2. **My Hub → App dashboard** → the card with **+**:
   - Choose **QuickBooks Online and Payments**, name it "Home Service Ops".
   - Scope: **Accounting** only (com.intuit.quickbooks.accounting). Leave **com.intuit.quickbooks.payment** off: it's for QuickBooks Payments, which isn't offered in Australia. Australian businesses take card payments on QuickBooks invoices with the **Accept Card Payments with PayPal** app, and those payments still mark jobs paid here.
3. **Keys and credentials → Development**:
   - Add the **Redirect URI** above.
   - Copy the **Client ID** → secret **`QBO_CLIENT_ID`**, and the **Client secret** → secret **`QBO_CLIENT_SECRET`**.
   - Add secret **`QBO_ENV`** = `sandbox`.
4. **Webhooks** (Development):
   - **Endpoint URL:** the webhook address above.
   - **Events:** **Invoice** and **Payment** (create and update).
   - Save, click **Show verifier token**, copy it → secret **`QBO_WEBHOOK_VERIFIER`**.
5. Test: in the app, **Settings → Integrations → Accounting → QuickBooks → Connect** and sign in to the sandbox company (the card shows "sandbox"). Pick the income and payment accounts, mark a test job Done, check the invoice appears in the sandbox, record a payment against it there, and see the job turn Paid.
6. **Production keys** (once testing works): **Keys and credentials → Production**:
   - **App Details:** support email; End User License Agreement `https://home.localservicepro.com.au/terms`; Privacy Policy `https://home.localservicepro.com.au/privacy`; host domain `home.localservicepro.com.au`; launch, disconnect and connect/reconnect URLs all `https://home.localservicepro.com.au/settings/integrations`; categories such as Invoicing and Payments; region Australia.
   - **Compliance → Start Questionnaire:** each business connects its own QuickBooks company; the app creates customers, a service item, invoices and payments, and reads invoice and payment status and the list of accounts; tokens are kept on the server (Supabase database) and never sent to the browser; a business can disconnect at any time, which revokes access.
   - Add the same Redirect URI and webhook (Production has its own webhook settings and verifier token).
   - Once approved, turn on **Show Credentials**, copy the production Client ID, Client secret and verifier token into the three secrets, and set **`QBO_ENV`** = `production`. Businesses connected to the sandbox need to connect again.

**Intuit's fees:** the free **Builder** tier allows unlimited writes (invoices, customers, payments) and 500,000 reads a month (blocked above that until the 1st). The app's reads are payment checks, only while invoices are waiting, and mostly triggered by the webhook, so it stays on Builder for a long way. **Silver** is US$300/month with 1 million reads.

| What you see | Fix |
| --- | --- |
| No QuickBooks card in Integrations | `QBO_CLIENT_ID` or `QBO_CLIENT_SECRET` isn't saved in Supabase. |
| "redirect_uri is invalid" when connecting | The Redirect URI isn't added in Intuit (Development and Production each have their own list). |
| Jobs stay "awaiting" after paying in QuickBooks | Check `QBO_WEBHOOK_VERIFIER`; without it, payments are still picked up within 15 minutes. |
| "Choose an income account" on a job | Finish setup on the QuickBooks card (income account and payments account). |

---

## 6. LeadConnector / GoHighLevel

**What it does:** brings new leads from LeadConnector into the app as requests, and pushes job stages back to the LeadConnector pipeline. This is a **Team plan** feature.

**Addresses:**

| Use | Address |
| --- | --- |
| OAuth redirect | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/crm/callback` |
| Default webhook | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/crm/webhook` |

### Steps

1. Go to <https://marketplace.gohighlevel.com> → **My Apps** → **Create App**:
   - **App type:** **Private** (just your agency) or **Public**
   - **Distribution:** **Sub-account**
2. **Advanced Settings → Auth → Redirect URLs** → add:
   ```
   https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/crm/callback
   ```
3. **Scopes:** add `locations.readonly`, `contacts.readonly`, `contacts.write`, `opportunities.readonly` and `opportunities.write`.
4. **Client keys:**
   - Copy the **Client ID** → secret **`LC_CLIENT_ID`**.
   - Click **Add** to generate a **Client secret** and copy it straight away → secret **`LC_CLIENT_SECRET`**.
5. **Advanced Settings → Webhooks → Default webhook URL:**
   ```
   https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/crm/webhook
   ```
   - Events: **OpportunityCreate** (new leads become requests) and **AppUninstall** (disconnects cleanly).
   - There's no webhook secret: signatures are checked with HighLevel's published public key, which is built into the app.
6. If the app is published or under review, save it as a new version so the changes take effect.

### Test

1. In **Settings → Integrations → Calendar & CRM**, click **Connect LeadConnector**, choose the sub-account, and map the pipeline stages.
2. Create an opportunity in LeadConnector. It appears in the app's **Inbox** as a new request.

---

## 7. Google: sign-in, Calendar, Business Profile and Maps

Google powers four things. They share one Google Cloud project:

| Feature | What it does | Setup |
| --- | --- | --- |
| **Continue with Google** | Sign in to the app with Google | OAuth client, saved in Supabase Auth (not as a secret) |
| **Google Calendar sync** | Scheduled jobs appear in the business's calendar | OAuth client → `GCAL_*` secrets |
| **Google Business Profile** | Reviews, replies, calls and views, posts, and review links | OAuth client → `GBP_*` secrets, plus Google's API approval |
| **Maps key** | Finding a listing by name, accurate addresses on the Dispatch map, live-traffic directions | API key → `GOOGLE_MAPS_API_KEY` |

**Addresses for this section:**

| Use | Address |
| --- | --- |
| Sign-in redirect (Supabase Auth) | `https://gcuzmuztikisxsmkgtbi.supabase.co/auth/v1/callback` |
| Calendar redirect | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/gcal/callback` |
| Business Profile redirect | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/gbp/callback` |
| JavaScript origin | `https://home.localservicepro.com.au` |

### 7.1 Project and billing (once)

1. Go to <https://console.cloud.google.com/projectcreate> and create a project called "Home Service Ops". If you already have one, select it from the project picker at the top.
2. Turn on billing: <https://console.cloud.google.com/billing/linkedaccount>. The Maps APIs need it, but light use stays within Google's free monthly credit.

### 7.2 Consent screen (once)

This is the screen people see when they sign in with Google. It's under **Google Auth Platform**, which used to be "OAuth consent screen".

1. **Branding** (<https://console.cloud.google.com/auth/branding>):
   - **App name:** "Home Service Ops"
   - **User support email:** yours
   - **App logo:** optional
   - **App home page:** `https://home.localservicepro.com.au`
   - **Privacy policy** and **Terms of service:** links on your website
   - **Authorised domains:** add `localservicepro.com.au` and `supabase.co`
   - **Developer contact email:** yours
2. **Audience** (<https://console.cloud.google.com/auth/audience>):
   - **User type:** **External**
   - While the app is in **Testing**, only the Google accounts listed under **Test users** can sign in (up to 100). Add your own and your test businesses' accounts.
3. **Data access** (<https://console.cloud.google.com/auth/scopes>) → **Add or remove scopes**. Add:
   - `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile`
   - `https://www.googleapis.com/auth/calendar.events` (Calendar)
   - `https://www.googleapis.com/auth/business.manage` (Business Profile)
4. **Going public:** in **Audience**, click **Publish app**. Because the Calendar and Business Profile permissions are sensitive, Google asks for **verification** before strangers can use them. That means a short form, a video showing how the app uses each permission, and a few days to weeks of review. Until it's verified, use test users.

### 7.3 Continue with Google (sign-in)

1. Go to **Credentials** (<https://console.cloud.google.com/apis/credentials>) → **Create credentials** → **OAuth client ID**.
2. **Application type:** **Web application**. **Name:** "HSO sign-in".
3. **Authorised JavaScript origins:** add `https://home.localservicepro.com.au`.
4. **Authorised redirect URIs:** add:
   ```
   https://gcuzmuztikisxsmkgtbi.supabase.co/auth/v1/callback
   ```
5. Click **Create** and copy the **Client ID** and **Client secret**.
6. In Supabase, go to **Authentication → Sign In / Providers → Google** (<https://supabase.com/dashboard/project/gcuzmuztikisxsmkgtbi/auth/providers>). Turn **Enable Sign in with Google** on, paste the ID and secret, and click **Save**. These are **not** Edge Function secrets.

### 7.4 Calendar and Business Profile (one client for both)

1. **Turn on the APIs.** Open each link below and click **Enable**:
   - Google Calendar API: <https://console.cloud.google.com/apis/library/calendar-json.googleapis.com>
   - My Business Account Management API: <https://console.cloud.google.com/apis/library/mybusinessaccountmanagement.googleapis.com>
   - My Business Business Information API: <https://console.cloud.google.com/apis/library/mybusinessbusinessinformation.googleapis.com>
   - Business Profile Performance API: <https://console.cloud.google.com/apis/library/businessprofileperformance.googleapis.com>
   - Google My Business API (reviews and posts): <https://console.cloud.google.com/apis/library/mybusiness.googleapis.com>. If it isn't listed, it appears once Google approves step 5.
2. **Create the client:** **Credentials** → **Create credentials** → **OAuth client ID** → **Web application**. **Name:** "HSO calendar & business profile".
3. **Authorised JavaScript origins:** `https://home.localservicepro.com.au`.
4. **Authorised redirect URIs:** add both:
   ```
   https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/gcal/callback
   https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/gbp/callback
   ```
   Click **Create**. Copy the **Client ID** and **Client secret** into Supabase as:
   - **`GCAL_CLIENT_ID`** and **`GCAL_CLIENT_SECRET`**. Business Profile uses these too, unless you set its own.
   - Optional: **`GBP_CLIENT_ID`** and **`GBP_CLIENT_SECRET`**, only if you want Business Profile on a separate client. If you do, that client needs the `/gbp/callback` redirect.
5. **Ask Google for Business Profile API access.** Until Google approves, every Business Profile request is refused (the quota is 0), and the app tells the business so.
   1. Make sure you manage at least one verified Business Profile listing that's been live for 60+ days, with an email on the same domain as your website.
   2. Fill in Google's form: <https://support.google.com/business/contact/api_default>. Choose **Application for Basic API Access**, enter the Cloud project's **number** (from <https://console.cloud.google.com/home/dashboard>) and describe the use: "Our job-management app lets home service businesses read and reply to their own Google reviews, see their profile performance and post updates, signed in with their own Google account."
   3. Approval usually takes a few days to two weeks. Check the quota afterwards at <https://console.cloud.google.com/apis/api/mybusinessbusinessinformation.googleapis.com/quotas>: it should no longer be 0.

### 7.5 Maps key

This key finds a listing by name (Places), places addresses on the Dispatch map (Geocoding), and gives live-traffic directions (Routes). Without it, the app falls back to OpenStreetMap for addresses and routes.

1. **Turn on the APIs** (click **Enable** on each):
   - Places API (New): <https://console.cloud.google.com/apis/library/places.googleapis.com>
   - Geocoding API: <https://console.cloud.google.com/apis/library/geocoding-backend.googleapis.com>
   - Routes API: <https://console.cloud.google.com/apis/library/routes.googleapis.com>
2. **Credentials** → **Create credentials** → **API key**. Click the new key to edit it:
   - **Name:** "HSO server key"
   - **Application restrictions:** **None**. Only the server uses it, and it's never sent to browsers.
   - **API restrictions:** **Restrict key**, and tick **Places API (New)**, **Geocoding API** and **Routes API**.
   - **Save**.
3. Copy the key into Supabase as **`GOOGLE_MAPS_API_KEY`**.
4. Optional: set a budget alert at <https://console.cloud.google.com/billing/budgets>, for example $20 a month.

### Test

| Feature | How to test |
| --- | --- |
| Sign-in | Sign out of the app and choose **Continue with Google**. |
| Calendar | **Settings → Integrations → Connect Google Calendar**, then book a job. It appears in the calendar within a minute. |
| Business Profile | **Settings → Integrations → Google Business Profile → Sign in with Google**, with a test user who manages the listing. Then open **Reviews** in the sidebar. |
| Maps key | **Settings → Integrations → Google Business Profile → Or just find my listing by name** returns results; the **Dispatch** map places addresses quickly. |

### If it doesn't work

| What you see | Fix |
| --- | --- |
| Google shows `redirect_uri_mismatch` | The redirect URI on the client doesn't match exactly. Compare it with the table above, including `https://` and with no trailing slash. Changes can take 5 minutes. |
| "Access blocked: this app's request is invalid", or "app not verified" | The Google account isn't a **test user**, or the app needs verification (7.2 step 4). |
| Business Profile says Google hasn't approved access / quota is 0 | Wait for the 7.4 step 5 approval. |
| Business Profile says "This Google account doesn't manage any listings" | Sign in with the account that owns or manages the listing on Google Maps. |
| "Business Profile API isn't switched on" | An API from 7.4 step 1 isn't enabled. |

### 7.6 Send client emails from the business's Gmail or Outlook

**What it does:** a business connects its own Gmail / Google Workspace or Outlook / Microsoft 365 mailbox in **Settings → Integrations → Messaging**. Quotes, invoices, receipts, reminders and review requests then come from their own address and sit in their Sent folder; replies go to their inbox. The app can only send, never read. If the mailbox can't send, the email still goes out the usual way (Resend, business name, replies to their inbox).

**Gmail (uses the Calendar client from 7.4):**
1. Enable the **Gmail API**: <https://console.cloud.google.com/apis/library/gmail.googleapis.com>.
2. **Credentials** → open the "HSO calendar & business profile" client → **Authorised redirect URIs** → add:
   ```
   https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/mail/google_callback
   ```
3. **Data access** → **Add or remove scopes** → add `https://www.googleapis.com/auth/gmail.send` (Google lists it as sensitive, not restricted: no paid security assessment).
4. Testing: add the Google accounts you'll test with under **Audience → Test users**.
5. Verification (before other businesses can use it): in **Verification centre**, submit the app. Google asks why the app needs `gmail.send` and for a short screen recording. Use: "Businesses connect their own Gmail so the quotes, invoices and appointment reminders the app sends to their clients come from their own address. The app only sends; it never reads mail." The video should show: Settings → Integrations → Connect Gmail, Google's consent screen with the send permission, then sending a quote and the email arriving from that address. The privacy policy already has the Limited Use wording (section 04).

**Outlook / Microsoft 365:**
1. Go to <https://entra.microsoft.com> → **App registrations** → **New registration**:
   - **Name:** Home Service Ops
   - **Supported account types:** *Accounts in any organizational directory and personal Microsoft accounts*
   - **Redirect URI:** platform **Web**, value:
     ```
     https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/mail/microsoft_callback
     ```
2. Copy the **Application (client) ID** → secret **`MS_CLIENT_ID`**.
3. **Certificates & secrets → New client secret** (24 months). Copy the **Value** straight away → secret **`MS_CLIENT_SECRET`**. Set a reminder to renew it before it expires.
4. **API permissions → Add a permission → Microsoft Graph → Delegated:** `Mail.Send`, `User.Read`, `offline_access`, `openid`, `email`, `profile`. None need admin consent.
5. **Branding & properties → Publisher verification:** add your Microsoft AI Cloud Partner Program ID (free to join). Without it, people from other organisations see an "unverified" warning and some work accounts can't consent at all.

| What you see | Fix |
| --- | --- |
| No card under Messaging | Neither Google (GCAL_*) nor Microsoft (MS_*) secrets are set. As platform admin you see the card with this note. |
| Google: "Access blocked: app has not completed verification" | Add the account as a test user, or finish verification (step 5). |
| Microsoft: "Need admin approval" | The business's IT admin must allow the app, or complete publisher verification. |
| Card says "Needs attention" | The mailbox stopped sending (password changed, access removed, daily limit). Reconnect it; meanwhile emails go out the usual way. |

### 7.7 Business email on the business's own domain (send + replies into the app)

**What it does:** in **Settings → Integrations → Messaging → Your business email**, a business enters an address on its own domain (for example `office@greenedge.com.au`). The app registers two Resend domains for it:

- `greenedge.com.au` with **sending** only: DKIM (`resend._domainkey` TXT) and SPF (`send` MX + TXT). Client emails then come from `office@greenedge.com.au`.
- `reply.greenedge.com.au` with **receiving** only: one MX record. Client emails carry `Reply-To: r-<token>@reply.greenedge.com.au`, so a reply comes to Resend, then to the app's webhook. It's stored in the client's **Inbox** conversation alongside their texts (matched to the client, job or quote by the token) and a copy is forwarded to `office@greenedge.com.au` with Reply-To set to the client.

Their main MX records are never touched, so their mailbox keeps working. The cron re-checks pending domains about hourly for 14 days. If Gmail/Outlook is also connected, the mailbox sends and replies still come back through `reply.`.

**Setup (once, platform):**

1. `RESEND_API_KEY` is already set (section 1). The key must have **full access** (it creates and deletes domains), not "sending access" only.
2. Resend → **Webhooks → Add endpoint**: URL `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/email/inbound`, event **`email.received`**. Copy its signing secret (starts `whsec_`).
3. Supabase → Edge Function secrets: add **`RESEND_WEBHOOK_SECRET`** with that value. Until it's set, emails still send from the business's address but replies go to their email, not the app.
4. Plan: each business uses **2 Resend domains**. Resend Pro allows 10 domains (5 businesses); **Scale** allows 1,000. Upgrade before rolling this out widely.

| What you see | Fix |
| --- | --- |
| No card under Messaging | `RESEND_API_KEY` isn't set. As platform admin you see the card with this note. |
| "Email provider: …domain…" when adding | The Resend key is sending-only, or the plan's domain limit is reached. |
| Records stay "Waiting" | DNS not added yet, or added with the full domain twice (some DNS editors add the domain on their own: use the **Name** exactly as shown). |
| Replies don't show in Inbox | The webhook or `RESEND_WEBHOOK_SECRET` is missing, or the `reply` MX isn't verified. Check the Resend webhook log. |
| Gmail / BigPond address refused | Free and ISP mailboxes can't have DNS records; use section 7.6 instead. |

---

## 8. Dispatch map and routing

Most of this works without any setup.

| Part | Default (free, nothing to do) | Optional upgrade |
| --- | --- | --- |
| Map tiles | OpenStreetMap | A paid tile provider: set the Vercel environment variables `VITE_MAP_TILE_URL` (for example `https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png?key=…`) and `VITE_MAP_ATTRIBUTION`, then redeploy Vercel. These are public by design. |
| Placing addresses | OpenStreetMap Nominatim (one a second, cached) | `GOOGLE_MAPS_API_KEY` with the Geocoding API (section 7.5) |
| Road routes, turn-by-turn, travel times | The public OSRM server (light use, cached) | Your own OSRM server: Supabase secret **`OSRM_URL`**, for example `https://osrm.yourdomain.com` |
| Live-traffic directions | Not included | `GOOGLE_MAPS_API_KEY` with the Routes API (section 7.5) |
| Google Maps on Dispatch (satellite, live traffic, Street View on the map) | OpenStreetMap map | A Google browser key in the Vercel variable `VITE_GOOGLE_MAPS_BROWSER_KEY`, then redeploy Vercel. See 8.1. |
| Street View photo in the job card | A Street View button that opens Google Maps | `GOOGLE_MAPS_API_KEY` with the Street View Static API enabled. The photo is fetched server-side. |

### 8.1 Google Maps browser key

The map in the browser needs its own key. Never use `GOOGLE_MAPS_API_KEY` for this: that one stays on the server.

1. Open <https://console.cloud.google.com/apis/library/maps-backend.googleapis.com> and click **Enable** (Maps JavaScript API).
2. Open <https://console.cloud.google.com/google/maps-apis/credentials>, then **Create credentials → API key**. Name it `HSO browser map`.
3. Under **Application restrictions** pick **Websites** and add `https://home.localservicepro.com.au/*`.
4. Under **API restrictions** pick **Restrict key** and tick only **Maps JavaScript API**. Save.
5. In Vercel, open the project, then **Settings → Environment Variables**. Add `VITE_GOOGLE_MAPS_BROWSER_KEY` with that key for Production, then **Redeploy**.

This key is sent to every browser that opens the map, like the Supabase anon key. The website and API restrictions are what keep it safe. If Google refuses it, the map switches back to OpenStreetMap by itself.

For the Street View photo in the job card, open <https://console.cloud.google.com/apis/library/street-view-image-backend.googleapis.com> and enable the **Street View Static API** in the project that holds the server key (`GOOGLE_MAPS_API_KEY`).

If the app gets busy, move to a paid tile provider and your own OSRM server. The free public servers are meant for light use.

---

## 9. myCRMSIM: SMS from each business's own number

**What it does:** sends texts (quotes, invoices, reminders, review requests) from the business's own phone or SIM, paired in myCRMSIM. There's no per-message cost from this app and no A2P registration.

**Address:**

| Use | Address |
| --- | --- |
| OAuth redirect | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/sms/callback` |

### Steps (once, for Local Service Pro)

1. Ask myCRMSIM support to register an OAuth app; they issue the credentials. Give them:
   - **App name:** Home Service Ops
   - **Redirect URI:** `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/sms/callback`
   - **Scopes:** `workspaces.read`, `devices.read`, `messages.write`, `messages.read`
2. They send back a **client_id** and **client_secret**. Add them in Supabase as **`MYCRMSIM_CLIENT_ID`** and **`MYCRMSIM_CLIENT_SECRET`**.

### Steps (each business)

1. In myCRMSIM:
   - go to **Devices**, add the Android phone (or WhatsApp or iMessage) and assign it to a workspace;
   - turn on **SMS** in that workspace's **Message Routing** (Subaccount SIM → Message Routing).
2. In Home Service Ops, go to **Settings → Integrations → Messaging → Connect myCRMSIM**, sign in, approve and pick the workspace.
3. **Send test** checks it end to end.

myCRMSIM's limits: 30 texts per 15 minutes per workspace, and one attachment per message.

---

## 9b. ClickSend: built-in texting for every business

**What it does:** businesses that haven't connected myCRMSIM can still text clients (quotes, invoices, reminders, review requests, Inbox replies, owner alerts) through the platform's ClickSend account, with no setup. If a business connects myCRMSIM, its texts go from its own number instead; built-in texting only takes over when the gateway isn't ready.

- **Allowance:** texts included each calendar month (Sydney time), counted in SMS parts: Solo 100, Team 300, free trial 25 (`smsPerMonth` and `TRIAL_SMS` in `app/helpers/plans.tsx`). Over the allowance a text is refused with a plain message; email still goes.
- **Sender:** a ClickSend shared number by default, with the business name put at the start of the text. A business-name sender (alpha tag) can be set per business by a platform admin in **Settings → Integrations → Texting included**, but only after it's registered.
- **Records:** every text is in `hso.sms_log` with `provider = 'clicksend'`, its parts, cost and body.
- **Send-only for now:** client replies to the shared number don't come into the app yet.

**Setup (once, platform):**

1. Create a ClickSend account (Australian pricing), add credit or set up auto top-up, and keep the balance alerts on. When it runs out, texts fail with "out of credit".
2. ClickSend dashboard → **Developers → API Credentials**: copy the username and API key.
3. Supabase → Edge Function secrets: **`CLICKSEND_USERNAME`** and **`CLICKSEND_API_KEY`**. The card appears for every business straight away.
4. Business-name senders: from 1 July 2026 the ACMA requires every alphanumeric sender to be registered with the brand owner's ABN. Register it in the ClickSend dashboard (Sender IDs), wait for approval, then enter it on that business's card. Unregistered names may show as "Unverified" or be blocked, so leave businesses on the shared number until approved.

| What you see | Fix |
| --- | --- |
| No "Texting included" card | `CLICKSEND_USERNAME` / `CLICKSEND_API_KEY` aren't set. As platform admin you see the card with this note. |
| "Built-in texting couldn't sign in" | The username or API key is wrong. |
| "out of credit" | Top up ClickSend or turn on auto top-up. |
| "The business-name sender isn't approved yet" | Clear the sender on the card until ClickSend approves it. |

## 10. Push notifications (Firebase)

**What it does:** phone alerts in the Android app for new leads, quote replies, payments, assigned jobs and new Google reviews. The full steps are in [ANDROID.md](./ANDROID.md#one-time-firebase-push-notifications). In short:

1. Create a Firebase project at <https://console.firebase.google.com> and add an Android app with package `au.com.localservicepro.home`.
2. Download `google-services.json` and add it as the **GitHub** repository secret **`GOOGLE_SERVICES_JSON`** (<https://github.com/localservicepro/home-service-ops/settings/secrets/actions>). Paste the whole file.
3. In Firebase, go to **Project settings → Service accounts → Generate new private key**. Add the whole downloaded file as the **Supabase** secret **`FCM_SERVICE_ACCOUNT`**. Keep that file private.
4. Rebuild the Android app (GitHub → **Actions → Android app → Run workflow**) and install it.

Each person chooses which alerts they get in **Settings → Notifications**.

---

## 11. Sales Brain

**What it does:** sends account, payment and support-ticket changes to Sales Brain, and lets Sales Brain read the dashboard numbers and create accounts. The details are in the [README](../README.md#sales-brain).

| Secret | Value |
| --- | --- |
| `LSP_APP_SHARED_SECRET` | The same shared secret saved in Sales Brain. Both sides must match exactly. Never put it in code, logs or chat. |
| `SALES_BRAIN_ALERT_EMAIL` | Optional. Who gets emailed when Sales Brain refuses events. Default: `info@localservicepro.com.au`. |

Sales Brain's setting **`LSP_APP_URL`** is `https://home.localservicepro.com.au`. Sales Brain calls `https://home.localservicepro.com.au/api/integrations/…`, which Vercel passes through to the API.

**Test:** in the app's staff admin (`https://home.localservicepro.com.au/admin`), open **Sales Brain sync** and click **Test Sales Brain connection**.

---

## 12. Supabase sign-in addresses

These make sign-in, password reset and invite links return to the right place.

1. Open **Authentication → URL Configuration** (<https://supabase.com/dashboard/project/gcuzmuztikisxsmkgtbi/auth/url-configuration>).
2. **Site URL:** `https://home.localservicepro.com.au`.
3. **Redirect URLs:** make sure both of these are listed (**Add URL** for any that are missing):
   ```
   https://home.localservicepro.com.au/**
   https://home-service-ops.vercel.app/**
   ```
4. Click **Save**.

The Supabase secret **`APP_URL`** defaults to `https://home.localservicepro.com.au`. Only set it if the domain ever changes.

---

## 13. Automatic deploys from GitHub

**What it does:** when changes are merged into `main`, GitHub applies the database changes and deploys the API to Supabase by itself. Without these two secrets that step fails, and deploys are done by hand. That's harmless, but slower.

1. **Supabase access token:**
   1. Go to <https://supabase.com/dashboard/account/tokens> → **Generate new token**.
   2. **Name:** "GitHub deploy". Copy the token; it's shown once.
2. **Database password:**
   1. This is the password set when the Supabase project was created. If you have it, use it.
   2. If you don't, it can be reset at <https://supabase.com/dashboard/project/gcuzmuztikisxsmkgtbi/settings/database> → **Reset database password**. Check with the developer first: anything else using the old password stops working.
3. **Add both to GitHub:**
   1. Go to <https://github.com/localservicepro/home-service-ops/settings/secrets/actions> → **New repository secret**.
   2. **Name** `SUPABASE_ACCESS_TOKEN` → paste the token → **Add secret**.
   3. **New repository secret** again: **Name** `SUPABASE_DB_PASSWORD` → paste the password → **Add secret**.
4. **Test:** go to **Actions** → **Supabase deploy** → **Run workflow** → **main**. It should finish green.

---

## 14. Checklists

### Supabase Edge Function secrets

Add them at <https://supabase.com/dashboard/project/gcuzmuztikisxsmkgtbi/functions/secrets>.

| Secret | Section | Required? |
| --- | --- | --- |
| `RESEND_API_KEY` | 1 Email | Yes |
| `STRIPE_SECRET_KEY` | 2 Stripe | For plans and card payments |
| `STRIPE_CLIENT_ID` | 2 Stripe | For card payments |
| `STRIPE_BILLING_WEBHOOK_SECRET` | 2 Stripe | For plans |
| `STRIPE_WEBHOOK_SECRET` | 2 Stripe | For card payments |
| `SQUARE_APP_ID`, `SQUARE_APP_SECRET`, `SQUARE_WEBHOOK_SIGNATURE_KEY` | 3 Square | Optional |
| `GOCARDLESS_CLIENT_ID`, `GOCARDLESS_CLIENT_SECRET`, `GOCARDLESS_ENVIRONMENT`, `GOCARDLESS_WEBHOOK_SECRET` | 4 GoCardless | Optional |
| `XERO_CLIENT_ID`, `XERO_CLIENT_SECRET`, `XERO_WEBHOOK_KEY` | 5 Xero | Optional |
| `QBO_CLIENT_ID`, `QBO_CLIENT_SECRET`, `QBO_WEBHOOK_VERIFIER`, `QBO_ENV` | 5b QuickBooks | Optional |
| `LC_CLIENT_ID`, `LC_CLIENT_SECRET` | 6 LeadConnector | Optional |
| `GCAL_CLIENT_ID`, `GCAL_CLIENT_SECRET` | 7.4 Google Calendar and Business Profile | For Calendar and Business Profile |
| `GBP_CLIENT_ID`, `GBP_CLIENT_SECRET` | 7.4 Google Business Profile | Optional (only for a separate client) |
| `GOOGLE_MAPS_API_KEY` | 7.5 Maps key | Recommended |
| `OSRM_URL` | 8 Routing | Optional |
| `MS_CLIENT_ID`, `MS_CLIENT_SECRET` | 7.6 Outlook sending | Optional |
| `RESEND_WEBHOOK_SECRET` | 7.7 Replies into the Inbox | Optional |
| `MYCRMSIM_CLIENT_ID`, `MYCRMSIM_CLIENT_SECRET` | 9 myCRMSIM | Optional |
| `CLICKSEND_USERNAME`, `CLICKSEND_API_KEY` | 9b Built-in texting | Recommended |
| `FCM_SERVICE_ACCOUNT` | 10 Push | For phone alerts |
| `LSP_APP_SHARED_SECRET` | 11 Sales Brain | For Sales Brain |
| `SALES_BRAIN_ALERT_EMAIL` | 11 Sales Brain | Optional |
| `EMAIL_DOMAIN`, `APP_URL` | 1, 12 | Optional (the defaults are right) |

**Not Edge Function secrets:**

| Where | What |
| --- | --- |
| Supabase → Authentication → Providers → Google | Sign-in client ID and secret (7.3) |
| GitHub → repository secrets | `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD` (13), `GOOGLE_SERVICES_JSON` (10) |
| Vercel → environment variables | Optional `VITE_GOOGLE_MAPS_BROWSER_KEY` (8.1), `VITE_MAP_TILE_URL`, `VITE_MAP_ATTRIBUTION` (8) |

### Every address to register

| Provider | Where in their dashboard | Address |
| --- | --- | --- |
| Stripe | Connect → OAuth → Redirects | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/stripe/callback` |
| Stripe | Webhooks, **your account** | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/stripe/billing_webhook` |
| Stripe | Webhooks, **connected accounts** | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/stripe/webhook` |
| Square | OAuth → Redirect URL | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/square/callback` |
| Square | Webhooks → Subscription URL | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/square/webhook` |
| GoCardless | Partner app → Redirect URL | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/gocardless/callback` |
| GoCardless | Webhook endpoint | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/gocardless/webhook` |
| Xero | Redirect URI | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/xero/callback` |
| Xero | Webhooks → Delivery URL | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/xero/webhook` |
| QuickBooks (Intuit) | Keys and credentials → Redirect URIs | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/qbo/callback` |
| QuickBooks (Intuit) | Webhooks → Endpoint URL | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/qbo/webhook` |
| LeadConnector | Auth → Redirect URL | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/crm/callback` |
| LeadConnector | Webhooks → Default URL | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/crm/webhook` |
| Google (sign-in client) | Authorised redirect URI | `https://gcuzmuztikisxsmkgtbi.supabase.co/auth/v1/callback` |
| Google (Calendar and Business Profile client) | Authorised redirect URIs | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/gcal/callback` and `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/gbp/callback` |
| Google (both clients) | Authorised JavaScript origin | `https://home.localservicepro.com.au` |
| Google (Calendar client) | Authorised redirect URIs | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/mail/google_callback` |
| Microsoft Entra | App registration → Redirect URI (Web) | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/mail/microsoft_callback` |
| myCRMSIM | Given to their support | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/sms/callback` |
| Supabase Auth | URL Configuration | Site `https://home.localservicepro.com.au`; redirects `https://home.localservicepro.com.au/**` and `https://home-service-ops.vercel.app/**` |
| Sales Brain | `LSP_APP_URL` | `https://home.localservicepro.com.au` |
