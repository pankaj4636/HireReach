import { call, getConfig } from "./shared.js";

const f = document.getElementById("f");
const s = document.getElementById("status");
getConfig().then(({ baseUrl, apiKey }) => {
  f.baseUrl.value = baseUrl;
  f.apiKey.value = apiKey;
});
f.addEventListener("submit", async (e) => {
  e.preventDefault();
  const baseUrl = f.baseUrl.value.trim().replace(/\/$/, "");
  const apiKey = f.apiKey.value.trim();
  try {
    // ask for host access to the user's own HireReach server only
    const origin = new URL(baseUrl).origin + "/*";
    const granted = await chrome.permissions.request({ origins: [origin] });
    if (!granted) throw new Error("Permission to reach your HireReach server was not granted.");
    await chrome.storage.sync.set({ baseUrl, apiKey });
    const me = await call("/api/ext/me");
    s.className = "status ok";
    s.textContent = `Connected as ${me.email}.`;
  } catch (err) {
    s.className = "status err";
    s.textContent = err.message;
  }
});
