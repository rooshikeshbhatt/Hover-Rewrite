let hrNextId = 0;
let lastTargetId = null;

// Create hidden modal once and append to body
function createModal() {
  const modal = document.createElement('div');
  modal.id = 'hr-modal';
  modal.innerHTML = `
    <div id="hr-modal-content">
      <h2>Rewrite Text</h2>
      <textarea id="hr-instruction" rows="3" placeholder="Enter instruction…"></textarea>
      <div style="margin-top:8px">
        <button id="hr-rewrite-btn">Rewrite</button>
        <button id="hr-close-btn">Close</button>
      </div>
    </div>`;
  modal.style.display = 'none';
  document.body.appendChild(modal);

  modal.querySelector('#hr-close-btn').addEventListener('click', () => {
    modal.style.display = 'none';
  });

  modal.querySelector('#hr-rewrite-btn').addEventListener('click', async () => {
    const instr = modal.querySelector('#hr-instruction').value.trim();
    if (!instr) return alert('Please enter an instruction.');

    // get the selected text & target ID
    const { hrText, hrTargetId } = await new Promise(r =>
      chrome.storage.local.get(['hrText','hrTargetId'], r)
    );

    const { backendUrl } = await new Promise(r =>
      chrome.storage.sync.get({ backendUrl: 'http://localhost:8000/rewrite/stream' }, r)
    );

    try {
      const res = await fetch(backendUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ instruction: instr, text: hrText })
      });
      if (!res.ok) throw new Error(res.status);

      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let rewritten = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        rewritten += dec.decode(value, { stream: true });
      }

      // apply into page
      const tgt = document.querySelector(`[data-hr-target-id="${hrTargetId}"]`);
      if (tgt) {
        if ('value' in tgt) tgt.value = rewritten;
        else tgt.innerText = rewritten;
        tgt.classList.add('hr-highlight');
        setTimeout(() => tgt.classList.remove('hr-highlight'), 800);
      }
    } catch (err) {
      console.error(err);
      alert('Rewrite failed: ' + err.message);
    } finally {
      modal.style.display = 'none';
    }
  });

  return modal;
}
const modal = createModal();

// Inject icon next to each input/textarea/contenteditable
function injectRewriteIcon(el) {
  if (el.dataset.hrInjected) return;
  el.dataset.hrInjected = 'true';

  const id = `hr-tgt-${hrNextId++}`;
  el.dataset.hrTargetId = id;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'hr-btn';
  btn.textContent = '✎';
  btn.onclick = async () => {
    lastTargetId = id;
    const txt = el.value ?? el.innerText;
    await new Promise(r => chrome.storage.local.set({ hrText: txt, hrTargetId: id }, r));
    modal.style.display = 'flex';
  };

  const wrapper = document.createElement('span');
  wrapper.className = 'hr-input-wrapper';
  el.parentNode.insertBefore(wrapper, el);
  wrapper.appendChild(el);
  wrapper.appendChild(btn);
}

// scan and observe
function scanAndInject() {
  document.querySelectorAll('input[type="text"], textarea, [contenteditable]:not([contenteditable="false"])')
    .forEach(injectRewriteIcon);
}
scanAndInject();
new MutationObserver(scanAndInject).observe(document.body, { childList: true, subtree: true });
