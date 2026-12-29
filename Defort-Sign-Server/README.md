# Defort Sign Server

Node.js/Express backend starter for the Defort Sign website.

## Deploy on Render
- Root Directory: `Defort-Sign-Server` (if this folder is inside a monorepo)
- Build Command: `npm install`
- Start Command: `npm start`
- Add environment variables from `.env.example` in the hosting dashboard.

## API
- `GET /api/health`
- `POST /api/sessions`
- `POST /api/upload/ipa` (multipart field: `file`)
- `POST /api/upload/p12` (multipart field: `file`)
- `POST /api/upload/profile` (multipart field: `file`)
- `POST /api/sign` (intentionally returns 501 until an authorized Apple distribution workflow is configured)

Upload requests require `X-Session-Id` and `X-Session-Token` headers returned by `/api/sessions`.

## Important
This is a starter backend, not a production signing service. It does not sign IPA files or generate installation links. The in-memory session store is temporary and uploaded files require production-grade access controls, retention limits, and persistent storage before public use. Use only authorized Apple signing and distribution methods.
