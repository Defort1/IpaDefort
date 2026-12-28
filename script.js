(() => {
  "use strict";
  const cfg = window.DEFORT_CONFIG || {};
  const API = String(cfg.API_BASE_URL || "").replace(/\/+$/, "");
  const $ = id => document.getElementById(id);
  const state = { sessionId: null, token: null, files: { ipa: null, p12: null, profile: null }, password: "", busy: false, jobTimer: null };
  const labels = { ipa: "IPA", p12: "P12 certificate", profile: "MobileProvision" };
  const allowed = { ipa: ".ipa", p12: ".p12", profile: ".mobileprovision" };

  $("year").textContent = new Date().getFullYear();

  function toast(message) {
    const el = $("toast"); el.textContent = message; el.classList.add("show");
    clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove("show"), 3200);
  }
  function formatSize(bytes) {
    if (!Number.isFinite(bytes)) return "—";
    const units = ["B", "KB", "MB", "GB"]; let n = bytes, i = 0;
    while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
    return `${n.toFixed(i ? 1 : 0)} ${units[i]}`;
  }
  function apiReady() {
    if (!API || API.includes("YOUR-SERVER-DOMAIN")) {
      toast("Add your backend URL in config.js first.");
      return false;
    }
    return true;
  }
  async function request(path, options = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), cfg.REQUEST_TIMEOUT_MS || 120000);
    try {
      const response = await fetch(`${API}${path}`, { ...options, signal: controller.signal });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || data.error || `Request failed (${response.status})`);
      return data;
    } finally { clearTimeout(timeout); }
  }
  async function ensureSession() {
    if (state.sessionId && state.token) return;
    const data = await request("/api/sessions", { method: "POST" });
    state.sessionId = data.sessionId; state.token = data.sessionToken;
    $("session-label").textContent = `${state.sessionId.slice(0, 8)}…`;
  }
  function authHeaders() {
    return { "X-Session-Id": state.sessionId, "X-Session-Token": state.token };
  }
  function setStatus(kind, text, className = "") {
    const el = $(`${kind}-status`); el.textContent = text;
    el.className = `status-tag ${className}`.trim();
  }
  function setTrack(kind, status) {
    const order = ["ipa", "p12", "profile", "sign"];
    const target = order.indexOf(kind);
    document.querySelectorAll(".track-step").forEach((el, i) => {
      el.classList.toggle("done", i < target || (i === target && status === "done"));
      el.classList.toggle("active", i === target && status !== "done");
    });
  }
  function unlockNext() {
    const p12Unlocked = Boolean(state.files.ipa);
    const profileUnlocked = Boolean(state.files.p12);
    $("p12-card").classList.toggle("hidden", !p12Unlocked);
    $("p12-card").classList.toggle("locked", !p12Unlocked);
    $("p12-file").disabled = !p12Unlocked;
    $("profile-card").classList.toggle("hidden", !profileUnlocked);
    $("profile-card").classList.toggle("locked", !profileUnlocked);
    $("profile-file").disabled = !profileUnlocked;
    $("sign-button").disabled = !(state.files.ipa && state.files.p12 && state.files.profile) || state.busy;
    if (p12Unlocked && $("p12-status").textContent === "LOCKED") setStatus("p12", "READY");
    if (profileUnlocked && $("profile-status").textContent === "LOCKED") setStatus("profile", "READY");
  }
  function showFile(kind, file) {
    state.files[kind] = file;
    $(`${kind}-file-row`).classList.remove("hidden");
    $(`${kind}-name`).textContent = file.name;
    $(`${kind}-size`).textContent = formatSize(file.size);
    if (kind === "p12") $("password-wrap").classList.remove("hidden");
    setStatus(kind, "UPLOADED", "ready");
    unlockNext();
    setTrack(kind, "done");
  }
  function clearFile(kind) {
    if (state.busy) return;
    state.files[kind] = null;
    $(`${kind}-file-row`).classList.add("hidden");
    $(`${kind}-progress-wrap`).classList.add("hidden");
    $(`${kind}-file`).value = "";
    if (kind === "p12") { $("password-wrap").classList.add("hidden"); $("p12-password").value = ""; state.password = ""; }
    if (kind === "ipa") { clearFile("p12"); clearFile("profile"); $("ipa-url").value = ""; }
    if (kind === "p12") clearFile("profile");
    setStatus(kind, kind === "ipa" ? "WAITING" : "LOCKED");
    unlockNext();
    setTrack(kind === "ipa" ? "ipa" : kind, "active");
  }
  function validateFile(kind, file) {
    if (!file) return false;
    if (!file.name.toLowerCase().endsWith(allowed[kind])) { toast(`Choose a ${allowed[kind]} file.`); return false; }
    const max = kind === "ipa" ? (cfg.MAX_LOCAL_FILE_MB || 300) : 5;
    if (file.size > max * 1024 * 1024) { toast(`${labels[kind]} exceeds the local ${max} MB limit.`); return false; }
    if (file.size === 0) { toast("The selected file is empty."); return false; }
    return true;
  }
  function uploadFile(kind, file) {
    if (!apiReady() || !validateFile(kind, file) || state.busy) return;
    state.busy = true; unlockNext(); setStatus(kind, "UPLOADING", "uploading");
    const wrap = $(`${kind}-progress-wrap`); wrap.classList.remove("hidden");
    $(`${kind}-progress-label`).textContent = "Uploading securely…";
    const bar = $(`${kind}-progress`), value = $(`${kind}-progress-value`);
    ensureSession().then(() => new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${API}/api/upload/${kind}`);
      Object.entries(authHeaders()).forEach(([k, v]) => xhr.setRequestHeader(k, v));
      xhr.upload.onprogress = event => {
        if (event.lengthComputable) {
          const pct = Math.round(event.loaded / event.total * 100);
          bar.style.width = `${pct}%`; value.textContent = `${pct}%`;
        }
      };
      xhr.onload = () => {
        let data = {}; try { data = JSON.parse(xhr.responseText); } catch {}
        if (xhr.status >= 200 && xhr.status < 300) resolve(data);
        else reject(new Error(data.message || data.error || `Upload failed (${xhr.status})`));
      };
      xhr.onerror = () => reject(new Error("Network error while uploading. Check API URL and CORS settings."));
      xhr.onabort = () => reject(new Error("Upload was cancelled."));
      const form = new FormData(); form.append("file", file, file.name); xhr.send(form);
    })).then(() => {
      showFile(kind, file); $(`${kind}-progress-label`).textContent = "Upload complete";
      bar.style.width = "100%"; value.textContent = "100%"; toast(`${labels[kind]} uploaded.`);
    }).catch(err => {
      setStatus(kind, "FAILED"); toast(err.message);
    }).finally(() => {
      state.busy = false; unlockNext();
    });
  }

  function validateDirectIpaUrl(raw) {
    let url;
    try { url = new URL(raw); } catch { throw new Error("Enter a valid direct HTTPS URL."); }
    if (url.protocol !== "https:") throw new Error("Use an HTTPS download URL.");
    if (!url.pathname.toLowerCase().endsWith(".ipa")) throw new Error("The URL must end in .ipa.");
    return url.toString();
  }
  $("ipa-url-button").addEventListener("click", async () => {
    if (state.busy || !apiReady()) return;
    let url;
    try { url = validateDirectIpaUrl($("ipa-url").value.trim()); }
    catch (e) { toast(e.message); return; }
    state.busy = true; $("ipa-url-button").disabled = true; setStatus("ipa", "IMPORTING", "uploading");
    try {
      await ensureSession();
      // This endpoint must be implemented server-side. It is intentionally not
      // emulated in the browser because CORS and large-file streaming are backend concerns.
      const result = await request("/api/upload/ipa-url", {
        method: "POST", headers: { ...authHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ url })
      });
      const fakeFile = { name: result.fileName || url.split("/").pop().split("?")[0] || "remote.ipa", size: Number(result.size || 0) };
      state.files.ipa = { remote: true, ...fakeFile };
      $("ipa-file-row").classList.remove("hidden"); $("ipa-name").textContent = fakeFile.name;
      $("ipa-size").textContent = fakeFile.size ? formatSize(fakeFile.size) : "Imported from URL";
      setStatus("ipa", "UPLOADED", "ready"); unlockNext(); setTrack("ipa", "done");
      toast("IPA imported by backend.");
    } catch (e) {
      setStatus("ipa", "FAILED"); toast(e.message);
    } finally { state.busy = false; $("ipa-url-button").disabled = false; unlockNext(); }
  });

  $("ipa-dropzone").addEventListener("click", () => $("ipa-file").click());
  $("ipa-dropzone").addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("ipa-file").click(); } });
  ["dragenter", "dragover"].forEach(type => $("ipa-dropzone").addEventListener(type, e => { e.preventDefault(); $("ipa-dropzone").classList.add("dragover"); }));
  ["dragleave", "drop"].forEach(type => $("ipa-dropzone").addEventListener(type, e => { e.preventDefault(); $("ipa-dropzone").classList.remove("dragover"); }));
  $("ipa-dropzone").addEventListener("drop", e => uploadFile("ipa", e.dataTransfer.files[0]));
  $("ipa-file").addEventListener("change", e => uploadFile("ipa", e.target.files[0]));
  $("p12-file").addEventListener("change", e => uploadFile("p12", e.target.files[0]));
  $("profile-file").addEventListener("change", e => uploadFile("profile", e.target.files[0]));
  document.querySelectorAll("[data-remove]").forEach(btn => btn.addEventListener("click", () => clearFile(btn.dataset.remove)));

  $("toggle-password").addEventListener("click", () => {
    const input = $("p12-password"), reveal = input.type === "password";
    input.type = reveal ? "text" : "password"; $("toggle-password").textContent = reveal ? "HIDE" : "SHOW";
    $("toggle-password").setAttribute("aria-label", reveal ? "Hide password" : "Show password");
  });

  $("sign-button").addEventListener("click", async () => {
    if (!apiReady() || state.busy || !state.files.ipa || !state.files.p12 || !state.files.profile) return;
    state.busy = true; unlockNext(); $("sign-panel").classList.add("hidden"); $("job-panel").classList.remove("hidden");
    $("job-title").textContent = "Submitting signing request"; $("job-message").textContent = "Waiting for backend validation…";
    $("job-status").textContent = "SUBMITTING"; $("job-progress").style.width = "8%"; setTrack("sign", "active");
    try {
      await ensureSession();
      const result = await request("/api/sign", {
        method: "POST",
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: state.sessionId, p12Password: $("p12-password").value })
      });
      if (!result.jobId) throw new Error("Backend did not return a signing job ID.");
      $("job-status").textContent = "RUNNING"; $("job-message").textContent = "Signing is running on the backend.";
      pollJob(result.jobId);
    } catch (e) {
      $("job-status").textContent = "FAILED"; $("job-title").textContent = "Signing not started";
      $("job-message").textContent = e.message; $("job-progress").style.width = "0%";
      state.busy = false; $("sign-panel").classList.remove("hidden"); unlockNext();
      toast(e.message);
    }
  });

  async function pollJob(jobId) {
    try {
      const data = await request(`/api/sign/${encodeURIComponent(jobId)}`, { headers: authHeaders() });
      const progress = Math.max(0, Math.min(100, Number(data.progress || 0)));
      $("job-progress").style.width = `${progress}%`;
      $("job-status").textContent = String(data.status || "RUNNING").toUpperCase();
      $("job-message").textContent = data.message || "Backend is processing the app.";
      if (data.status === "completed" && data.result) {
        finishSuccess(data.result); return;
      }
      if (["failed", "cancelled"].includes(data.status)) {
        $("job-title").textContent = "Signing failed"; state.busy = false;
        $("sign-panel").classList.remove("hidden"); unlockNext(); return;
      }
      state.jobTimer = setTimeout(() => pollJob(jobId), cfg.POLL_INTERVAL_MS || 2500);
    } catch (e) {
      $("job-status").textContent = "ERROR"; $("job-message").textContent = e.message;
      state.busy = false; $("sign-panel").classList.remove("hidden"); unlockNext();
    }
  }
  function finishSuccess(result) {
    state.busy = false; $("job-panel").classList.add("hidden"); $("success-panel").classList.remove("hidden");
    $("app-name").textContent = result.appName || "—";
    $("bundle-id").textContent = result.bundleId || "—";
    $("app-version").textContent = result.version || "—";
    $("app-status").textContent = "SIGNED";
    $("success-description").textContent = "The backend confirmed that signing is complete.";
    if (result.downloadUrl) {
      $("copy-link-button").disabled = false; $("copy-link-button").dataset.url = result.downloadUrl;
    }
    if (result.installUrl && result.manifestUrl) {
      $("install-button").href = `itms-services://?action=download-manifest&url=${encodeURIComponent(result.manifestUrl)}`;
      $("install-button").classList.remove("disabled-link"); $("install-button").setAttribute("aria-disabled", "false");
    }
    setTrack("sign", "done"); $("success-panel").scrollIntoView({ behavior: "smooth", block: "center" });
  }
  $("copy-link-button").addEventListener("click", async () => {
    const url = $("copy-link-button").dataset.url;
    if (!url) return;
    try { await navigator.clipboard.writeText(url); toast("Direct link copied."); }
    catch { toast("Clipboard access unavailable. Copy the link from your browser."); }
  });

  // Initial UI state: subsequent sections remain hidden/locked until the prior
  // upload is acknowledged by the backend.
  unlockNext();
})();
