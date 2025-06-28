let hrNextId = 0;
let lastTargetId = null;

// inject a “Rewrite” button next to each textarea / contenteditable
function injectRewriteBtn(el) {
  if (el.dataset.hrInjected) return;
  el.dataset.hrInjected = "true";

  const id = `hr-tgt-${hrNextId++}`;
  el.dataset.hrTargetId = id;

  const btn = document.createElement("button");
  btn.innerText = "🖊 Rewrite";
  btn.className = "hr-btn";
  btn.onclick = () => {
    lastTargetId = id;
    const text = el.value ?? el.innerText;
    chrome.storage.local.set({ hrText: text, hrTargetId: id });
    chrome.action.openPopup();
  };

  el.insertAdjacentElement("afterend", btn);
}

function scanAndInject() {
  document.querySelectorAll("textarea, [contenteditable='true']").forEach(injectRewriteBtn);
}

// handle applying the rewrite back into the page
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "apply_rewrite" && msg.rewrite && lastTargetId) {
    const tgt = document.querySelector(`[data-hr-target-id="${lastTargetId}"]`);
    if (!tgt) return;
    if (tgt.value !== undefined) tgt.value = msg.rewrite;
    else tgt.innerText = msg.rewrite;
    // optional: brief highlight to signal update
    tgt.classList.add("hr-highlight");
    setTimeout(() => tgt.classList.remove("hr-highlight"), 800);
  }
});

window.addEventListener("load", () => {
  scanAndInject();
  new MutationObserver(scanAndInject).observe(document.body, { childList: true, subtree: true });
});