function saveOptions() {
  const url = document.getElementById('backend-url').value.trim();
  const status = document.getElementById('status');

  try {
    new URL(url);
  } catch {
    status.textContent = 'Invalid URL.';
    status.style.color = 'red';
    return;
  }

  chrome.storage.sync.set({ backendUrl: url }, () => {
    status.textContent = 'Saved!';
    status.style.color = 'green';
    setTimeout(() => status.textContent = '', 1500);
  });
}

function restoreOptions() {
  chrome.storage.sync.get({ backendUrl: 'http://localhost:8000/rewrite/stream' }, items => {
    document.getElementById('backend-url').value = items.backendUrl;
  });
}

document.addEventListener('DOMContentLoaded', restoreOptions);
document.getElementById('save').addEventListener('click', saveOptions);
