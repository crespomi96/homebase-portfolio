# Homebase Portfolio: Plain-English Guide for Small Businesses & Stakeholders

This guide explains what **Homebase Portfolio** and its connected tools do in everyday language, with no technical jargon.

## Table of Contents

1. [What Homebase Portfolio Is](#1-what-homebase-portfolio-is)
2. [How Everything Connects](#2-how-everything-connects)
3. [Core Tools & Everyday Outcomes](#3-core-tools--everyday-outcomes)
4. [How the Live IT Service Desk Works](#4-how-the-live-it-service-desk-works)
5. [Why This Approach Works for Small Operations](#5-why-this-approach-works-for-small-operations)

---

## 1. What Homebase Portfolio Is

**Homebase Portfolio** is a single online hub that brings together live productivity tools, clear project progress, a background page, and a real request-tracking service desk in one place.

Instead of scattering spreadsheets, links, bug notes, and progress updates across separate emails or folders, everything lives behind one fast website with five simple pages:

- **Home (`/`)**: A quick introduction showing **Featured Projects** with a **View All Projects** button to explore everything.
- **Projects (`/projects`)**: The full catalog of active and upcoming tools, filterable by status (`Live`, `In Progress`, `Planned`).
- **Roadmap (`/roadmap`)**: A live progress board showing what is planned, being designed, actively built, and already shipped.
- **About Me (`/about`)**: A straightforward summary of skills, **Tech Stack & Practices**, focus areas, and direct contact links.
- **IT Service Desk (`/tickets`)**: A live request and issue tracker where visitors can browse updates, sign in with Google to submit a private request, and watch issues move from intake to resolution.

---

## 2. How Everything Connects

```mermaid
flowchart LR
  OWNER["Business Owner / Admin"]
  VISITOR["Visitor / Client (Google Sign-In)"]
  HUB["Homebase Portfolio Website"]
  JOBS["Job Application Tracker (Google spreadsheet)"]
  GIG["Gig Tracker (Google spreadsheet)"]
  ROAD["Interactive Roadmap Board & List"]
  DESK["Live IT Service Desk (/tickets)"]
  INBOX["Private Request Inbox (Moderated)"]

  OWNER -->|"Reviews requests, updates tickets & milestones"| HUB
  VISITOR -->|"Submits private request"| INBOX
  INBOX -->|"Owner approves & promotes"| DESK
  HUB -->|"Direct link: Open Live Tracker"| JOBS
  HUB -->|"Direct link: Open Live Tracker"| GIG
  HUB -->|"Shows live progress & Try Drag & Drop demo"| ROAD
  HUB -->|"Opens inside the same tab"| DESK
```

---

## 3. Core Tools & Everyday Outcomes

### Job Application Tracker

- **What it is**: A structured Google spreadsheet paired with Gmail workflows for managing job leads from start to finish.
- **Everyday outcome**: Keeps company names, role details, interview stages, compensation notes, and follow-up dates organized in one place so promising leads never slip through the cracks.

### Gig Tracker

- **What it is**: A mobile-friendly Google spreadsheet built for quick logging between independent gig shifts.
- **Everyday outcome**: Tracks shifts, payouts across multiple platforms, mileage, and expenses together so true net hourly earnings stay clear week by week and month by month.

### Interactive Roadmap Hub

- **What it is**: A two-view progress tracker built right into the website. Switch between a **Board** (card columns) and a **Roadmap** (grouped project list with completion bars), plus test moving cards in **Try Drag & Drop** Demo Mode.
- **Everyday outcome**: Gives clients, hiring managers, and teammates instant visibility into what is finished and what is coming next, without another paid project-management subscription.

### Homebase IT Ticketing System (Live at `/tickets`)

- **What it is**: A ServiceNow-style intake, triage, and resolution tracker powered by Google Sign-In and a live cloud database.
- **Everyday outcome**: Replaces messy "hey, I noticed something on the site" texts and emails with an organized queue, clear status labels (including **Waiting on Owner**), timestamped progress notes, and automatic routing to the right helper role.

---

## 4. How the Live IT Service Desk Works

For a small business, the ticketing system follows a simple, safe three-step flow:

1. **Private intake first**: Anyone signed in with Google can submit a request, typo fix, or idea. It lands in a **private inbox** where only the sender and the owner can see it, keeping the public board clean and spam-free.
2. **Smart automatic sorting**: As soon as a request is typed in, the form predicts which role should handle it (Developer, Cybersecurity, Operations, Digital Marketer, Project Manager, or Technical Writer) and explains why in plain English.
3. **Clear status & owner protection**: The owner can promote approved requests onto the public ticket queue, add work notes, copy a one-click handoff prompt, and assign trusted helpers as **Admin** while keeping the primary owner account permanently locked from accidental removal.

Even today, the board tracks real site improvements (`INC-001` through `INC-005`): four completed upgrades (clearer skills copy, accurate Firebase hosting messaging, dedicated Projects page, and smoother navigation) plus one open reminder waiting on the owner to pick a custom LinkedIn link (`INC-002`).

---

## 5. Why This Approach Works for Small Operations

1. **Low-cost, managed reliability**: The public website, Google Sign-In, and live ticketing database run on Google's managed Firebase platform with HTTPS security, keeping infrastructure simple and avoiding expensive dedicated servers.
2. **Fast, app-like browsing**: Moving between Home, Projects, Roadmap, About Me, and Tickets feels instant because shared info is remembered smoothly and the header and footer stay steady.
3. **Keep tools that already work**: When a Google spreadsheet is the fastest way to log daily work on a phone, Homebase links straight to it as a viewer-safe **Open Live Tracker** instead of forcing unnecessary complexity.
4. **Update content without rebuilding pages**: Project cards, skill lists, and roadmap milestones live in organized data files rather than buried inside web page code, making updates quick and safe.
5. **Ready to grow when you are**: Alongside the live Firebase site, the project keeps a Python blueprint layer ready to scale into a dedicated cloud backend (Cloud Run) whenever future growth calls for it.
