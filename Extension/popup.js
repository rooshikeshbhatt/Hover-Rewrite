const origEl = document.getElementById("orig");
const instrEl = document.getElementById("instr");
const goBtn   = document.getElementById("goBtn");
const resultEl= document.getElementById("result");
const spinner = document.getElementById("spinner");
const errorEl = document.getElementById("error");

function showSpinner(show) {
  spinner.classList.toggle("hidden", !show);
  goBtn.disabled = show;
}

function showError(msg) {
  errorEl.innerText = msg;
  errorEl.classList.remove("hidden");
}

chrome.storage.local.get(["hrText"], ({ hrText }) => {
  origEl.value = hrText || "";
});

goBtn.addEventListener("click", async () => {
  errorEl.classList.add("hidden");
  resultEl.classList.add("hidden");
  showSpinner(true);

  const text = origEl.value.trim();
  const instruction = instrEl.value.trim();
  if (!instruction) {
    showError("Instruction can’t be empty.");
    showSpinner(false);
    return;
  }

  try {
    const resp = await fetch("http://localhost:8000/rewrite/stream", {
      method: "POST",
      headers: {"Content-Type":"application/json"},
      body: JSON.stringify({ text, instruction })
    });
    if (!resp.ok) throw new Error(`${resp.status} ${resp.statusText}`);
    const { rewrite } = await resp.json();
    resultEl.value = rewrite;
    resultEl.classList.remove("hidden");

    // send to content script
    const [tab] = await chrome.tabs.query({active:true, currentWindow:true});
    chrome.tabs.sendMessage(tab.id, { type: "apply_rewrite", rewrite });
  } catch (e) {
    showError("Failed: " + e.message);
  } finally {
    showSpinner(false);
  }
});
