// Supabase Configuration (using split host string so URL formatters never alter it)
const SB_HOST = "ggmsdvicirbfodswzilf" + ".supabase" + ".co";
const SUPABASE_URL = "https://" + SB_HOST;
const SUPABASE_ANON_KEY = "sb_publishable_jnJt6-2gsHXdbMdQEEWL5w_00k4bsE1";

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Official UK NCSC Cyber Essentials 5 Technical Controls (10 Core Checks)
const NCSC_CONTROLS = [
  { id: "fw_1", group: "1. Boundary Firewalls", label: "Boundary firewall & router enabled on all internet gateways" },
  { id: "fw_2", group: "1. Boundary Firewalls", label: "Default router/firewall admin passwords changed & remote access restricted" },
  { id: "sc_1", group: "2. Secure Configuration", label: "Unnecessary user accounts, services, and bloatware removed" },
  { id: "sc_2", group: "2. Secure Configuration", label: "Auto-run disabled & device screen-lock enforced" },
  { id: "ac_1", group: "3. User Access Control", label: "Multi-Factor Authentication (MFA) enforced on all cloud & admin accounts" },
  { id: "ac_2", group: "3. User Access Control", label: "Separate standard vs administrator accounts (least privilege)" },
  { id: "mp_1", group: "4. Malware Protection", label: "Anti-malware active with real-time scanning & daily signature updates" },
  { id: "mp_2", group: "4. Malware Protection", label: "Application allow-listing or sandboxing enabled on workstations" },
  { id: "pm_1", group: "5. Patch Management", label: "All OS & software licensed and still receiving vendor security updates" },
  { id: "pm_2", group: "5. Patch Management", label: "Critical & high-severity security patches applied within 14 days" }
];

// Sample UK Supply Chain Assurance Register
const UK_SUPPLIERS = [
  { name: "MerseyCloud Hosting Ltd", service: "UK Sovereign Cloud Infrastructure", cert: "ISO 27001 & Cyber Essentials Plus", expiry: "2027-08-15", risk: "Low" },
  { name: "NorthWest Payroll & HR Systems", service: "Staff Payroll & NI Processing", cert: "Cyber Essentials Certified", expiry: "2027-04-30", risk: "Low" },
  { name: "Cheshire Legacy Print & Scan", service: "Managed Office Print Fleet", cert: "Self-Attested (Pending Audit)", expiry: "2027-01-20", risk: "Medium" },
  { name: "Pennine Logistics API", service: "Supply Chain Telemetry Feed", cert: "Expired — Renewal Requested", expiry: "2026-10-01", risk: "High" }
];

let recentAssessments = [];
let activeBreaches = [];
let currentAuditor = null;

function escapeHTML(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

async function getDeviceHash() {
  let seed = localStorage.getItem("ce_uk_device_seed");
  if (!seed) {
    const arr = new Uint8Array(16);
    crypto.getRandomValues(arr);
    seed = Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
    localStorage.setItem("ce_uk_device_seed", seed);
  }
  const msgUint8 = new TextEncoder().encode("ce-uk-salt-v1:" + seed);
  const hashBuffer = await crypto.subtle.digest("SHA-256", msgUint8);
  return Array.from(new Uint8Array(hashBuffer), (b) => b.toString(16).padStart(2, "0")).join("");
}

function formatCountdown(deadlineIso) {
  const ms = new Date(deadlineIso).getTime() - Date.now();
  if (ms <= 0) return "⚠️ 72h STATUTORY DEADLINE EXPIRED";
  const totalSec = Math.floor(ms / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, "0")}h ${String(mins).padStart(2, "0")}m ${String(secs).padStart(2, "0")}s remaining`;
}

document.addEventListener("DOMContentLoaded", async () => {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }
  initTabs();
  await initAuditorPortal();
  initReadinessChecklist();
  initBreachTimerForm();
  renderSuppliers();

  await Promise.all([fetchAssessments(), fetchBreaches()]);
  subscribeRealtime();

  setInterval(() => {
    renderBreachesFeed();
  }, 1000);
});

function initTabs() {
  const tabs = document.querySelectorAll(".tab");
  const panels = document.querySelectorAll(".tab-panel");

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      tabs.forEach((t) => t.classList.remove("active"));
      panels.forEach((p) => p.classList.add("hidden"));
      tab.classList.add("active");
      document.getElementById(tab.dataset.tab)?.classList.remove("hidden");
    });
  });

  document.getElementById("homeBrandBtn")?.addEventListener("click", (e) => {
    e.preventDefault();
    document.getElementById("adminPanel")?.classList.add("hidden");
    tabs.forEach((t) => t.classList.remove("active"));
    panels.forEach((p) => p.classList.add("hidden"));
    document.querySelector('[data-tab="readinessTab"]')?.classList.add("active");
    document.getElementById("readinessTab")?.classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
}
// --- TAB 1: NCSC 5-CONTROL READINESS CHECKLIST ---

function initReadinessChecklist() {
  const container = document.getElementById("controlsChecklist");
  if (!container) return;
  
// --- Remember the name of the group it just drew ---
  
  let lastGroup = "";
  container.innerHTML = NCSC_CONTROLS.map((c) => {
    const showHeader = c.group !== lastGroup;
    lastGroup = c.group;
    return `
      ${showHeader ? `<div style="margin:1.1rem 0 0.4rem;font-weight:700;font-size:0.9rem;color:#38bdf8;letter-spacing:0.02em;">${escapeHTML(c.group)}</div>` : ""}
      <div class="control-row">
        <div>
          <p style="margin:0;font-size:0.88rem;">${escapeHTML(c.label)}</p>
        </div>
        <select class="ncsc-select" data-id="${c.id}" data-label="${escapeHTML(c.label)}">
          <option value="0">❌ Not Implemented</option>
          <option value="5">🟡 Partial / In Progress</option>
          <option value="10">✅ Compliant (Verified)</option>
        </select>
      </div>
    `;
  }).join("");
 

  container.querySelectorAll(".ncsc-select").forEach((sel) => {
    sel.addEventListener("change", updateReadinessScore);
  });

  document.getElementById("submitAssessmentBtn")?.addEventListener("click", submitAssessment);
  document.getElementById("refreshAssessmentsBtn")?.addEventListener("click", fetchAssessments);

  updateReadinessScore();
}

function calculateReadiness() {
  const selects = Array.from(document.querySelectorAll(".ncsc-select"));
  let totalPoints = 0;
  const gaps = [];

  selects.forEach((sel) => {
    const val = parseInt(sel.value, 10) || 0;
    totalPoints += val;
    if (val < 10) {
      gaps.push(sel.dataset.label);
    }
  });

  const score = Math.round((totalPoints / (selects.length * 10)) * 100);
  const statusLabel =
    score >= 90 ? "🟢 Certification Ready" : score >= 60 ? "🟡 Needs Remediation" : "🔴 High Risk";

  return { score, statusLabel, gaps };
}

function updateReadinessScore() {
  const { score, statusLabel, gaps } = calculateReadiness();
  document.getElementById("readinessScoreText").textContent = `${score}% — ${statusLabel}`;
  document.getElementById("readinessSummaryMeta").textContent =
    score >= 90 ? "Meets NCSC Cyber Essentials baseline" : "Resolve gaps before IASME assessment";
  document.getElementById("gapsCountText").textContent = `${gaps.length} Action(s)`;
  document.getElementById("gapsPreviewMeta").textContent =
    gaps.length ? `Top priority: ${gaps[0]}` : "Zero open remediation gaps";
}

async function fetchAssessments() {
  const { data, error } = await sb
    .from("ce_assessments")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(40);

  if (!error && Array.isArray(data)) {
    recentAssessments = data;
    renderAssessmentsFeed();
    renderAuditorAssessments();
  }
}

async function submitAssessment() {
  const feedback = document.getElementById("assessmentFeedback");
  const orgName = document.getElementById("orgNameInput").value.trim();
  const sector = document.getElementById("sectorSelect").value;

  if (!orgName) {
    feedback.textContent = "⚠️ Please enter an Organisation / Client Name first.";
    feedback.style.color = "#f59e0b";
    return;
  }

  const { score, statusLabel, gaps } = calculateReadiness();
  feedback.textContent = `⏳ Submitting ${orgName} readiness audit (${score}%)...`;
  feedback.style.color = "#38bdf8";

  try {
    const device_hash = await getDeviceHash();
    const { error } = await sb.from("ce_assessments").insert([
      {
        org_name: orgName,
        sector,
        score,
        status_label: statusLabel,
        failing_controls: gaps.length ? gaps.slice(0, 3).join("; ") : "None",
        device_hash
      }
    ]);

    if (error) {
      feedback.textContent = `⚠️ ${error.message}`;
      feedback.style.color = "#ef4444";
      return;
    }

    feedback.textContent = `✅ Audit logged for ${orgName} (${score}%). Routed to Lead Auditor Portal.`;
    feedback.style.color = "#22c55e";
    document.getElementById("orgNameInput").value = "";
    await fetchAssessments();
  } catch {
    feedback.textContent = "⚠️ Network error while submitting audit.";
    feedback.style.color = "#ef4444";
  }
}

function renderAssessmentsFeed() {
  const feed = document.getElementById("assessmentsFeed");
  if (!feed) return;
  if (!recentAssessments.length) {
    feed.innerHTML = `<li class="muted">No readiness audits submitted yet.</li>`;
    return;
  }

  feed.innerHTML = recentAssessments
    .map((a) => {
      const badge =
        a.auditor_status === "VERIFIED"
          ? `<span class="badge-sec" style="color:#22c55e;border-color:#22c55e;">✅ Auditor Verified</span>`
          : a.auditor_status === "ACTION_REQUIRED"
          ? `<span class="badge-sec" style="color:#f59e0b;border-color:#f59e0b;">⚠️ Action Required</span>`
          : `<span class="badge-sec">⏳ Pending Review</span>`;
      return `<li>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;">
          <strong>${escapeHTML(a.org_name)} (${a.score}%)</strong>
          ${badge}
        </div>
        <small class="muted">${escapeHTML(a.sector)} • ${escapeHTML(a.status_label)}</small>
        <br /><small class="muted">Key Gaps: ${escapeHTML(a.failing_controls || "None")}</small>
      </li>`;
    })
    .join("");
}

// --- TAB 2: UK GDPR 72-HOUR ICO BREACH TIMER ---

function initBreachTimerForm() {
  document.getElementById("startBreachTimerBtn")?.addEventListener("click", submitBreachLog);
  document.getElementById("refreshBreachesBtn")?.addEventListener("click", fetchBreaches);
}

async function fetchBreaches() {
  const { data, error } = await sb
    .from("ce_breaches")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(30);

  if (!error && Array.isArray(data)) {
    activeBreaches = data;
    renderBreachesFeed();
  }
}

async function submitBreachLog() {
  const feedback = document.getElementById("breachFeedback");
  const title = document.getElementById("incidentTitleInput").value.trim();
  const dataAffected = document.getElementById("dataAffectedInput").value.trim();
  const icoReportable = document.getElementById("icoRiskSelect").value === "true";
  const notes = document.getElementById("breachNotesInput").value.trim();

  if (!title || !dataAffected) {
    feedback.textContent = "⚠️ Please enter both Incident Summary and Personal Data Affected.";
    feedback.style.color = "#f59e0b";
    return;
  }

  feedback.textContent = "⏳ Starting 72-hour UK GDPR statutory timer...";
  feedback.style.color = "#38bdf8";

  const { error } = await sb.from("ce_breaches").insert([
    {
      incident_title: title,
      data_affected: dataAffected,
      ico_reportable: icoReportable,
      notes: notes || null
    }
  ]);

  if (error) {
    feedback.textContent = `⚠️ ${error.message}`;
    feedback.style.color = "#ef4444";
    return;
  }

  feedback.textContent = icoReportable
    ? "🚨 72-Hour ICO Statutory Countdown started! Notify UK ICO before deadline."
    : "✅ Low-risk incident logged internally under UK GDPR Article 33(5).";
  feedback.style.color = "#22c55e";
  document.getElementById("incidentTitleInput").value = "";
  document.getElementById("dataAffectedInput").value = "";
  document.getElementById("breachNotesInput").value = "";
  await fetchBreaches();
}

function renderBreachesFeed() {
  const feed = document.getElementById("breachesFeed");
  if (!feed) return;
  if (!activeBreaches.length) {
    feed.innerHTML = `<li class="muted">No active breach timers logged.</li>`;
    return;
  }

  feed.innerHTML = activeBreaches
    .map((b) => {
      const timerTxt =
        b.status === "CONTAINED"
          ? "🟢 Incident Contained & Closed"
          : b.status === "REPORTED_TO_ICO"
          ? "✅ Reported to UK ICO On Time"
          : b.ico_reportable
          ? `⏱️ ${formatCountdown(b.deadline_at)}`
          : "📋 Internal Record Only (Non-Reportable)";
      const auditorBtns = currentAuditor
        ? `<div style="margin-top:0.35rem;display:flex;gap:0.4rem;flex-wrap:wrap;">
            <button type="button" class="btn-outline btn-sm" onclick="updateBreachStatus('${b.id}', 'REPORTED_TO_ICO')">✅ Mark ICO Reported</button>
            <button type="button" class="btn-outline btn-sm" onclick="updateBreachStatus('${b.id}', 'CONTAINED')">🔒 Close</button>
          </div>`
        : "";
      return `<li>
        <strong>🚨 ${escapeHTML(b.incident_title)}</strong>
        <br /><small class="muted">Affected Data: ${escapeHTML(b.data_affected)}${b.notes ? " • Containment: " + escapeHTML(b.notes) : ""}</small>
        <br /><strong style="color:#f59e0b;font-size:0.84rem;">${timerTxt}</strong>
        ${auditorBtns}
      </li>`;
    })
    .join("");
}

window.updateBreachStatus = async function (id, newStatus) {
  await sb.from("ce_breaches").update({ status: newStatus }).eq("id", id);
  await fetchBreaches();
};

// --- TAB 3: SUPPLIER ASSURANCE REGISTER ---

function renderSuppliers() {
  const list = document.getElementById("suppliersList");
  if (!list) return;
  list.innerHTML = UK_SUPPLIERS.map((s) => {
    const color = s.risk === "Low" ? "#22c55e" : s.risk === "Medium" ? "#f59e0b" : "#ef4444";
    return `<div class="status-box" style="border-left:4px solid ${color};">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;">
        <strong>🏢 ${escapeHTML(s.name)}</strong>
        <span class="badge-sec" style="color:${color};border-color:${color};">Risk: ${escapeHTML(s.risk)}</span>
      </div>
      <small class="muted">${escapeHTML(s.service)}</small>
      <p style="font-size:0.84rem;margin-top:0.2rem;">Assurance: <strong>${escapeHTML(s.cert)}</strong> • Review Due: ${escapeHTML(s.expiry)}</p>
    </div>`;
  }).join("");
}

// --- TWO-TIER LEAD AUDITOR PORTAL ---
async function initAuditorPortal() {
  const adminPanel = document.getElementById("adminPanel");
  const toggleBtn = document.getElementById("toggleAdminBtn");

  toggleBtn?.addEventListener("click", () => {
    adminPanel.classList.toggle("hidden");
  });
  
    document.getElementById("fillDemoAuditorBtn")?.addEventListener("click", () => {
    document.getElementById("adminEmail").value = "auditor.demo@cyberessentials.uk";
    document.getElementById("adminPassword").value = "DemoAudit2026!";
  });

  document.getElementById("adminLoginForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("adminEmail").value.trim();
    const password = document.getElementById("adminPassword").value;
    const msg = document.getElementById("adminLoginMsg");
    msg.textContent = "Authenticating...";
    msg.style.color = "#38bdf8";

    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error || !data.user) {
      msg.textContent = `⚠️ ${error ? error.message : "Login failed."}`;
      msg.style.color = "#ef4444";
      return;
    }

    const ok = await loadAuditorProfile(data.user.email);
    if (!ok) {
      await sb.auth.signOut();
      msg.textContent = "⛔ Access denied: Not an active CyberEssentials UK auditor.";
      msg.style.color = "#ef4444";
      return;
    }

    msg.textContent = "";
    document.getElementById("adminLoginForm").reset();
  });

  document.getElementById("adminLogoutBtn")?.addEventListener("click", async () => {
    await sb.auth.signOut();
    currentAuditor = null;
    document.getElementById("adminControls").classList.add("hidden");
    document.getElementById("adminLoginForm").classList.remove("hidden");
    document.getElementById("mainAdminUserSection").classList.add("hidden");
    renderBreachesFeed();
  });

  document.getElementById("addAdminForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const addMsg = document.getElementById("addAdminMsg");
    const newEmail = document.getElementById("newAdminEmail").value.trim();
    const newName = document.getElementById("newAdminName").value.trim();

    addMsg.textContent = "Adding auditor...";
    addMsg.style.color = "#38bdf8";

    const { error } = await sb.rpc("add_ce_auditor", {
      target_email: newEmail,
      target_name: newName
    });

    if (error) {
      addMsg.textContent = `⚠️ ${error.message}`;
      addMsg.style.color = "#ef4444";
      return;
    }

    addMsg.textContent = `✅ Added ${newEmail} as Standard Auditor.`;
    addMsg.style.color = "#22c55e";
    document.getElementById("addAdminForm").reset();
    await loadAuditorsList();
  });

  const { data: sessionData } = await sb.auth.getSession();
  if (sessionData?.session?.user?.email) {
    await loadAuditorProfile(sessionData.session.user.email);
  }
}

async function loadAuditorProfile(email) {
  const { data, error } = await sb
    .from("ce_auditors")
    .select("*")
    .ilike("email", email)
    .eq("is_blocked", false)
    .maybeSingle();

  if (error || !data) return false;

  currentAuditor = data;
  document.getElementById("adminLoginForm").classList.add("hidden");
  document.getElementById("adminControls").classList.remove("hidden");
  document.getElementById("adminUserLabel").textContent = `${data.email} (${data.role})`;
  document.getElementById("adminRoleBadge").textContent =
    data.role === "main_auditor" ? "Lead Auditor" : "Standard Auditor";

  if (data.role === "main_auditor") {
    document.getElementById("mainAdminUserSection").classList.remove("hidden");
    await loadAuditorsList();
  } else {
    document.getElementById("mainAdminUserSection").classList.add("hidden");
  }

  renderAuditorAssessments();
  renderBreachesFeed();
  return true;
}

function renderAuditorAssessments() {
  const list = document.getElementById("adminAssessmentsList");
  if (!list) return;
  if (!recentAssessments.length) {
    list.innerHTML = `<li class="muted">No assessments submitted yet.</li>`;
    return;
  }

  list.innerHTML = recentAssessments
    .map(
      (a) => `<li>
        <strong>${escapeHTML(a.org_name)} (${a.score}%)</strong> — ${escapeHTML(a.sector)}
        <br /><small class="muted">Status: ${escapeHTML(a.auditor_status)} • Gaps: ${escapeHTML(a.failing_controls || "None")}</small>
        <div style="margin-top:0.35rem;display:flex;gap:0.4rem;flex-wrap:wrap;">
          <button type="button" class="btn-outline btn-sm" onclick="verifyAssessment('${a.id}', 'VERIFIED')">✅ Verify</button>
          <button type="button" class="btn-outline btn-sm" onclick="verifyAssessment('${a.id}', 'ACTION_REQUIRED')">⚠️ Flag Gaps</button>
          <button type="button" class="btn-outline btn-sm" onclick="deleteAssessment('${a.id}')">🗑️ Delete</button>
        </div>
      </li>`
    )
    .join("");
}

window.verifyAssessment = async function (id, status) {
  await sb
    .from("ce_assessments")
    .update({ auditor_status: status, verified_by: currentAuditor?.email || "auditor" })
    .eq("id", id);
  await fetchAssessments();
};

window.deleteAssessment = async function (id) {
  await sb.from("ce_assessments").delete().eq("id", id);
  await fetchAssessments();
};

async function loadAuditorsList() {
  const list = document.getElementById("adminUsersList");
  if (!list) return;
  const { data, error } = await sb.from("ce_auditors").select("*").order("created_at", { ascending: true });
  if (error || !Array.isArray(data)) return;

  list.innerHTML = data
    .map((u) => {
      const isMain = u.role === "main_auditor";
      const btn = isMain
        ? `<span class="badge-sec">Lead Auditor</span>`
        : `<button type="button" class="btn-outline btn-sm" onclick="toggleBlockAuditor('${escapeHTML(u.email)}', ${!u.is_blocked})">
            ${u.is_blocked ? "Unblock" : "Block"}
          </button>`;
      return `<li style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">
        <div>
          <strong>${escapeHTML(u.full_name)}</strong>
          <br /><small class="muted">${escapeHTML(u.email)} • ${u.is_blocked ? "🔴 Blocked" : "🟢 Active"}</small>
        </div>
        ${btn}
      </li>`;
    })
    .join("");
}

window.toggleBlockAuditor = async function (email, blocked) {
  await sb.rpc("set_ce_auditor_blocked", { target_email: email, blocked });
  await loadAuditorsList();
};

function subscribeRealtime() {
  sb.channel("ce-uk-live")
    .on("postgres_changes", { event: "*", schema: "public", table: "ce_assessments" }, () => {
      fetchAssessments();
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "ce_breaches" }, () => {
      fetchBreaches();
    })
    .subscribe();
}
