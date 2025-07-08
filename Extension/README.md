# Host Permissions (`<all_urls>`)

The `host_permissions` in `manifest.json` are set to `<all_urls>`. This broad permission is necessary for the Hover-Rewrite extension to function as intended, allowing it to:

- **Inject content scripts:** The extension needs to inject `content.js` into any webpage the user visits to identify editable text areas and provide the rewrite functionality.
- **Communicate with the backend:** While the backend URL is now configurable, the extension still needs to be able to make requests to any specified backend server, which could be hosted on various domains.

Restricting this permission further would limit the extension's ability to operate on all websites, which is a core feature of its design. Users should be aware that this permission allows the extension to read and modify content on any webpage they visit.