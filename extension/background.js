import { call } from "./shared.js";

// Right-click a highlighted name/email → save as recruiter (prefilled with the page URL as source).
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: "hr-save-recruiter", title: "Save “%s” to HireReach as a recruiter", contexts: ["selection"] });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== "hr-save-recruiter" || !info.selectionText) return;
  const text = info.selectionText.trim().slice(0, 200);
  const email = (text.match(/[\w.+-]+@[\w-]+\.[\w.]+/) || [""])[0];
  const fullName = email ? text.replace(email, "").trim() || email.split("@")[0] : text;
  try {
    await call("/api/ext/save", { type: "contact", fullName, email: email || undefined, pageUrl: tab?.url || "" });
    chrome.action.setBadgeText({ text: "✓", tabId: tab?.id });
  } catch {
    chrome.action.setBadgeText({ text: "!", tabId: tab?.id });
  }
  setTimeout(() => chrome.action.setBadgeText({ text: "", tabId: tab?.id }), 2500);
});
