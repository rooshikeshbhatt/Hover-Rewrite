function saveOptions() {
  const backendUrl = document.getElementById('backend-url').value;
  const status = document.getElementById('status');

  // Basic URL validation
  try {
    new URL(backendUrl);
  } catch (e) {
    status.textContent = 'Error: Invalid URL format.';
    status.style.color = 'red';
    setTimeout(() => { status.textContent = ''; status.style.color = ''; }, 2000);
    return;
  }

  chrome.storage.sync.set({
    backendUrl: backendUrl
  }, () => {
    if (chrome.runtime.lastError) {
      status.textContent = `Error saving options: ${chrome.runtime.lastError.message}`;
      status.style.color = 'red';
    } else {
      status.textContent = 'Options saved.';
      status.style.color = 'lightgreen';
    }
    setTimeout(() => {
      status.textContent = '';
      status.style.color = '';
    }, 750);
  });
}

function restoreOptions() {
  chrome.storage.sync.get({
    backendUrl: 'http://localhost:8000/rewrite/stream'
  }, (items) => {
    document.getElementById('backend-url').value = items.backendUrl;
  });
}

document.addEventListener('DOMContentLoaded', restoreOptions);
document.getElementById('save').addEventListener('click', saveOptions);
