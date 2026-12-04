# Setting up Stripe for Home Service Ops

This guide sets up Stripe from start to finish, one click at a time. Follow it in order. It takes about 45 minutes in test mode, then about 15 more to repeat the steps in live mode.

---

## What you're setting up

Stripe does two jobs in Home Service Ops. Both are set up in **your** Stripe account (Local Service Pro).

| | **1. Your plans** | **2. Your clients' card payments** |
| --- | --- | --- |
| What it is | Businesses pay you for Home Service Ops | Your clients' customers pay them for jobs |
| Prices | Solo $49/month, Team $129/month (AUD) | Whatever the job costs |
| Who receives the money | Local Service Pro | The client, straight into their own Stripe account |
| Stripe feature | Billing (subscriptions) | Connect (each client links their own Stripe account to yours) |
| Parts of this guide | Part 2 | Part 3 |

You take no cut of your clients' payments. Each client pays Stripe's normal card fees on their own account.

---

## The 3 addresses

Copy these exactly. They must be the Supabase address, **not** `home.localservicepro.com.au`: your domain doesn't pass Stripe's messages through to the app's backend.

| # | Used for | Address |
| --- | --- | --- |
| **A** | Connect sign-in redirect (Part 3, step 3.3) | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/stripe/callback` |
| **B** | Webhook for **your account**: plans (Part 2, step 2.5) | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/stripe/billing_webhook` |
| **C** | Webhook for **connected accounts**: job payments (Part 3, step 3.4) | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/stripe/webhook` |

B ends in `/billing_webhook` and C ends in `/webhook`. Don't mix them up.

## The 4 secrets you'll collect

As you go, you'll copy four values. Keep them in a safe place, such as a password manager, until Part 4. Never paste them into chat, email or the code.

| Secret name | Looks like | From step |
| --- | --- | --- |
| `STRIPE_SECRET_KEY` | `sk_test_51…` (live: `sk_live_51…`) | 2.3 |
| `STRIPE_BILLING_WEBHOOK_SECRET` | `whsec_…` | 2.5 |
| `STRIPE_CLIENT_ID` | `ca_…` | 3.3 |
| `STRIPE_WEBHOOK_SECRET` | `whsec_…` | 3.4 |

## Test mode first

Stripe keeps **test** and **live** completely separate. Each has its own keys, client ID, webhooks and customer portal settings. Do Parts 1 to 5 in **test mode**, then Part 6 repeats them in live mode.

How to tell which mode you're in:
- **Older dashboards:** a **Test mode** switch at the top right. When it's on, an orange "Test mode" bar shows and links contain `/test/`.
- **Newer dashboards:** test mode is a **sandbox**. Click the account name at the top left and choose your sandbox (create one if there isn't one). The page shows a "Sandbox" banner.

The `…/test/…` links in this guide open test mode. For live mode, remove `/test` from the link, or switch modes in the dashboard.

---

## Part 1: Your Stripe account

### 1.1 Sign in or sign up

1. Go to <https://dashboard.stripe.com> and sign in with the Local Service Pro account. If there isn't one, click **Sign up** and use a business email.
2. If you're asked for the country, choose **Australia**.

### 1.2 Activate the account

You can test before activating, but you need this done before taking real money.

1. Click **Activate payments** (top of the home page), or go to **Settings → Business → Account details**.
2. Fill in:
   - **Business type:** company or sole trader, as registered.
   - **Legal business name** and **ABN**.
   - **Business address.**
   - **Industry:** Software, or "Business services".
   - **Business website:** `https://localservicepro.com.au`.
   - **Product description:** "Job management software for home service businesses, sold as a monthly subscription."
   - **Owner or director details** and ID check.
   - **Bank account for payouts** (BSB and account number).
3. Click **Submit**. Stripe usually confirms within minutes. Sometimes it asks for documents.

### 1.3 Public details (what customers see)

1. Go to **Settings → Business → Public details**: <https://dashboard.stripe.com/settings/public>.
2. Fill in:
   - **Public business name:** `Local Service Pro`
   - **Statement descriptor:** `LOCALSERVICEPRO`. This appears on card statements: 5 to 22 characters, letters and numbers.
   - **Shortened descriptor:** `LSP`
   - **Support email**, **support phone** and **support website**.
3. Click **Save**.

### 1.4 Branding

1. Go to **Settings → Branding**: <https://dashboard.stripe.com/settings/branding>.
2. Upload the **icon** (a square logo) and the **logo**, and set the **brand colour** and **accent colour**.
3. Click **Save**. These appear on checkout pages, receipts and invoices.

### 1.5 Decide how GST works

**Do this before anyone pays for real.** The app says "$49/month + GST", but checkout currently charges a flat $49 or $129, with no GST added. Choose one option.

**Option 1: add GST on top (subscribers pay $53.90 and $141.90)**
1. Go to **Settings → Tax**: <https://dashboard.stripe.com/settings/tax>.
2. Click **Get started**. Set the **origin address** to your business address and the **preset tax code** to "Software as a service (SaaS) – business use".
3. Under **Registrations**, click **Add registration**, choose **Australia → GST**, and enter the date you registered for GST.
4. Ask the developer to switch on automatic tax in the app's checkout. It's a small change.

**Option 2: prices include GST (subscribers pay $49 and $129)**
- Ask the developer to change the wording to "incl. GST". Nothing to do in Stripe.

Write down which option you chose.

---

## Part 2: Your plans (Billing)

### 2.1 Plans: nothing to create

The first time a business picks a plan, the app creates the products and prices in Stripe automatically:

| Product | Price | Lookup key |
| --- | --- | --- |
| Home Service Ops — Solo | A$49.00 per month | `hso_solo_monthly_aud` |
| Home Service Ops — Team | A$129.00 per month | `hso_team_monthly_aud` |

Leave these alone once they exist: the app finds them by the lookup key. If you'd rather create them by hand (**Product catalogue → Add product**), the currency must be **AUD**, billing **monthly**, and the lookup keys must match **exactly**.

New businesses get a **14-day free trial**. If they subscribe early, they keep the rest of it.

### 2.2 Billing settings

1. Go to **Settings → Billing → Subscriptions and emails**: <https://dashboard.stripe.com/test/settings/billing/automatic>.
2. Recommended:
   - **Send emails about upcoming renewals:** on.
   - **Send emails when card payments fail:** on.
   - **Manage failed payments (Smart Retries):** on. Retry up to 4 times within 2 weeks, then **mark the subscription as unpaid**. While it's unpaid, the app shows the business a past-due notice.
3. Click **Save**.

### 2.3 Copy your secret key

1. Go to **Developers → API keys**: <https://dashboard.stripe.com/test/apikeys>.
2. Under **Standard keys**, find **Secret key** and click **Reveal test key**.
3. Copy it. It starts with `sk_test_`.
4. Save it as **`STRIPE_SECRET_KEY`**.

Use the **secret** key, not the **publishable** key (`pk_…`) or a restricted key (`rk_…`). If you ever think the key has leaked, use **Roll key** and update the secret in Part 4.

### 2.4 Customer portal

This is the Stripe page that opens when a business clicks **Update card** or **Open the Stripe billing portal** in the app.

1. Go to **Settings → Billing → Customer portal**: <https://dashboard.stripe.com/test/settings/billing/portal>.
2. **Functionality** (turn these on):
   - **Invoices:** show invoice history ✔
   - **Customer information:** customers can update their email, billing address and phone ✔
   - **Payment methods:** customers can update payment methods ✔
3. **Turn these OFF.** The app handles them itself and asks the owner why they're cancelling:
   - **Cancellations:** customers can cancel subscriptions ✘
   - **Subscriptions:** customers can switch plans ✘
4. **Business information:** add the links to your **terms of service** and **privacy policy**.
5. Click **Save changes**. In live mode, this page must be saved once too (Part 6), or the portal won't open.

### 2.5 Webhook for your account (address B)

This tells the app when a business subscribes, changes plan, pays, fails to pay, or gets a refund.

1. Go to **Developers → Webhooks**: <https://dashboard.stripe.com/test/webhooks>.
2. Click **+ Add destination**. On older dashboards it's **+ Add endpoint**.
3. **Select events from: Your account.**
4. **API version:** leave the default.
5. **Events:** in the search box, type each name and tick it. There are 7:

   | Event | Why |
   | --- | --- |
   | `checkout.session.completed` | Someone finished paying for a plan |
   | `customer.subscription.created` | A subscription started |
   | `customer.subscription.updated` | Plan change, trial ending, cancel or resume |
   | `customer.subscription.deleted` | The subscription ended |
   | `invoice.paid` | A monthly payment succeeded |
   | `invoice.payment_failed` | A monthly payment failed |
   | `charge.refunded` | You refunded a business (reported to Sales Brain) |

6. Click **Continue**. **Destination type:** choose **Webhook endpoint**, then click **Continue**.
7. **Destination name:** `Home Service Ops – plans`.
8. **Endpoint URL:** paste address **B** exactly:
   ```
   https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/stripe/billing_webhook
   ```
9. **Description:** optional. Click **Create destination**.
10. You land on the endpoint's page. Under **Signing secret**, click **Reveal**, then copy it. It starts with `whsec_`.
11. Save it as **`STRIPE_BILLING_WEBHOOK_SECRET`**.

---

## Part 3: Your clients' card payments (Connect)

### 3.1 Turn on Connect

1. Go to **Connect**: <https://dashboard.stripe.com/test/connect/accounts/overview>. In the left menu, click **More → Connect** if it's hidden.
2. Click **Get started**.
3. When asked how you'll use Connect, choose **Platform** ("let users connect their Stripe accounts" / "SaaS platform").
4. Complete the **platform profile**. Suggested answers:
   - **What does your platform do?** "Job management software for home service businesses (lawn care, cleaning, trades)."
   - **Who are your users?** Businesses.
   - **How do they get paid?** "Each business connects its own Stripe account and takes card payments from its customers through payment links. Money goes directly to the business's own account. We take no platform fee."
   - **Account type:** **Standard**. Businesses have their own full Stripe accounts and dashboards.
   - **Who pays Stripe fees?** The connected account (the business).
5. Submit the profile.

### 3.2 Connect branding

This is what businesses see on the **Connect with Stripe** screen.

1. Go to **Settings → Connect → Branding**: <https://dashboard.stripe.com/settings/connect>. Look for **Branding** on the Connect settings page.
2. Set:
   - **Business name:** `Local Service Pro`
   - **Icon:** a square logo
   - **Brand colour**
3. Click **Save**.

### 3.3 Turn on Connect sign-in (OAuth) (address A)

1. Go to **Settings → Connect → Onboarding options**, then the **OAuth** tab: <https://dashboard.stripe.com/settings/connect/onboarding-options/oauth>.
2. Switch on **OAuth for Standard accounts**.
3. Under **Redirects**, click **+ Add URI** and paste address **A** exactly:
   ```
   https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/stripe/callback
   ```
   Check it starts with `https://`, has no space before or after, and has no `/` at the end. Click **Add**.
4. On the same page, find **Test mode client ID** and copy it. It starts with `ca_`.
5. Save it as **`STRIPE_CLIENT_ID`**.

If there's no OAuth tab or switch, Stripe may not offer OAuth to new platforms on your account. Tell the developer: the app can switch to Stripe-hosted sign-up instead.

### 3.4 Webhook for connected accounts (address C)

This marks a job **Paid** the moment a client's customer pays.

1. Go to **Developers → Webhooks**: <https://dashboard.stripe.com/test/webhooks>.
2. Click **+ Add destination**, or **+ Add endpoint** on older dashboards.
3. **Select events from: Connected accounts.** This is the most important choice in this step: the payments happen in your clients' accounts, not yours. On older dashboards, tick **Listen to events on Connected accounts**.
4. **API version:** leave the default.
5. **Events:** search for and tick these 2:

   | Event | Why |
   | --- | --- |
   | `checkout.session.completed` | The customer paid the payment link |
   | `checkout.session.async_payment_succeeded` | A delayed payment method has now cleared |

6. Click **Continue**, choose **Webhook endpoint**, then **Continue**.
7. **Destination name:** `Home Service Ops – job payments`.
8. **Endpoint URL:** paste address **C** exactly:
   ```
   https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/stripe/webhook
   ```
9. Click **Create destination**.
10. Under **Signing secret**, click **Reveal** and copy it (`whsec_…`). This is a **different** secret from step 2.5.
11. Save it as **`STRIPE_WEBHOOK_SECRET`**.

You should now see **two** webhook destinations:

| Name | Events from | Address ends in | Secret saved as |
| --- | --- | --- | --- |
| Home Service Ops – plans | Your account | `/billing_webhook` | `STRIPE_BILLING_WEBHOOK_SECRET` |
| Home Service Ops – job payments | Connected accounts | `/webhook` | `STRIPE_WEBHOOK_SECRET` |

---

## Part 4: Put the secrets into Supabase

1. Open the Supabase secrets page: <https://supabase.com/dashboard/project/gcuzmuztikisxsmkgtbi/functions/secrets>. Or go to supabase.com → project **gcuzmuztikisxsmkgtbi** → **Edge Functions** → **Secrets**.
2. Click **Add new secret** and add each one. The **Name** must match exactly, in capitals with underscores. Paste the **Value** with no spaces.

   | Name | Value |
   | --- | --- |
   | `STRIPE_SECRET_KEY` | from step 2.3 (`sk_test_…`) |
   | `STRIPE_BILLING_WEBHOOK_SECRET` | from step 2.5 (`whsec_…`) |
   | `STRIPE_CLIENT_ID` | from step 3.3 (`ca_…`) |
   | `STRIPE_WEBHOOK_SECRET` | from step 3.4 (`whsec_…`) |

3. Click **Save**. They work straight away, with nothing to redeploy.
4. **Check:** in the app, go to **Settings → Integrations**. The Stripe card should no longer say "Stripe isn't set up for this app yet".

---

## Part 5: Test everything (still in test mode)

**Test cards.** Use any future expiry date (for example `12/34`), any 3-digit CVC and any postcode.

| Card number | What happens |
| --- | --- |
| `4242 4242 4242 4242` | Always succeeds |
| `4000 0000 0000 0341` | Saves fine, but fails when charged |
| `4000 0025 0000 3155` | Asks for 3-D Secure approval, then succeeds |

### 5.1 Subscribing to a plan

1. In the app (`https://home.localservicepro.com.au`), sign in as a business owner. A test business is fine.
2. Go to **Settings → Plan & billing** and click **Choose Solo**. Confirm if asked.
3. Stripe's checkout opens. Enter an email and the card `4242 4242 4242 4242`, then click **Subscribe** (or **Start trial**).
4. You land back in the app. **Plan & billing** shows **Solo**, either trialing or active.
5. In Stripe, check:
   - **Customers** shows the business.
   - **Subscriptions** shows Home Service Ops — Solo.
   - **Developers → Webhooks → Home Service Ops – plans → Event deliveries** shows **200** next to each event.

### 5.2 Changing, updating and cancelling

1. In **Plan & billing**, choose **Team** and confirm **Switch to Team**. The plan changes to Team.
2. Click **Update card**. Stripe's page opens. Enter `4000 0025 0000 3155` and approve the test 3-D Secure screen. You return to the app.
3. Click **Cancel subscription**. It asks for a reason, then says "Your plan ends on <date>".
4. Click **Resume subscription**. The plan continues.
5. Click **Open the Stripe billing portal**. Stripe's customer portal opens, showing invoices and the card.

### 5.3 A failed payment

1. Create a second test business and subscribe with `4000 0000 0000 0341`.
2. In Stripe, open **Subscriptions** → that subscription → **Actions → Update subscription**, end the trial now, and save.
3. Within a minute, the app shows the business a **past due** notice.

### 5.4 A client connecting their Stripe

1. In the app, as a business owner, go to **Settings → Integrations** and click **Connect with Stripe**.
2. A Stripe window opens with your Local Service Pro branding. Click **Skip this form** (test mode only) or create a test account, then click **Connect**.
3. The window closes and the app shows **Stripe connected**.
4. In Stripe, **Connect → Connected accounts** now lists that account.

### 5.5 A customer paying a job

1. In the app, open a job with a price and move it to **Done**.
2. Click **Collect payment** → **Card payment** → **Create $… payment link**.
3. Open the link (or copy it into another browser) and pay with `4242 4242 4242 4242`.
4. Within a few seconds the job shows **Paid**, and the office gets a "payment received" alert if alerts are on.
5. In Stripe, **Developers → Webhooks → Home Service Ops – job payments → Event deliveries** shows **200**.

### 5.6 Disconnecting

1. In the app, go to **Settings → Integrations → Stripe → Disconnect**.
2. The card shows **Connect with Stripe** again. Connect once more for the next tests.

If every step above worked, move on to Part 6.

---

## Part 6: Go live

1. Switch the Stripe dashboard to **live mode**: turn off **Test mode**, or leave the sandbox for the main account.
2. Make sure **activation** (step 1.2) is complete. Live payments won't work until it is.
3. Repeat these steps in live mode. Each has its own live settings:

   | Step | What you get in live mode |
   | --- | --- |
   | 2.2 Billing settings | (settings only) |
   | 2.3 Secret key | `sk_live_…` |
   | 2.4 Customer portal | Must be **saved** in live mode |
   | 2.5 Plans webhook | A new `whsec_…` |
   | 3.3 OAuth: add redirect **A** in live mode and copy the **Live mode client ID** | `ca_…` (different from test) |
   | 3.4 Job payments webhook | A new `whsec_…` |

   Connect activation, branding (3.1, 3.2) and Tax (1.5) are shared, but check they show as complete in live mode.
4. In Supabase (Part 4), **edit** all four secrets and replace them with the live values.
5. Tell your clients to connect Stripe again: test connections don't carry over to live.
6. **Do one real test:**
   1. Make a $1 job, pay its link with your own card, and check the job turns Paid.
   2. Refund it from the client's Stripe account (**Payments → the payment → Refund**).
   3. If you can, subscribe a real test business to a plan, then refund and cancel it from your dashboard.

---

## Part 7: What to send your clients

Copy and send this:

> **Take card payments in Home Service Ops**
>
> 1. In Home Service Ops, go to **Settings → Integrations** and click **Connect with Stripe**.
> 2. Sign in to your Stripe account, or create one. To create one, you'll need your ABN, photo ID and the bank account you want to be paid into. It takes about 5 minutes.
> 3. Click **Connect**. That's it.
>
> **To get paid for a job:** once the job is **Done**, open it and click **Collect payment** → **Card payment** → **Create payment link**. Text it or copy it to your customer. When they pay, the job is marked **Paid** automatically. The money goes straight into your Stripe account, and Stripe pays it to your bank on its normal schedule (usually 2 business days in Australia). Stripe's standard card fees apply. Home Service Ops takes no extra fee.

---

## If something goes wrong

| What you see | Why | Fix |
| --- | --- | --- |
| "Stripe isn't set up for this app yet" | `STRIPE_SECRET_KEY` or `STRIPE_CLIENT_ID` is missing or misspelt in Supabase | Check the names in Part 4 |
| Stripe shows "Invalid redirect URI" when connecting | Address A isn't registered exactly, or it was added in the other mode | Repeat step 3.3 in the mode you're using; check for a stray space or trailing `/` |
| "This connection link has expired" | The connect window was left open for over 15 minutes | Click **Connect with Stripe** again |
| "That Stripe account is already connected to another business" | One Stripe account can link to only one business in the app | Use the right account, or disconnect it from the other business first |
| Webhook deliveries show **400** | The signing secret in Supabase belongs to the other webhook, or to the other mode | Re-copy the secret from that endpoint's page into the matching name |
| Webhook deliveries show **404** or the app's HTML | The address is wrong, for example `home.localservicepro.com.au` was used | Edit the endpoint and paste address B or C exactly |
| The job stays "awaiting payment" after the customer paid | The job-payments webhook (3.4) is missing, or set to **Your account** instead of **Connected accounts** | Fix step 3.4. The app also finds the payment when someone opens the job |
| The plan doesn't change after checkout | The plans webhook (2.5) is missing | Fix step 2.5. The app catches up within about 10 minutes anyway |
| **Update card** or **Open the Stripe billing portal** shows an error in live mode | The customer portal was never saved in live mode | Do step 2.4 in live mode |
| Customers see "Local Service Pro" missing from checkout | Branding or public details aren't set | Do steps 1.3 and 1.4 |

---

## Final checklist

**Test mode**
- [ ] 1.2 Account activated (needed before live)
- [ ] 1.3 Public details and statement descriptor
- [ ] 1.4 Branding
- [ ] 1.5 GST decided: option 1 or option 2, and the developer told
- [ ] 2.2 Billing settings saved
- [ ] 2.3 `STRIPE_SECRET_KEY` copied
- [ ] 2.4 Customer portal saved (cancel and switch plans **off**)
- [ ] 2.5 Plans webhook → address B, **your account**, 7 events → `STRIPE_BILLING_WEBHOOK_SECRET`
- [ ] 3.1 Connect turned on and platform profile submitted
- [ ] 3.2 Connect branding
- [ ] 3.3 OAuth on, redirect address A added → `STRIPE_CLIENT_ID`
- [ ] 3.4 Job payments webhook → address C, **connected accounts**, 2 events → `STRIPE_WEBHOOK_SECRET`
- [ ] Part 4: all 4 secrets in Supabase
- [ ] Part 5: all tests pass, with 200s on both webhooks

**Live mode**
- [ ] Part 6: steps 2.2, 2.3, 2.4, 2.5, 3.3 and 3.4 repeated in live mode
- [ ] All 4 Supabase secrets replaced with live values
- [ ] One real $1 payment and refund
- [ ] Clients told to reconnect
