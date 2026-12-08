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
          "**Edit** their details, start a **Quote** for them, or open **Full details**.",
        ],
      },
    ],
    related: ["client-page", "directions"],
  },
  {
    slug: "client-page",
    title: "A client's full page",
    summary: "Properties, every job and quote, review settings and deleting a client.",
    category: "clients",
    audience: "office",
    minutes: 2,
    cover: "client-page.webp",
    keywords: ["client", "properties", "address", "delete", "opt out"],
    blocks: [
      { img: "client-page.webp", caption: "A client's page: totals, contact, properties with a map and Street View, and jobs.", wide: true },
      { list: ["**Properties**: add more with **+ Add**, remove one, get directions, or open **Street View**.", "**Jobs** and **Quotes**: everything you've done for them.", "**Google review requests**: switch off if this client shouldn't be asked.", "**Delete client**: their jobs and quotes stay in your records, just no longer linked to a client."] },
    ],
    related: ["client-panel", "review-requests"],
  },
];
