import type { Guide } from "../types";

export const REVIEWS: Guide[] = [
  {
    slug: "connect-gbp",
    title: "Connect your Google Business Profile",
    summary: "Sign in with Google to see and reply to reviews, or find your listing by name.",
    category: "reviews",
    audience: "office",
    minutes: 3,
    keywords: ["google", "business profile", "gbp", "connect", "sign in"],
    blocks: [
      { steps: ["Go to **Settings → Integrations → Google Business Profile**.", "Tap **Sign in with Google** and choose the Google account that owns or manages your profile.", "Pick your business location. Reviews start syncing."] },
      { table: [["Sign in with Google", "Rating, review link, review requests, plus reading and replying to reviews, new review alerts and performance stats"], ["Find my listing by name", "Rating, review link and review requests only"]], head: ["How you connect", "What you get"] },
      { note: "Use the Google account that's an owner or manager on your Business Profile. You'll only see the profiles that account manages." },
    ],
    related: ["review-requests", "reply-reviews"],
  },
  {
    slug: "review-requests",
    title: "Ask clients for Google reviews",
    summary: "Automatic review requests after a job, and asking by hand at the right moment.",
    category: "reviews",
    audience: "office",
    minutes: 3,
    keywords: ["review request", "google review", "rating", "automatic", "ask"],
    blocks: [
      { h: "Automatic requests" },
      { p: "In **Settings → Integrations**, the review requests card lets you switch automatic requests on, choose whether they go when a job is **Done** or **Paid**, set a delay, and write your message. Clients get your Google review link by email or text, using [your choice](/guides/message-prefs)." },
      { list: ["Each client is asked at most once every 90 days.", "Clients without an email or mobile number, or who unsubscribed, are skipped (the job says why).", "Every request has an unsubscribe link."] },
      { h: "Asking by hand" },
      { list: ["Right after recording a cash or bank payment, **Ask for a review?** appears. Tap **Send now** or **Ask for review**.", "On any finished job: the **Google review** card, then **Send now** (or **Send again**).", "In **Payments**, each payment's panel shows the review status with a button."] },
      { img: "payment-recorded.webp", caption: "The review prompt after a payment is recorded.", wide: true },
      { tip: "Ask while the job's fresh: the same day gets the most reviews." },
    ],
    related: ["connect-gbp", "reply-reviews", "collect-payment"],
  },
  {
    slug: "reply-reviews",
    title: "Read and reply to reviews",
    summary: "All your Google reviews in one place, with suggested replies.",
    category: "reviews",
    audience: "office",
    minutes: 2,
    cover: "reviews.webp",
    keywords: ["reviews", "reply", "respond", "stars"],
    blocks: [
      { img: "reviews.webp", caption: "Reviews: your rating, unreplied reviews and suggested replies.", wide: true },
      { list: ["The menu shows how many reviews are waiting for a reply.", "Filter by **unreplied** or **low ratings**.", "Reviews from people who are your clients are matched to them.", "Pick a suggested reply or write your own, then post it. You can edit or delete a reply later."] },
      { note: "Needs your profile connected with **Sign in with Google**." },
    ],
    related: ["connect-gbp", "review-requests"],
  },
];
