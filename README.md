# Dispatch — AI Calling & CRM Demo

A small end-to-end app that shows how an inbound customer message can flow through
AI-style extraction → meeting scheduling → CRM storage → a dashboard, plus a basic
browser-based voice demo. Built in a single sitting as a take-home assignment.

**No paid services are used anywhere** — no OpenAI/Anthropic/Twilio/Calendly keys,
no cloud database. Everything runs locally with free/built-in tools.

---

## 1. What it does

1. You (or a "customer") send a message, e.g.
   > "Hi, I'm Rahul. I need an AI calling solution and would like to schedule a meeting tomorrow."
2. A local, rule-based extractor pulls out:
   - **Name** → `Rahul`
   - **Requirement** → `AI Calling Solution`
   - **Lead status** → `Hot Lead` (because the message signals urgency/intent to book)
3. The app shows **3 mock meeting slots** for tomorrow.
4. Picking a slot **saves four linked records**: Contact → Lead → Conversation → Appointment.
5. A **CRM Dashboard** tab lists all saved contacts, leads, conversations, and appointments.
6. A **Voice Demo** tab lets you talk to the app using your browser's microphone; it
   transcribes your speech, runs it through the same extraction + slot flow, and
   speaks a reply back using text-to-speech.

---

## 2. Architecture

```
┌──────────────┐      POST /api/parse       ┌───────────────────┐
│   Browser    │ ─────────────────────────▶ │   Express server   │
│  (public/)   │                             │    (server.js)     │
│              │ ◀───────────────────────── │                     │
│  Intake tab  │   {extracted, mock slots}  │  src/nlpExtractor.js│  <- rule-based "AI"
│  Dashboard   │                             │  src/slots.js       │  <- mock calendar
│  Voice Demo  │      POST /api/book         │  src/db.js           │  <- JSON file store
│ (Web Speech  │ ─────────────────────────▶ │                     │
│    API)      │                             └──────────┬──────────┘
└──────────────┘                                        │
                                                          ▼
                                                data/db.json
                                   { contacts[], leads[], conversations[], appointments[] }
```

**Backend** — Node.js + Express (`server.js`)
- `POST /api/parse` — takes `{ message }`, returns extracted lead info + 3 mock slots
- `GET /api/slots` — mock slots on their own
- `POST /api/book` — persists Contact, Lead, Conversation, Appointment (linked by id)
- `GET /api/contacts | /api/leads | /api/conversations | /api/appointments` — raw reads
- `GET /api/dashboard` — combined payload + counts, used by the dashboard tab
- `POST /api/reset` — wipes demo data (handy before recording a clean demo)

**"AI" extraction** — `src/nlpExtractor.js`
Since the brief disallows paid services, extraction is done with transparent,
local pattern matching instead of a hosted LLM:
- **Name**: regex patterns for common self-introductions (`I'm X`, `My name is X`, …)
  with a capitalised-word fallback.
- **Requirement**: keyword banks matched against the message (`AI calling`, `CRM`,
  `chatbot`, `pricing`, …) with a `General Inquiry` fallback.
- **Lead status**: scores the message against "hot" (schedule/book/tomorrow/interested),
  "warm" (pricing/more info/looking for), and "cold" (not sure/maybe later) signal
  lists to classify the lead.

This is intentionally simple and inspectable — the single integration point to swap
in a real LLM later (e.g. Claude) is `extractLeadInfo()` in that file; no route or
frontend code would need to change.

**Storage** — `src/db.js` + `data/db.json`
A dependency-free JSON file acting as the database, with four collections that
mirror a real CRM schema (`contacts`, `leads`, `conversations`, `appointments`),
linked by id the way foreign keys would be in a SQL schema. Swapping this for
SQLite/Postgres later only means rewriting this one file.

**Frontend** — plain HTML/CSS/JS (`public/`), no build step
- `index.html` / `style.css` — three tabs: Intake, CRM Dashboard, Voice Demo
- `app.js` — calls the API above and renders the pipeline/tables/voice UI

**Voice Demo** — browser-native **Web Speech API**
(`SpeechRecognition` for mic → text, `speechSynthesis` for text → speech).
This is built into Chrome/Edge and is completely free — no telephony provider,
no paid speech API. If the browser doesn't support `SpeechRecognition` (e.g.
Firefox/Safari), the UI automatically falls back to a text input so the same
flow can still be demoed.

---

## 3. Running it locally

Requirements: Node.js 18+ (tested on Node 22).

```bash
npm install
npm start
```

Then open **http://localhost:3000** in Chrome or Edge (for the mic-based Voice Demo;
every other tab works in any modern browser).

Data is stored in `data/db.json` and persists between restarts. Use the
**"Reset demo data"** button on the Dashboard tab (or `POST /api/reset`) to clear it.

---

## 4. Try it

1. **Intake tab** — the textbox is pre-filled with the sample message from the brief.
   Click **Analyze message**, then click one of the 3 slots to book it.
2. **CRM Dashboard tab** — click **Refresh** to see the Contact/Lead/Conversation/
   Appointment rows that were just created.
3. **Voice Demo tab** — click the mic button, allow microphone access, and say
   something like *"Hi, I'm Priya, I need a CRM demo, can we talk tomorrow?"*.
   The app transcribes it, classifies it, speaks a reply, and preloads the
   Intake tab so you can pick a slot and save the record from what you said.

---

## 5. Design notes / trade-offs (given the 24h scope)

- **Rule-based instead of LLM-based extraction**, per the "no paid service"
  constraint — kept deliberately transparent so it's easy to explain and audit
  in the demo video, with a clearly marked swap-in point for a real model later.
- **JSON file instead of a real database** — zero setup, zero external
  dependencies, but the schema/relationships are modeled the way a real CRM
  (contacts → leads → conversations → appointments) would be, so migrating to
  Postgres/SQLite is a contained change (`src/db.js` only).
- **Mock calendar slots** — 3 fixed times for "tomorrow"; a real integration
  would call Google Calendar/Calendly's free tier here.
- **Voice Demo simulates a call** using the browser mic/TTS rather than real
  telephony (e.g. Twilio), per the assignment's note that this is acceptable.
- **Contact de-duplication** is done by name match only, for demo simplicity —
  a production version would key off phone/email.

---

## 6. Project structure

```
ai-crm-demo/
├── server.js              # Express app + all API routes
├── src/
│   ├── nlpExtractor.js    # rule-based name/requirement/lead-status extraction
│   ├── slots.js           # mock meeting slot generator
│   └── db.js              # JSON-file datastore helper
├── data/
│   └── db.json            # persisted CRM data (contacts/leads/conversations/appointments)
├── public/
│   ├── index.html         # Intake / Dashboard / Voice Demo tabs
│   ├── style.css
│   └── app.js              # frontend logic, calls the API above
├── package.json
└── README.md
```

---

## 7. My contribution

Built solo end-to-end: API design, the rule-based extraction logic, the JSON
datastore, all three frontend tabs (Intake, Dashboard, Voice Demo), the
Web Speech integration, and this README. No external templates, boilerplate
generators, or paid APIs were used.
