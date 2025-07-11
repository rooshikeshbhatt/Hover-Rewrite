// popup.js
document.addEventListener('DOMContentLoaded', () => {
  const cb = document.getElementById('toggle');
  // pull initial state
  chrome.storage.sync.get({ enabled: false }, ({ enabled }) => {
    cb.checked = enabled;
  });
  // update on change
  cb.addEventListener('change', () => {
    chrome.storage.sync.set({ enabled: cb.checked });
  });
});
