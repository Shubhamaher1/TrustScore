/* =========================================================================
   TrustScore — App logic (vanilla JS, no build step, no external deps)
   ========================================================================= */

// ---------- Tab routing ----------
const tabs = document.querySelectorAll(".tab");
const views = document.querySelectorAll(".view");
tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    tabs.forEach((t) => t.classList.remove("active"));
    views.forEach((v) => v.classList.remove("active"));
    tab.classList.add("active");
    document.getElementById(`view-${tab.dataset.tab}`).classList.add("active");
    if (tab.dataset.tab === "console") renderQueue();
    if (tab.dataset.tab === "impact") renderImpact();
  });
});

// ---------- Persisted lead queue ----------
const STORAGE_KEY = "trustscore_demo_leads_v1";

function loadLeads() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) { /* ignore */ }
  return seedLeads();
}

function saveLeads(leads) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(leads)); } catch (e) { /* ignore */ }
}

function seedLeads() {
  // Five pre-scored demo leads so the RM Console isn't empty on first load
  const demo = [
    { name: "Rohit Sharma", loanAmount: 450000, purpose: "Home renovation" },
    { name: "Anita Kulkarni", loanAmount: 250000, purpose: "Wedding expenses" },
    { name: "Deepak Verma", loanAmount: 600000, purpose: "Business working capital" },
    { name: "Priya Menon", loanAmount: 180000, purpose: "Medical emergency" },
    { name: "Sameer Talwar", loanAmount: 320000, purpose: "Debt consolidation" },
  ];
  // Synchronous mock run for seeding (no animation needed)
  return demo.map((d) => seedScoreSync(d));
}

// A synchronous version of the scoring math purely for instant seed data
function seedScoreSync(applicant) {
  const seedKey = `${applicant.name}|${applicant.loanAmount}|${applicant.purpose}`;
  const rndWA = seededRandom(seedKey + ":wa")();
  const rndVideo = seededRandom(seedKey + ":video")();
  const rndVoice = seededRandom(seedKey + ":voice")();
  const rndCibil = seededRandom(seedKey + ":cibil")();
  const rndAA = seededRandom(seedKey + ":aa")();

  const whatsapp = { completed: rndWA > 0.12, responseTimeSec: Math.round(15 + rndWA * 240), source: "WhatsApp Business API (MOCK)" };
  const video = { verbalConsistency: rndVideo > 0.18, hesitationScore: +(rndVideo * 0.4).toFixed(2), source: "Video KYC Vendor API (MOCK)", formPurpose: applicant.purpose };
  const voice = { purposeConfirmed: rndVoice > 0.15, exploringOtherLenders: rndVoice > 0.6, source: "Voice/IVR Callback Platform (MOCK)" };
  const cibil = { cibilScore: Math.round(650 + rndCibil * 230), delinquencies24m: rndCibil > 0.85 ? 1 : 0, source: "TransUnion CIBIL API Marketplace (MOCK)" };
  const aa = {
    salaryCreditRegularity: +(0.55 + rndAA * 0.44).toFixed(2),
    discretionarySpendRatio: +(0.15 + rndAA * 0.5).toFixed(2),
    overdraftEvents6m: Math.round(rndAA * 4),
    existingEMIObligations: Math.round(rndAA * 3),
    surplusParkedInSavings: rndAA > 0.4,
    source: "Account Aggregator / Sahamati Framework (MOCK)",
  };

  const intentScore = computeIntentScore({ whatsapp, video, voice });
  const capacityScore = computeCapacityScore({ cibil, aa });
  const consistency = computeCrossChannelConsistency({ video, voice, whatsapp });
  const blended = Math.round(intentScore * 0.45 + capacityScore * 0.45 + consistency * 0.10);
  const rag = ragBucket(blended);

  return {
    applicant,
    signals: { whatsapp, video, voice, cibil, aa },
    scores: { intentScore, capacityScore, consistency, blended, rag },
    timestamp: new Date().toISOString(),
  };
}

let leads = loadLeads();
let selectedLeadIndex = null;

// ---------- Seed / quick-demo buttons ----------
const seedButtonsEl = document.getElementById("seed-buttons");
const quickDemoApplicants = [
  { name: "Kavya Reddy", loanAmount: 350000, purpose: "Home renovation" },
  { name: "Arjun Nair", loanAmount: 500000, purpose: "Business working capital" },
  { name: "Fatima Sheikh", loanAmount: 150000, purpose: "Medical emergency" },
];
quickDemoApplicants.forEach((a) => {
  const btn = document.createElement("button");
  btn.className = "seed-btn";
  btn.textContent = `${a.name} · ₹${a.loanAmount.toLocaleString("en-IN")}`;
  btn.addEventListener("click", () => {
    document.getElementById("name").value = a.name;
    document.getElementById("amount").value = a.loanAmount;
    document.getElementById("tenure").value = 36;
    document.getElementById("purpose").value = a.purpose;
    document.querySelector('.tab[data-tab="apply"]').click();
  });
  seedButtonsEl.appendChild(btn);
});

// ---------- Apply form submit -> run pipeline ----------
const form = document.getElementById("apply-form");
const pipelineTrack = document.getElementById("pipeline-track");
const signalLog = document.getElementById("signal-log");
const scoreBreakdown = document.getElementById("score-breakdown");

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const applicant = {
    name: document.getElementById("name").value.trim(),
    loanAmount: Number(document.getElementById("amount").value),
    tenure: Number(document.getElementById("tenure").value),
    purpose: document.getElementById("purpose").value,
  };

  document.querySelector('.tab[data-tab="pipeline"]').click();
  resetPipelineUI();
  signalLog.textContent = "";
  scoreBreakdown.innerHTML = '<div class="empty-state">Running pipeline…</div>';

  const submitBtn = form.querySelector(".btn-primary");
  submitBtn.disabled = true;
  submitBtn.textContent = "Running TrustScore pipeline…";

  const result = await runTrustScorePipeline(applicant, (step, status, payload) => {
    const el = pipelineTrack.querySelector(`.p-step[data-step="${step}"]`);
    el.classList.remove("running", "done");
    el.classList.add(status);
    el.querySelector(".p-status").textContent = status;
    if (status === "done" && payload && step !== "scoring") {
      logSignal(step, payload);
    }
  });

  renderScoreBreakdown(result);
  leads.unshift(result);
  saveLeads(leads);
  renderImpact();

  submitBtn.disabled = false;
  submitBtn.textContent = "Submit application & run TrustScore";
  form.reset();
});

function resetPipelineUI() {
  pipelineTrack.querySelectorAll(".p-step").forEach((el) => {
    el.classList.remove("running", "done");
    el.querySelector(".p-status").textContent = "idle";
  });
}

function logSignal(step, payload) {
  const line = `[${step.toUpperCase()}] ${JSON.stringify(payload, null, 2)}\n\n`;
  signalLog.textContent += line;
  signalLog.scrollTop = signalLog.scrollHeight;
}

function renderScoreBreakdown(result) {
  const { intentScore, capacityScore, consistency, blended, rag } = result.scores;
  const barColor = (v) => (v >= 70 ? "var(--green)" : v >= 45 ? "var(--amber)" : "var(--red)");
  scoreBreakdown.innerHTML = `
    ${scoreBar("Intent Score", intentScore)}
    ${scoreBar("Capacity Score", capacityScore)}
    ${scoreBar("Cross-Channel Consistency", consistency)}
    <div class="bar-row">
      <div class="bar-label"><span>Blended TrustScore</span><span>${blended}</span></div>
      <div class="bar-track"><div class="bar-fill" style="width:${blended}%;background:${barColor(blended)}"></div></div>
      <span class="rag-pill rag-${rag.label}">${rag.label} — ${rag.detail}</span>
    </div>
  `;
}

function scoreBar(label, value) {
  const color = value >= 70 ? "var(--green)" : value >= 45 ? "var(--amber)" : "var(--red)";
  return `
    <div class="bar-row">
      <div class="bar-label"><span>${label}</span><span>${value}</span></div>
      <div class="bar-track"><div class="bar-fill" style="width:${value}%;background:${color}"></div></div>
    </div>
  `;
}

// ---------- RM Console ----------
const queueListEl = document.getElementById("queue-list");
const leadDetailEl = document.getElementById("lead-detail");

function renderQueue() {
  const sorted = [...leads].sort((a, b) => b.scores.blended - a.scores.blended);
  queueListEl.innerHTML = "";
  sorted.forEach((lead) => {
    const idx = leads.indexOf(lead);
    const card = document.createElement("div");
    card.className = "lead-card" + (idx === selectedLeadIndex ? " selected" : "");
    const ragColor = lead.scores.rag.label === "GREEN" ? "var(--green)" : lead.scores.rag.label === "AMBER" ? "var(--amber)" : "var(--red)";
    card.innerHTML = `
      <div>
        <div class="lead-name">${lead.applicant.name}</div>
        <div class="lead-sub">₹${lead.applicant.loanAmount.toLocaleString("en-IN")} · ${lead.applicant.purpose}</div>
      </div>
      <div class="score-chip" style="background:${ragColor}">${lead.scores.blended}</div>
    `;
    card.addEventListener("click", () => {
      selectedLeadIndex = idx;
      renderQueue();
      renderLeadDetail(lead);
    });
    queueListEl.appendChild(card);
  });
}

function renderLeadDetail(lead) {
  const { intentScore, capacityScore, consistency, blended, rag } = lead.scores;
  const { whatsapp, video, voice, cibil, aa } = lead.signals;
  const ragColor = rag.label === "GREEN" ? "var(--green)" : rag.label === "AMBER" ? "var(--amber)" : "var(--red)";

  const notes = generateRMNotes(lead);

  leadDetailEl.innerHTML = `
    <div class="lead-detail-header">
      <div>
        <h3>${lead.applicant.name}</h3>
        <div class="muted">₹${lead.applicant.loanAmount.toLocaleString("en-IN")} · ${lead.applicant.tenure ? lead.applicant.tenure + " months · " : ""}${lead.applicant.purpose}</div>
      </div>
      <span class="rag-pill rag-${rag.label}" style="background:${ragColor}">${rag.label}</span>
    </div>
    ${scoreBar("Intent Score", intentScore)}
    ${scoreBar("Capacity Score", capacityScore)}
    ${scoreBar("Cross-Channel Consistency", consistency)}
    <div class="bar-row">
      <div class="bar-label"><span>Blended TrustScore</span><span>${blended}</span></div>
      <div class="bar-track"><div class="bar-fill" style="width:${blended}%;background:${ragColor}"></div></div>
    </div>
    <div class="notes-box">
      <strong>RM notes (AI-generated, editable)</strong>
      ${notes}
    </div>
    <div class="notes-box">
      <strong>CIBIL &amp; bureau snapshot (mock)</strong>
      CIBIL score ${cibil.cibilScore} · ${cibil.delinquencies24m || 0} delinquency flag(s) in last 24 months.
    </div>
    <div class="notes-box">
      <strong>Behavioral snapshot (mock Account Aggregator data)</strong>
      Salary credit regularity ${(aa.salaryCreditRegularity * 100).toFixed(0)}% · Discretionary spend ratio
      ${(aa.discretionarySpendRatio * 100).toFixed(0)}% · ${aa.overdraftEvents6m} overdraft event(s) in 6 months.
    </div>
  `;
}

function generateRMNotes(lead) {
  const { video, voice, whatsapp } = lead.signals;
  const bits = [];
  bits.push(video.verbalConsistency
    ? `Stated purpose on video KYC matches the application form ("${video.formPurpose}").`
    : `Stated purpose on video KYC did not clearly match the form — flagged for review, not rejection.`);
  bits.push(voice.purposeConfirmed
    ? "Voice callback confirmed the same purpose within the RBI calling window."
    : "Voice callback could not confirm purpose — recommend a manual follow-up call.");
  if (voice.exploringOtherLenders) bits.push("Applicant indicated they are exploring other lenders — respond quickly.");
  bits.push(whatsapp.completed
    ? "Completed the WhatsApp pre-check quickly, a positive intent signal."
    : "Did not complete the WhatsApp pre-check — lower early intent signal.");
  return bits.join(" ");
}

// ---------- Impact dashboard ----------
function renderImpact() {
  const statsEl = document.getElementById("impact-stats");
  const ragEl = document.getElementById("rag-distribution");
  const funnelEl = document.getElementById("funnel-chart");

  const total = leads.length;
  const green = leads.filter((l) => l.scores.rag.label === "GREEN").length;
  const amber = leads.filter((l) => l.scores.rag.label === "AMBER").length;
  const red = leads.filter((l) => l.scores.rag.label === "RED").length;
  const avgIntent = Math.round(leads.reduce((s, l) => s + l.scores.intentScore, 0) / total);
  const avgCapacity = Math.round(leads.reduce((s, l) => s + l.scores.capacityScore, 0) / total);

  statsEl.innerHTML = `
    <div class="stat-tile"><div class="stat-value">${total}</div><div class="stat-label">Leads scored this session</div></div>
    <div class="stat-tile"><div class="stat-value">${green}</div><div class="stat-label">Green — priority RM callback</div></div>
    <div class="stat-tile"><div class="stat-value">${avgIntent}</div><div class="stat-label">Average Intent Score</div></div>
    <div class="stat-tile"><div class="stat-value">${avgCapacity}</div><div class="stat-label">Average Capacity Score</div></div>
  `;

  const ragRow = (label, count, color) => `
    <div class="rag-row">
      <div class="rag-dot" style="background:${color}"></div>
      <div style="width:70px;font-size:0.85rem;font-weight:600;">${label}</div>
      <div class="rag-track"><div class="rag-fill" style="width:${total ? (count / total) * 100 : 0}%;background:${color}"></div></div>
      <div class="rag-count">${count}</div>
    </div>
  `;
  ragEl.innerHTML =
    ragRow("Green", green, "var(--green)") +
    ragRow("Amber", amber, "var(--amber)") +
    ragRow("Red", red, "var(--red)");

  const funnelBar = (label, pct, color) => `
    <div class="funnel-bar">
      <div class="funnel-label"><span>${label}</span><span>${pct}%</span></div>
      <div class="funnel-track"><div class="funnel-fill" style="width:${Math.max(pct, 4)}%;background:${color}">${pct >= 8 ? pct + "%" : ""}</div></div>
    </div>
  `;
  funnelEl.innerHTML =
    funnelBar("Today's baseline lead conversion", 1, "var(--red)") +
    funnelBar("TrustScore pilot target (3x)", 3, "var(--amber)") +
    funnelBar("TrustScore pilot target (5x)", 5, "var(--green)");
}

// initial render
renderQueue();
