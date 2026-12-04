# Setting up Stripe

This guide has two parts:

| | **Part 1: Our account (billing customers)** | **Part 2: Customers connect their Stripe** |
| --- | --- | --- |
| What it does | Businesses pay Local Service Pro for their plan | Each business links its own Stripe account so its customers can pay jobs by card |
| Prices | Solo $49 a month, Team $129 a month (AUD) | Whatever each job costs |
| Who gets the money | Local Service Pro | The business, straight into its own Stripe account |
| Time | About 20 minutes | About 20 minutes |

Do **Part 1 first**: Part 2 uses the secret key you copy in Part 1.

---

## Before you start

### Test mode first, then live

Stripe keeps **test mode** and **live mode** completely separate. Each has its own keys, settings and webhooks. Set everything up in test mode, check it works, then repeat the listed steps in live mode. Each part ends with a "Go live" step that tells you exactly which steps to repeat.

How to tell which mode you're in:
- **Older dashboards:** a **Test mode** switch at the top right. When it's on, an orange "Test mode" bar shows.
- **Newer dashboards:** test mode is called a **sandbox**. Click the account name at the top left and choose your sandbox (create one if there isn't one). A "Sandbox" banner shows at the top.

The links in this guide that contain `/test/` open test mode. For live mode, remove `/test` from the link, or switch mode in the dashboard.

### Where the keys go (Supabase)

You'll copy four values from Stripe and save each one in Supabase. Do this as you go:

1. Open the Supabase secrets page: <https://supabase.com/dashboard/project/gcuzmuztikisxsmkgtbi/functions/secrets>. You can also go to supabase.com → project **gcuzmuztikisxsmkgtbi** → left menu **Edge Functions** → **Secrets**.
2. Click **Add new secret**.
3. **Name:** type it exactly as shown in this guide, in capitals with underscores (for example `STRIPE_SECRET_KEY`).
4. **Value:** paste the value from Stripe, with no spaces before or after.
5. Click **Save**. It works straight away, with nothing to redeploy.

To change a secret later (for example when you go live), edit it on the same page.

**Keep keys private:** never paste them into chat, email or the code.

### The addresses

Copy these exactly. They must use the Supabase address. Don't use `home.localservicepro.com.au` here: your domain doesn't pass Stripe's messages through to the app.

| Part | Used for | Address |
| --- | --- | --- |
| 1 | Billing webhook | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/stripe/billing_webhook` |
| 2 | "Connect with Stripe" redirect | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/stripe/callback` |
| 2 | Payments webhook | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/stripe/webhook` |

---

# Part 1: Our account (billing customers)

By the end of Part 1, businesses can choose a plan in the app, pay by card, update their card, change plan and cancel, and the app keeps their plan up to date.

### Step 1.1: Sign in to Stripe

1. Go to <https://dashboard.stripe.com>.
2. Sign in with the **Local Service Pro** Stripe account.
3. Switch to **test mode** or your **sandbox** (see "Before you start").

Real payments in live mode need the account **activated**. If the home page shows **Activate payments**, click it and fill in:
- the business details and ABN;
- the owner's details and ID;
- the bank account for payouts.

You can do this now or before going live (Step 1.7).

### Step 1.2: Copy the secret key

1. In the left menu, click **Developers**, then **API keys**: <https://dashboard.stripe.com/test/apikeys>.
2. Under **Standard keys**, find **Secret key**.
3. Click **Reveal test key**, then click the key to copy it. It starts with **`sk_test_`**.
4. In Supabase, add it:

   | Name | Value |
   | --- | --- |
   | `STRIPE_SECRET_KEY` | the key you copied (`sk_test_…`) |

**Check:** use the **Secret key** only. The **Publishable key** (`pk_…`) and restricted keys (`rk_…`) won't work.

### Step 1.3: Turn on the customer portal

The customer portal is Stripe's own page where a business updates its card and sees its invoices. It opens when they click **Update card** or **Open the Stripe billing portal** in the app.

1. Go to **Settings** (gear icon, top right) → **Billing** → **Customer portal**: <https://dashboard.stripe.com/test/settings/billing/portal>.
2. Under **Functionality**, turn these **on**:
   - **Payment methods**: customers can update their card.
   - **Invoice history**: customers can see and download invoices.
   - **Customer information**: customers can update their email and billing address.
3. Turn these **off**, because the app does them itself:
   - **Cancel subscriptions.** The app asks the business why they're leaving.
   - **Switch plans.** The app changes plans itself.
4. Under **Business information**, add your **Terms of service** and **Privacy policy** links if Stripe asks.
5. Click **Save changes** at the top right.

**Check:** the page shows "Saved". Live mode needs its own save too, in Step 1.7.

### Step 1.4: Add the billing webhook

A webhook is how Stripe tells the app that something happened, such as a business subscribing, paying or cancelling.

1. Go to **Developers** → **Webhooks**: <https://dashboard.stripe.com/test/webhooks>.
2. Click **+ Add destination**. On older dashboards the button says **+ Add endpoint**.
3. **Select events from:** choose **Your account**.
4. **API version:** leave it as it is.
5. **Events:** in the search box, type each event name below and tick it. There are **7**:

   | Event | What it tells the app |
   | --- | --- |
   | `checkout.session.completed` | A business finished paying for a plan |
   | `customer.subscription.created` | A plan started |
   | `customer.subscription.updated` | A plan changed, the trial ended, or it was cancelled or resumed |
   | `customer.subscription.deleted` | A plan ended |
   | `invoice.paid` | A monthly payment went through |
   | `invoice.payment_failed` | A monthly payment failed |
   | `charge.refunded` | You refunded a business |

   When all 7 are ticked, click **Continue**.
6. **Destination type:** choose **Webhook endpoint**, then click **Continue**.
7. **Destination name:** `Home Service Ops – billing`.
8. **Endpoint URL:** paste exactly:
   ```
   https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/stripe/billing_webhook
   ```
   Check it starts with `https://`, ends with `/billing_webhook`, and has no space or `/` at the end.
9. Click **Create destination**. The webhook's page opens.
10. Find **Signing secret**, click **Reveal**, then copy it. It starts with **`whsec_`**.
11. In Supabase, add it:

    | Name | Value |
    | --- | --- |
    | `STRIPE_BILLING_WEBHOOK_SECRET` | the signing secret (`whsec_…`) |

### Step 1.5: The plans (nothing to do)

You don't create the plans in Stripe. The first time a business chooses a plan, the app creates them automatically:

| Product (as it shows in Stripe) | Price |
| --- | --- |
| Home Service Ops — Solo | A$49.00 per month |
| Home Service Ops — Team | A$129.00 per month |

After that you'll see them under **Product catalogue**. Leave them as they are: the app finds them by their lookup keys, `hso_solo_monthly_aud` and `hso_team_monthly_aud`.

New businesses get a **14-day free trial**. If they choose a plan during the trial, Stripe only starts charging when the trial ends.

### Step 1.6: Test it

Test card: **`4242 4242 4242 4242`**. Use any future expiry (for example `12/34`), any 3 digits for the CVC, and any postcode.

1. **Subscribe:**
   1. Open the app at <https://home.localservicepro.com.au> and sign in as a business owner. A test business is fine.
   2. Go to **Settings → Plan & billing**.
   3. Click **Choose Solo**.
   4. Stripe's checkout page opens. Enter an email and the test card, then click **Subscribe** (or **Start trial**).
   5. You come back to the app. **Your plan** shows **Solo**.
2. **Switch plan:** choose **Team** and confirm **Switch to Team**. The plan changes to Team.
3. **Update the card:** click **Update card**. Stripe's page opens. Enter the test card again and save. You come back to the app.
4. **Cancel:** click **Cancel subscription**, give a reason, and confirm. The app says "Your plan ends on <date>".
5. **Resume:** click **Resume subscription**. The plan carries on.
6. **Billing portal:** click **Open the Stripe billing portal**. Stripe's portal opens, showing the card and invoices.
7. **Check in Stripe:**
   - **Customers** shows the business.
   - **Subscriptions** shows its plan.
   - **Developers → Webhooks → Home Service Ops – billing → Event deliveries:** every event shows **200**.

### Step 1.7: Go live

1. If you haven't already, **activate** the account (Step 1.1).
2. Switch Stripe to **live mode**: turn the Test mode switch off, or leave the sandbox for your main account.
3. Repeat in live mode:
   - **Step 1.2:** copy the **live** secret key. It starts with `sk_live_`.
   - **Step 1.3:** set up the customer portal again and click **Save changes**.
   - **Step 1.4:** add the billing webhook again, with the same address and 7 events, and copy its **live** signing secret.
4. In Supabase, **edit** these two secrets and paste the live values:

   | Name | New value |
   | --- | --- |
   | `STRIPE_SECRET_KEY` | `sk_live_…` |
   | `STRIPE_BILLING_WEBHOOK_SECRET` | the live webhook's `whsec_…` |

5. Do one real check: subscribe a business with a real card, then in Stripe cancel and refund it (**Subscriptions** → the subscription → **Cancel**; **Payments** → the payment → **Refund**).

### If something goes wrong in Part 1

| What you see | Why | Fix |
| --- | --- | --- |
| "Billing isn't set up for this app yet" | `STRIPE_SECRET_KEY` is missing or misspelt | Check the name in Supabase (Step 1.2) |
| The plan doesn't change after paying | The billing webhook is missing, or its secret is wrong | Check Step 1.4. The app also catches up by itself within about 10 minutes |
| Webhook deliveries show **400** | The signing secret in Supabase doesn't match this webhook, or is from the other mode | Copy the signing secret from this webhook's page again into `STRIPE_BILLING_WEBHOOK_SECRET` |
| Webhook deliveries show **404**, or a web page | The address is wrong | Edit the webhook and paste the address from Step 1.4 exactly |
| **Update card** or the billing portal shows an error | The customer portal wasn't saved in this mode | Do Step 1.3 in the mode you're using |

Part 1 is done.

---

# Part 2: Customers connect their Stripe

By the end of Part 2, a business can click **Connect with Stripe** in the app, send its customer a card payment link for a job, and see the job marked **Paid** automatically. The money goes into the business's own Stripe account. Local Service Pro takes no cut.

### Step 2.1: Turn on Connect

Connect is the Stripe feature that lets other businesses link their Stripe accounts to yours.

1. Go to **Connect**: <https://dashboard.stripe.com/test/connect/accounts/overview>. If it isn't in the left menu, click **More** → **Connect**.
2. Click **Get started**.
3. When Stripe asks how you'll use Connect, choose **Platform**. The wording may be "SaaS platform" or "let users connect their Stripe accounts".
4. Stripe asks a few questions (the **platform profile**). Suggested answers:
   - **What does your business do?** "Job management software for home service businesses such as lawn care, cleaning and trades."
   - **Who are your users?** Businesses.
   - **How do your users get paid?** "Each business connects its own Stripe account and takes card payments from its customers through payment links. The money goes straight to the business's own account. We take no fee."
   - **Account type:** **Standard**. Each business has its own full Stripe account and dashboard.
   - **Who pays Stripe's fees?** The connected account (the business).
5. Submit the answers.

### Step 2.2: Add your name and logo

This is what businesses see on the "Connect with Stripe" screen.

1. Go to **Settings → Connect** and find **Branding**: <https://dashboard.stripe.com/settings/connect>.
2. Fill in:
   - **Business name:** `Local Service Pro`
   - **Icon:** your square logo
   - **Brand colour:** your main colour
3. Click **Save**.

### Step 2.3: Turn on "Connect with Stripe"

1. Go to **Settings → Connect → Onboarding options** and click the **OAuth** tab: <https://dashboard.stripe.com/settings/connect/onboarding-options/oauth>.
2. Switch on **OAuth for Standard accounts**.
3. Under **Redirects**, click **+ Add URI** and paste exactly:
   ```
   https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/stripe/callback
   ```
   Check it ends with `/callback` and has no space or `/` at the end. Click **Add**.
4. On the same page, find **Test mode client ID** and copy it. It starts with **`ca_`**.
5. In Supabase, add it:

   | Name | Value |
   | --- | --- |
   | `STRIPE_CLIENT_ID` | the client ID (`ca_…`) |

**Check:** go to **Settings → Integrations** in the app. The Stripe card no longer says "Stripe isn't set up for this app yet".

If there's no **OAuth** tab or switch, tell the developer. The app can use Stripe's own sign-up page instead.

### Step 2.4: Add the payments webhook

This tells the app the moment a customer pays a job, so the job is marked **Paid**.

1. Go to **Developers** → **Webhooks**: <https://dashboard.stripe.com/test/webhooks>.
2. Click **+ Add destination** (or **+ Add endpoint**).
3. **Select events from:** choose **Connected accounts**. This is different from Part 1, and it matters: these payments happen in the businesses' Stripe accounts, not yours. On older dashboards, tick **Listen to events on Connected accounts**.
4. **API version:** leave it as it is.
5. **Events:** search for and tick these **2**:

   | Event | What it tells the app |
   | --- | --- |
   | `checkout.session.completed` | A customer paid a payment link |
   | `checkout.session.async_payment_succeeded` | A slower payment method has now cleared |

   Click **Continue**.
6. **Destination type:** choose **Webhook endpoint**, then click **Continue**.
7. **Destination name:** `Home Service Ops – job payments`.
8. **Endpoint URL:** paste exactly:
   ```
   https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/stripe/webhook
   ```
   It ends in `/webhook`, not `/billing_webhook` like Part 1.
9. Click **Create destination**.
10. Find **Signing secret**, click **Reveal** and copy it (`whsec_…`). This is a **different** secret from Part 1.
11. In Supabase, add it:

    | Name | Value |
    | --- | --- |
    | `STRIPE_WEBHOOK_SECRET` | the signing secret (`whsec_…`) |

**Check:** **Developers → Webhooks** now lists two webhooks:

| Name | Events from | Address ends in | Saved in Supabase as |
| --- | --- | --- | --- |
| Home Service Ops – billing (Part 1) | Your account | `/billing_webhook` | `STRIPE_BILLING_WEBHOOK_SECRET` |
| Home Service Ops – job payments (Part 2) | Connected accounts | `/webhook` | `STRIPE_WEBHOOK_SECRET` |

### Step 2.5: Test it

1. **Connect a Stripe account:**
   1. In the app, sign in as a business owner and go to **Settings → Integrations**.
   2. On the Stripe card, click **Connect with Stripe**. A Stripe window opens with your name and logo.
   3. In test mode, click **Skip this form** (or create a test account), then click **Connect**.
   4. The window closes and the app shows **Stripe connected**.
   5. In Stripe, **Connect → Connected accounts** now lists that account.
2. **Get a job paid:**
   1. Open a job that has a price and move it to **Done**.
   2. Click **Collect payment** → **Card payment** → **Create $… payment link**.
   3. Open the link (or paste it into another browser) and pay with `4242 4242 4242 4242`, any future expiry and any CVC.
   4. Within a few seconds the job shows **Paid**.
   5. In Stripe, **Developers → Webhooks → Home Service Ops – job payments → Event deliveries** shows **200**.
3. **Disconnect:** in **Settings → Integrations → Stripe**, click **Disconnect** and confirm. The card shows **Connect with Stripe** again.

### Step 2.6: Go live

1. Switch Stripe to **live mode**.
2. Repeat in live mode:
   - **Step 2.3:** turn on OAuth, add the same redirect address in live mode, and copy the **Live mode client ID** (`ca_…`). It's different from the test one.
   - **Step 2.4:** add the payments webhook again, choosing **Connected accounts**, with the same address and 2 events. Copy its **live** signing secret.

   Steps 2.1 and 2.2 carry over, but check that Connect shows as complete in live mode.
3. In Supabase, **edit** these two secrets and paste the live values:

   | Name | New value |
   | --- | --- |
   | `STRIPE_CLIENT_ID` | the live `ca_…` |
   | `STRIPE_WEBHOOK_SECRET` | the live webhook's `whsec_…` |

4. Ask any business that connected in test mode to **connect again**: test connections don't carry over.
5. Do one real check: connect a real Stripe account, pay a $1 job with a real card, check it turns **Paid**, then refund it in that business's Stripe account (**Payments** → the payment → **Refund**).

### Message to send your customers

> **Take card payments in Home Service Ops**
>
> **Connect once:**
> 1. In Home Service Ops, go to **Settings → Integrations**.
> 2. On the Stripe card, click **Connect with Stripe**.
> 3. Sign in to your Stripe account, or create one. To create one, you'll need your ABN, photo ID and the bank account you want to be paid into. It takes about 5 minutes.
> 4. Click **Connect**. You'll see **Stripe connected**.
>
> **Get paid for a job:**
> 1. When the job is **Done**, open it and click **Collect payment**.
> 2. Choose **Card payment** → **Create payment link**.
> 3. Text the link to your customer (or copy it).
> 4. When they pay, the job is marked **Paid** automatically.
>
> The money goes straight into your Stripe account, and Stripe pays it into your bank, usually within 2 business days. Stripe's standard card fees apply. Home Service Ops doesn't charge any extra.

### If something goes wrong in Part 2

| What you see | Why | Fix |
| --- | --- | --- |
| "Stripe isn't set up for this app yet" | `STRIPE_SECRET_KEY` (Part 1) or `STRIPE_CLIENT_ID` is missing or misspelt | Check both names in Supabase |
| Stripe says "Invalid redirect URI" | The address in Step 2.3 doesn't match exactly, or it was added in the other mode | Add the address again in the mode you're using; check for a stray space or `/` at the end |
| "This connection link has expired" | The Stripe window was left open for more than 15 minutes | Click **Connect with Stripe** again |
| "That Stripe account is already connected to another business" | One Stripe account can only link to one business in the app | Use the right account, or disconnect it from the other business first |
| The job stays "awaiting payment" after paying | The payments webhook is missing, or it was set to **Your account** instead of **Connected accounts** | Fix Step 2.4. The app also finds the payment when someone opens the job |
| Webhook deliveries show **400** | The signing secret in Supabase is from the other webhook or the other mode | Copy this webhook's signing secret into `STRIPE_WEBHOOK_SECRET` again |

Part 2 is done.

---

## Quick reference

| | Part 1: Our account | Part 2: Customers connect |
| --- | --- | --- |
| Addresses to paste in Stripe | Webhook (**your account**): `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/stripe/billing_webhook` | Redirect: `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/stripe/callback` and webhook (**connected accounts**): `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/stripe/webhook` |
| Secrets in Supabase | `STRIPE_SECRET_KEY`, `STRIPE_BILLING_WEBHOOK_SECRET` | `STRIPE_CLIENT_ID`, `STRIPE_WEBHOOK_SECRET` |
| Repeat when going live | Steps 1.2, 1.3, 1.4 | Steps 2.3, 2.4 |

## Checklist

**Part 1: Our account**
- [ ] 1.1 Signed in (and activated before going live)
- [ ] 1.2 `STRIPE_SECRET_KEY` saved
- [ ] 1.3 Customer portal saved (cancel and switch plans **off**)
- [ ] 1.4 Billing webhook (your account, 7 events), `STRIPE_BILLING_WEBHOOK_SECRET` saved
- [ ] 1.6 Tested: subscribe, switch, update card, cancel, resume, all webhooks 200
- [ ] 1.7 Live: steps 1.2 to 1.4 repeated, secrets replaced

**Part 2: Customers connect**
- [ ] 2.1 Connect turned on, platform profile submitted
- [ ] 2.2 Name and logo added
- [ ] 2.3 OAuth on, redirect added, `STRIPE_CLIENT_ID` saved
- [ ] 2.4 Payments webhook (connected accounts, 2 events), `STRIPE_WEBHOOK_SECRET` saved
- [ ] 2.5 Tested: connect, pay a job, job turns Paid, disconnect
- [ ] 2.6 Live: steps 2.3 and 2.4 repeated, secrets replaced, customers told to reconnect
