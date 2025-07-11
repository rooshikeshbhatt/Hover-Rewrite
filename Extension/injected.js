// injected.js
;(function() {
  // Listen for our custom “hover-rewrite-start” event in the capture phase
  document.addEventListener(
    'hover-rewrite-start',
    async function(e) {
      // The event’s target is the field element
      const field = e.target;
      const { instruction, text, backendUrl } = e.detail;
      if (!field || !instruction) return;

      try {
        // 1) Clear existing content in a single atomic operation
        if (field.isContentEditable) {
          field.focus();
          const sel = window.getSelection();
          sel.selectAllChildren(field);
          document.execCommand('delete');
        } else {
          field.value = '';
          field.dispatchEvent(new Event('input', { bubbles: true }));
        }

        // 2) Start streaming fetch
        const res = await fetch(backendUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ instruction, text })
        });
        if (!res.ok) throw new Error(`Status ${res.status}`);

        const reader = res.body.getReader();
        const dec    = new TextDecoder();

        // 3) Drip one character at a time at 20ms intervals
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunk = dec.decode(value, { stream: true });
          for (const ch of chunk) {
            if (field.isContentEditable) {
              field.focus();
              if (ch === '\n') {
                document.execCommand('insertLineBreak');
              } else {
                document.execCommand('insertText', false, ch);
              }
            } else {
              field.value += ch;
              field.dispatchEvent(new Event('input', { bubbles: true }));
            }
            await new Promise(r => setTimeout(r, 20));
          }
        }
      } catch (err) {
        console.error('Hover-Rewrite (injected.js) error:', err);
      }
    },
    /* useCapture */ true
  );
})();
