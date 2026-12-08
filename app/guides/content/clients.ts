import type { Guide } from "../types";

export const CLIENTS: Guide[] = [
  {
    slug: "clients-list",
    title: "Your client list",
    summary: "Find clients fast, see who owes and who pays most, and add new ones.",
    category: "clients",
    audience: "office",
    minutes: 2,
    cover: "clients.webp",
    keywords: ["clients", "customers", "contacts", "crm", "owing"],
    blocks: [
      { img: "clients.webp", caption: "Clients: one line each, with property, jobs, visits, owing and paid.", wide: true },
      { list: ["The cards at the top show how many clients you have, how many are **active** (visited in the last 90 days or booked), the total **owing** and **paid all time**. Tap Owing or Paid to sort by it.", "Sort by **A–Z**, **Recent**, **Top paying** or **Owing**, and search by name, phone, email or address.", "Each row shows their main property (+ more if they have several), number of jobs, last and next visit, owing and paid.", "**Add client** creates one by hand. Clients are also created automatically from quotes, bookings and your website form."] },
    ],
    related: ["client-panel", "client-page"],
  },
  {
    slug: "client-panel",
    title: "The client panel: contact, map and Street View",
    summary: "Open any client for their details, properties on a map, Street View and history.",
    category: "clients",
    audience: "office",
    minutes: 3,
    cover: "client-drawer.webp",
    keywords: ["client", "map", "street view", "properties", "history"],
    blocks: [
      { video: "demo-client-panel.mp4", poster: "demo-client-panel-poster.webp", caption: "Demo: open a client to see their details, properties on the map and Street View buttons." },
      { p: "Tap a client in the list and a panel slides out. Press Back or tap outside to close it." },
      { img: "client-drawer.webp", caption: "The client panel: jobs, paid, owing and quotes, then contact and a map of their properties.", wide: true },
      {
        list: [
          "**Call**, **Message** (opens the conversation in Inbox) and **Email**.",
          "Their **properties on a map**, numbered. Each one has directions and a **Street View** button, and a Street View photo shows under the map.",
          "Their **next visit**, recent jobs and quotes. Tap any to open it.",
          "**Edit** their details, start a **Quote** or **Job** for them (it opens right there, filled in for them), or open **Details** for their full page.",
        ],
      },
    ],
    related: ["client-page", "directions"],
  },
  {
    slug: "client-page",
    title: "A client's full page",
    summary: "Start a quote or job for them in place, plus properties, every job and quote, and review settings.",
    category: "clients",
    audience: "office",
    minutes: 2,
    cover: "client-page.webp",
    keywords: ["client", "properties", "address", "delete", "opt out", "new quote", "new job", "book"],
    blocks: [
      { img: "client-page.webp", caption: "A client's page: totals, contact, properties with a map and Street View, and jobs.", wide: true },
      { h: "New quote or job for this client" },
      {
        list: [
          "**New quote** opens the quote builder in a panel beside the page, with the client, phone, email and property already filled in. Add services and tap **Send quote**: the send screen opens straight away, and you stay on the client's page. **Save draft** keeps it for later.",
          "**New job** opens the job form filled in for the client. Pick the service, day and crew member and tap **Create job**. It appears in their jobs list, and **Open** in the message takes you to it.",
        ],
      },
      { img: "client-newquote.webp", caption: "New quote from a client's page: everything about the client is already filled in.", wide: true },
      { h: "Everything else on the page" },
      { list: ["**Properties**: add more with **+ Add**, remove one, get directions, or open **Street View**.", "**Jobs** and **Quotes**: everything you've done for them.", "**Google review requests**: switch off if this client shouldn't be asked.", "**Delete client**: their jobs and quotes stay in your records, just no longer linked to a client."] },
    ],
    related: ["client-panel", "review-requests"],
  },
];
