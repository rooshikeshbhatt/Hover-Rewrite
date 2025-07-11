// content.js
;(async function() {
  let observer, currentField = null;

  // 1) Watch the on/off toggle
  chrome.storage.sync.get({ enabled: false }, ({ enabled }) => {
    if (enabled) start();
  });
  chrome.storage.onChanged.addListener(changes => {
    if (changes.enabled) {
      changes.enabled.newValue ? start() : teardown();
    }
  });

  function start() {
    scanAndAttach();
    observer = new MutationObserver(scanAndAttach);
    observer.observe(document.body, { childList: true, subtree: true });
    injectModal();
  }

  function teardown() {
    document.querySelectorAll('.hr-input-wrapper').forEach(w => {
      const f = w.querySelector('[data-hr-bound]');
      if (f) w.replaceWith(f);
    });
    document.getElementById('hr-modal')?.remove();
    observer?.disconnect();
  }

  // 2) Find textareas & Gmail’s contenteditable bodies
  function scanAndAttach() {
    document
      .querySelectorAll('textarea, [contenteditable="true"][role="textbox"]')
      .forEach(field => {
        if (field.closest('.hr-input-wrapper')) return;
        attachButton(field);
      });
  }

  function attachButton(field) {
    field.setAttribute('data-hr-bound', 'true');
    const wrapper = document.createElement('div');
    wrapper.className = 'hr-input-wrapper';
    wrapper.style.display = field.isContentEditable ? 'block' : 'inline-block';
    field.parentNode.insertBefore(wrapper, field);
    wrapper.appendChild(field);

    const btn = document.createElement('button');
    btn.className = 'hr-btn';
    btn.textContent = '✎';
    wrapper.appendChild(btn);

    btn.addEventListener('click', e => {
      e.preventDefault();
      currentField = field;
      showModal();
    });
  }

  // 3) Inject modal UI once
  function injectModal() {
    if (document.getElementById('hr-modal')) return;
    const m = document.createElement('div');
    m.id = 'hr-modal';
    m.innerHTML = `
      <div id="hr-modal-content">
        <h2>Rewrite Instruction</h2>
        <textarea id="hr-instruction" rows="4"
          placeholder="e.g. make it more formal…"></textarea>
        <div style="text-align:right; margin-top:8px">
          <button id="hr-cancel">Cancel</button>
          <button id="hr-go">Rewrite</button>
        </div>
      </div>`;
    document.body.appendChild(m);

    m.addEventListener('click', e => {
      if (e.target === m) hideModal();
    });
    m.querySelector('#hr-cancel').addEventListener('click', hideModal);
    m.querySelector('#hr-go').addEventListener('click', async () => {
      const instr = m.querySelector('#hr-instruction').value.trim();
      if (!instr) return alert('Enter an instruction');
      hideModal();
      await doRewrite(instr);
    });
  }

  function showModal() {
    const m = document.getElementById('hr-modal');
    m.style.display = 'flex';
    m.querySelector('#hr-instruction').value = '';
  }
  function hideModal() {
    document.getElementById('hr-modal').style.display = 'none';
  }

  // 4) Streaming + true typewriter into the field
  async function doRewrite(instruction) {
    if (!currentField) return;

    // grab text
    const original = currentField.isContentEditable
      ? currentField.innerText
      : currentField.value;

    const { backendUrl } = await new Promise(r =>
      chrome.storage.sync.get(
        { backendUrl: 'http://localhost:8000/rewrite/stream' },
        r
      )
    );

    const res = await fetch(backendUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ instruction, text: original })
    });
    if (!res.ok) throw new Error(`Status ${res.status}`);

    const reader = res.body.getReader();
    const dec    = new TextDecoder();

    // CLEAR OUT old content
    if (currentField.isContentEditable) {
      // place caret at end
      currentField.focus();
      const sel = window.getSelection();
      sel.selectAllChildren(currentField);
      sel.collapseToEnd();
      currentField.innerHTML = ''; 
    } else {
      currentField.value = '';
    }

    // STREAM & INSERT
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = dec.decode(value, { stream: true });

      for (const ch of chunk) {
        if (currentField.isContentEditable) {
          currentField.focus();
          if (ch === '\n') {
            document.execCommand('insertLineBreak');
          } else {
            document.execCommand('insertText', false, ch);
          }
        } else {
          currentField.value += ch;
        }
        await new Promise(res => setTimeout(res, 20));
      }
    }
  }
})();
