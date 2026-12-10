
/* =========================================
   NEAARA
   COMMUNITY CORE
   Shared utilities and session management
   SESSION RACE CONDITION FIX
========================================= */

(function () {
  "use strict";

  const db = window.cmaSupabase || null;
  const BUCKET = "community-media";

  let currentUser = null;
  let sessionRevision = 0;
  let sessionReady = false;

  // =========================================
  // DESIGN CSS CACHE-BUST (2026-12-07)
  // =========================================
  // design.css index.html-e ?v=3 diye load hoy ar Service Worker
  // precache-e atke thake — notun CSS phone-e pouchay na, tai
  // Reels-er fix-gulo dekhay na. Ekhane notun version-er URL-e
  // stylesheet inject korle browser fresh CSS fetch kore.
  // *** design.css bodlale DESIGN_CSS_VERSION-tao barao. ***
  (function ensureFreshDesignCSS() {
    var DESIGN_CSS_VERSION = "22";
    try {
      var links = document.querySelectorAll(
        'link[href*="cma-community-design.css"]'
      );
      var hasFresh = false;
      links.forEach(function (l) {
        if ((l.getAttribute("href") || "").indexOf("v=" + DESIGN_CSS_VERSION) !== -1) {
          hasFresh = true;
        }
      });
      if (hasFresh) return;

      var nl = document.createElement("link");
      nl.rel = "stylesheet";
      nl.href = "/css/cma-community-design.css?v=" + DESIGN_CSS_VERSION;
      nl.onload = function () {
        // Notun CSS lege gele purono link-gulo soriye dao.
        links.forEach(function (l) { l.remove(); });
      };
      document.head.appendChild(nl);
    } catch (e) { /* CSS cache-bust na holeo app cholbe. */ }
  })();

  // =========================================
  // HTML SECURITY
  // =========================================

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, function (char) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      }[char];
    });
  }

  // =========================================
  // ELEMENT HELPERS
  // =========================================

  function createElement(tag, className = "", text = "") {
    const element = document.createElement(tag);

    if (className) {
      element.className = className;
    }

    if (text !== undefined && text !== null) {
      element.textContent = String(text);
    }

    return element;
  }

  function getRoot() {
    return document.getElementById("pageContent");
  }

  // =========================================
  // PUBLIC PROFILE METADATA
  // =========================================

  function getProfileMetadata(user) {
    const metadata = user?.user_metadata || {};

    const fullName =
      metadata.full_name ||
      metadata.name ||
      metadata.display_name ||
      "";

    const avatarURL =
      metadata.avatar_url ||
      metadata.picture ||
      metadata.avatar ||
      "";

    // Sign-up form-er Date of Birth (YYYY-MM-DD).
    const dob = String(metadata.date_of_birth || "").trim();

    // Sign-up-e neowa @username.
    const username = String(metadata.username || "")
      .trim()
      .toLowerCase();

    return {
      full_name: String(fullName).trim(),
      avatar_url: String(avatarURL).trim(),
      username: username,
      date_of_birth: dob
    };
  }

  // =========================================
  // PUBLIC PROFILE SYNC
  // =========================================

  async function syncPublicProfile(user, expectedRevision = null) {
    if (!db || !user?.id) return false;

    // Prevent an old session from updating profile data.
    if (
      expectedRevision !== null &&
      expectedRevision !== sessionRevision
    ) {
      return false;
    }

    if (
      currentUser &&
      currentUser.id !== user.id
    ) {
      return false;
    }

    try {
      const metadata = getProfileMetadata(user);

      const { data: existing, error: readError } = await db
        .from("cma_community_profiles")
        .select(
          "user_id,full_name,short_description,institution,avatar_url,username,date_of_birth"
        )
        .eq("user_id", user.id)
        .maybeSingle();

      if (readError) throw readError;

      // Check session again after asynchronous database read.
      if (
        expectedRevision !== null &&
        expectedRevision !== sessionRevision
      ) {
        return false;
      }

      if (
        currentUser &&
        currentUser.id !== user.id
      ) {
        return false;
      }

      const fullName =
        metadata.full_name ||
        existing?.full_name ||
        "";

      // DB-er avatar-i asol (upload-e ekhanei bodlay); Auth metadata
      // purono hote pare — metadata-ke age nile notun avatar prottek
      // load-e purono-tay fire jeto (syncPublicProfile loadSession
      // theke chole, tai upload-er por-o pic bodlato na).
      const avatarURL =
        existing?.avatar_url ||
        metadata.avatar_url ||
        "";

      if (!fullName) {
        console.warn(
          "Profile sync skipped: member name is not available."
        );

        return false;
      }

      // Date of Birth: Auth metadata (sign-up) theke, na thakle
      // DB-te ja ache tai thakbe. Column na thakle (SQL ekhono
      // run hoy nai) upsert fail korbe na — catch-e jabe.
      const dob =
        metadata.date_of_birth ||
        existing?.date_of_birth ||
        null;

      const profileData = {
        user_id: user.id,
        full_name: fullName,
        username:
          metadata.username ||
          existing?.username ||
          null,

        // Preserve existing profile information.
        short_description:
          existing?.short_description || "",

        institution:
          existing?.institution || "",

        avatar_url: avatarURL,
        date_of_birth: dob,
        updated_at: new Date().toISOString()
      };

      // DOB ba username column ekhono toiri na hole (SQL run hoy
      // nai) upsert fail korbe — tokhon oi column chara abar
      // cheshta koro, jate profile sync na theme. Username
      // arekjon niye nile (unique violation) sheshe random
      // number jure abar cheshta koro.
      let saveError = null;
      const upsertRes = await db
        .from("cma_community_profiles")
        .upsert(profileData, {
          onConflict: "user_id"
        });
      saveError = upsertRes.error;
      if (saveError) {
        const msg = saveError.message || "";
        const retryData = { ...profileData };
        let canRetry = false;

        if (/column does not exist|42703/i.test(msg)) {
          delete retryData.date_of_birth;
          delete retryData.username;
          canRetry = true;
        }

        if (
          /duplicate key|23505/i.test(msg) &&
          retryData.username
        ) {
          retryData.username = (
            retryData.username +
            "_" +
            Math.floor(1000 + Math.random() * 9000)
          ).slice(0, 30);
          canRetry = true;
        }

        if (canRetry) {
          const retryRes = await db
            .from("cma_community_profiles")
            .upsert(retryData, {
              onConflict: "user_id"
            });
          saveError = retryRes.error;
        }
      }

      if (saveError) throw saveError;

      if (
        expectedRevision !== null &&
        expectedRevision !== sessionRevision
      ) {
        return false;
      }

      console.log(
        "Community public profile synced:",
        user.id
      );

      return true;

    } catch (error) {
      console.error("Public profile sync error:", error);
      return false;
    }
  }

  // =========================================
  // SESSION MANAGEMENT
  // =========================================

  async function loadSession() {

    if (!db || !db.auth) {
      sessionRevision++;
      currentUser = null;
      sessionReady = true;

      return {
        user: null,
        error: new Error(
          "Supabase connection is unavailable."
        )
      };
    }

    // Each request gets a unique revision.
    const requestRevision = ++sessionRevision;

    try {
      const { data, error } = await db.auth.getUser();

      if (error) throw error;

      // Ignore outdated requests.
      if (requestRevision !== sessionRevision) {
        return {
          user: currentUser,
          error: null,
          stale: true
        };
      }

      currentUser = data.user || null;
      sessionReady = true;

      ensurePresence();

      if (currentUser) {
        await syncPublicProfile(
          currentUser,
          requestRevision
        );
      }

      // An auth event may have changed the session
      // while public profile sync was running.
      if (requestRevision !== sessionRevision) {
        return {
          user: currentUser,
          error: null,
          stale: true
        };
      }

      return {
        user: currentUser,
        error: null
      };

    } catch (error) {

      // Never let an old failed request clear a newer session.
      if (requestRevision !== sessionRevision) {
        return {
          user: currentUser,
          error: null,
          stale: true
        };
      }

      currentUser = null;
      sessionReady = true;

      return {
        user: null,
        error
      };
    }
  }

  // =========================================
  // SESSION ACCESS
  // =========================================

  function getCurrentUser() {
    return currentUser;
  }

  function setCurrentUser(user) {
    // Invalidate pending session requests.
    sessionRevision++;

    currentUser = user || null;
    sessionReady = true;

    ensurePresence();
  }

  function isSessionReady() {
    return sessionReady;
  }

  // =========================================
  // RELATIVE TIME
  // =========================================

  function formatRelativeTime(value) {
    if (!value) return "";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "";

    const seconds = Math.max(
      0,
      Math.floor((Date.now() - date.getTime()) / 1000)
    );

    if (seconds < 60) return "Just now";

    const minutes = Math.floor(seconds / 60);

    if (minutes < 60) {
      return minutes +
        (minutes === 1 ? " minute ago" : " minutes ago");
    }

    const hours = Math.floor(minutes / 60);

    if (hours < 24) {
      return hours +
        (hours === 1 ? " hour ago" : " hours ago");
    }

    const days = Math.floor(hours / 24);

    if (days < 7) {
      return days +
        (days === 1 ? " day ago" : " days ago");
    }

    const weeks = Math.floor(days / 7);

    if (days < 30) {
      return weeks +
        (weeks === 1 ? " week ago" : " weeks ago");
    }

    const months = Math.floor(days / 30);

    if (days < 365) {
      return months +
        (months === 1 ? " month ago" : " months ago");
    }

    const years = Math.floor(days / 365);

    return years +
      (years === 1 ? " year ago" : " years ago");
  }

  // =========================================
  // NOTICE SYSTEM
  // =========================================

  function showNotice(message, type = "info") {
    let notice = document.getElementById(
      "cmaCommunityNotice"
    );

    if (!notice) {
      notice = createElement(
        "div",
        "cma-community-notice"
      );

      notice.id = "cmaCommunityNotice";
      notice.setAttribute("role", "status");

      document.body.appendChild(notice);
    }

    notice.textContent = String(message || "");
    notice.dataset.type = type;
    notice.classList.add("show");

    clearTimeout(notice._timer);

    notice._timer = setTimeout(function () {
      notice.classList.remove("show");
    }, 3000);
  }

  // =========================================
  // LOGIN PROTECTION
  // =========================================

  function requireLogin() {
    if (currentUser) return true;

    showNotice(
      "Please log in to Neaara to continue.",
      "error"
    );

    return false;
  }

  // =========================================
  // SAFE IMAGE URL
  // =========================================

  function safeImageURL(value) {
    if (!value) return "";

    try {
      const url = new URL(
        String(value),
        window.location.origin
      );

      if (
        url.protocol !== "https:" &&
        url.protocol !== "http:"
      ) {
        return "";
      }

      return url.href;

    } catch (error) {
      return "";
    }
  }

  // =========================================
  // FULL-SCREEN PHOTO VIEWER
  // (profile pic / cover photo — karor ta click
  // korle full screen-e dekhay; nijer ta hole
  // "View photo" option thekeo khole)
  // =========================================

  function ensurePhotoStyle() {
    if (document.getElementById("cmaPhotoStyle")) return;

    const style = document.createElement("style");
    style.id = "cmaPhotoStyle";
    style.textContent =
      ".cma-photo-viewer{position:fixed;inset:0;z-index:2147483000;" +
      "display:flex;align-items:center;justify-content:center;" +
      "background:rgba(0,0,0,.92);cursor:zoom-out;" +
      "animation:cmaPhotoIn .18s ease both}" +
      ".cma-photo-viewer img{max-width:100vw;max-height:100vh;" +
      "width:auto;height:auto;object-fit:contain;cursor:default}" +
      ".cma-photo-viewer .cma-photo-close{position:absolute;" +
      "top:14px;right:14px;width:42px;height:42px;border-radius:50%;" +
      "border:0;background:rgba(255,255,255,.16);color:#fff;" +
      "font-size:20px;line-height:1;cursor:pointer}" +
      ".cma-photo-viewer .cma-photo-close:active{transform:scale(.92)}" +
      "@keyframes cmaPhotoIn{from{opacity:0}to{opacity:1}}";

    document.head.appendChild(style);
  }

  function openPhotoViewer(url, alt) {
    const safe = safeImageURL(url);
    if (!safe) return null;

    ensurePhotoStyle();
    closePhotoViewer();

    const overlay = createElement("div", "cma-photo-viewer");
    overlay.id = "cmaPhotoViewer";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-label", alt || "Photo");

    const img = document.createElement("img");
    img.src = safe;
    img.alt = alt || "Photo";

    const close = createElement("button", "cma-photo-close", "✕");
    close.type = "button";
    close.setAttribute("aria-label", "Close photo");

    overlay.appendChild(img);
    overlay.appendChild(close);
    overlay.addEventListener("click", closePhotoViewer);
    document.body.appendChild(overlay);

    return overlay;
  }

  function closePhotoViewer() {
    const el = document.getElementById("cmaPhotoViewer");
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }

  // =========================================
  // ONLINE PRESENCE (Supabase Realtime)
  // =========================================
  // Messaging-er motoi "cma-online" channel: je user Community
  // khule rakhse, she realtime-e online dekhabe. Feed/comment-er
  // avatar ring ei state diye rong hoy — active hole theme
  // accent (light-e lal, dark-e nil: var(--cma-mint)), offline
  // hole dhushor. Messaging-er alada channel thakleo khoti nai:
  // duita channel-e eki user-ke online dekhay. Default OFF
  // (dhushor) — presence sync na howa porjonto kawke vul
  // kore active dekhano hobe na.
  let presenceChannel = null;
  let onlineSet = new Set();
  const presenceListeners = new Set();

  function notifyPresenceChange() {
    presenceListeners.forEach(function (cb) {
      try { cb(new Set(onlineSet)); } catch (e) {}
    });
  }

  function isUserOnline(userId) {
    return !!userId && onlineSet.has(userId);
  }

  function onPresenceChange(cb) {
    if (typeof cb !== "function") return function () {};
    presenceListeners.add(cb);
    return function () { presenceListeners.delete(cb); };
  }

  function startPresence() {
    if (presenceChannel || !currentUser || !db) return;

    try {
      presenceChannel = db.channel("cma-online", {
        config: { presence: { key: currentUser.id } }
      });

      presenceChannel
        .on("presence", { event: "sync" }, function () {
          try {
            onlineSet = new Set(
              Object.keys(presenceChannel.presenceState())
            );
          } catch (e) {
            onlineSet = new Set();
          }
          notifyPresenceChange();
        })
        .subscribe(function (status) {
          if (status === "SUBSCRIBED") {
            presenceChannel
              .track({ at: Date.now() })
              .catch(function () {});
          }
        });
    } catch (e) {
      presenceChannel = null;
    }
  }

  function stopPresence() {
    if (presenceChannel && db) {
      try { db.removeChannel(presenceChannel); } catch (e) {}
    }

    presenceChannel = null;

    if (onlineSet.size) {
      onlineSet = new Set();
      notifyPresenceChange();
    }
  }

  function ensurePresence() {
    if (currentUser) startPresence();
    else stopPresence();
  }

  // =========================================
  // VIDEO HELPERS (Reels + Story)
  // Supabase Free plan-e ek file max 50 MB. Phone-er raw
  // 720p video (60s = 60-90 MB) onek shomoy cap par hoye
  // jay — tokhon upload-er age browser-ei video-ta 720p
  // ~2.5 Mbps-e compress koro (canvas + MediaRecorder,
  // kono bhari wasm ffmpeg na). Sound thik rakhte video
  // element-er audio track-o recorder-e jure dao.
  // Compress real-time-e hoy — 60s video compress korte
  // ~60s lagbe, tai onProgress diye janano hoy.
  // =========================================

  function getVideoDuration(file) {
    return new Promise(function (resolve, reject) {
      if (!file) return reject(new Error("No video file."));

      const url = URL.createObjectURL(file);
      const video = document.createElement("video");
      video.preload = "metadata";
      video.muted = true;
      video.playsInline = true;

      const done = function (value) {
        URL.revokeObjectURL(url);
        video.removeAttribute("src");
        video.load();
        resolve(value);
      };

      video.onloadedmetadata = function () {
        done(isFinite(video.duration) ? video.duration : 0);
      };

      video.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error("Video-ta pora jay nai."));
      };

      video.src = url;
    });
  }

  function pickRecorderMimeType() {
    if (typeof MediaRecorder === "undefined") return "";

    const candidates = [
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm",
      "video/mp4"
    ];

    for (let i = 0; i < candidates.length; i++) {
      try {
        if (MediaRecorder.isTypeSupported(candidates[i])) {
          return candidates[i];
        }
      } catch (e) {}
    }

    return "";
  }

  function compressVideoFile(file, onProgress) {
    return new Promise(function (resolve, reject) {
      if (typeof MediaRecorder === "undefined") {
        reject(new Error("Ei browser-e video compress kora jay na."));
        return;
      }

      const mimeType = pickRecorderMimeType();
      const url = URL.createObjectURL(file);
      const video = document.createElement("video");
      video.preload = "auto";
      video.muted = true;
      video.playsInline = true;

      video.onloadedmetadata = function () {
        const duration = isFinite(video.duration) ? video.duration : 0;

        if (!duration) {
          URL.revokeObjectURL(url);
          reject(new Error("Video-ta pora jay nai."));
          return;
        }

        // 720p: lomba dik-ta 1280, chhoto dik-ta onupat-e.
        // Vertical (9:16) hole 720x1280 hobe.
        const srcW = video.videoWidth || 1280;
        const srcH = video.videoHeight || 720;
        const scale = Math.min(1, 1280 / Math.max(srcW, srcH));
        const outW = Math.max(2, Math.round(srcW * scale / 2) * 2);
        const outH = Math.max(2, Math.round(srcH * scale / 2) * 2);

        const canvas = document.createElement("canvas");
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext("2d");

        let audioCtx = null;
        let combined = null;

        try {
          const canvasStream = canvas.captureStream(30);
          const tracks = canvasStream.getVideoTracks().slice();

          // Audio track jure dao — naile compress kora
          // video-te kono sound thakbe na.
          try {
            audioCtx =
              new (window.AudioContext || window.webkitAudioContext)();
            const src = audioCtx.createMediaElementSource(video);
            const dest = audioCtx.createMediaStreamDestination();
            src.connect(dest);
            const audioTracks = dest.stream.getAudioTracks();
            if (audioTracks.length) tracks.push(audioTracks[0]);
          } catch (e) {}

          combined = new MediaStream(tracks);
        } catch (e) {
          URL.revokeObjectURL(url);
          reject(new Error("Video compress shuru kora jay nai."));
          return;
        }

        let recorder;
        try {
          recorder = new MediaRecorder(combined, {
            mimeType: mimeType || undefined,
            videoBitsPerSecond: 2500000,
            audioBitsPerSecond: 128000
          });
        } catch (e) {
          URL.revokeObjectURL(url);
          reject(new Error("Video compress shuru kora jay nai."));
          return;
        }

        const chunks = [];
        let stopped = false;

        recorder.ondataavailable = function (e) {
          if (e.data && e.data.size) chunks.push(e.data);
        };

        recorder.onstop = function () {
          stopped = true;
          finish();
        };

        recorder.onerror = function () {
          if (!stopped) finish(new Error("Video compress kora jay nai."));
        };

        function finish(err) {
          try { video.pause(); } catch (e) {}
          try { if (audioCtx) audioCtx.close(); } catch (e) {}
          URL.revokeObjectURL(url);

          if (err) return reject(err);

          const ext = (mimeType || "").indexOf("mp4") !== -1
            ? "mp4"
            : "webm";
          const out = new File(chunks, file.name.replace(/\.[^.]+$/, "") + "-720p." + ext, {
            type: mimeType || "video/webm"
          });

          resolve({ file: out, duration: duration });
        }

        function drawFrame() {
          if (video.ended || video.paused) return;
          try {
            ctx.drawImage(video, 0, 0, outW, outH);
          } catch (e) {}

          if (typeof onProgress === "function") {
            try {
              onProgress(Math.min(1, video.currentTime / duration));
            } catch (e) {}
          }

          requestAnimationFrame(drawFrame);
        }

        video.onended = function () {
          try { recorder.stop(); } catch (e) {}
        };

        video.onpause = function () {
          if (!video.ended) return;
          try { recorder.stop(); } catch (e) {}
        };

        try {
          if (audioCtx && audioCtx.state === "suspended") {
            audioCtx.resume().catch(function () {});
          }
          recorder.start(1000);
          video.play().then(function () {
            drawFrame();
          }).catch(function () {
            finish(new Error("Video compress kora jay nai."));
          });
        } catch (e) {
          finish(new Error("Video compress kora jay nai."));
        }
      };

      video.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error("Video-ta pora jay nai."));
      };

      video.src = url;
    });
  }

  // =========================================
  // CORE PUBLIC API
  // =========================================

  window.CMACommunityCore = {
    db,
    BUCKET,

    escapeHTML,
    createElement,
    getRoot,

    loadSession,
    getCurrentUser,
    setCurrentUser,
    isSessionReady,

    isUserOnline,
    onPresenceChange,
    ensurePresence,

    formatRelativeTime,
    showNotice,
    requireLogin,
    safeImageURL,
    openPhotoViewer,
    closePhotoViewer,

    getVideoDuration,
    compressVideoFile,

    syncPublicProfile
  };

  // =========================================
  // SUPABASE AUTH STATE LISTENER
  // =========================================

  if (
    db &&
    db.auth &&
    typeof db.auth.onAuthStateChange === "function"
  ) {

    db.auth.onAuthStateChange(function (_event, session) {

      // Every auth event invalidates older requests.
      const eventRevision = ++sessionRevision;

      currentUser = session?.user || null;
      sessionReady = true;

      ensurePresence();

      // Capture the user associated with this event.
      const userToSync = currentUser;

      if (userToSync) {

        // Run database work after the auth callback.
        Promise.resolve().then(function () {

          // Do not sync if another auth event has occurred.
          if (eventRevision !== sessionRevision) {
            return false;
          }

          if (
            !currentUser ||
            currentUser.id !== userToSync.id
          ) {
            return false;
          }

          return syncPublicProfile(
            userToSync,
            eventRevision
          );

        }).catch(function (error) {
          console.error(
            "Neaara Auth Profile Sync Error:",
            error
          );
        });
      }
    });
  }

})();
     
