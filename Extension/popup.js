document.addEventListener('DOMContentLoaded', () => {
  const instructionEl = document.getElementById('instruction');
  const rewriteBtn = document.getElementById('rewriteBtn');
  const outputContainer = document.getElementById('output-container');
  const outputEl = document.getElementById('output');

  rewriteBtn.addEventListener('click', async () => {
    const instruction = instructionEl.value.trim();
    if (!instruction) {
      outputContainer.style.display = 'block';
      outputEl.textContent = 'Please enter an instruction.';
      return;
    }

    rewriteBtn.classList.add('loading');
    outputContainer.style.display = 'none';
    outputEl.textContent = '';

    try {
      const { hrText } = await chrome.storage.local.get('hrText');
      if (!hrText) {
        outputContainer.style.display = 'block';
        outputEl.textContent = 'No text found to rewrite. Please select some text on the page first.';
        rewriteBtn.classList.remove('loading');
        return;
      }
      const { backendUrl } = await new Promise(resolve => chrome.storage.sync.get({ backendUrl: 'http://localhost:8000/rewrite/stream' }, resolve));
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
      outputContainer.style.display = 'block';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        outputEl.textContent += decoder.decode(value, { stream: true });
      }

      // Apply the rewrite to the original tab
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        chrome.tabs.sendMessage(tabs[0].id, {
          type: 'apply_rewrite',
          rewrite: outputEl.textContent,
        });
      });

    } catch (error) {
      outputContainer.style.display = 'block';
      outputEl.textContent = `Error: ${error.message}`;
      console.error("Popup fetch error:", error);
    } finally {
      rewriteBtn.classList.remove('loading');
    }
  });
});
