function saveOptions() {
  const backendUrl = document.getElementById('backend-url').value;
  chrome.storage.sync.set({
    backendUrl: backendUrl
  }, () => {
    const status = document.getElementById('status');
    status.textContent = 'Options saved.';
    setTimeout(() => {
      status.textContent = '';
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
