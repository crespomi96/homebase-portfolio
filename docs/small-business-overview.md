# Homebase Portfolio: Plain-English Guide for Small Businesses & Stakeholders

This guide explains what **Homebase Portfolio** and its connected tools do in everyday language, with no technical jargon.

## Table of Contents

1. [What Homebase Portfolio Is](#1-what-homebase-portfolio-is)
2. [How Everything Connects](#2-how-everything-connects)
3. [Core Tools & Everyday Outcomes](#3-core-tools--everyday-outcomes)
4. [Why This Approach Works for Small Operations](#4-why-this-approach-works-for-small-operations)

---

## 1. What Homebase Portfolio Is

**Homebase Portfolio** is a single online hub that brings together live productivity tools, clear project milestones, and an easy-to-read background page in one place.

Instead of scattering spreadsheets, links, and progress updates across separate emails or folders, everything lives behind one fast website with three simple pages:

- **Projects (Home)**: A clean showcase of active tools with direct **Open Live Tracker** links and status filters (`Live`, `In Progress`, `Planned`).
- **Roadmap**: A live progress board showing what is planned, being designed, actively built, and already shipped.
- **About Me**: A straightforward summary of skills, focus areas, and direct contact links.

---

## 2. How Everything Connects

```mermaid
flowchart LR
  OWNER["Business Owner / Builder"]
  HUB["Homebase Portfolio Website"]
  JOBS["Job Application Tracker (Google spreadsheet)"]
  GIG["Gig Tracker (Google spreadsheet)"]
  ROAD["Interactive Roadmap Board & List"]
  NEXT["Future Tools (IT Ticketing System & Cloud Storage)"]

  OWNER -->|"Updates milestones & project info"| HUB
  HUB -->|"Direct link: Open Live Tracker"| JOBS
  HUB -->|"Direct link: Open Live Tracker"| GIG
  HUB -->|"Shows live progress & Try Drag & Drop demo"| ROAD
  HUB -.->|"Built to plug in next"| NEXT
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

- **What it is**: A two-view progress tracker built right into the website. Users can switch between a **Board** (card columns) and a **Roadmap** (grouped project list with completion bars), plus try out **Try Drag & Drop** in Demo Mode.
- **Everyday outcome**: Gives clients, hiring managers, and teammates instant visibility into what is finished and what is coming next, without needing another paid project-management subscription.

### IT-Style Ticketing System (Upcoming Track)

- **What it is**: A planned ServiceNow-style intake and resolution tracker currently queued on the Roadmap.
- **Everyday outcome**: Brings structured request intake, status tracking, and clear handoffs to everyday operations.

---

## 4. Why This Approach Works for Small Operations

1. **Zero monthly hosting waste**: The public website runs on a free static hosting tier (Firebase Hosting Spark Plan), keeping ongoing infrastructure cost at `$0` while delivering fast global loading and HTTPS security.
2. **Keep tools that already work**: When a Google spreadsheet is the fastest way to log daily work on a phone, Homebase links straight to it as a viewer-safe **Open Live Tracker** instead of forcing unnecessary complexity.
3. **Update content without rebuilding pages**: Project cards, skill lists, and roadmap milestones live in structured data files rather than hardcoded HTML pages, making updates quick and safe.
4. **Ready to grow when you are**: The system is structured cleanly so shared cloud accounts, login access, or a cloud database (like Cloud Firestore) can be plugged in later without starting over.
