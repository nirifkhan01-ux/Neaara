/* ============================================================
   NEAARA — POINT SYSTEM (window.CMAPoints)
   Post / comment theke point joma hoy, profile-er Account
   section theke redeem kora jay. (Exam / video point Neaara-te
   nei — oi claim code dormant, kokhono call hoy na.)
   - Point joma hoy SHUDHU Supabase RPC diye (claim_points /
     request_redeem / decide_redeem) — client theke ledger-e
     direct insert kora jay na, tai keu nijeke point dite parbe na.
   - index.html-e <script defer> diye load hoy. points.js load
     howar age keu claim korte chaile window.CMAPointsReady
     promise-e wait koro.
   - Emoji nai — gift icon SVG.
   ============================================================ */
(function () {
  "use strict";

  var P = {};

  // ---------- ready promise ----------
  var readyResolve = null;
  window.CMAPointsReady = new Promise(function (resolve) { readyResolve = resolve; });
  var bootDone = false;
  function boot() {
    if (bootDone) return;
    bootDone = true;
    if (readyResolve) readyResolve(P);
  }
  if (window.cmaSupabase) {
    boot();
  } else {
    var waited = 0;
    var timer = setInterval(function () {
      if (window.cmaSupabase) {
        clearInterval(timer);
        boot();
      } else if ((waited += 500) >= 10000) {
        clearInterval(timer);
        if (readyResolve) readyResolve(null);
      }
    }, 500);
  }

  function db() { return window.cmaSupabase || null; }

  // ---------- point settings (Admin > Point Management > Point Value) ----------
  // Kun section-e koto point — DB theke ashe (cma_point_settings),
  // admin bodlate pare. Table na thakle ba load na hole DEFAULTS use hobe,
  // tai purano code kokhono vangbe na.
  var POINT_DEFAULTS = { video_points: 100, post_points: 20, comment_points: 10, redeem_min_points: 500, redeem_points_per_taka: 10 };
  var settingsCache = null;
  var settingsPromise = null;
  function loadSettings() {
    if (settingsCache) return Promise.resolve(settingsCache);
    if (settingsPromise) return settingsPromise;
    settingsPromise = (async function () {
      var out = {};
      Object.keys(POINT_DEFAULTS).forEach(function (k) { out[k] = POINT_DEFAULTS[k]; });
      try {
        var c = db();
        if (c) {
          var r = await c.from("cma_point_settings").select("key,value");
          if (!r.error && r.data) r.data.forEach(function (row) {
            if (row.key in out) { var v = Number(row.value); if (v > 0) out[row.key] = v; }
          });
        }
      } catch (e) {}
      settingsCache = out;
      return out;
    })();
    return settingsPromise;
  }
  async function getSetting(key, fallback) {
    var s = await loadSettings();
    var v = s[key];
    if (typeof v === "number" && v > 0) return v;
    return (fallback !== undefined && fallback !== null) ? fallback : POINT_DEFAULTS[key];
  }
  function refreshSettings() {
    settingsCache = null;
    settingsPromise = null;
    return loadSettings();
  }

  // ---------- user / balance ----------
  async function getUser() {
    var c = db();
    if (!c) return null;
    try {
      var r = await c.auth.getUser();
      var u = r && r.data && r.data.user;
      if (!u) return null;
      var meta = u.user_metadata || {};
      return {
        id: u.id,
        email: u.email || "",
        name: meta.full_name || meta.name || (u.email || "").split("@")[0]
      };
    } catch (e) { return null; }
  }

  async function getUserBalance(uid) {
    var c = db();
    if (!c || !uid) return 0;
    try {
      var r = await c.from("cma_point_ledger").select("points").eq("user_id", uid);
      if (r.error || !r.data) return 0;
      var s = 0;
      r.data.forEach(function (row) { s += Number(row.points) || 0; });
      return s;
    } catch (e) { return 0; }
  }

  async function getBalance() {
    var u = await getUser();
    if (!u) return 0;
    return getUserBalance(u.id);
  }

  // ---------- claim / redeem RPC ----------
  async function claim(sourceType, sourceId, points) {
    var c = db();
    if (!c) return { ok: false, error: "no-supabase" };
    try {
      var r = await c.rpc("claim_points", {
        p_source_type: sourceType,
        p_source_id: String(sourceId),
        p_points: points
      });
      if (r.error) return { ok: false, error: r.error.message || "claim-failed" };
      return r.data || { ok: false, error: "claim-failed" };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  }

  async function isClaimed(sourceType, sourceId) {
    var u = await getUser();
    if (!u) return false;
    var c = db();
    if (!c) return false;
    try {
      var r = await c.from("cma_point_claims").select("id")
        .eq("user_id", u.id)
        .eq("source_type", sourceType)
        .eq("source_id", String(sourceId))
        .maybeSingle();
      return !!(r && r.data);
    } catch (e) { return false; }
  }

  // Exam result save hoy result dekhanor shathe shathe (async) —
  // gift chap dewar age row ta asha porjonto ektu wait koro.
  // Select-e RLS error hole (porar odhikar na thakle) wait na kore
  // sathe sathe true ferot dao — asol check RPC server-ei korbe.
  async function waitForExamResult(examId, timeoutMs) {
    var u = await getUser();
    if (!u) return false;
    var c = db();
    if (!c) return false;
    var end = Date.now() + (timeoutMs || 6000);
    while (Date.now() < end) {
      try {
        var r = await c.from("cma_exam_results").select("id")
          .eq("user_id", u.id)
          .eq("exam_id", String(examId))
          .limit(1)
          .maybeSingle();
        if (r.error) return true;
        if (r && r.data) return true;
      } catch (e) { return true; }
      await new Promise(function (res) { setTimeout(res, 500); });
    }
    return false;
  }

  async function requestRedeem(points, taka, method, number) {
    var c = db();
    if (!c) return { ok: false, error: "no-supabase" };
    try {
      var r = await c.rpc("request_redeem", {
        p_points: points,
        p_taka: taka,
        p_method: method,
        p_number: number
      });
      if (r.error) return { ok: false, error: r.error.message || "redeem-failed" };
      return r.data || { ok: false, error: "redeem-failed" };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  }

  async function decideRedeem(redeemId, approve) {
    var c = db();
    if (!c) return { ok: false, error: "no-supabase" };
    try {
      var r = await c.rpc("decide_redeem", {
        p_redeem_id: redeemId,
        p_approve: !!approve
      });
      if (r.error) return { ok: false, error: r.error.message || "decide-failed" };
      return r.data || { ok: false, error: "decide-failed" };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  }

  async function getMyRedeems() {
    var u = await getUser();
    if (!u) return [];
    var c = db();
    if (!c) return [];
    try {
      var r = await c.from("cma_point_redeems").select("*")
        .eq("user_id", u.id)
        .order("created_at", { ascending: false })
        .limit(10);
      if (r.error) return [];
      return r.data || [];
    } catch (e) { return []; }
  }

  // ---------- format / text ----------
  function fmt(n) {
    var v = Number(n) || 0;
    try { return v.toLocaleString("en-IN"); }
    catch (e) { return String(v); }
  }

  function claimErrorText(code) {
    code = String(code || "");
    if (code === "exam-result-pawa-jayni") return "Result save hocche — ektu pore abar chap dao.";
    if (code === "login-lagbe") return "Age login koro.";
    if (code === "point-thik-na") return "Point thik nai.";
    if (code === "no-supabase") return "Supabase connect hoy nai — page reload dao.";
    return "Claim kora jayni — abar chesta koro.";
  }

  function redeemErrorText(code) {
    code = String(code || "");
    if (code === "min-500") {
      var min = (settingsCache && settingsCache.redeem_min_points) || 500;
      return min + " point-er kom redeem kora jabe na.";
    }
    if (code === "balance-kom") return "Tomar balance-e eto point nai.";
    if (code === "number-thik-na") return "Sothik 11 digit-er number dao (01 diye shuru).";
    if (code === "method-thik-na") return "bKash ba Nagad beche nao.";
    if (code === "taka-thik-na") return "Takar hisab mele nai — abar chesta koro.";
    if (code === "login-lagbe") return "Age login koro.";
    if (code === "no-supabase") return "Supabase connect hoy nai — page reload dao.";
    return "Request pathano jayni — abar chesta koro.";
  }

  // ---------- gift button (SVG, emoji nai) ----------
  var GIFT_SVG = '<svg class="cma-gift-ico" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5"/></svg>';

  function giftButton(label) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "cma-point-gift";
    b.innerHTML = GIFT_SVG + "<span></span>";
    giftLabel(b, label || "Gift খুলো");
    return b;
  }

  function giftLabel(btn, text) {
    if (!btn) return;
    var s = btn.querySelector("span");
    if (s) s.textContent = text;
  }

  // ---------- video bundle: watch + comment = video_points ----------
  // Ek video-r point ekbar-i — gift tokhon-i khulbe jokhon 2 ta
  // shart-i puron hobe: puro dekha + comment. Flag localStorage-e
  // thake (device onujayi); claim server-e UNIQUE(user, "video", key).
  var videoGiftCtx = {};
  function videoFlags(kind) {
    try { return JSON.parse(localStorage.getItem("cma_video_" + kind) || "{}"); } catch (e) { return {}; }
  }
  function videoFlag(kind, key) { var m = videoFlags(kind); return !!m[key]; }
  function setVideoFlag(kind, key) {
    try { var m = videoFlags(kind); m[key] = 1; localStorage.setItem("cma_video_" + kind, JSON.stringify(m)); } catch (e) {}
  }
  function maybeShowVideoGift(videoKey) {
    var ctx = videoGiftCtx[videoKey];
    if (!ctx || ctx.giftShown || ctx.killed) return;
    if (!videoFlag("watched", videoKey) || !videoFlag("commented", videoKey)) return;
    isClaimed("video", videoKey).then(function (claimed) {
      if (claimed || !ctx || ctx.giftShown || ctx.killed) return;
      showVideoGift(ctx, videoKey);
    });
  }
  function showVideoGift(ctx, videoKey) {
    if (!ctx || ctx.giftShown) return;
    ctx.giftShown = true;
    var mediaEl = ctx.mediaEl;
    var parent = mediaEl && mediaEl.parentNode;
    var wrap = document.createElement("div");
    wrap.className = "cma-video-gift-wrap";
    var btn = giftButton("Gift khulo — " + fmt(ctx.points) + " point!");
    btn.classList.add("cma-video-gift");
    wrap.appendChild(btn);
    // Free video page-e gift button title-er pashe boshe
    // (data-cma-gift-host); na thakle ager moto player-er niche.
    var host = document.querySelector(".fc-video-page [data-cma-gift-host]");
    if (host) { var locked = host.querySelector(".fc-gift-locked"); if (locked) locked.remove(); host.appendChild(wrap); }
    else if (parent) {
      if (mediaEl.nextSibling) parent.insertBefore(wrap, mediaEl.nextSibling);
      else parent.appendChild(wrap);
    } else return;
    btn.addEventListener("click", async function () {
      if (btn.disabled) return;
      btn.disabled = true;
      giftLabel(btn, "Claim hocche...");
      var res = await claim("video", videoKey, ctx.points);
      if (res && res.ok) {
        giftLabel(btn, "+" + fmt(ctx.points) + " Point!");
        btn.classList.add("claimed");
      } else if (res && res.already_claimed) {
        wrap.remove();
      } else {
        btn.disabled = false;
        giftLabel(btn, "আবার চেষ্টা করো");
        console.warn("video point claim:", res && res.error);
      }
    });
  }
  function markVideoCommented(videoKey) {
    if (!videoKey) return;
    setVideoFlag("commented", videoKey);
    maybeShowVideoGift(videoKey);
  }

  // ---------- video watch tracking (YouTube IFrame API / <video>) ----------
  // Niyom: video shesh (ENDED) + tene dekha hoy nai (seeked=false) +
  // 90% porjonto dekha hole "watched" hobe. Gift tokhon-i khulbe jokhon
  // watched + commented — 2 tai hoyeche. Ek video ekbar-i (100 point).
  var ytLoading = false;
  var ytReady = false;
  var ytQueue = [];

  function ensureYT() {
    return new Promise(function (resolve) {
      if (window.YT && window.YT.Player) { resolve(true); return; }
      ytQueue.push(resolve);
      if (ytLoading) return;
      ytLoading = true;
      var prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = function () {
        ytReady = true;
        if (prev) { try { prev(); } catch (e) {} }
        var q = ytQueue.splice(0);
        q.forEach(function (r) { try { r(true); } catch (e) {} });
      };
      var tag = document.createElement("script");
      tag.src = "https://www.youtube.com/iframe_api";
      tag.onerror = function () {
        var q = ytQueue.splice(0);
        q.forEach(function (r) { try { r(false); } catch (e) {} });
      };
      document.head.appendChild(tag);
      setTimeout(function () {
        if (ytReady) return;
        var ok = !!(window.YT && window.YT.Player);
        if (ok) {
          var q = ytQueue.splice(0);
          q.forEach(function (r) { try { r(true); } catch (e) {} });
        }
      }, 10000);
    });
  }

  async function attachVideoWatch(mediaEl, videoKey, points) {
    if (!mediaEl || !videoKey) return false;
    if (mediaEl.dataset && mediaEl.dataset.cmaWatchBound === "1") return false;
    if (mediaEl.dataset) mediaEl.dataset.cmaWatchBound = "1";
    // Video bundle-er point Admin > Point Management > Point Value theke
    points = await getSetting("video_points", Number(points) || 100);

    var user = await getUser();
    if (!user) return false; // login chara gift nai
    if (await isClaimed("video", videoKey)) return false;

    var isVideoTag = mediaEl.tagName === "VIDEO";
    var maxTime = 0;
    var duration = 0;
    var seeked = false;
    var lastT = null;
    var poll = null;
    var player = null;
    var done = false;

    // Gift-er context — media soraleo gift-er jayga mone rakhbe
    videoGiftCtx[videoKey] = { mediaEl: mediaEl, points: points, giftShown: false, killed: false };

    function stopPoll() {
      if (poll) { clearInterval(poll); poll = null; }
    }

    function checkEnd() {
      if (done) return;
      if (!seeked && duration > 0 && maxTime >= duration * 0.9) {
        stopPoll();
        setVideoFlag("watched", videoKey);
        maybeShowVideoGift(videoKey);
      }
    }

    // Ek poll-e time 10s-er beshi bere gele tene dekha dhoro.
    // maxTime = shobcheye durer point — pichone tene abar dekhle
    // watched barbe na (halka anti-cheat).
    function noteTime(t) {
      if (!(t >= 0)) return;
      if (lastT !== null && t - lastT > 10) seeked = true;
      if (t > maxTime) maxTime = t;
      lastT = t;
    }

    // Bahir theke (stopActiveVideo) video sorale poll thamate hobe.
    mediaEl._cmaWatchStop = function () {
      done = true;
      if (videoGiftCtx[videoKey]) videoGiftCtx[videoKey].killed = true;
      stopPoll();
      try { if (player && player.destroy) player.destroy(); } catch (e) {}
      player = null;
    };

    if (isVideoTag) {
      mediaEl.addEventListener("timeupdate", function () {
        duration = mediaEl.duration || duration;
        noteTime(mediaEl.currentTime);
      });
      mediaEl.addEventListener("ended", checkEnd);
      document.addEventListener("visibilitychange", function () {
        if (document.hidden && !mediaEl.paused) {
          try { mediaEl.pause(); } catch (e) {}
        }
      });
      return true;
    }

    // YouTube iframe — IFrame API lagbe
    var ok = await ensureYT();
    if (!ok || !mediaEl.isConnected) return false;
    try {
      player = new window.YT.Player(mediaEl, {
        events: {
          onStateChange: function (e) {
            if (!player) return;
            if (e.data === window.YT.PlayerState.PLAYING) {
              stopPoll();
              poll = setInterval(function () {
                try {
                  var d = player.getDuration() || 0;
                  var t = player.getCurrentTime() || 0;
                  if (d > 0) duration = d;
                  noteTime(t);
                } catch (err) {}
              }, 5000);
            } else {
              stopPoll();
              if (e.data === window.YT.PlayerState.ENDED) checkEnd();
            }
          },
          onError: function () { stopPoll(); }
        }
      });
    } catch (e) {
      console.warn("YT player bind:", e);
      return false;
    }

    // Tab hide ba video 20%-er kom visible hole pause
    document.addEventListener("visibilitychange", function () {
      if (document.hidden && player) {
        try {
          if (player.getPlayerState() === window.YT.PlayerState.PLAYING) player.pauseVideo();
        } catch (e) {}
      }
    });
    if ("IntersectionObserver" in window && mediaEl.parentNode) {
      var ob = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if ((!en.isIntersecting || en.intersectionRatio < 0.2) && player) {
            try {
              if (player.getPlayerState() === window.YT.PlayerState.PLAYING) player.pauseVideo();
            } catch (e) {}
          }
        });
      }, { threshold: [0, 0.2] });
      ob.observe(mediaEl.parentNode);
    }
    return true;
  }

  // ---------- exam video comments (cma_video_comments — bundle-er ongsho) ----------
  async function renderVideoComments(hostEl, videoKey) {
    if (!hostEl || !videoKey) return;
    if (hostEl.dataset.cmaVcInit === "1") return;
    hostEl.dataset.cmaVcInit = "1";
    hostEl.className += " cma-video-comments";

    var title = document.createElement("div");
    title.className = "cma-video-comments-title";
    title.textContent = "Comments";
    hostEl.appendChild(title);

    var list = document.createElement("div");
    list.className = "cma-video-comments-list";
    hostEl.appendChild(list);

    var form = document.createElement("div");
    form.className = "cma-video-comments-form";
    var ta = document.createElement("textarea");
    ta.placeholder = "Write a comment…";
    ta.maxLength = 1000;
    var bt = document.createElement("button");
    bt.type = "button";
    bt.className = "cma-video-comments-post";
    bt.textContent = "Post";
    form.append(ta, bt);
    hostEl.appendChild(form);

    var user = await getUser();
    if (!user) {
      ta.disabled = true;
      bt.disabled = true;
      ta.placeholder = "Comment korte login koro";
    }

    async function refresh() {
      var c = db();
      if (!c) return;
      try {
        var r = await c.from("cma_video_comments").select("*")
          .eq("video_key", videoKey)
          .order("created_at", { ascending: false })
          .limit(100);
        list.innerHTML = "";
        var rows = (r && r.data) || [];
        if (user && rows.some(function (cm) { return cm.user_id === user.id; })) {
          setVideoFlag("commented", videoKey);
          maybeShowVideoGift(videoKey);
        }
        if (!rows.length) {
          var em = document.createElement("div");
          em.className = "cma-video-comments-empty";
          em.textContent = "এখনো কোনো কমেন্ট নেই।";
          list.appendChild(em);
          return;
        }
        rows.forEach(function (cm) {
          var row = document.createElement("div");
          row.className = "cma-video-comment";
          var head = document.createElement("div");
          head.className = "cma-video-comment-head";
          var nm = document.createElement("b");
          nm.textContent = cm.user_name || "User";
          var tm = document.createElement("small");
          tm.textContent = cm.created_at
            ? new Date(cm.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
            : "";
          var tx = document.createElement("p");
          tx.textContent = cm.content || "";
          head.append(nm, tm);
          row.append(head, tx);
          list.appendChild(row);
        });
      } catch (e) {
        console.warn("video comments load:", e);
      }
    }

    bt.addEventListener("click", async function () {
      var text = ta.value.trim();
      if (!text || !user) return;
      bt.disabled = true;
      try {
        var c = db();
        var ins = await c.from("cma_video_comments").insert({
          video_key: videoKey,
          user_id: user.id,
          user_name: user.name,
          content: text
        }).select("id").single();
        if (ins.error) throw ins.error;
        ta.value = "";
        // Comment alada 20 point ar na — video bundle-er (watch+comment=100) ongsho
        markVideoCommented(videoKey);
        refresh();
      } catch (e) {
        console.warn("video comment post:", e);
        alert("কমেন্ট করা যায়নি। আবার চেষ্টা করো।");
      }
      bt.disabled = false;
    });

    refresh();
  }

  // ---------- expose ----------
  P.getUser = getUser;
  P.getBalance = getBalance;
  P.getUserBalance = getUserBalance;
  P.claim = claim;
  P.isClaimed = isClaimed;
  P.getSetting = getSetting;
  P.getSettings = loadSettings;
  P.refreshSettings = refreshSettings;
  P.waitForExamResult = waitForExamResult;
  P.requestRedeem = requestRedeem;
  P.decideRedeem = decideRedeem;
  P.getMyRedeems = getMyRedeems;
  P.fmt = fmt;
  P.claimErrorText = claimErrorText;
  P.redeemErrorText = redeemErrorText;
  P.giftButton = giftButton;
  P.giftLabel = giftLabel;
  P.attachVideoWatch = attachVideoWatch;
  P.renderVideoComments = renderVideoComments;
  P.markVideoCommented = markVideoCommented;
  P.maybeShowVideoGift = maybeShowVideoGift;

  window.CMAPoints = P;
})();
