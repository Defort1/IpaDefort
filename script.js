(() => {
  const $ = (id) => document.getElementById(id);
  const config = window.DEFORT_CONFIG || {};
  const state = { ipa: null, p12: null, mobile: null, uploaded: false };
  const toast = (message) => {
    const el = $("toast"); el.textContent = message; el.classList.add("show");
    clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove("show"), 3000);
  };
  const validExt = (file, ext) => !!file && file.name.toLowerCase().endsWith(ext);
  const formatSize = (bytes) => bytes < 1024*1024 ? `${(bytes/1024).toFixed(1)} KB` : `${(bytes/1024/1024).toFixed(2)} MB`;
  const api = (path) => `${(config.API_BASE_URL || "").replace(/\/$/,"")}${path}`;
  const setStep = (n) => document.querySelectorAll(".step").forEach(el => {
    const s = Number(el.dataset.step); el.classList.toggle("active", s===n); el.classList.toggle("done", s<n);
  });
  const updateReady = () => {
    $("signButton").disabled = !(state.ipa && state.p12 && state.mobile && config.API_BASE_URL);
    $("backendHint").textContent = config.API_BASE_URL ? "All files selected · Ready to submit to backend" : "Backend not connected · Upload and signing are currently disabled";
    if (state.ipa) { $("credentials").classList.remove("hidden"); setStep(state.p12 ? (state.mobile ? 4 : 3) : 2); }
    else { $("credentials").classList.add("hidden"); setStep(1); }
  };
  const showIpa = (file) => {
    if (!validExt(file, ".ipa")) return toast("Please select an .ipa file only.");
    state.ipa = file; state.uploaded = false;
    $("ipaName").textContent = file.name; $("ipaMeta").textContent = `${formatSize(file.size)} · Selected`;
    $("ipaCard").classList.remove("hidden"); $("ipaProgress").classList.add("hidden");
    $("ipaDrop").classList.add("hidden"); $("ipaUrl").value = "";
    updateReady();
    if (config.API_BASE_URL) uploadIpa(file);
  };
  async function uploadIpa(file) {
    const progress = $("ipaProgress"); progress.classList.remove("hidden");
    $("ipaProgressText").textContent = "Uploading IPA…";
    try {
      const form = new FormData(); form.append("ipa", file);
      const response = await fetch(api("/api/uploads/ipa"), { method:"POST", body:form });
      if (!response.ok) throw new Error(`Upload failed (${response.status})`);
      const data = await response.json();
      state.uploaded = true; state.ipaUploadId = data.uploadId;
      $("ipaProgressText").textContent = "IPA uploaded"; $("ipaPercent").textContent = "100%"; $("ipaBar").style.width = "100%";
      $("ipaMeta").textContent = `${formatSize(file.size)} · Uploaded`;
      updateReady();
    } catch (e) { $("ipaProgressText").textContent = "Upload failed"; toast(e.message); }
  }
  $("browseIpa").addEventListener("click", () => $("ipaFile").click());
  $("ipaDrop").addEventListener("click", (e) => { if (e.target.id !== "browseIpa") $("ipaFile").click(); });
  $("ipaFile").addEventListener("change", e => { if(e.target.files[0]) showIpa(e.target.files[0]); });
  ["dragenter","dragover"].forEach(evt => $("ipaDrop").addEventListener(evt,e=>{e.preventDefault();$("ipaDrop").classList.add("dragover")}));
  ["dragleave","drop"].forEach(evt => $("ipaDrop").addEventListener(evt,e=>{e.preventDefault();$("ipaDrop").classList.remove("dragover")}));
  $("ipaDrop").addEventListener("drop", e => { const f=e.dataTransfer.files[0]; if(f) showIpa(f); });
  $("loadUrl").addEventListener("click", async () => {
    const url = $("ipaUrl").value.trim();
    if (!/^https?:\/\//i.test(url) || !/\.ipa(?:$|[?#])/i.test(url)) return toast("Enter a valid direct URL ending in .ipa.");
    if (!config.API_BASE_URL) return toast("Connect the backend before loading a remote IPA URL.");
    try {
      const r=await fetch(api("/api/uploads/ipa-url"),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url})});
      if(!r.ok) throw new Error("The server could not fetch this IPA URL.");
      const d=await r.json(); state.ipaUploadId=d.uploadId; state.ipa={name:d.filename||"remote-app.ipa",size:d.size||0}; state.uploaded=true;
      $("ipaName").textContent=state.ipa.name; $("ipaMeta").textContent="Downloaded by backend"; $("ipaCard").classList.remove("hidden"); $("ipaDrop").classList.add("hidden"); $("ipaProgress").classList.add("hidden"); updateReady();
    }catch(e){toast(e.message)}
  });
  $("p12File").addEventListener("change", e => {
    const f=e.target.files[0]; if(!f)return;
    if(!validExt(f,".p12")){e.target.value="";return toast("Please select a .p12 file only.");}
    state.p12=f; $("p12Label").textContent=f.name; $("passwordWrap").classList.remove("hidden"); updateReady();
  });
  $("mobileFile").addEventListener("change", e => {
    const f=e.target.files[0]; if(!f)return;
    if(!validExt(f,".mobileprovision")){e.target.value="";return toast("Please select a .mobileprovision file only.");}
    state.mobile=f; $("mobileLabel").textContent=f.name; updateReady();
  });
  $("togglePassword").addEventListener("click",()=>{const p=$("p12Password");p.type=p.type==="password"?"text":"password";$("togglePassword").textContent=p.type==="password"?"Show":"Hide"});
  document.querySelectorAll("[data-remove]").forEach(btn=>btn.addEventListener("click",()=>{state.ipa=null;state.uploaded=false;$("ipaFile").value="";$("ipaCard").classList.add("hidden");$("ipaProgress").classList.add("hidden");$("ipaDrop").classList.remove("hidden");updateReady()}));
  $("signButton").addEventListener("click", async () => {
    if(!state.ipa || !state.p12 || !state.mobile) return toast("Complete all three upload steps.");
    if(!state.uploaded) return toast("Wait until the IPA upload completes.");
    const form=new FormData();
    form.append("p12",state.p12); form.append("mobileprovision",state.mobile);
    form.append("p12Password",$("p12Password").value);
    form.append("ipaUploadId",state.ipaUploadId);
    const btn=$("signButton"); btn.disabled=true; btn.querySelector("span").textContent="Submitting…";
    try{
      const r=await fetch(api("/api/sign"),{method:"POST",body:form});
      if(!r.ok) throw new Error("Signing request failed.");
      const job=await r.json();
      if(!job.jobId) throw new Error("Backend did not return a signing job ID.");
      toast("Signing job submitted. Connect job-status polling to show completion.");
      btn.querySelector("span").textContent="Sign IPA"; updateReady();
    }catch(e){toast(e.message);btn.querySelector("span").textContent="Sign IPA";updateReady()}
  });
  $("copyLink").addEventListener("click",async()=>{const link=$("resultLink").textContent;try{await navigator.clipboard.writeText(link);toast("Link copied.")}catch{toast("Unable to copy link.")}});
  $("installButton").addEventListener("click",()=>toast("An authorized OTA installation manifest is required."));
  updateReady();
})();