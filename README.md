# Defort Sign — Frontend

Static HTML/CSS/JavaScript frontend for GitHub Pages.

## Files
- `index.html` — page structure
- `style.css` — responsive dark brown/black/white interface
- `script.js` — upload workflow and API integration
- `config.js` — backend API origin
- `assets/logo.svg` — brand mark

## Deploy to GitHub Pages
1. Upload the contents of this folder to the root of a GitHub repository named `Defort-Sign`.
2. Open **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**.
4. Select branch `main` and folder `/ (root)`, then Save.
5. Wait for GitHub Pages to publish the site.

## Connect the backend
Edit `config.js` and replace `https://YOUR-SERVER-DOMAIN` with your Node.js API origin (HTTPS, no trailing slash). Set the backend CORS `PUBLIC_ORIGIN` to the exact GitHub Pages origin, for example `https://USERNAME.github.io`.

## Backend contract
This frontend expects:
- `POST /api/sessions`
- `POST /api/upload/ipa`, `/api/upload/p12`, `/api/upload/profile` (multipart field `file`, headers `X-Session-Id`, `X-Session-Token`)
- `POST /api/upload/ipa-url` (JSON `{ "url": "https://.../file.ipa" }`) — **not included in the starter server yet**
- `POST /api/sign` (JSON `{ "sessionId": "...", "p12Password": "..." }`)
- `GET /api/sign/:jobId` (authenticated; returns status/progress and, only after verified success, `result`)

The included backend starter currently does not implement URL import or the signing worker. The frontend reports backend errors instead of faking upload or signing success. Do not expose the P12 password in logs or persist it in browser storage.
