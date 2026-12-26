
/* =========================================
   NEAARA
   COMMUNITY VIDEO MODULE
   YouTube Shorts-style flow: Camera -> Edit -> Add details.
   Design ek-i, colour theme onujayi bodlay.
========================================= */

(function () {
    "use strict";

    const Core = window.CMACommunityCore;
    if (!Core || !Core.db) {
        console.error("Community Core is not loaded.");
        return;
    }
    const db = Core.db;

    function esc(s) {
        return String(s ?? "").replace(/[&<>"']/g, function (c) {
            return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
        });
    }
    function notice(msg, type) {
        if (typeof Core.showNotice === "function") Core.showNotice(msg, type || "info");
        else if (typeof Core.notice === "function") Core.notice(msg);
    }
    function fmtTime(sec) {
        sec = Number(sec);
        if (!isFinite(sec) || sec < 0) sec = 0;
        sec = Math.round(sec);
        return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
    }
    function uid() { return "ov" + Math.random().toString(36).slice(2, 9); }
    function soundsApi() { return window.CMACommunitySounds || null; }

    // Filter = CSS filter, video-r upor playback-e boshe.
    const FILTERS = {
        none:   { label: "Normal", css: "" },
        vivid:  { label: "Vivid",  css: "saturate(1.6) contrast(1.12)" },
        warm:   { label: "Warm",   css: "sepia(0.32) saturate(1.35) brightness(1.03)" },
        cool:   { label: "Cool",   css: "saturate(0.9) brightness(1.07) contrast(1.03)" },
        mono:   { label: "Mono",   css: "grayscale(1)" },
        fade:   { label: "Fade",   css: "brightness(1.12) contrast(0.85) saturate(0.8)" }
    };
    const EFFECTS = {
        none:     { label: "None" },
        sparkle:  { label: "Sparkle" },
        rain:     { label: "Rain" },
        vignette: { label: "Vignette" }
    };
    const STICKERS = ["😀", "😍", "🔥", "❤️", "👍", "🎉", "⭐", "🌸", "😂", "🙌", "😎", "💜"];

    const IC = {
        x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
        back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        chevR: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        chevD: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        chevU: '<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        music: '<svg viewBox="0 0 24 24"><path d="M9 18V5l10-2v12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6.5" cy="18" r="2.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="16.5" cy="15" r="2.5" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
        sparkle: '<svg viewBox="0 0 24 24"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" fill="currentColor"/><path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2z" fill="currentColor"/></svg>',
        flip: '<svg viewBox="0 0 24 24"><path d="M4 9a8 8 0 0 1 14.9-3M20 15a8 8 0 0 1-14.9 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M18.5 2v4h-4M5.5 22v-4h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        timer: '<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 9v4l2.5 2.5M9 2h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
        speaker: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
        speakerOff: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16 9l5 6M21 9l-5 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
        pencil: '<svg viewBox="0 0 24 24"><path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
        globe: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 12h18M12 3c3 3.5 3 14 0 18M12 3c-3 3.5-3 14 0 18" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
        people: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.6a3.5 3.5 0 0 1 0 6.8M17.5 14.5a6.5 6.5 0 0 1 4 5.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
        pin: '<svg viewBox="0 0 24 24"><path d="M12 21s-7-6.1-7-11a7 7 0 0 1 14 0c0 4.9-7 11-7 11z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="10" r="2.5" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
        comment: '<svg viewBox="0 0 24 24"><path d="M21 12a8 8 0 0 1-8 8H4l2-3a8 8 0 1 1 15-5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
        search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16.5 16.5L21 21" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
        gallery: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="9" cy="10" r="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 18l5-5 3 3 4-4 4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
        smile: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="8.5" cy="10" r="1.3" fill="currentColor"/><circle cx="15.5" cy="10" r="1.3" fill="currentColor"/><path d="M8 14.5a5 5 0 0 0 8 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
        filters: '<svg viewBox="0 0 24 24"><circle cx="8" cy="9" r="5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="16" cy="9" r="5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="16" r="5" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
        thumb: '<svg viewBox="0 0 24 24"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    };

    // ================= STATE =================
    const S = {
        screen: null,          // 'camera' | 'edit' | 'details'
        flow: null,            // root overlay element
        stream: null,
        recorder: null,
        countTimer: null,
        chunks: [],
        recording: false,
        recStart: 0,
        recTimer: null,
        maxLen: 15,            // 15 / 60 sec
        mode: "short",         // 'video' | 'short' | 'post'
        facing: "user",
        timerSec: 0,           // 0 / 3 / 10
        speed: 1,              // 0.5 / 1 / 2
        filter: "none",
        effect: "none",
        sound: null,
        trySound: null,
        videoFile: null,
        videoUrl: null,
        duration: 0,
        muted: true,
        commentsOn: true,
        hideReactions: false,  // on = reaction count lukano
        _recSecs: 0,           // record kora video-r ashol second
        audience: "not-kids",  // 'kids' | 'not-kids'
        overlays: [],          // {id, kind:'text'|'sticker', text, x, y, size}
        caption: "",
        description: "",       // YouTube-style description
        thumbFile: null,       // custom thumbnail (File)
        thumbUrl: null,        // custom thumbnail preview object URL
        tags: [],              // {id, username, name}
        location: "",
        lastTool: "text",
        uploading: false,
    };

    function resetFlowState(keepSound) {
        if (S.videoUrl) { try { URL.revokeObjectURL(S.videoUrl); } catch (e) {} }
        stopCamera();
        S.screen = null;
        S.videoFile = null;
        S.videoUrl = null;
        S.duration = 0;
        S.filter = "none";
        S.effect = "none";
        S.overlays = [];
        S.caption = "";
        S.description = "";
        if (S.thumbUrl) { try { URL.revokeObjectURL(S.thumbUrl); } catch (e) {} }
        S.thumbFile = null;
        S.thumbUrl = null;
        S.tags = [];
        S.location = "";
        S.commentsOn = true;
        S.hideReactions = false;
        S._recSecs = 0;
        S.audience = "not-kids";
        S.muted = true;
        S.speed = 1;
        S.maxLen = 15;
        S.mode = "short";
        S.timerSec = 0;
        S.uploading = false;
        if (!keepSound) S.sound = null;
        S.trySound = null;
    }

    // ================= DRAFT (IndexedDB, device-e) =================
    const DB_NAME = "neaara-video-drafts";
    function idb() {
        return new Promise(function (resolve, reject) {
            const req = indexedDB.open(DB_NAME, 1);
            req.onupgradeneeded = function () {
                if (!req.result.objectStoreNames.contains("drafts")) {
                    req.result.createObjectStore("drafts");
                }
            };
            req.onsuccess = function () { resolve(req.result); };
            req.onerror = function () { reject(req.error); };
        });
    }
    async function saveDraft() {
        if (!S.videoFile) { notice("Age video nao, tarpor draft save hobe.", "error"); return; }
        try {
            const dbh = await idb();
            const tx = dbh.transaction("drafts", "readwrite");
            tx.objectStore("drafts").put({
                blob: S.videoFile,
                caption: S.caption,
                description: S.description,
                thumbFile: S.thumbFile,
                hideReactions: S.hideReactions,
                sound: S.sound ? { id: S.sound.id, title: S.sound.title } : null,
                overlays: S.overlays,
                filter: S.filter,
                effect: S.effect,
                commentsOn: S.commentsOn,
                audience: S.audience,
                tags: S.tags,
                location: S.location,
                savedAt: Date.now()
            }, "current");
            tx.oncomplete = function () { notice("Draft save hoise."); refreshDraftChip(); };
            tx.onerror = function () { notice("Draft save hoy nai.", "error"); };
        } catch (e) { notice("Draft save hoy nai.", "error"); }
    }
    async function loadDraft() {
        try {
            const dbh = await idb();
            return await new Promise(function (resolve) {
                const req = dbh.transaction("drafts", "readonly").objectStore("drafts").get("current");
                req.onsuccess = function () { resolve(req.result || null); };
                req.onerror = function () { resolve(null); };
            });
        } catch (e) { return null; }
    }
    async function clearDraft() {
        try {
            const dbh = await idb();
            dbh.transaction("drafts", "readwrite").objectStore("drafts").delete("current");
        } catch (e) {}
    }
    async function refreshDraftChip() {
        const chip = document.getElementById("cmaYtDraftChip");
        if (!chip) return;
        const d = await loadDraft();
        chip.hidden = !d;
        if (d) {
            const t = d.savedAt ? new Date(d.savedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
            chip.querySelector("span").textContent = "Draft ache" + (t ? " · " + t : "") + " — Resume";
        }
    }

    // ================= CAMERA =================
    async function startCamera() {
        stopCamera();
        const v = document.getElementById("cmaYtCamVideo");
        const nocam = document.getElementById("cmaYtCamNoCam");
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            if (nocam) nocam.hidden = false;
            return;
        }
        try {
            S.stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: S.facing, width: { ideal: 720 }, height: { ideal: 1280 } },
                audio: true
            });
            if (v) {
                v.srcObject = S.stream;
                v.style.filter = FILTERS[S.filter].css || "";
            }
            if (nocam) nocam.hidden = true;
        } catch (e) {
            if (nocam) nocam.hidden = false;
        }
    }
    function stopCamera() {
        if (S.countTimer) { clearInterval(S.countTimer); S.countTimer = null; }
        const cd = document.getElementById("cmaYtCamCount");
        if (cd) cd.hidden = true;
        if (S.recorder && S.recorder.state !== "inactive") { try { S.recorder.stop(); } catch (e) {} }
        if (S.recTimer) { clearInterval(S.recTimer); S.recTimer = null; }
        S.recording = false;
        if (S.stream) {
            S.stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} });
            S.stream = null;
        }
        const v = document.getElementById("cmaYtCamVideo");
        if (v) v.srcObject = null;
    }
    function pickMime() {
        const cands = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"];
        for (let i = 0; i < cands.length; i++) {
            try { if (window.MediaRecorder && MediaRecorder.isTypeSupported(cands[i])) return cands[i]; } catch (e) {}
        }
        return "";
    }
    function startRecording() {
        if (!S.stream || S.recording) return;
        const doStart = function () {
            try {
                S.chunks = [];
                const rec = new MediaRecorder(S.stream, pickMime() ? { mimeType: pickMime() } : undefined);
                rec.ondataavailable = function (e) { if (e.data && e.data.size) S.chunks.push(e.data); };
                rec.onstop = function () {
                    S._recSecs = (Date.now() - S.recStart) / 1000;
                    const type = rec.mimeType || "video/webm";
                    const blob = new Blob(S.chunks, { type: type });
                    const ext = type.indexOf("mp4") !== -1 ? "mp4" : "webm";
                    const file = new File([blob], "neaara-short." + ext, { type: type });
                    S.chunks = [];
                    openEdit(file);
                };
                rec.start(200);
                S.recorder = rec;
                S.recording = true;
                S.recStart = Date.now();
                updateRecUI();
                S.recTimer = setInterval(function () {
                    const el = (Date.now() - S.recStart) / 1000;
                    updateRecUI(el);
                    if (el >= S.maxLen) stopRecording();
                }, 200);
            } catch (e) { notice("Record shuru hoy nai.", "error"); }
        };
        if (S.timerSec > 0) {
            let n = S.timerSec;
            const cd = document.getElementById("cmaYtCamCount");
            if (cd) { cd.hidden = false; cd.textContent = n; }
            S.countTimer = setInterval(function () {
                n -= 1;
                if (n <= 0) {
                    clearInterval(S.countTimer);
                    S.countTimer = null;
                    if (cd) cd.hidden = true;
                    doStart();
                } else if (cd) cd.textContent = n;
            }, 1000);
        } else doStart();
    }
    function stopRecording() {
        if (S.recTimer) { clearInterval(S.recTimer); S.recTimer = null; }
        S.recording = false;
        updateRecUI();
        if (S.recorder && S.recorder.state !== "inactive") {
            try { S.recorder.stop(); } catch (e) {}
        }
    }
    function updateRecUI(el) {
        const btn = document.querySelector('[data-yt="cam-record"]');
        const time = document.getElementById("cmaYtCamRecTime");
        const bar = document.getElementById("cmaYtCamRecBar");
        const wrap = document.getElementById("cmaYtCamRec");
        if (!btn) return;
        btn.classList.toggle("rec", S.recording);
        const secs = el != null ? el : 0;
        if (wrap) wrap.hidden = !S.recording;
        if (time) time.textContent = fmtTime(secs);
        if (bar) bar.style.width = Math.min(100, (secs / S.maxLen) * 100) + "%";
    }

    // ================= SCREENS =================
    function soundLabel() {
        return S.sound ? S.sound.title : "Add sound";
    }
    function soundPillHTML() {
        return '<span class="cma-yt-sound-ico">' + IC.music + '</span>' +
            '<span class="cma-yt-sound-label">' + esc(soundLabel()) + '</span>';
    }
    function refreshSoundPills() {
        document.querySelectorAll(".cma-yt-sound-pill").forEach(function (b) {
            b.innerHTML = soundPillHTML();
        });
        syncTryBar();
    }
    // Try-this-sound bar: shudhu tokhon dekhabe jokhon kono
    // sound bechha hoy nai (pill-e ar bar-e ek-i sound duibar na).
    function syncTryBar() {
        const bar = document.getElementById("cmaYtTry");
        if (!bar) return;
        bar.hidden = !(S.trySound && !S.sound);
    }
    function pickSound() {
        const api = soundsApi();
        if (!api || typeof api.openSoundPicker !== "function") {
            notice("Sound library khula jay nai.", "error");
            return;
        }
        api.openSoundPicker({
            currentId: S.sound ? S.sound.id : null,
            onPick: function (s) {
                S.sound = s || null;
                refreshSoundPills();
            }
        });
    }
    async function loadTrySound() {
        const api = soundsApi();
        if (!api || typeof api.listTrendingSounds !== "function") return;
        try {
            const list = await api.listTrendingSounds(1);
            S.trySound = list && list[0] ? list[0] : null;
            const bar = document.getElementById("cmaYtTry");
            if (bar && S.trySound) {
                const t = bar.querySelector(".cma-yt-try-sub");
                if (t) t.textContent = String(S.trySound.title || "").slice(0, 40);
            }
            syncTryBar();
        } catch (e) {}
    }
    function openFlow() {
        closeFlow(true);
        const root = document.createElement("div");
        root.id = "cmaYtFlow";
        root.className = "cma-yt-flow";
        document.body.appendChild(root);
        S.flow = root;
        root.addEventListener("click", onFlowClick);
        root.addEventListener("input", onFlowInput);
        root.addEventListener("pointerdown", onPreviewPointerDown);
        root.addEventListener("pointermove", onPreviewPointerMove);
        root.addEventListener("pointerup", onPreviewPointerUp);
    }
    function closeFlow(silent) {
        stopCamera();
        if (S.flow) {
            try { S.flow.remove(); } catch (e) {}
            S.flow = null;
        }
        if (!silent) resetFlowState(false);
        else S.screen = null;
    }

    // ---- Screen 1: Camera (YouTube Shorts camera) ----
    function showCamera() {
        if (!S.flow) openFlow();
        stopCamera();
        S.screen = "camera";
        S.flow.innerHTML = `
            <div class="cma-yt-screen cma-yt-cam">
                <div class="cma-yt-cam-view">
                    <video id="cmaYtCamVideo" autoplay muted playsinline></video>
                    <div class="cma-yt-cam-nocam" id="cmaYtCamNoCam" hidden>
                        <p>Camera khula jay nai.</p>
                        <p class="cma-yt-cam-nocam-sub">Gallery theke video nao, ba browser-e camera permission dao.</p>
                    </div>
                    <div class="cma-yt-cam-count" id="cmaYtCamCount" hidden>3</div>
                    <div class="cma-yt-cam-rec" id="cmaYtCamRec" hidden>
                        <span class="cma-yt-cam-rec-dot"></span><span id="cmaYtCamRecTime">0:00</span>
                    </div>
                    <div class="cma-yt-cam-progress"><i id="cmaYtCamRecBar"></i></div>
                </div>
                <div class="cma-yt-top">
                    <button type="button" class="cma-yt-icon-btn" data-yt="close" aria-label="Close">${IC.x}</button>
                    <button type="button" class="cma-yt-sound-pill" data-yt="pick-sound">${soundPillHTML()}</button>
                    <button type="button" class="cma-yt-icon-btn cma-yt-spark" data-yt="cam-effects" aria-label="Effects">${IC.sparkle}</button>
                </div>
                <div class="cma-yt-try" id="cmaYtTry" hidden>
                    <span class="cma-yt-try-cover">♪</span>
                    <button type="button" class="cma-yt-try-text" data-yt="try-use">
                        <b>Try this sound</b><span class="cma-yt-try-sub"></span>
                    </button>
                    <button type="button" class="cma-yt-try-x" data-yt="try-dismiss" aria-label="Dismiss">${IC.x}</button>
                </div>
                <div class="cma-yt-rail" id="cmaYtCamRail">
                    <button type="button" class="cma-yt-rail-btn" data-yt="cam-flip">${IC.flip}<span>Flip</span></button>
                    <button type="button" class="cma-yt-rail-btn" data-yt="cam-timer">${IC.timer}<span id="cmaYtTimerLabel">${S.timerSec ? S.timerSec + "s" : "Timer"}</span></button>
                    <button type="button" class="cma-yt-rail-btn" data-yt="cam-len"><span class="cma-yt-rail-big" id="cmaYtLenLabel">${S.maxLen}s</span></button>
                    <button type="button" class="cma-yt-rail-btn" data-yt="cam-effects">${IC.sparkle}<span>Effects</span></button>
                    <button type="button" class="cma-yt-rail-btn" data-yt="cam-speed"><span class="cma-yt-rail-big" id="cmaYtSpeedLabel">${S.speed}x</span></button>
                    <button type="button" class="cma-yt-rail-btn cma-yt-rail-chev" data-yt="cam-collapse">${IC.chevD}</button>
                </div>
                <div class="cma-yt-cam-bottom">
                    <button type="button" class="cma-yt-add" data-yt="cam-gallery">${IC.gallery}<span>Add</span></button>
                    <button type="button" class="cma-yt-record" data-yt="cam-record" aria-label="Record"></button>
                </div>
                <div class="cma-yt-tabs">
                    <button type="button" data-yt="tab-video" class="${S.mode === "video" ? "on" : ""}">Video</button>
                    <button type="button" data-yt="tab-short" class="${S.mode === "short" ? "on" : ""}">Short</button>
                    <button type="button" data-yt="tab-live">Live</button>
                    <button type="button" data-yt="tab-post">Post</button>
                </div>
                <button type="button" class="cma-yt-draft-chip" id="cmaYtDraftChip" data-yt="draft-resume" hidden><span></span></button>
                <input type="file" id="cmaYtGalleryInput" accept="video/mp4,video/webm,video/quicktime" hidden>
                <div class="cma-yt-sheet" id="cmaYtSheet" hidden></div>
            </div>`;
        startCamera();
        loadTrySound();
        refreshDraftChip();
    }

    // ---- Screen 2: Edit / preview ----
    function openEdit(file) {
        if (!file) return;
        if (!file.type || !file.type.startsWith("video/")) {
            notice("Shudhu MP4, WEBM ba MOV video deya jabe.", "error");
            return;
        }
        if (file.size > 50 * 1024 * 1024) {
            notice("Video 50 MB-er beshi hote parbe na.", "error");
            return;
        }
        stopCamera();
        if (S.videoUrl) { try { URL.revokeObjectURL(S.videoUrl); } catch (e) {} }
        S.videoFile = file;
        S.videoUrl = URL.createObjectURL(file);
        S.duration = 0;
        S.screen = "edit";
        renderEdit();
    }
    function renderEdit() {
        if (!S.flow) openFlow();
        S.screen = "edit";
        S.flow.innerHTML = `
            <div class="cma-yt-screen cma-yt-edit">
                <div class="cma-yt-preview" id="cmaYtPreview">
                    <video id="cmaYtEditVideo" src="${S.videoUrl}" loop playsinline ${S.muted ? "muted" : ""} style="filter:${FILTERS[S.filter].css || "none"}"></video>
                    <div class="cma-yt-effect ${S.effect !== "none" ? "cma-yt-effect-" + S.effect : ""}" id="cmaYtEffect"></div>
                    <div class="cma-yt-overlays" id="cmaYtOverlays"></div>
                    <div class="cma-yt-pause" id="cmaYtPause" hidden>❚❚</div>
                </div>
                <div class="cma-yt-top">
                    <button type="button" class="cma-yt-icon-btn" data-yt="edit-back" aria-label="Back">${IC.back}</button>
                    <button type="button" class="cma-yt-sound-pill" data-yt="pick-sound">${soundPillHTML()}</button>
                    <button type="button" class="cma-yt-icon-btn" data-yt="edit-mute" aria-label="Sound on/off">${S.muted ? IC.speakerOff : IC.speaker}</button>
                </div>
                <div class="cma-yt-rail" id="cmaYtEditRail">
                    <button type="button" class="cma-yt-rail-btn" data-yt="tool-text"><span class="cma-yt-rail-aa">Aa</span><span>Text</span></button>
                    <button type="button" class="cma-yt-rail-btn" data-yt="tool-effects">${IC.sparkle}<span>Effects</span></button>
                    <button type="button" class="cma-yt-rail-btn" data-yt="tool-filters">${IC.filters}<span>Filters</span></button>
                    <button type="button" class="cma-yt-rail-btn" data-yt="tool-stickers">${IC.smile}<span>Stickers</span></button>
                    <button type="button" class="cma-yt-rail-btn" data-yt="tool-comments">${IC.comment}<span>Comments</span></button>
                    <button type="button" class="cma-yt-rail-btn cma-yt-rail-chev" data-yt="edit-collapse">${IC.chevD}</button>
                </div>
                <button type="button" class="cma-yt-swipe" data-yt="swipe-edit"><span>${IC.chevU}</span>Swipe up to edit</button>
                <div class="cma-yt-bottom-bar">
                    <button type="button" class="cma-yt-edit-btn" data-yt="edit-open-tools">Edit</button>
                    <button type="button" class="cma-yt-next-btn" data-yt="edit-next">Next</button>
                </div>
                <div class="cma-yt-sheet" id="cmaYtSheet" hidden></div>
            </div>`;
        renderOverlays();
        const v = document.getElementById("cmaYtEditVideo");
        if (v) {
            v.playbackRate = S.speed;
            v.addEventListener("loadedmetadata", function () { if (isFinite(v.duration)) S.duration = v.duration; else if (S._recSecs) S.duration = S._recSecs; });
            v.play().catch(function () {});
            v.addEventListener("click", function () { togglePreviewPlay(); });
        }
        bindSwipeUp();
    }
    function togglePreviewPlay() {
        const v = document.getElementById("cmaYtEditVideo");
        const p = document.getElementById("cmaYtPause");
        if (!v) return;
        if (v.paused) { v.play().catch(function () {}); if (p) p.hidden = true; }
        else { v.pause(); if (p) p.hidden = false; }
    }
    function renderOverlays() {
        const host = document.getElementById("cmaYtOverlays");
        if (!host) return;
        host.innerHTML = S.overlays.map(function (o) {
            const cls = o.kind === "sticker" ? "cma-yt-ov-sticker" : "cma-yt-ov-text";
            return '<span class="cma-yt-ov ' + cls + '" data-ov-id="' + o.id + '" style="left:' + o.x + '%;top:' + o.y + ';font-size:' + o.size + 'px">' +
                esc(o.text) + '<i class="cma-yt-ov-x" data-yt="ov-remove" data-ov-id="' + o.id + '">×</i></span>';
        }).join("");
    }
    function applyFilterToPreview() {
        const v = document.getElementById("cmaYtEditVideo");
        if (v) v.style.filter = FILTERS[S.filter].css || "none";
        const cv = document.getElementById("cmaYtCamVideo");
        if (cv) cv.style.filter = FILTERS[S.filter].css || "none";
    }
    function applyEffectToPreview() {
        const el = document.getElementById("cmaYtEffect");
        if (el) el.className = "cma-yt-effect" + (S.effect !== "none" ? " cma-yt-effect-" + S.effect : "");
    }
    function bindSwipeUp() {
        const prev = document.getElementById("cmaYtPreview");
        if (!prev) return;
        let y0 = null;
        prev.addEventListener("touchstart", function (e) { y0 = e.touches[0].clientY; }, { passive: true });
        prev.addEventListener("touchend", function (e) {
            if (y0 == null) return;
            const dy = e.changedTouches[0].clientY - y0;
            y0 = null;
            if (dy < -50) openToolSheet(S.lastTool || "text");
        }, { passive: true });
    }

    // ================= SHEETS (bottom panel) =================
    function openSheet(html) {
        const sh = document.getElementById("cmaYtSheet");
        if (!sh) return;
        sh.innerHTML = '<div class="cma-yt-sheet-backdrop" data-yt="sheet-close"></div><div class="cma-yt-sheet-card">' + html + '</div>';
        sh.hidden = false;
    }
    function closeSheet() {
        const sh = document.getElementById("cmaYtSheet");
        if (sh) { sh.hidden = true; sh.innerHTML = ""; }
    }
    function sheetHead(title) {
        return '<div class="cma-yt-sheet-head"><span>' + esc(title) + '</span><button type="button" class="cma-yt-sheet-x" data-yt="sheet-close" aria-label="Close">' + IC.x + '</button></div>';
    }
    function openToolSheet(tool) {
        S.lastTool = tool;
        if (tool === "text") {
            const list = S.overlays.filter(function (o) { return o.kind === "text"; }).map(function (o) {
                return '<div class="cma-yt-text-row"><span>' + esc(o.text) + '</span><button type="button" data-yt="ov-remove" data-ov-id="' + o.id + '">Remove</button></div>';
            }).join("");
            openSheet(sheetHead("Add text") +
                '<div class="cma-yt-text-add"><input type="text" id="cmaYtTextInput" placeholder="Video-te lekho" maxlength="80"><button type="button" data-yt="text-add">Add</button></div>' +
                (list || '<p class="cma-yt-sheet-hint">Lekha video-r upore boshbe — tene sorao jabe.</p>'));
            const inp = document.getElementById("cmaYtTextInput");
            if (inp) inp.focus();
        } else if (tool === "effects" || tool === "filters") {
            openEffectsSheet();
        } else if (tool === "stickers") {
            openSheet(sheetHead("Stickers") + '<div class="cma-yt-emoji-grid">' +
                STICKERS.map(function (e) {
                    return '<button type="button" data-yt="sticker-pick" data-emoji="' + e + '">' + e + '</button>';
                }).join("") + '</div><p class="cma-yt-sheet-hint">Sticker video-r upore boshbe — tene sorao jabe.</p>');
        } else if (tool === "comments") {
            openSheet(sheetHead("Comments") +
                '<button type="button" class="cma-yt-toggle-row" data-yt="comments-toggle"><span>Allow comments</span><i class="cma-yt-toggle' + (S.commentsOn ? " on" : "") + '"></i></button>' +
                '<p class="cma-yt-sheet-hint">Off korle ei Short-e keu comment korte parbe na.</p>');
        }
    }
    // Effects + Filters ek sheet-e: upore Effects, niche Filters.
    function openEffectsSheet() {
        S.lastTool = "effects";
        openSheet(sheetHead("Effects") +
            '<p class="cma-yt-sheet-sec">Effects</p><div class="cma-yt-grid">' +
            Object.keys(EFFECTS).map(function (id) {
                return '<button type="button" class="cma-yt-grid-item' + (S.effect === id ? " on" : "") + '" data-yt="effect-pick" data-effect="' + id + '"><span class="cma-yt-grid-sw cma-yt-grid-sw-' + id + '"></span>' + esc(EFFECTS[id].label) + '</button>';
            }).join("") + '</div>' +
            '<p class="cma-yt-sheet-sec">Filters</p><div class="cma-yt-grid">' +
            Object.keys(FILTERS).map(function (id) {
                return '<button type="button" class="cma-yt-grid-item' + (S.filter === id ? " on" : "") + '" data-yt="filter-pick" data-filter="' + id + '"><span class="cma-yt-grid-sw cma-yt-grid-sw-filter" style="filter:' + (FILTERS[id].css || "none") + '"></span>' + esc(FILTERS[id].label) + '</button>';
            }).join("") + '</div>');
    }
    // Thumbnail sheet: pencil-e tap korle custom upload / video frame.
    function openThumbSheet() {
        openSheet(sheetHead("Thumbnail") +
            '<button type="button" class="cma-yt-radio-row' + (S.thumbFile ? " on" : "") + '" data-yt="thumb-upload"><span>Upload custom thumbnail</span><i></i></button>' +
            '<button type="button" class="cma-yt-radio-row' + (!S.thumbFile ? " on" : "") + '" data-yt="thumb-frame"><span>Use video frame</span><i></i></button>' +
            '<p class="cma-yt-sheet-hint">Custom thumbnail: JPG / PNG / WEBP, 5MB-er niche.</p>');
    }
    function setCustomThumb(file) {
        if (!file) return;
        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) { notice("Shudhu JPG, PNG ba WEBP chhobi cholbe.", "error"); return; }
        if (file.size > 5 * 1024 * 1024) { notice("Thumbnail 5MB-er niche hote hobe.", "error"); return; }
        if (S.thumbUrl) { try { URL.revokeObjectURL(S.thumbUrl); } catch (e) {} }
        S.thumbFile = file;
        S.thumbUrl = URL.createObjectURL(file);
        const img = document.getElementById("cmaYtThumbImg");
        const tv = document.getElementById("cmaYtThumbVideo");
        if (img) { img.src = S.thumbUrl; img.hidden = false; }
        if (tv) tv.hidden = true;
        closeSheet();
        notice("Custom thumbnail bechhe neya hoise.");
    }
    function clearCustomThumb() {
        if (S.thumbUrl) { try { URL.revokeObjectURL(S.thumbUrl); } catch (e) {} }
        S.thumbFile = null;
        S.thumbUrl = null;
        const img = document.getElementById("cmaYtThumbImg");
        const tv = document.getElementById("cmaYtThumbVideo");
        if (img) { img.hidden = true; img.removeAttribute("src"); }
        if (tv) tv.hidden = false;
    }
    function openVisibilitySheet() {
        openSheet(sheetHead("Visibility") +
            '<button type="button" class="cma-yt-radio-row on" data-yt="visibility-pick" data-vis="public"><span>' + IC.globe + ' Public</span><i></i></button>' +
            '<p class="cma-yt-sheet-hint">Neaara-te shob post Public — shobai dekhte parbe.</p>');
    }
    function openAudienceSheet() {
        openSheet(sheetHead("Select audience") +
            '<button type="button" class="cma-yt-radio-row' + (S.audience === "not-kids" ? " on" : "") + '" data-yt="audience-pick" data-aud="not-kids"><span>No, it\'s not made for kids</span><i></i></button>' +
            '<button type="button" class="cma-yt-radio-row' + (S.audience === "kids" ? " on" : "") + '" data-yt="audience-pick" data-aud="kids"><span>Yes, it\'s made for kids</span><i></i></button>' +
            '<p class="cma-yt-sheet-hint">Video bachchader jonno banano hole "Yes" bechho.</p>');
    }
    async function openTagSheet() {
        openSheet(sheetHead("Tag people") +
            '<label class="cma-yt-search">' + IC.search + '<input type="search" id="cmaYtTagSearch" placeholder="Search people" autocomplete="off"></label>' +
            '<div class="cma-yt-tag-chips" id="cmaYtTagChips">' + tagChipsHTML() + '</div>' +
            '<div class="cma-yt-tag-list" id="cmaYtTagList"><p class="cma-yt-sheet-hint">Khujchhi…</p></div>');
        renderTagResults(await searchTagPeople(""));
    }
    function tagChipsHTML() {
        return S.tags.map(function (t) {
            return '<span class="cma-yt-chip">@' + esc(t.username || t.name) + ' <button type="button" data-yt="tag-remove" data-tag-id="' + esc(t.id) + '">×</button></span>';
        }).join("");
    }
    async function searchTagPeople(q) {
        const Feed = window.CMACommunityFeed;
        if (Feed && typeof Feed.searchTagPeople === "function") {
            try { return await Feed.searchTagPeople(q) || []; } catch (e) {}
        }
        try {
            const me = typeof Core.getCurrentUser === "function" ? Core.getCurrentUser() : null;
            let query = db.from("cma_community_profiles").select("user_id,username,full_name").limit(20);
            if (q) query = query.or("username.ilike.%" + q + "%,full_name.ilike.%" + q + "%");
            const { data } = await query;
            return (data || []).filter(function (p) { return !me || p.user_id !== me.id; })
                .map(function (p) { return { user_id: p.user_id, username: p.username, full_name: p.full_name }; });
        } catch (e) { return []; }
    }
    function renderTagResults(list) {
        const host = document.getElementById("cmaYtTagList");
        if (!host) return;
        if (!list || !list.length) {
            host.innerHTML = '<p class="cma-yt-sheet-hint">Keu paoa jay nai.</p>';
            return;
        }
        host.innerHTML = list.map(function (p) {
            const id = p.user_id || p.id;
            const picked = S.tags.some(function (t) { return t.id === id; });
            return '<button type="button" class="cma-yt-tag-row' + (picked ? " on" : "") + '" data-yt="tag-pick" data-tag-id="' + esc(id) + '" data-tag-user="' + esc(p.username || "") + '" data-tag-name="' + esc(p.full_name || p.username || "") + '">' +
                '<span class="cma-yt-tag-av">' + esc(String(p.full_name || p.username || "M").slice(0, 1).toUpperCase()) + '</span>' +
                '<span>' + esc(p.full_name || p.username || "Member") + (p.username ? ' <small>@' + esc(p.username) + '</small>' : "") + '</span>' +
                '<i>' + (picked ? "✓" : "") + '</i></button>';
        }).join("");
    }
    function openCheckInSheet() {
        openSheet(sheetHead("Check in") +
            '<div class="cma-yt-text-add"><input type="text" id="cmaYtPlaceInput" placeholder="Jaygar naam likho" maxlength="80" value="' + esc(S.location) + '"><button type="button" data-yt="checkin-save">Save</button></div>' +
            '<p class="cma-yt-sheet-hint">Post-e jaygar naam dekhabe.</p>');
        const inp = document.getElementById("cmaYtPlaceInput");
        if (inp) inp.focus();
    }

    // ---- Screen 3: Add details ----
    function showDetails() {
        if (!S.flow) openFlow();
        S.screen = "details";
        S.flow.innerHTML = `
            <div class="cma-yt-screen cma-yt-details">
                <div class="cma-yt-details-head">
                    <button type="button" class="cma-yt-icon-btn" data-yt="details-back" aria-label="Back">${IC.back}</button>
                    <span>Add details</span>
                    <span class="cma-yt-head-spacer"></span>
                </div>
                <div class="cma-yt-details-body">
                    <div class="cma-yt-thumb-row">
                        <div class="cma-yt-thumb">
                            <video id="cmaYtThumbVideo" src="${esc(S.videoUrl || "")}" muted preload="metadata" playsinline></video>
                            <img class="cma-yt-thumb-img" id="cmaYtThumbImg" alt="" hidden>
                            <span class="cma-yt-thumb-dur" id="cmaYtThumbDur">${fmtTime(S.duration)}</span>
                            <button type="button" class="cma-yt-thumb-edit" data-yt="details-thumb-edit" aria-label="Thumbnail">${IC.pencil}</button>
                        </div>
                        <textarea id="cmaYtCaption" placeholder="Caption your Short" maxlength="500">${esc(S.caption)}</textarea>
                    </div>
                    <label class="cma-yt-desc-field">
                        <span class="cma-yt-desc-label">Description</span>
                        <textarea id="cmaYtDesc" rows="3" placeholder="Describe your Short..." maxlength="5000">${esc(S.description || "")}</textarea>
                    </label>
                    <button type="button" class="cma-yt-row" data-yt="details-visibility">
                        <span class="cma-yt-row-ico">${IC.globe}</span>
                        <span class="cma-yt-row-text"><small>Visibility</small><b>Public</b></span>
                        <span class="cma-yt-row-chev">${IC.chevR}</span>
                    </button>
                    <button type="button" class="cma-yt-row" data-yt="details-audience">
                        <span class="cma-yt-row-ico">${IC.people}</span>
                        <span class="cma-yt-row-text"><b>Select audience</b><small id="cmaYtAudLabel">${S.audience === "kids" ? "Made for kids" : "Not made for kids"}</small></span>
                        <span class="cma-yt-row-chev">${IC.chevR}</span>
                    </button>
                    <button type="button" class="cma-yt-showmore" data-yt="details-showmore">Show more ${IC.chevD}</button>
                    <div class="cma-yt-more" id="cmaYtMore" hidden>
                        <button type="button" class="cma-yt-row" data-yt="details-tag">
                            <span class="cma-yt-row-ico">${IC.people}</span>
                            <span class="cma-yt-row-text"><b>Tag people</b><small id="cmaYtTagLabel">${S.tags.length ? S.tags.map(function (t) { return "@" + esc(t.username || t.name || ""); }).join(", ") : "Keu tag kora hoy nai"}</small></span>
                            <span class="cma-yt-row-chev">${IC.chevR}</span>
                        </button>
                        <button type="button" class="cma-yt-row" data-yt="details-checkin">
                            <span class="cma-yt-row-ico">${IC.pin}</span>
                            <span class="cma-yt-row-text"><b>Check in</b><small id="cmaYtPlaceLabel">${S.location ? esc(S.location) : "Jayga jog koro"}</small></span>
                            <span class="cma-yt-row-chev">${IC.chevR}</span>
                        </button>
                        <button type="button" class="cma-yt-row" data-yt="details-comments">
                            <span class="cma-yt-row-ico">${IC.comment}</span>
                            <span class="cma-yt-row-text"><b>Comments</b><small>${S.commentsOn ? "On" : "Off"}</small></span>
                            <i class="cma-yt-toggle${S.commentsOn ? " on" : ""}"></i>
                        </button>
                        <button type="button" class="cma-yt-row" data-yt="details-hide-reactions">
                            <span class="cma-yt-row-ico">${IC.thumb}</span>
                            <span class="cma-yt-row-text"><b>Hide reaction</b><small>${S.hideReactions ? "Reaction count lukano" : "Reaction count dekhabe"}</small></span>
                            <i class="cma-yt-toggle${S.hideReactions ? " on" : ""}"></i>
                        </button>
                        <p class="cma-yt-coppa">Regardless of your location, you're legally required to comply with the Children's Online Privacy Protection Act (COPPA) and/or other laws. You're required to tell us whether your videos are made for kids.</p>
                    </div>
                </div>
                <div class="cma-yt-details-foot">
                    <button type="button" class="cma-yt-draft-btn" data-yt="details-draft">Save draft</button>
                    <button type="button" class="cma-yt-upload-btn" data-yt="details-upload">Upload Short</button>
                </div>
                <input type="file" id="cmaYtThumbInput" accept="image/*" hidden>
                <div class="cma-yt-sheet" id="cmaYtSheet" hidden></div>
            </div>`;
        if (S.thumbUrl) {
            const img0 = document.getElementById("cmaYtThumbImg");
            const tv0 = document.getElementById("cmaYtThumbVideo");
            if (img0) { img0.src = S.thumbUrl; img0.hidden = false; }
            if (tv0) tv0.hidden = true;
        }
        const tv = document.getElementById("cmaYtThumbVideo");
        if (tv) {
            tv.addEventListener("loadedmetadata", function () {
                if (isFinite(tv.duration)) S.duration = tv.duration;
                else if (S._recSecs) S.duration = S._recSecs;
                const d = document.getElementById("cmaYtThumbDur");
                if (d) d.textContent = fmtTime(S.duration);
            });
        }
    }
    function refreshDetailsLabels() {
        const aud = document.getElementById("cmaYtAudLabel");
        if (aud) aud.textContent = S.audience === "kids" ? "Made for kids" : "Not made for kids";
        const tag = document.getElementById("cmaYtTagLabel");
        if (tag) tag.textContent = S.tags.length ? S.tags.map(function (t) { return "@" + (t.username || t.name); }).join(", ") : "Keu tag kora hoy nai";
        const pl = document.getElementById("cmaYtPlaceLabel");
        if (pl) pl.textContent = S.location || "Jayga jog koro";
    }

    // ================= UPLOAD =================
    async function uploadShort() {
        if (S.uploading || !S.videoFile) return;
        const capEl = document.getElementById("cmaYtCaption");
        S.caption = capEl ? String(capEl.value || "").trim() : S.caption;
        const descEl = document.getElementById("cmaYtDesc");
        S.description = descEl ? String(descEl.value || "").trim() : S.description;
        const Main = window.CMACommunityMain;
        if (!Main || typeof Main.createPost !== "function") {
            notice("Upload kora jay nai — abar cheshta koro.", "error");
            return;
        }
        S.uploading = true;
        const btn = document.querySelector('[data-yt="details-upload"]');
        if (btn) { btn.disabled = true; btn.textContent = "Upload hochhe…"; }
        let ok = false;
        try {
            ok = await Main.createPost(
                S.caption,
                null,
                S.videoFile,
                S.tags.map(function (t) { return t.id; }),
                S.location || null,
                S.sound ? S.sound.id : null,
                {
                    overlays: S.overlays,
                    filter: S.filter,
                    effect: S.effect,
                    commentsOn: S.commentsOn,
                    madeForKids: S.audience === "kids",
                    description: S.description,
                    thumbBlob: S.thumbFile,
                    hideReactions: S.hideReactions
                }
            );
        } catch (e) { ok = false; }
        if (ok) {
            await clearDraft();
            const wasFlow = S.flow;
            closeFlow(false);
            const Feed = window.CMACommunityFeed;
            if (Feed && typeof Feed.closeCreatePost === "function") {
                try { Feed.closeCreatePost(true); } catch (e) {}
            }
            if (wasFlow) notice("Short upload hoise.");
        } else {
            S.uploading = false;
            if (btn) { btn.disabled = false; btn.textContent = "Upload Short"; }
            notice("Upload hoy nai — abar cheshta koro.", "error");
        }
    }

    // ================= CLICK DELEGATION =================
    function onFlowClick(event) {
        const btn = event.target.closest("[data-yt]");
        if (!btn) return;
        const act = btn.getAttribute("data-yt");

        if (act === "close") { closeFlow(false); return; }
        if (act === "sheet-close") { closeSheet(); return; }
        if (act === "pick-sound") { pickSound(); return; }

        if (act === "try-use") {
            if (S.trySound) { S.sound = S.trySound; refreshSoundPills(); notice("Sound bechhe neya hoise: " + S.trySound.title); }
            return;
        }
        if (act === "try-dismiss") { const bar = document.getElementById("cmaYtTry"); if (bar) bar.hidden = true; return; }

        // Camera
        if (act === "cam-gallery") { const inp = document.getElementById("cmaYtGalleryInput"); if (inp) inp.click(); return; }
        if (act === "cam-record") { if (S.recording) stopRecording(); else startRecording(); return; }
        if (act === "cam-flip") {
            S.facing = S.facing === "user" ? "environment" : "user";
            startCamera();
            return;
        }
        if (act === "cam-timer") {
            S.timerSec = S.timerSec === 0 ? 3 : S.timerSec === 3 ? 10 : 0;
            const l = document.getElementById("cmaYtTimerLabel");
            if (l) l.textContent = S.timerSec ? S.timerSec + "s" : "Timer";
            return;
        }
        if (act === "cam-len") {
            S.maxLen = S.maxLen === 15 ? 60 : 15;
            const l = document.getElementById("cmaYtLenLabel");
            if (l) l.textContent = S.maxLen + "s";
            return;
        }
        if (act === "cam-speed") {
            S.speed = S.speed === 1 ? 2 : S.speed === 2 ? 0.5 : 1;
            const l = document.getElementById("cmaYtSpeedLabel");
            if (l) l.textContent = S.speed + "x";
            return;
        }
        if (act === "cam-effects") { openEffectsSheet(); return; }
        if (act === "cam-collapse") {
            const rail = document.getElementById("cmaYtCamRail");
            if (rail) rail.classList.toggle("collapsed");
            return;
        }
        if (act === "tab-video") { S.mode = "video"; S.maxLen = 60; syncCamTabs(); return; }
        if (act === "tab-short") { S.mode = "short"; S.maxLen = 15; syncCamTabs(); return; }
        if (act === "tab-live") { notice("Live streaming ekhono Neaara-te asheni.", "info"); return; }
        if (act === "tab-post") { closeFlow(false); return; }
        if (act === "draft-resume") { resumeDraft(); return; }

        // Edit
        if (act === "edit-back") { showCamera(); return; }
        if (act === "edit-mute") {
            S.muted = !S.muted;
            const v = document.getElementById("cmaYtEditVideo");
            if (v) v.muted = S.muted;
            btn.innerHTML = S.muted ? IC.speakerOff : IC.speaker;
            return;
        }
        if (act === "tool-text") { openToolSheet("text"); return; }
        if (act === "tool-effects") { openEffectsSheet(); return; }
        if (act === "tool-filters") { openEffectsSheet(); return; }
        if (act === "tool-stickers") { openToolSheet("stickers"); return; }
        if (act === "tool-comments") { openToolSheet("comments"); return; }
        if (act === "edit-collapse") {
            const rail = document.getElementById("cmaYtEditRail");
            if (rail) rail.classList.toggle("collapsed");
            return;
        }
        if (act === "edit-open-tools" || act === "swipe-edit") { openToolSheet(S.lastTool || "text"); return; }
        if (act === "edit-next") { showDetails(); return; }

        // Tool sheet actions
        if (act === "text-add") {
            const inp = document.getElementById("cmaYtTextInput");
            const val = inp ? String(inp.value || "").trim() : "";
            if (!val) return;
            S.overlays.push({ id: uid(), kind: "text", text: val, x: 50, y: 30, size: 22 });
            renderOverlays();
            openToolSheet("text");
            return;
        }
        if (act === "ov-remove") {
            const id = btn.getAttribute("data-ov-id");
            S.overlays = S.overlays.filter(function (o) { return o.id !== id; });
            renderOverlays();
            if (document.getElementById("cmaYtTextInput")) openToolSheet("text");
            return;
        }
        if (act === "effect-pick") {
            S.effect = btn.getAttribute("data-effect") || "none";
            applyEffectToPreview();
            openEffectsSheet();
            return;
        }
        if (act === "filter-pick") {
            S.filter = btn.getAttribute("data-filter") || "none";
            applyFilterToPreview();
            openEffectsSheet();
            return;
        }
        if (act === "sticker-pick") {
            const e = btn.getAttribute("data-emoji") || "⭐";
            S.overlays.push({ id: uid(), kind: "sticker", text: e, x: 50, y: 50, size: 40 });
            renderOverlays();
            return;
        }
        if (act === "comments-toggle") {
            S.commentsOn = !S.commentsOn;
            openToolSheet("comments");
            refreshDetailsLabels();
            return;
        }

        // Details
        if (act === "details-back") { renderEdit(); return; }
        if (act === "details-thumb-edit") { openThumbSheet(); return; }
        if (act === "thumb-upload") { const inp = document.getElementById("cmaYtThumbInput"); if (inp) inp.click(); return; }
        if (act === "thumb-frame") { clearCustomThumb(); closeSheet(); return; }
        if (act === "details-visibility") { openVisibilitySheet(); return; }
        if (act === "details-audience") { openAudienceSheet(); return; }
        if (act === "visibility-pick") { closeSheet(); return; }
        if (act === "audience-pick") {
            S.audience = btn.getAttribute("data-aud") || "not-kids";
            refreshDetailsLabels();
            openAudienceSheet();
            return;
        }
        if (act === "details-showmore") {
            const more = document.getElementById("cmaYtMore");
            if (more) {
                more.hidden = !more.hidden;
                const open = !more.hidden;
                btn.classList.toggle("open", open);
                if (open) {
                    more.after(btn);  // khulle button niche jabe (Hide reaction-er pore)
                    btn.innerHTML = "Show less " + IC.chevD;
                } else {
                    more.before(btn);  // bondho korle ager jaigai fire ashbe
                    btn.innerHTML = "Show more " + IC.chevD;
                }
            }
            return;
        }
        if (act === "details-tag") { openTagSheet(); return; }
        if (act === "tag-pick") {
            const id = btn.getAttribute("data-tag-id");
            const i = S.tags.findIndex(function (t) { return t.id === id; });
            if (i !== -1) S.tags.splice(i, 1);
            else S.tags.push({ id: id, username: btn.getAttribute("data-tag-user") || "", name: btn.getAttribute("data-tag-name") || "" });
            const chips = document.getElementById("cmaYtTagChips");
            if (chips) chips.innerHTML = tagChipsHTML();
            btn.classList.toggle("on", i === -1);
            btn.querySelector("i").textContent = i === -1 ? "✓" : "";
            refreshDetailsLabels();
            return;
        }
        if (act === "tag-remove") {
            const id = btn.getAttribute("data-tag-id");
            S.tags = S.tags.filter(function (t) { return t.id !== id; });
            const chips = document.getElementById("cmaYtTagChips");
            if (chips) chips.innerHTML = tagChipsHTML();
            refreshDetailsLabels();
            return;
        }
        if (act === "details-checkin") { openCheckInSheet(); return; }
        if (act === "checkin-save") {
            const inp = document.getElementById("cmaYtPlaceInput");
            S.location = inp ? String(inp.value || "").trim() : "";
            refreshDetailsLabels();
            closeSheet();
            return;
        }
        if (act === "details-comments") {
            S.commentsOn = !S.commentsOn;
            btn.querySelector(".cma-yt-toggle").classList.toggle("on", S.commentsOn);
            const small = btn.querySelector(".cma-yt-row-text small");
            if (small) small.textContent = S.commentsOn ? "On" : "Off";
            return;
        }
        if (act === "details-hide-reactions") {
            S.hideReactions = !S.hideReactions;
            btn.querySelector(".cma-yt-toggle").classList.toggle("on", S.hideReactions);
            const small = btn.querySelector(".cma-yt-row-text small");
            if (small) small.textContent = S.hideReactions ? "Reaction count lukano" : "Reaction count dekhabe";
            return;
        }
        if (act === "details-draft") { saveDraft(); return; }
        if (act === "details-upload") { uploadShort(); return; }
    }
    function syncCamTabs() {
        const len = document.getElementById("cmaYtLenLabel");
        if (len) len.textContent = S.maxLen + "s";
        document.querySelectorAll(".cma-yt-tabs [data-yt^='tab-']").forEach(function (t) {
            t.classList.toggle("on", (t.getAttribute("data-yt") === "tab-video" && S.mode === "video") || (t.getAttribute("data-yt") === "tab-short" && S.mode === "short"));
        });
    }
    function onFlowInput(event) {
        const t = event.target;
        if (t.id === "cmaYtCaption") S.caption = String(t.value || "");
        if (t.id === "cmaYtDesc") S.description = String(t.value || "");
        if (t.id === "cmaYtGalleryInput") return;
        if (t.id === "cmaYtTagSearch") {
            const q = String(t.value || "").trim();
            clearTimeout(t._ytTimer);
            t._ytTimer = setTimeout(async function () {
                renderTagResults(await searchTagPeople(q));
            }, 250);
        }
    }
    function onGalleryChange(event) {
        const f = event.target.files && event.target.files[0];
        event.target.value = "";
        if (f) openEdit(f);
    }

    // ================= OVERLAY DRAG =================
    let dragOv = null;
    function onPreviewPointerDown(event) {
        const ov = event.target.closest && event.target.closest(".cma-yt-ov");
        if (!ov) return;
        if (event.target.closest("[data-yt='ov-remove']")) return;
        const item = S.overlays.find(function (o) { return o.id === ov.getAttribute("data-ov-id"); });
        if (!item) return;
        const host = document.getElementById("cmaYtOverlays");
        if (!host) return;
        const r = host.getBoundingClientRect();
        dragOv = { item: item, el: ov, rect: r, dx: event.clientX - (r.left + (item.x / 100) * r.width), dy: event.clientY - (r.top + (item.y / 100) * r.height) };
        ov.classList.add("dragging");
        event.preventDefault();
    }
    function onPreviewPointerMove(event) {
        if (!dragOv) return;
        const r = dragOv.rect;
        const x = Math.max(4, Math.min(96, ((event.clientX - dragOv.dx - r.left) / r.width) * 100));
        const y = Math.max(4, Math.min(96, ((event.clientY - dragOv.dy - r.top) / r.height) * 100));
        dragOv.item.x = Math.round(x);
        dragOv.item.y = Math.round(y);
        dragOv.el.style.left = x + "%";
        dragOv.el.style.top = y + "%";
    }
    function onPreviewPointerUp() {
        if (dragOv) { dragOv.el.classList.remove("dragging"); dragOv = null; }
    }

    async function resumeDraft() {
        const d = await loadDraft();
        if (!d || !d.blob) { notice("Kono draft nai.", "info"); return; }
        const file = d.blob instanceof File ? d.blob : new File([d.blob], "neaara-draft.webm", { type: d.blob.type || "video/webm" });
        S.sound = d.sound || S.sound;
        S.caption = d.caption || "";
        S.description = d.description || "";
        S.hideReactions = d.hideReactions === true;
        S.thumbFile = d.thumbFile || null;
        if (S.thumbFile) { try { S.thumbUrl = URL.createObjectURL(S.thumbFile); } catch (e) { S.thumbUrl = null; } }
        S.overlays = Array.isArray(d.overlays) ? d.overlays : [];
        S.filter = d.filter || "none";
        S.effect = d.effect || "none";
        S.commentsOn = d.commentsOn !== false;
        S.audience = d.audience || "not-kids";
        S.tags = Array.isArray(d.tags) ? d.tags : [];
        S.location = d.location || "";
        openEdit(file);
    }

    // ================= PUBLIC =================
    function openVideoFlow(opts) {
        opts = opts || {};
        // Create post screen khola thakle age bondho koro — naile
        // camera page-ta or pichhone (z-index 10000) pore jay,
        // ar back chaple tobei dekha jay.
        try {
            const Feed = window.CMACommunityFeed;
            if (Feed && typeof Feed.closeCreatePost === "function") {
                Feed.closeCreatePost(true);
            }
        } catch (e) {}
        if (!S.flow) openFlow();
        resetFlowState(true);
        if (opts.sound) S.sound = opts.sound;
        else {
            // Composer-e age theke sound bechha thakle niye nao.
            try {
                const api = soundsApi();
                if (api && typeof api.takePendingSound === "function") {
                    const p = api.takePendingSound();
                    if (p) S.sound = p;
                }
            } catch (e) {}
        }
        showCamera();
    }

    window.CMACommunityVideo = {
        openVideoFlow: openVideoFlow,
        FILTERS: FILTERS,
        EFFECTS: EFFECTS
    };

    // Gallery input change (flow-er baire thekeo).
    document.addEventListener("change", function (event) {
        if (event.target && event.target.id === "cmaYtGalleryInput") onGalleryChange(event);
        if (event.target && event.target.id === "cmaYtThumbInput") {
            const f = event.target.files && event.target.files[0];
            event.target.value = "";
            if (f) setCustomThumb(f);
        }
    });

})();
