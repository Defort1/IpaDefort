# Defort Sign

Static frontend for the Defort Sign IPA workflow.

## Deploy frontend
Upload these files to a GitHub repository and enable GitHub Pages.

## Connect backend
Edit `config.js` and set `API_BASE_URL` to your deployed backend origin.

Expected API routes (contract only; backend must implement and secure them):
- `POST /api/uploads/ipa` — multipart field `ipa`; returns `{ "uploadId": "..." }`
- `POST /api/uploads/ipa-url` — JSON `{ "url": "https://..." }`; server must enforce HTTPS/allowlists, size limits, timeouts, and block private-network destinations (SSRF protection).
- `POST /api/sign` — multipart fields `p12`, `mobileprovision`, `p12Password`, `ipaUploadId`; returns `{ "jobId": "..." }`

Important:
- This frontend intentionally disables uploads/signing until an API base URL is configured.
- Never commit P12 certificates, passwords, IPA files, provisioning profiles, or production secrets to GitHub.
- Implement authentication, rate limits, strict file/content validation, malware scanning, secure temporary storage, and cleanup server-side.
- Signing must only use certificates and profiles the operator is authorized to use.
- For OTA install, backend must produce a valid signed IPA and an authorized installation manifest; the Apple distribution method must support the target devices.
