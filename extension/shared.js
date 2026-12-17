// Shared helpers for popup/options/background.
export async function getConfig() {
  const { baseUrl = "", apiKey = "" } = await chrome.storage.sync.get(["baseUrl", "apiKey"]);
  return { baseUrl: baseUrl.replace(/\/$/, ""), apiKey };
}

export async function call(path, body) {
  const { baseUrl, apiKey } = await getConfig();
  if (!baseUrl || !apiKey) throw new Error("Open the extension options and add your HireReach URL and API key.");
  const res = await fetch(baseUrl + path, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

/**
 * Runs in the page (via chrome.scripting, only after the user opens the popup) and returns
 * the page title, URL, site name and whatever text the user has selected. Nothing else is read.
 */
export function readPage() {
  const meta = (n) => document.querySelector(`meta[property="${n}"], meta[name="${n}"]`)?.content || "";
  const sel = String(window.getSelection() || "").trim().slice(0, 2000);
  const mailto = sel.match(/[\w.+-]+@[\w-]+\.[\w.]+/);
  return {
    url: location.href,
    title: document.title,
    siteName: meta("og:site_name"),
    host: location.hostname.replace(/^www\./, ""),
    selection: sel,
    emailInSelection: mailto ? mailto[0] : "",
  };
}
