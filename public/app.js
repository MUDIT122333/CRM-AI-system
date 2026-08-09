/* ------------------------------------------------------------------
 * app.js — frontend logic for the Dispatch demo.
 * Talks to the Express API (server.js) and drives three tabs:
 *   1. Intake  — message -> extraction -> slot pick -> booking
 *   2. CRM Dashboard — read-only tables of saved records
 *   3. Voice Demo — Web Speech API mic input feeding the same flow
 * ------------------------------------------------------------------ */

const API = ""; // same-origin

/* ---------------- Tabs ---------------- */
const tabs = document.querySelectorAll(".tab");
const panels = {
  intake: document.getElementById("panel-intake"),
  dashboard: document.getElementById("panel-dashboard"),
  voice: document.getElementById("panel-voice"),
};
tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    tabs.forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    Object.values(panels).forEach((p) => p.classList.add("hidden"));
    panels[tab.dataset.tab].classList.remove("hidden");
    if (tab.dataset.tab === "dashboard") loadDashboard();
  });
});

/* ---------------- Pipeline indicator ---------------- */
function setPipeline(step) {
  for (let i = 1; i <= 4; i++) {
    const el = document.getElementById(`pipe-${i}`);
    el.classList.remove("active", "done");
    if (i < step) el.classList.add("done");
    if (i === step) el.classList.add("active");
  }
}

/* ---------------- Intake flow ---------------- */
let currentExtraction = null;
let currentMessage = "";
let selectedSlot = null;

const messageInput = document.getElementById("messageInput");
const parseBtn = document.getElementById("parseBtn");
const clearBtn = document.getElementById("clearBtn");
const slotsCard = document.getElementById("slotsCard");
const slotsList = document.getElementById("slotsList");
const confirmCard = document.getElementById("confirmCard");
const confirmDetails = document.getElementById("confirmDetails");

async function analyzeMessage(message) {
  const res = await fetch(`${API}/api/parse`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message }),
  });
  if (!res.ok) throw new Error("Failed to analyze message");
  return res.json();
}

async function runIntake(message) {
  currentMessage = message;
  confirmCard.style.display = "none";
  slotsCard.style.display = "none";
  selectedSlot = null;

  const { extracted, slots } = await analyzeMessage(message);
  currentExtraction = extracted;

  document.getElementById("outName").textContent = extracted.name;
  document.getElementById("outRequirement").textContent = extracted.requirement;
  document.getElementById("outStatus").textContent = extracted.leadStatus;
  setPipeline(2);

  renderSlots(slots);
  slotsCard.style.display = "block";
  setPipeline(3);

  return extracted;
}

function renderSlots(slots) {
  slotsList.innerHTML = "";
  slots.forEach((slot) => {
    const btn = document.createElement("button");
    btn.className = "slot-btn";
    btn.innerHTML = `<span class="slot-date">${slot.dateLabel}</span><span class="slot-time">${slot.timeLabel}</span>`;
    btn.addEventListener("click", () => selectSlot(slot, btn));
    slotsList.appendChild(btn);
  });
}

async function selectSlot(slot, btnEl) {
  document.querySelectorAll(".slot-btn").forEach((b) => b.classList.remove("selected"));
  btnEl.classList.add("selected");
  selectedSlot = slot;
  await bookSlot();
}

async function bookSlot() {
  if (!currentExtraction || !selectedSlot) return;
  const payload = {
    name: currentExtraction.name,
    requirement: currentExtraction.requirement,
    leadStatus: currentExtraction.leadStatus,
    message: currentMessage,
    slot: selectedSlot,
  };
  const res = await fetch(`${API}/api/book`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  confirmDetails.innerHTML = `
    <div><b>Contact:</b> ${data.contact.name}</div>
    <div><b>Requirement:</b> ${data.lead.requirement}</div>
    <div><b>Lead status:</b> ${data.lead.status}</div>
    <div><b>Appointment:</b> ${data.appointment.dateLabel} at ${data.appointment.timeLabel}</div>
  `;
  confirmCard.style.display = "block";
  setPipeline(4);
  return data;
}

parseBtn.addEventListener("click", () => {
  const msg = messageInput.value.trim();
  if (!msg) return;
  setPipeline(1);
  runIntake(msg).catch((err) => alert(err.message));
});

clearBtn.addEventListener("click", () => {
  messageInput.value = "";
  document.getElementById("outName").textContent = "—";
  document.getElementById("outRequirement").textContent = "—";
  document.getElementById("outStatus").textContent = "—";
  slotsCard.style.display = "none";
  confirmCard.style.display = "none";
  setPipeline(1);
});

/* ---------------- Dashboard ---------------- */
const statStrip = document.getElementById("statStrip");

function renderTable(tableId, rows, columns) {
  const table = document.getElementById(tableId);
  const thead = table.querySelector("thead");
  const tbody = table.querySelector("tbody");
  thead.innerHTML = `<tr>${columns.map((c) => `<th>${c.label}</th>`).join("")}</tr>`;

  if (!rows.length) {
    tbody.innerHTML = `<tr class="empty-row"><td colspan="${columns.length}">No records yet</td></tr>`;
    return;
  }
  tbody.innerHTML = rows
    .map(
      (row) =>
        `<tr>${columns.map((c) => `<td>${formatCell(row[c.key])}</td>`).join("")}</tr>`
    )
    .join("");
}

function formatCell(val) {
  if (val === null || val === undefined || val === "") return "—";
  if (typeof val === "string" && val.length > 40) return val.slice(0, 40) + "…";
  if (typeof val === "string" && /^\d{4}-\d{2}-\d{2}T/.test(val)) {
    return new Date(val).toLocaleString();
  }
  return val;
}

async function loadDashboard() {
  const res = await fetch(`${API}/api/dashboard`);
  const data = await res.json();

  statStrip.innerHTML = `
    <div class="stat-box"><div class="num">${data.counts.contacts}</div><div class="lbl">Contacts</div></div>
    <div class="stat-box"><div class="num">${data.counts.leads}</div><div class="lbl">Leads</div></div>
    <div class="stat-box"><div class="num">${data.counts.conversations}</div><div class="lbl">Conversations</div></div>
    <div class="stat-box"><div class="num">${data.counts.appointments}</div><div class="lbl">Appointments</div></div>
  `;

  renderTable("tblContacts", data.contacts, [
    { key: "name", label: "Name" },
    { key: "phone", label: "Phone" },
    { key: "email", label: "Email" },
    { key: "source", label: "Source" },
  ]);
  renderTable("tblLeads", data.leads, [
    { key: "requirement", label: "Requirement" },
    { key: "status", label: "Status" },
    { key: "createdAt", label: "Created" },
  ]);
  renderTable("tblConversations", data.conversations, [
    { key: "message", label: "Message" },
    { key: "channel", label: "Channel" },
    { key: "createdAt", label: "Created" },
  ]);
  renderTable("tblAppointments", data.appointments, [
    { key: "dateLabel", label: "Date" },
    { key: "timeLabel", label: "Time" },
    { key: "status", label: "Status" },
  ]);
}

document.getElementById("refreshBtn").addEventListener("click", loadDashboard);
document.getElementById("resetBtn").addEventListener("click", async () => {
  if (!confirm("Clear all demo CRM data?")) return;
  await fetch(`${API}/api/reset`, { method: "POST" });
  loadDashboard();
});

/* ---------------- Voice Demo ---------------- */
const micBtn = document.getElementById("micBtn");
const voiceStatus = document.getElementById("voiceStatus");
const voiceTranscriptCard = document.getElementById("voiceTranscriptCard");
const voiceTranscript = document.getElementById("voiceTranscript");
const voiceReplyCard = document.getElementById("voiceReplyCard");
const voiceReply = document.getElementById("voiceReply");
const voiceUnsupported = document.getElementById("voiceUnsupported");
const voiceFallbackRow = document.getElementById("voiceFallbackRow");
const voiceFallbackInput = document.getElementById("voiceFallbackInput");
const voiceFallbackBtn = document.getElementById("voiceFallbackBtn");

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;
let listening = false;

if (SpeechRecognition) {
  recognition = new SpeechRecognition();
  recognition.lang = "en-IN";
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onstart = () => {
    listening = true;
    micBtn.classList.add("listening");
    voiceStatus.textContent = "Listening…";
  };
  recognition.onerror = (e) => {
    voiceStatus.textContent = `Mic error: ${e.error}. Try the text fallback below.`;
    stopListeningUI();
    voiceFallbackRow.style.display = "flex";
  };
  recognition.onend = () => stopListeningUI();
  recognition.onresult = (event) => {
    const transcript = event.results[0][0].transcript;
    handleVoiceTurn(transcript);
  };
} else {
  voiceUnsupported.style.display = "block";
  voiceFallbackRow.style.display = "flex";
  micBtn.disabled = true;
  voiceStatus.textContent = "Microphone recognition not supported in this browser.";
}

function stopListeningUI() {
  listening = false;
  micBtn.classList.remove("listening");
  voiceStatus.textContent = "Tap to start speaking";
}

micBtn.addEventListener("click", () => {
  if (!recognition) return;
  if (listening) {
    recognition.stop();
    return;
  }
  try {
    recognition.start();
  } catch (e) {
    // ignore double-start errors
  }
});

voiceFallbackBtn.addEventListener("click", () => {
  const text = voiceFallbackInput.value.trim();
  if (!text) return;
  handleVoiceTurn(text);
  voiceFallbackInput.value = "";
});

async function handleVoiceTurn(transcript) {
  voiceTranscript.textContent = transcript;
  voiceTranscriptCard.style.display = "block";
  voiceStatus.textContent = "Thinking…";

  try {
    const { extracted, slots } = await analyzeMessage(transcript);
    const slotLines = slots
      .map((s, i) => `Option ${i + 1}: ${s.timeLabel} on ${s.dateLabel}.`)
      .join(" ");
    const reply =
      `Thanks ${extracted.name}. I understood you're interested in ${extracted.requirement}. ` +
      `I've marked you as a ${extracted.leadStatus}. Here are three available slots tomorrow: ${slotLines} ` +
      `Say "book option one", "two", or "three" to confirm, or use the Intake tab to pick a slot and save the record.`;

    voiceReply.textContent = reply;
    voiceReplyCard.style.display = "block";
    speak(reply);

    // Also push this through the same intake pipeline so it's ready to book from the Intake tab
    messageInput.value = transcript;
    currentMessage = transcript;
    currentExtraction = extracted;
    document.getElementById("outName").textContent = extracted.name;
    document.getElementById("outRequirement").textContent = extracted.requirement;
    document.getElementById("outStatus").textContent = extracted.leadStatus;
    renderSlots(slots);
    slotsCard.style.display = "block";
    setPipeline(3);

    voiceStatus.textContent = "Tap to start speaking";
  } catch (err) {
    voiceStatus.textContent = "Something went wrong — try again.";
  }
}

function speak(text) {
  if (!("speechSynthesis" in window)) return;
  const utter = new SpeechSynthesisUtterance(text);
  utter.rate = 1.0;
  utter.pitch = 1.0;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utter);
}

/* ---------------- Init ---------------- */
setPipeline(1);
