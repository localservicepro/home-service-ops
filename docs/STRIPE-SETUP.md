# Setting up Stripe

This guide has two parts:

- **Part 1: Our account (billing customers).** Businesses pay Local Service Pro for their Home Service Ops plan: Solo $49 a month or Team $129 a month.
- **Part 2: Customers connect their Stripe.** Each business links its own Stripe account so its customers can pay jobs by card. The money goes straight to that business.

Do **Part 1 first**: Part 2 uses the secret key from Part 1.

**Test mode first.** Do everything in **test mode** (on newer accounts, a **sandbox**: pick it from the account menu at the top left), check it works, then repeat it in **live mode**. Test and live mode each have their own keys and settings.

**Where the keys go.** Every key in this guide is saved in Supabase:
1. Open <https://supabase.com/dashboard/project/gcuzmuztikisxsmkgtbi/functions/secrets>.
2. Click **Add new secret**, type the **Name** exactly as shown, paste the **Value**, and click **Save**.

Never paste keys into chat, email or the code.

---

## Part 1: Our account (billing customers)

### Step 1. Sign in to Stripe

Go to <https://dashboard.stripe.com> and sign in with the Local Service Pro account.

### Step 2. Copy the secret key

1. Go to **Developers → API keys**: <https://dashboard.stripe.com/test/apikeys>.
2. Next to **Secret key**, click **Reveal test key** and copy it. It starts with `sk_test_`.
3. In Supabase, add it:

   | Name | Value |
   | --- | --- |
   | `STRIPE_SECRET_KEY` | the key you copied (`sk_test_…`) |

### Step 3. Turn on the customer portal

This is the Stripe page that opens when a customer clicks **Update card** in the app.

1. Go to **Settings → Billing → Customer portal**: <https://dashboard.stripe.com/test/settings/billing/portal>.
2. Turn **on**: **Payment methods**, **Invoice history** and **Customer information**.
3. Turn **off**: **Cancel subscriptions** and **Switch plans**. The app does these itself.
4. Click **Save changes**.

### Step 4. Add the billing webhook

This tells the app when a customer subscribes, changes plan or pays.

1. Go to **Developers → Webhooks**: <https://dashboard.stripe.com/test/webhooks>.
2. Click **+ Add destination**. On older dashboards it's **+ Add endpoint**.
3. **Events from:** choose **Your account**.
4. **Events:** search for each one and tick it:
   - `checkout.session.completed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `invoice.paid`
   - `invoice.payment_failed`
   - `charge.refunded`
5. Click **Continue**, choose **Webhook endpoint**, then click **Continue**.
6. **Endpoint URL:** paste exactly:
   ```
   https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/stripe/billing_webhook
   ```
7. Click **Create destination**.
8. Under **Signing secret**, click **Reveal** and copy it (`whsec_…`).
9. In Supabase, add it:

   | Name | Value |
   | --- | --- |
   | `STRIPE_BILLING_WEBHOOK_SECRET` | the signing secret (`whsec_…`) |

### Step 5. Plans: nothing to do

The app creates the plans in Stripe the first time a customer picks one. You don't need to make them.

### Step 6. Test it

1. In the app, sign in as a business owner and go to **Settings → Plan & billing** → **Choose Solo**.
2. Pay with the test card `4242 4242 4242 4242`, any future date and any CVC.
3. You come back to the app showing the **Solo** plan.
4. In Stripe, **Developers → Webhooks** → your webhook shows **200** next to each event.

### Step 7. Go live

1. Switch Stripe to **live mode**.
2. Repeat **Steps 2, 3 and 4** in live mode.
3. In Supabase, edit `STRIPE_SECRET_KEY` and `STRIPE_BILLING_WEBHOOK_SECRET` and replace them with the live values (`sk_live_…` and the live `whsec_…`).

Part 1 is done.

---

## Part 2: Customers connect their Stripe

### Step 1. Turn on Connect

1. Go to **Connect**: <https://dashboard.stripe.com/test/connect/accounts/overview> and click **Get started**.
2. Choose **Platform**, and answer Stripe's questions:
   - **What you do:** "Job management software for home service businesses."
   - **How your users get paid:** "Each business connects its own Stripe account and takes card payments from its customers. We take no fee."
   - **Account type:** **Standard**.
3. Submit.

### Step 2. Add your name and logo

1. Go to **Settings → Connect → Branding**: <https://dashboard.stripe.com/settings/connect>.
2. Add the name **Local Service Pro**, your icon and your colour.
3. Click **Save**. Customers see these when they connect.

### Step 3. Turn on "Connect with Stripe"

1. Go to **Settings → Connect → Onboarding options → OAuth**: <https://dashboard.stripe.com/settings/connect/onboarding-options/oauth>.
2. Switch on **OAuth for Standard accounts**.
3. Under **Redirects**, click **+ Add URI** and paste exactly:
   ```
   https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/stripe/callback
   ```
4. Copy the **Test mode client ID**. It starts with `ca_`.
5. In Supabase, add it:

   | Name | Value |
   | --- | --- |
   | `STRIPE_CLIENT_ID` | the client ID (`ca_…`) |

### Step 4. Add the payments webhook

This marks a job **Paid** the moment the customer pays.

1. Go to **Developers → Webhooks**: <https://dashboard.stripe.com/test/webhooks>.
2. Click **+ Add destination** again.
3. **Events from:** choose **Connected accounts**. This is different from Part 1.
4. **Events:** tick these two:
   - `checkout.session.completed`
   - `checkout.session.async_payment_succeeded`
5. Click **Continue**, choose **Webhook endpoint**, then click **Continue**.
6. **Endpoint URL:** paste exactly. It ends in `/webhook`, not `/billing_webhook`:
   ```
   https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/stripe/webhook
   ```
7. Click **Create destination**.
8. Under **Signing secret**, click **Reveal** and copy it (`whsec_…`). It's different from the one in Part 1.
9. In Supabase, add it:

   | Name | Value |
   | --- | --- |
   | `STRIPE_WEBHOOK_SECRET` | the signing secret (`whsec_…`) |

### Step 5. Test it

1. In the app, go to **Settings → Integrations** and click **Connect with Stripe**. In the Stripe window, create or choose a test account and click **Connect**. The app shows **Stripe connected**.
2. Open a job with a price and mark it **Done**. Click **Collect payment** → **Card payment** → **Create payment link**.
3. Open the link and pay with `4242 4242 4242 4242`.
4. Within a few seconds, the job shows **Paid**.

### Step 6. Go live

1. Switch Stripe to **live mode**.
2. Repeat **Steps 3 and 4** in live mode. Add the redirect in live mode, and copy the **Live mode client ID**.
3. In Supabase, edit `STRIPE_CLIENT_ID` and `STRIPE_WEBHOOK_SECRET` and replace them with the live values.
4. Ask customers who connected in test mode to connect again.

Part 2 is done.

### Message to send your customers

> **Take card payments in Home Service Ops**
>
> 1. Go to **Settings → Integrations** and click **Connect with Stripe**.
> 2. Sign in to your Stripe account, or create one. You'll need your ABN, ID and bank account.
> 3. Click **Connect**.
>
> **To get paid:** when a job is **Done**, open it → **Collect payment** → **Card payment** → **Create payment link**, and send the link to your customer. The job is marked **Paid** automatically, and the money goes straight to your Stripe account.

---

## Quick check

| | Part 1: Our account | Part 2: Customers connect |
| --- | --- | --- |
| Address to paste in Stripe | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/stripe/billing_webhook` (webhook, **your account**) | `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/stripe/callback` (OAuth redirect) and `https://gcuzmuztikisxsmkgtbi.supabase.co/functions/v1/api/stripe/webhook` (webhook, **connected accounts**) |
| Secrets in Supabase | `STRIPE_SECRET_KEY`, `STRIPE_BILLING_WEBHOOK_SECRET` | `STRIPE_CLIENT_ID`, `STRIPE_WEBHOOK_SECRET` |

**If something doesn't work:**
- **"Stripe isn't set up for this app yet":** `STRIPE_SECRET_KEY` or `STRIPE_CLIENT_ID` is missing in Supabase.
- **"Invalid redirect URI" when connecting:** the address in Part 2, Step 3 doesn't match exactly, or it was added in the other mode.
- **A webhook shows 400:** the signing secret in Supabase is from the other webhook. Re-copy it.
- **A job doesn't turn Paid:** the Part 2 webhook must use **Connected accounts**, not **Your account**.
- **Update card doesn't open in live mode:** save the customer portal (Part 1, Step 3) in live mode.
