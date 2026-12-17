import { call, getConfig, readPage } from "./shared.js";

const $ = (s) => document.querySelector(s);
const status = (msg, cls = "", link) => {
  const el = $("#status");
  el.className = `status ${cls}`;
  el.textContent = msg;
  if (link) {
    const a = document.createElement("a");
    a.href = link;
    a.target = "_blank";
    a.textContent = " Open in HireReach →";
    el.appendChild(a);
  }
};
let page = { url: "", title: "", host: "", siteName: "", selection: "", emailInSelection: "" };

document.querySelectorAll(".tabs button").forEach((b) =>
  b.addEventListener("click", () => {
    document.querySelectorAll(".tabs button").forEach((x) => x.classList.toggle("active", x === b));
    document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("hidden", t.id !== b.dataset.tab));
    status("");
  }),
);
for (const id of ["#openOptions", "#goOptions"]) $(id).addEventListener("click", (e) => { e.preventDefault(); chrome.runtime.openOptionsPage(); });

async function init() {
  const { baseUrl, apiKey } = await getConfig();
  if (!baseUrl || !apiKey) return $("#setup").classList.remove("hidden");
  $("#main").classList.remove("hidden");
  try {
    const me = await call("/api/ext/me");
    $("#who").textContent = `${me.email} · ${me.contacts} contacts`;
  } catch (e) {
    status(e.message, "err");
  }
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id && /^https?:/.test(tab.url || "")) {
      const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: readPage });
      page = result;
    } else if (tab) {
      page = { ...page, url: tab.url || "", title: tab.title || "" };
    }
  } catch {
    /* restricted page (chrome://, web store) */
  }
  prefill();
}

function prefill() {
  const c = $("#contact");
  const sel = page.selection;
  if (sel && !page.emailInSelection && sel.split(/\s+/).length <= 5) c.fullName.value = sel;
  if (page.emailInSelection) c.email.value = page.emailInSelection;
  const company = page.siteName || "";
  c.companyName.value = company;
  if (!/linkedin\.com|google\.|github\.com|twitter\.com|x\.com/.test(page.host)) c.companyDomain.value = page.host;
  const co = $("#company");
  co.name.value = company || page.host.split(".")[0].replace(/^\w/, (x) => x.toUpperCase());
  co.domain.value = page.host;
  if (/career|jobs|join/i.test(page.url)) co.careersUrl.value = page.url;
  $("#page").title.value = page.title;
}

function bind(id, build) {
  const form = $(id);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    status("Saving…");
    try {
      const r = await call("/api/ext/save", build(new FormData(form)));
      status(r.draftId ? "Saved, and an email draft is ready for review." : "Saved to HireReach.", "ok", r.url);
      if (id === "#contact") form.reset();
    } catch (err) {
      status(err.message, "err");
    } finally {
      btn.disabled = false;
    }
  });
}

bind("#contact", (f) => ({
  type: "contact",
  fullName: f.get("fullName"),
  title: f.get("title") || undefined,
  email: f.get("email") || undefined,
  companyName: f.get("companyName") || undefined,
  companyDomain: f.get("companyDomain") || undefined,
  linkedinUrl: /linkedin\.com\/in\//.test(page.url) ? page.url : undefined,
  pageUrl: page.url,
  notes: f.get("notes") || undefined,
  generateEmail: f.get("generateEmail") === "on",
}));
bind("#company", (f) => ({
  type: "company",
  name: f.get("name"),
  domain: f.get("domain") || undefined,
  careersUrl: f.get("careersUrl") || undefined,
  pageUrl: page.url,
  notes: f.get("notes") || undefined,
  watchlist: f.get("watchlist") === "on",
}));
bind("#page", (f) => ({ type: "page", title: f.get("title") || page.title, pageUrl: page.url, notes: f.get("notes") || undefined }));

init();
