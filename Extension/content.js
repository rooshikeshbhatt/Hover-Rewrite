// content.js
(() => {
  let hrNextId = 0;
  const injectedFields = new Set();

  // ─── Build & append the in-page modal ─────────────────────────────────────
  function createModal() {
    const modal = document.createElement('div');
    modal.id = 'hr-modal';
    modal.style.display = 'none';
    modal.innerHTML = `
      <div id="hr-modal-content">
        <h2>Rewrite Text</h2>
        <textarea id="hr-instruction" rows="3" placeholder="Enter instruction…"></textarea>
        <div style="margin-top:8px">
          <button id="hr-rewrite-btn">Rewrite</button>
          <button id="hr-close-btn">Close</button>
        </div>
      </div>`;
    document.body.appendChild(modal);

    // Close handler
    modal.querySelector('#hr-close-btn')
      .addEventListener('click', () => { modal.style.display = 'none'; });

    // Rewrite handler
    modal.querySelector('#hr-rewrite-btn')
      .addEventListener('click', async () => {
        const instr = modal.querySelector('#hr-instruction').value.trim();
        if (!instr) return alert('Please enter an instruction.');

        // Retrieve stored text & target ID
        const { hrText, hrTargetId } = await new Promise(r =>
          chrome.storage.local.get(['hrText','hrTargetId'], r)
        );
        // Get backend URL (fallback to localhost)
        const { backendUrl } = await new Promise(r =>
          chrome.storage.sync.get(
            { backendUrl: 'http://localhost:8000/rewrite/stream' }, r
          )
        );

        try {
          // Stream from your backend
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

          // Patch it back into the page
          const tgt = document.querySelector(
            `[data-hr-target-id="${hrTargetId}"]`
          );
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

  // ─── Heuristic: only real message/comment fields ───────────────────────────
  function isRewriteTarget(el) {
    const tag   = el.tagName.toLowerCase();
    const type  = (el.getAttribute('type')||'').toLowerCase();
    const name  = (el.name||'').toLowerCase();
    const id    = (el.id||'').toLowerCase();
    const label = (el.getAttribute('aria-label')||'').toLowerCase();
    const ph    = (el.placeholder||'').toLowerCase();

    // 1) support contenteditable="true" (e.g. Gmail body)
    if (el.getAttribute('contenteditable') === 'true') {
      return /comment|reply|message|post/.test(label||ph||name||id);
    }
    // 2) <textarea> always qualifies
    if (tag === 'textarea') return true;
    // 3) <input type="text"> with writing hints
    if (tag === 'input' && type === 'text') {
      if (name === 'q' || name.includes('search') || id.includes('search')) return false;
      return /comment|reply|message|post/.test(ph) ||
             /comment|reply|message|post/.test(label);
    }
    return false;
  }

  // ─── Inject the ✎ button on focus only ────────────────────────────────────
  document.addEventListener('focusin', e => {
    const el = e.target;
    if (!isRewriteTarget(el) || injectedFields.has(el)) return;
    injectedFields.add(el);

    // give it a stable ID for storing/retrieval
    const tgtId = `hr-tgt-${hrNextId++}`;
    el.setAttribute('data-hr-target-id', tgtId);

    let wrapper;
    if (el.getAttribute('contenteditable') === 'true') {
      // for contenteditable, just ensure a positioned container
      wrapper = el;
      const cs = window.getComputedStyle(wrapper);
      if (cs.position === 'static') wrapper.style.position = 'relative';
    } else {
      // wrap inputs/textareas so we can absolutely position the button
      wrapper = document.createElement('span');
      wrapper.className = 'hr-input-wrapper';
      el.parentNode.insertBefore(wrapper, el);
      wrapper.appendChild(el);
    }

    // the ✎ button
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hr-btn';
    btn.textContent = '✎';
    wrapper.appendChild(btn);

    btn.addEventListener('click', async () => {
      const txt = el.value ?? el.innerText;
      await chrome.storage.local.set({ hrText: txt, hrTargetId: tgtId });
      modal.style.display = 'flex';
    });
  });

  // ─── Listen for toolbar‐popup “apply_rewrite” and patch the field ─────────
  chrome.runtime.onMessage.addListener(msg => {
    if (msg.type !== 'apply_rewrite') return;
    chrome.storage.local.get('hrTargetId', data => {
      const tgt = document.querySelector(`[data-hr-target-id="${data.hrTargetId}"]`);
      if (!tgt) return;
      const rewrite = msg.rewrite;
      if ('value' in tgt) tgt.value = rewrite;
      else tgt.innerText = rewrite;
      tgt.classList.add('hr-highlight');
      setTimeout(() => tgt.classList.remove('hr-highlight'), 800);
    });
  });
})();
