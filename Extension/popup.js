document.addEventListener('DOMContentLoaded', () => {
  const instrEl = document.getElementById('instruction');
  const btn = document.getElementById('rewriteBtn');
  const outC = document.getElementById('output-container');
  const out  = document.getElementById('output');

  btn.addEventListener('click', async () => {
    const instr = instrEl.value.trim();
    if (!instr) return alert('Enter an instruction.');

    btn.classList.add('loading');
    outC.style.display = 'none';
    out.textContent = '';

    const { hrText } = await new Promise(r => chrome.storage.local.get('hrText', r));
    if (!hrText) {
      btn.classList.remove('loading');
      return alert('Select text on page first.');
    }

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
      let accumulated = '';
      outC.style.display = 'block';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        accumulated += dec.decode(value, { stream: true });
        out.textContent = accumulated;
      }

      // send rewrite back to content script
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      chrome.tabs.sendMessage(tab.id, {
        type: 'apply_rewrite',
        rewrite: accumulated
      });

    } catch (err) {
      console.error(err);
      alert('Error: ' + err.message);
    } finally {
      btn.classList.remove('loading');
    }
  });
});
