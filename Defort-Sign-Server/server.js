const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const multer = require("multer");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const PUBLIC_ORIGIN = process.env.PUBLIC_ORIGIN || "";
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, "private-uploads");
const MAX_IPA_MB = Number(process.env.MAX_IPA_MB || 300);

fs.mkdirSync(UPLOAD_DIR, { recursive: true });
app.use(helmet());
app.use(cors({ origin: PUBLIC_ORIGIN ? PUBLIC_ORIGIN.split(",").map(x => x.trim()) : false }));
app.use(express.json({ limit: "1mb" }));

const sessions = new Map();
const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
    filename: (_req, file, cb) => cb(null, `${crypto.randomUUID()}-${path.basename(file.originalname)}`)
  }),
  limits: { fileSize: MAX_IPA_MB * 1024 * 1024 }
});

function getSession(req, res, next) {
  const id = req.header("X-Session-Id");
  const token = req.header("X-Session-Token");
  const session = sessions.get(id);
  if (!session || !token || token !== session.token) {
    return res.status(401).json({ error: "Invalid or expired session" });
  }
  req.session = session;
  next();
}

app.get("/api/health", (_req, res) => res.json({ ok: true, service: "Defort Sign Server" }));

app.post("/api/sessions", (_req, res) => {
  const id = crypto.randomUUID();
  const token = crypto.randomBytes(32).toString("hex");
  sessions.set(id, { id, token, createdAt: Date.now(), files: {} });
  res.status(201).json({ sessionId: id, sessionToken: token });
});

app.post("/api/upload/:kind", getSession, (req, res, next) => {
  if (!["ipa", "p12", "profile"].includes(req.params.kind)) {
    return res.status(400).json({ error: "Unsupported upload type" });
  }
  next();
}, upload.single("file"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No file uploaded" });
  req.session.files[req.params.kind] = {
    filename: req.file.filename,
    originalName: req.file.originalname,
    size: req.file.size
  };
  res.json({ ok: true, kind: req.params.kind, filename: req.file.originalname });
});

app.post("/api/sign", getSession, (_req, res) => {
  res.status(501).json({
    error: "Signing worker is not configured",
    message: "This starter only handles sessions and uploads. Configure an authorized Apple distribution workflow before signing or distributing apps."
  });
});

app.use((err, _req, res, _next) => {
  const status = err.code === "LIMIT_FILE_SIZE" ? 413 : 500;
  res.status(status).json({ error: status === 413 ? "File too large" : "Server error" });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Defort Sign Server listening on ${PORT}`);
});
