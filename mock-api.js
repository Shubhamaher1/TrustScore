/* =========================================================================
   TrustScore — MOCK API LAYER
   -------------------------------------------------------------------------
   Everything in this file is FAKE DATA for hackathon demo purposes.
   Each function is written to mirror the shape of a real integration so
   swapping in the live vendor later is a drop-in replacement:

     mockWhatsAppCheck   -> replace with WhatsApp Business API webhook data
     mockVideoKYC        -> replace with your Video-KYC vendor's ASR + match API
     mockVoiceCallback   -> replace with IVR/voice-AI platform callback payload
     mockCIBILPull       -> replace with TransUnion CIBIL API Marketplace call
     mockAccountAggregator -> replace with Sahamati/AA consent-based data pull

   No real PAN, phone number, or financial data is used or stored anywhere
   in this prototype. All "random" values are seeded off the applicant name
   + loan amount so the same demo inputs always reproduce the same score.
   ========================================================================= */

// --- tiny deterministic PRNG so demo runs are reproducible ---------------
function seededRandom(seed) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(31, h) + seed.charCodeAt(i) | 0;
  }
  return function () {
    h = Math.imul(h ^ (h >>> 15), h | 1);
    h ^= h + Math.imul(h ^ (h >>> 7), h | 61);
    return ((h ^ (h >>> 14)) >>> 0) / 4294967296;
  };
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

// --- 1. WhatsApp micro-engagement filter ---------------------------------
async function mockWhatsAppCheck(seedKey) {
  await delay(650);
  const rnd = seededRandom(seedKey + ":wa");
  const completed = rnd() > 0.12; // ~88% of genuine applicants complete it
  const responseTimeSec = Math.round(15 + rnd() * 240);
  return {
    source: "WhatsApp Business API (MOCK)",
    completed,
    responseTimeSec,
    questionsAnswered: completed ? 2 : Math.round(rnd() * 1),
  };
}

// --- 2. Video KYC verbal-consistency check -------------------------------
async function mockVideoKYC(seedKey, statedPurpose) {
  await delay(1100);
  const rnd = seededRandom(seedKey + ":video");
  const matches = rnd() > 0.18; // ~82% verbal/form match rate in demo data
  return {
    source: "Video KYC Vendor API (MOCK)",
    livenessPassed: true,
    spokenPurpose: matches ? statedPurpose : "a personal expense",
    formPurpose: statedPurpose,
    verbalConsistency: matches,
    hesitationScore: +(rnd() * 0.4 + (matches ? 0 : 0.3)).toFixed(2), // 0 = confident, 1 = hesitant
  };
}

// --- 3. AI voice callback -------------------------------------------------
async function mockVoiceCallback(seedKey, statedPurpose) {
  await delay(900);
  const rnd = seededRandom(seedKey + ":voice");
  const withinWindow = true; // enforced by scheduler, not the model
  const confirmed = rnd() > 0.15;
  return {
    source: "Voice/IVR Callback Platform (MOCK)",
    calledWithinCallingWindow: withinWindow,
    contactedMinutesAfterSubmission: Math.round(5 + rnd() * 90),
    purposeConfirmed: confirmed,
    exploringOtherLenders: rnd() > 0.6,
  };
}

// --- 4. CIBIL / bureau score pull ------------------------------------------
async function mockCIBILPull(seedKey) {
  await delay(1300);
  const rnd = seededRandom(seedKey + ":cibil");
  const score = Math.round(650 + rnd() * 230); // demo range 650-880
  return {
    source: "TransUnion CIBIL API Marketplace (MOCK)",
    cibilScore: score,
    accountsOnRecord: Math.round(2 + rnd() * 8),
    delinquencies24m: rnd() > 0.85 ? Math.round(rnd() * 2) : 0,
    reportAgeMonths: Math.round(12 + rnd() * 84),
  };
}

// --- 5. Account Aggregator (consented bank data) --------------------------
async function mockAccountAggregator(seedKey) {
  await delay(1500);
  const rnd = seededRandom(seedKey + ":aa");
  return {
    source: "Account Aggregator / Sahamati Framework (MOCK)",
    salaryCreditRegularity: +(0.55 + rnd() * 0.44).toFixed(2), // 0-1
    avgMonthlyInflow: Math.round(28000 + rnd() * 120000),
    discretionarySpendRatio: +(0.15 + rnd() * 0.5).toFixed(2),
    overdraftEvents6m: Math.round(rnd() * 4),
    existingEMIObligations: Math.round(rnd() * 3),
    surplusParkedInSavings: rnd() > 0.4,
  };
}

// --- Scoring engine ---------------------------------------------------------
function computeIntentScore({ whatsapp, video, voice }) {
  let score = 50;
  if (whatsapp.completed) score += 12; else score -= 15;
  score += clamp((300 - whatsapp.responseTimeSec) / 300, -1, 1) * 8;
  if (video.verbalConsistency) score += 15; else score -= 20;
  score -= video.hesitationScore * 10;
  if (voice.purposeConfirmed) score += 15; else score -= 15;
  if (voice.exploringOtherLenders) score -= 5;
  return Math.round(clamp(score, 0, 100));
}

function computeCapacityScore({ cibil, aa }) {
  // Bureau layer (0-60 pts) — never discarded, only enriched
  let score = ((cibil.cibilScore - 300) / 600) * 60;
  score -= cibil.delinquencies24m * 8;

  // Behavioral / alt-data layer (0-40 pts)
  score += aa.salaryCreditRegularity * 18;
  score += (1 - aa.discretionarySpendRatio) * 12;
  score -= aa.overdraftEvents6m * 3;
  score -= aa.existingEMIObligations * 2;
  if (aa.surplusParkedInSavings) score += 6;

  return Math.round(clamp(score, 0, 100));
}

function computeCrossChannelConsistency({ video, voice, whatsapp }) {
  let score = 100;
  if (!video.verbalConsistency) score -= 35;
  if (!voice.purposeConfirmed) score -= 35;
  if (!whatsapp.completed) score -= 15;
  if (voice.exploringOtherLenders) score -= 10;
  return Math.round(clamp(score, 0, 100));
}

function ragBucket(blended) {
  if (blended >= 70) return { label: "GREEN", detail: "Priority RM callback queue" };
  if (blended >= 45) return { label: "AMBER", detail: "Nurture sequence" };
  return { label: "RED", detail: "Deprioritise — do not reject" };
}

// Exposed as a single pipeline runner used by app.js
async function runTrustScorePipeline(applicant, onStep) {
  const seedKey = `${applicant.name}|${applicant.loanAmount}|${applicant.purpose}`;

  onStep("whatsapp", "running");
  const whatsapp = await mockWhatsAppCheck(seedKey);
  onStep("whatsapp", "done", whatsapp);

  onStep("video", "running");
  const video = await mockVideoKYC(seedKey, applicant.purpose);
  onStep("video", "done", video);

  onStep("voice", "running");
  const voice = await mockVoiceCallback(seedKey, applicant.purpose);
  onStep("voice", "done", voice);

  onStep("cibil", "running");
  const cibil = await mockCIBILPull(seedKey);
  onStep("cibil", "done", cibil);

  onStep("aa", "running");
  const aa = await mockAccountAggregator(seedKey);
  onStep("aa", "done", aa);

  onStep("scoring", "running");
  const intentScore = computeIntentScore({ whatsapp, video, voice });
  const capacityScore = computeCapacityScore({ cibil, aa });
  const consistency = computeCrossChannelConsistency({ video, voice, whatsapp });
  const blended = Math.round(intentScore * 0.45 + capacityScore * 0.45 + consistency * 0.10);
  const rag = ragBucket(blended);
  const result = {
    applicant,
    signals: { whatsapp, video, voice, cibil, aa },
    scores: { intentScore, capacityScore, consistency, blended, rag },
    timestamp: new Date().toISOString(),
  };
  onStep("scoring", "done", result);

  return result;
}
