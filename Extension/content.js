let hrNextId = 0;
let lastTargetId = null;

function createModal() {
  const modal = document.createElement('div');
  modal.id = 'hr-modal';
  modal.style.display = 'none';
  modal.innerHTML = `
    <div id="hr-modal-content">
      <h2>Rewrite Text</h2>
      <textarea id="hr-instruction" placeholder="Enter your instruction (e.g., make this more formal)"></textarea>
      <button id="hr-rewrite-btn">Rewrite</button>
      <button id="hr-close-btn">Close</button>
      <div id="hr-output-container" style="display: none;">
        <p><strong>Rewritten Text:</strong></p>
        <pre id="hr-output"></pre>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  document.getElementById('hr-close-btn').addEventListener('click', () => {
    modal.style.display = 'none';
  });

  document.getElementById('hr-rewrite-btn').addEventListener('click', async () => {
    const instruction = document.getElementById('hr-instruction').value;
    const outputContainer = document.getElementById('hr-output-container');
    const outputEl = document.getElementById('hr-output');

    outputContainer.style.display = 'block';
    outputEl.textContent = 'Rewriting...';

    const { hrText } = await chrome.storage.local.get('hrText');
    if (!hrText) {
      outputContainer.style.display = 'block';
      outputEl.textContent = 'No text found to rewrite. Please select some text on the page first.';
      return;
    }

    const { backendUrl } = await new Promise(resolve => chrome.storage.sync.get({ backendUrl: 'http://localhost:8000/rewrite/stream' }, resolve));

    try {
      const response = await fetch(backendUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ instruction, text: hrText }),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let fullText = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        fullText += decoder.decode(value, { stream: true });
        outputEl.textContent = fullText;
      }

      const tgt = document.querySelector(`[data-hr-target-id="${lastTargetId}"]`);
      if (tgt) {
        if (tgt.value !== undefined) tgt.value = fullText;
        else tgt.innerText = fullText;
        tgt.classList.add('hr-highlight');
        setTimeout(() => tgt.classList.remove('hr-highlight'), 800);
      }

    } catch (error) {
      outputContainer.style.display = 'block';
      outputEl.textContent = `Error: ${error.message}`;
    }
  });

  return modal;
}

let modal = createModal();

function injectRewriteIcon(el) {
  if (el.dataset.hrInjected) return;
  el.dataset.hrInjected = 'true';

  const id = `hr-tgt-${hrNextId++}`;
  el.dataset.hrTargetId = id;

  const icon = document.createElement('div');
  icon.className = 'hr-btn';
  icon.innerHTML = '&#x270E;'; // Pencil icon
  icon.onclick = () => {
    lastTargetId = id;
    const text = el.value ?? el.innerText;
    chrome.storage.local.set({ hrText: text, hrTargetId: id });
    modal.style.display = 'flex';
  };

  // Create a wrapper for the input/textarea and the icon
  const wrapper = document.createElement('div');
  wrapper.className = 'hr-input-wrapper';

  // Insert the wrapper before the element
  el.parentNode.insertBefore(wrapper, el);

  // Move the element into the wrapper
  wrapper.appendChild(el);

  // Append the icon to the wrapper
  wrapper.appendChild(icon);
}

function scanAndInject() {
  document.querySelectorAll('input[type="text"], textarea, [contenteditable]:not([contenteditable="false"])').forEach(injectRewriteIcon);
}

scanAndInject(); // Initial scan on script load

window.addEventListener('DOMContentLoaded', () => {
  scanAndInject();
  new MutationObserver(scanAndInject).observe(document.body, { childList: true, subtree: true });
});

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type !== 'apply_rewrite') return;

  const applyRewrite = (id) => {
    const tgt = document.querySelector(`[data-hr-target-id="${id}"]`);
    if (!tgt) return;

    if (tgt.value !== undefined) tgt.value = message.rewrite;
    else tgt.innerText = message.rewrite;

    tgt.classList.add('hr-highlight');
    setTimeout(() => tgt.classList.remove('hr-highlight'), 800);
  };

  chrome.storage.local.get('hrTargetId', ({ hrTargetId }) => {
    if (hrTargetId) applyRewrite(hrTargetId);
  });
});
