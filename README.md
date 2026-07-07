# TrustScore — Prospect Assist AI (Prototype)

**IDBI Innovate 2026 · Track 2 — Prospect Assist AI**

A working, click-through prototype of the TrustScore engine described in the pitch deck. It runs
entirely in the browser — no backend, no build step, no real API keys — so it can be opened locally
or deployed as a static site in under two minutes.

> ⚠️ **This is a hackathon demo.** Every data source (WhatsApp, Video KYC, Voice callback, CIBIL,
> Account Aggregator) is mocked in `mock-api.js`. No real PAN, phone number, or financial data is
> used, transmitted, or stored anywhere. See "Swapping in real APIs" below for what a production
> build would need.

## What's in the prototype

| Tab | What it shows |
|---|---|
| **Apply** | A demo loan-application form. Submit it (or click one of the quick-demo buttons) to kick off the scoring pipeline. |
| **Live Pipeline** | The 6-stage signal pipeline running in real time — WhatsApp → Video KYC → Voice callback → CIBIL pull → Account Aggregator → composite score — with the raw mock payload from each stage and the final score breakdown. |
| **RM Console** | A lead queue sorted by blended TrustScore (Red/Amber/Green), seeded with 5 sample applicants. Click any lead to see its full score breakdown and AI-generated RM notes. |
| **How it works** | The scoring logic in plain language, plus a table mapping every mock function to the real integration it stands in for. |

Everything an applicant submits is scored and added to the RM Console queue for that browser session
(persisted via `localStorage`, so it survives a page refresh — clear your browser storage to reset to
the 5 seed leads).

## Run it locally

No install required — it's static HTML/CSS/JS.

```bash
# option A: just open the file
open index.html          # macOS
start index.html         # Windows
xdg-open index.html      # Linux

# option B: serve it (avoids any browser file:// restrictions)
python3 -m http.server 8080
# then visit http://localhost:8080
```

## Deploy it (for your submission's "Project Deployment Link")

Any static host works. Two of the fastest for a hackathon:

**GitHub Pages** (pairs your deployment link with your GitHub repo link in one step)
1. Push this folder to a GitHub repo.
2. Repo Settings → Pages → Source: `main` branch, `/ (root)`.
3. Your live link: `https://<username>.github.io/<repo-name>/`

**Netlify Drop** (fastest, no git needed)
1. Go to [app.netlify.com/drop](https://app.netlify.com/drop).
2. Drag this folder in.
3. You get a live URL immediately — no account required for a quick demo link.

**Vercel**
```bash
npm i -g vercel
vercel --prod
```

## Swapping mock APIs for production ones

Every function in `mock-api.js` is named and shaped to match a real integration, so this is a
drop-in replacement, not a rewrite:

| Mock function | Replace with |
|---|---|
| `mockWhatsAppCheck()` | WhatsApp Business API webhook |
| `mockVideoKYC()` | Your Video-KYC vendor's ASR + consistency-match API |
| `mockVoiceCallback()` | IVR / voice-AI platform callback payload |
| `mockCIBILPull()` | TransUnion CIBIL API Marketplace |
| `mockAccountAggregator()` | Sahamati / Account Aggregator consent-based data pull |

The scoring functions (`computeIntentScore`, `computeCapacityScore`, `computeCrossChannelConsistency`,
`ragBucket`) are pure functions of the signal payloads above — they don't need to change when you
swap a mock source for a real one, as long as the real API's response is mapped to the same shape.

## Regulatory / compliance notes baked into the design

- **RBI Fair Practices Code**: the voice callback step is documented as scheduler-enforced (8am–7pm),
  not model-enforced — a real deployment must gate calling hours outside the AI layer.
- **DPDP consent**: production version requires explicit consent capture before any video, voice, or
  WhatsApp data collection — this prototype skips consent screens for demo speed only.
- **Human-in-the-loop**: TrustScore never auto-rejects. The lowest-scoring bucket is labelled
  "Deprioritise" everywhere in the UI, never "Reject" — this is intentional and should stay that way
  in production.

## File structure

```
prototype/
├── index.html      # markup + tab structure
├── styles.css       # design system (navy/gold, matches the pitch deck)
├── mock-api.js      # fake data sources + scoring engine (documented above)
├── app.js           # UI wiring: tabs, form submit, pipeline animation, RM console
└── README.md         # this file
```
