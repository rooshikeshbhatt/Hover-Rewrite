// content.js
;(function () {
  // 1) Inject page-context script
  const script = document.createElement('script');
  script.src = chrome.runtime.getURL('injected.js');
  document.documentElement.appendChild(script);

  // 2) State & prefs
  let enabled = false;
  let backendUrl = 'http://localhost:8000/rewrite/stream';
  let observer, currentField = null;
  const buttons = new Map();
  let animationFrameId; // <- NEW

  chrome.storage.sync.get({ enabled: false, backendUrl }, prefs => {
    enabled = prefs.enabled;
    backendUrl = prefs.backendUrl;
    if (enabled) start();
  });

  chrome.storage.onChanged.addListener(changes => {
    if (changes.enabled) {
      enabled = changes.enabled.newValue;
      enabled ? start() : teardown();
    }
    if (changes.backendUrl) {
      backendUrl = changes.backendUrl.newValue;
    }
  });

  // 3) Build pop-over UI once
  const pop = document.createElement('div');
  pop.id = 'hr-popover';
  pop.innerHTML = `
    <textarea id="hr-instruction" rows="3" placeholder="Enter rewrite instruction…"></textarea>
    <div style="text-align:right; margin-top:6px">
      <button id="hr-go">Rewrite</button>
    </div>`;
  document.body.appendChild(pop);
  const ta = pop.querySelector('textarea');
  const go = pop.querySelector('#hr-go');

  ta.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      triggerRewrite();
    }
  });
  go.addEventListener('click', triggerRewrite);

  function triggerRewrite() {
    const instr = ta.value.trim();
    if (!instr || !currentField) return hidePopover();
    hidePopover();
    currentField.dispatchEvent(new CustomEvent('hover-rewrite-start', {
      detail: {
        instruction: instr,
        text: currentField.isContentEditable
          ? currentField.innerText
          : currentField.value,
        backendUrl
      }
    }));
  }

  ta.addEventListener('blur', () => {
    setTimeout(() => {
      if (document.activeElement !== go) hidePopover();
    }, 100);
  });

  // 4) Enable / disable
  function start() {
    scanAttach();
    observer = new MutationObserver(scanAttach);
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('scroll', updateButtons);
    window.addEventListener('resize', updateButtons);
    watchPositions(); // <- NEW
  }

  function teardown() {
    cancelAnimationFrame(animationFrameId); // <- NEW
    observer?.disconnect();
    window.removeEventListener('scroll', updateButtons);
    window.removeEventListener('resize', updateButtons);
    buttons.forEach(btn => btn.remove());
    buttons.clear();
    hidePopover();
  }

  // 5) Only long-form fields
  function scanAttach() {
    document
      .querySelectorAll('textarea, [contenteditable="true"][role="textbox"]')
      .forEach(field => {
        if (buttons.has(field) || !isLongField(field)) return;
        attachButton(field);
      });
  }

  function isLongField(field) {
    if (field.tagName === 'TEXTAREA') {
      const rows = parseInt(field.getAttribute('rows')) || 0;
      if (rows >= 3) return true;
      return field.getBoundingClientRect().height > 50;
    }
    if (field.isContentEditable) {
      return field.getBoundingClientRect().height > 40;
    }
    return false;
  }

  // 6) Grammarly-style floating button
  function attachButton(field) {
    const btn = document.createElement('button');
    btn.className = 'hr-btn';
    btn.innerHTML = `
      <svg viewBox="0 0 24 24" width="18" height="18" fill="white">
        <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34a.996.996 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/>
      </svg>
    `;

    Object.assign(btn.style, {
      position: 'absolute',
      zIndex: 9999,
      width: '32px',
      height: '32px',
      backgroundColor: '#00aaff',
      border: 'none',
      borderRadius: '50%',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      cursor: 'pointer',
      boxShadow: '0 2px 8px rgba(0,0,0,0.25)',
      opacity: '0',
      transition: 'opacity 0.3s ease, transform 0.2s ease',
    });

    btn.addEventListener('mouseenter', () => {
      btn.style.transform = 'scale(1.1)';
    });
    btn.addEventListener('mouseleave', () => {
      btn.style.transform = 'scale(1)';
    });

    document.body.appendChild(btn);
    buttons.set(field, btn);

    function update() {
      const r = field.getBoundingClientRect();
      btn.style.top = `${window.scrollY + r.bottom - 26}px`;
      btn.style.left = `${window.scrollX + r.right - 26}px`;
      btn.style.opacity = '1';
    }

    update();
    btn._updatePosition = update;
    btn._lastRect = {}; // <- NEW

    btn.addEventListener('click', e => {
      e.preventDefault();
      currentField = field;
      showPopover(btn);
    });
  }

  function updateButtons() {
    buttons.forEach((btn, field) => {
      if (typeof btn._updatePosition === 'function') {
        btn._updatePosition();
      }
    });
  }

  // 🆕 7) Live position tracking (Grammarly-like)
  function watchPositions() {
  buttons.forEach((btn, field) => {
    if (typeof btn._updatePosition === 'function') {
      btn._updatePosition(); // Always update regardless of movement
    }
  });
  animationFrameId = requestAnimationFrame(watchPositions);
}


  // 8) Pop-over
  function showPopover(btn) {
    const b = btn.getBoundingClientRect();
    pop.style.position = 'fixed';
    let top = b.bottom + 8;
    let left = b.left;
    pop.style.display = 'block';
    pop.classList.add('pop-in');
    pop.style.top = '0'; pop.style.left = '0';
    const { width: pw, height: ph } = pop.getBoundingClientRect();
    const vw = window.innerWidth;
    if (left + pw > vw - 8) left = vw - pw - 8;
    if (left < 8) left = 8;
    const vh = window.innerHeight;
    if (top + ph > vh - 8) top = b.top - ph - 8;
    if (top < 8) top = 8;
    pop.style.top = `${top}px`;
    pop.style.left = `${left}px`;
    ta.value = '';
    ta.focus();
  }

  function hidePopover() {
    pop.style.display = 'none';
    pop.classList.remove('pop-in');
  }
})();
