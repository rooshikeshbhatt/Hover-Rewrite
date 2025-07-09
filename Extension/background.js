// background.js
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action !== "rewrite") return;
  fetch("http://localhost:8000/rewrite/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: msg.text })
  })
  .then(res => res.json())
  .then(data => sendResponse({ rewrite: data.rewrite }))
  .catch(err => sendResponse({ error: err.message }));
  // indicate we’ll respond asynchronously
  return true;
});
