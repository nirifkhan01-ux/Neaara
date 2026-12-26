/* Neaara Top 5 unnoti (2026-12-26)
   1 Data Saver, 2 Safety, 3 Repost/share, 4 Interest, 5 Insight/caption.
   Overlay module: purono feed code bodlano hoy nai, tai login/feed
   bhangar risk kom. Settings device-e thake, report/block DB-te jay. */
(function () {
  "use strict";
  var PHASE = 5; /* dhap onujaye barbe: 1 Data, 2 Safety, 3 Share, 4 Interest, 5 Insight */
  var KEY = "neaaraTop5SettingsV1";
  var defaults = {
    dataSaver: false, autoplay: "auto", imageQuality: "auto",
    aiLess: false, keywords: [], blocked: [], mutedAuthors: [],
    mutedTopics: [], notInterested: [], moreTopics: [], seenPosts: []
  };
  var S = Object.assign({}, defaults);
  try {
    var raw = JSON.parse(localStorage.getItem(KEY) || "{}");
    Object.keys(defaults).forEach(function (k) { if (raw[k] !== undefined) S[k] = raw[k]; });
  } catch (e) {}
  if (navigator.connection && navigator.connection.saveData && !localStorage.getItem(KEY)) {
    S.dataSaver = true; S.autoplay = "off"; S.imageQuality = "low";
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} applyAll(); }
  function db() { return window.cmaSupabase || null; }
  function me() {
    try { return window.CMACommunityCore && window.CMACommunityCore.getCurrentUser(); } catch (e) { return null; }
  }
  function notice(msg) {
    try {
      if (window.CMACommunityCore && window.CMACommunityCore.showNotice) {
        window.CMACommunityCore.showNotice(msg, "success"); return;
      }
    } catch (e) {}
    var n = document.createElement("div");
    n.className = "nt5-toast"; n.textContent = msg; document.body.appendChild(n);
    setTimeout(function () { n.remove(); }, 3200);
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function onWifi() {
    var c = navigator.connection;
    if (!c) return true;
    if (c.type) return c.type === "wifi" || c.type === "ethernet";
    return !(c.effectiveType && /2g|3g/.test(c.effectiveType));
  }
  function autoplayAllowed() {
    if (S.dataSaver) return false;
    if (S.autoplay === "off") return false;
    if (S.autoplay === "wifi") return onWifi();
    return true;
  }
  function lowImage(url) {
    try {
      var u = new URL(url, location.href);
      if (/\.supabase\.co$/.test(u.hostname) && u.pathname.indexOf("/storage/v1/object/public/") === 0) {
        u.pathname = u.pathname.replace("/storage/v1/object/public/", "/storage/v1/render/image/public/");
        u.searchParams.set("width", "720"); u.searchParams.set("quality", "60");
        return u.href;
      }
    } catch (e) {}
    return url;
  }
  function applyMedia(root) {
    root = root || document;
    var allow = autoplayAllowed();
    root.querySelectorAll("video").forEach(function (v) {
      if (!allow) {
        v.autoplay = false; v.removeAttribute("autoplay");
        if (!v.dataset.nt5UserPlay) { v.preload = "none"; try { v.pause(); } catch (e) {} }
        if (!v.dataset.nt5Tap) {
          v.dataset.nt5Tap = "1";
          v.addEventListener("click", function () { v.dataset.nt5UserPlay = "1"; v.preload = "auto"; }, true);
        }
      } else if (v.dataset.nt5Tap) {
        v.preload = "metadata";
      }
    });
    root.querySelectorAll("img").forEach(function (img) {
      if (!img.getAttribute("loading")) img.loading = "lazy";
      img.decoding = "async";
      var low = S.dataSaver || S.imageQuality === "low";
      var src = img.getAttribute("src") || "";
      if (low && src && !img.dataset.nt5Orig) {
        var changed = lowImage(src);
        if (changed !== src) {
          img.dataset.nt5Orig = src;
          img.addEventListener("error", function once() {
            img.removeEventListener("error", once);
            if (img.dataset.nt5Orig) img.src = img.dataset.nt5Orig;
          });
          img.src = changed;
        }
      } else if (!low && img.dataset.nt5Orig) {
        img.src = img.dataset.nt5Orig; delete img.dataset.nt5Orig;
      }
    });
  }
  function postText(card) { return (card.textContent || "").toLowerCase(); }
  function authorId(card) {
    var b = card.querySelector("[data-cma-open-profile]");
    return b ? b.getAttribute("data-cma-open-profile") : "";
  }
  function applyFilters() {
    document.querySelectorAll("[data-post-id]").forEach(function (card) {
      var id = card.getAttribute("data-post-id") || "";
      var aid = authorId(card);
      var text = postText(card);
      var hide = false;
      if (S.notInterested.indexOf(id) >= 0) hide = true;
      if (aid && (S.blocked.indexOf(aid) >= 0 || S.mutedAuthors.indexOf(aid) >= 0)) hide = true;
      if (!hide) hide = S.keywords.some(function (k) { return k && text.indexOf(k.toLowerCase()) >= 0; });
      if (!hide) hide = S.mutedTopics.some(function (k) { return k && text.indexOf(k.toLowerCase()) >= 0; });
      if (!hide && S.aiLess && /(^|\s)(ai-generated|ai diye banano|🤖 ai)(\s|$)/i.test(card.textContent || "")) hide = true;
      card.style.display = hide ? "none" : "";
      card.dataset.nt5Hidden = hide ? "1" : "";
    });
  }
  function applyAll() { applyMedia(document); if (PHASE >= 2) applyFilters(); if (PHASE >= 2) enhanceCards(); if (PHASE >= 2) enhanceComposer(); }
  /* ---------- styles + settings panel ---------- */
  function styles() {
    if (document.getElementById("nt5-styles")) return;
    var st = document.createElement("style"); st.id = "nt5-styles";
    st.textContent =
      ".nt5-fab{position:fixed;left:12px;bottom:86px;z-index:9998;border:0;border-radius:999px;padding:9px 13px;background:#7C3AED;color:#fff;font:700 13px system-ui;box-shadow:0 4px 18px rgba(0,0,0,.25);cursor:pointer}" +
      ".nt5-sheet{position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center}" +
      ".nt5-card{background:var(--cma-card,#fff);color:var(--cma-text,#111);width:min(560px,100%);max-height:88dvh;overflow:auto;border-radius:20px 20px 0 0;padding:18px;font:400 15px system-ui}" +
      ".nt5-card h2{margin:0 0 4px;font-size:20px}.nt5-card h3{margin:18px 0 8px;font-size:16px}" +
      ".nt5-row{display:flex;justify-content:space-between;gap:14px;align-items:center;padding:10px 0;border-bottom:1px solid rgba(127,127,127,.18)}" +
      ".nt5-row small{display:block;opacity:.72;margin-top:2px}.nt5-card select,.nt5-card input[type=text]{padding:9px;border-radius:10px;border:1px solid rgba(127,127,127,.4);background:inherit;color:inherit;max-width:55%}" +
      ".nt5-btn{border:0;border-radius:12px;padding:11px 14px;background:#7C3AED;color:#fff;font-weight:700;cursor:pointer;width:100%;margin-top:14px}" +
      ".nt5-btn.ghost{background:rgba(127,127,127,.16);color:inherit}.nt5-menu-btn{display:block;width:100%;text-align:left;border:0;background:none;color:inherit;padding:13px 4px;font:500 15px system-ui;cursor:pointer;border-bottom:1px solid rgba(127,127,127,.15)}" +
      ".nt5-toast{position:fixed;left:50%;bottom:96px;transform:translateX(-50%);z-index:10000;background:#111827;color:#fff;padding:11px 16px;border-radius:999px;font:600 14px system-ui;max-width:90vw;text-align:center}" +
      ".nt5-more{border:0;background:none;color:inherit;font-size:20px;cursor:pointer;padding:4px 8px}" +
      ".nt5-caption{margin:8px 12px;padding:9px 11px;border-radius:12px;background:rgba(124,58,237,.10);font-size:14px;line-height:1.45}" +
      ".nt5-ailabel{display:inline-block;margin:6px 12px 0;padding:3px 9px;border-radius:999px;background:rgba(124,58,237,.16);font-size:12px;font-weight:700}" +
      ".nt5-insight{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:10px 0}.nt5-insight div{background:rgba(127,127,127,.12);border-radius:12px;padding:10px;text-align:center}.nt5-insight b{display:block;font-size:18px}";
    document.head.appendChild(st);
  }
  function sheet(html) {
    styles();
    var wrap = document.createElement("div"); wrap.className = "nt5-sheet";
    wrap.innerHTML = '<div class="nt5-card" role="dialog" aria-modal="true">' + html + "</div>";
    wrap.addEventListener("click", function (e) { if (e.target === wrap) wrap.remove(); });
    document.body.appendChild(wrap);
    return wrap;
  }
  function toggleRow(id, title, sub, checked) {
    return '<label class="nt5-row"><span>' + title + "<small>" + sub + '</small></span>' +
      '<input type="checkbox" id="' + id + '"' + (checked ? " checked" : "") + ' style="width:22px;height:22px"></label>';
  }
  function openSettings() {
    var w = sheet(
      "<h2>Data, Safety ar Interest</h2><p style='opacity:.75;margin:0'>MB bachano, nijer feed sajano ar safety — sob ek jaygay.</p>" +
      "<h3>Data Saver</h3>" +
      toggleRow("nt5DataSaver", "Data Saver", "Video autoplay bondho, chobi halka", S.dataSaver) +
      '<label class="nt5-row"><span>Video autoplay<small>Feed/reel nije nije cholbe kina</small></span><select id="nt5Autoplay">' +
      '<option value="auto">Auto</option><option value="wifi">Shudhu Wi-Fi</option><option value="off">Bondho</option></select></label>' +
      '<label class="nt5-row"><span>Chobir quality<small>Low hole MB kom khabe</small></span><select id="nt5Quality">' +
      '<option value="auto">Auto</option><option value="low">Low (MB kom)</option></select></label>' +
      (PHASE >= 2 ? "<h3>Safety ar Interest</h3>" : "") +
      (PHASE >= 2 ? toggleRow("nt5AiLess", "AI content kom dekhao", "AI label deya post lukabe", S.aiLess) : "") +
      '<label class="nt5-row"><span>Keyword filter<small>Comma diye likho, oi shobdo-r post lukabe</small></span>' +
      '<input type="text" id="nt5Keywords" placeholder="jemon: spam, gali" value="' + esc(S.keywords.join(", ")) + '"></label>' +
      '<label class="nt5-row"><span>Topic mute<small>Comma diye hashtag/topic likho</small></span>' +
      '<input type="text" id="nt5Topics" placeholder="#topic" value="' + esc(S.mutedTopics.join(", ")) + '"></label>' +
      '<p style="opacity:.75">Block/mute kora manush: ' + S.blocked.length + "/" + S.mutedAuthors.length +
      ' jon. Post-er ⋯ menu theke report, block, Not Interested kora jabe.</p>' +
      '<button class="nt5-btn" id="nt5Save">Save koro</button>' +
      (PHASE >= 5 ? '<button class="nt5-btn ghost" id="nt5Insight">Amar Creator Insight dekho</button>' : '') +
      '<button class="nt5-btn ghost" id="nt5Close">Bondho</button>'
    );
    w.querySelector("#nt5Autoplay").value = S.autoplay;
    w.querySelector("#nt5Quality").value = S.imageQuality;
    w.querySelector("#nt5Close").onclick = function () { w.remove(); };
    var ib=w.querySelector("#nt5Insight"); if (ib) ib.onclick = function () { w.remove(); openInsight(); };
    w.querySelector("#nt5Save").onclick = function () {
      S.dataSaver = w.querySelector("#nt5DataSaver").checked;
      S.autoplay = w.querySelector("#nt5Autoplay").value;
      S.imageQuality = w.querySelector("#nt5Quality").value;
      var aiEl=w.querySelector("#nt5AiLess"); if (aiEl) S.aiLess = aiEl.checked;
      var kwEl=w.querySelector("#nt5Keywords"); S.keywords = (kwEl?kwEl.value:"").split(",").map(function (x) { return x.trim(); }).filter(Boolean);
      var tpEl=w.querySelector("#nt5Topics"); S.mutedTopics = (tpEl?tpEl.value:"").split(",").map(function (x) { return x.trim(); }).filter(Boolean);
      save(); w.remove(); notice("Settings save hoyeche.");
    };
  }
  /* ---------- post card menu: safety / interest / share ---------- */
  function cardInfo(card) {
    var nameEl = card.querySelector(".cma-post-author strong, .cma-reel-author, strong");
    var capEl = card.querySelector(".cma-post-caption, .cma-reel-caption, [data-cma-reel-desc]");
    return {
      id: card.getAttribute("data-post-id") || "",
      authorId: authorId(card),
      authorName: nameEl ? nameEl.textContent.trim() : "Member",
      caption: capEl ? capEl.textContent.trim() : ""
    };
  }
  function postUrl(id) { return location.origin + location.pathname + "?page=community&post=" + encodeURIComponent(id); }
  async function recordShare(id, kind) {
    try {
      var u = me(); if (!db() || !u) return;
      await db().from("cma_community_shares").insert({ post_id: id, user_id: u.id });
    } catch (e) {}
  }
  async function reportPost(info, reason) {
    var u = me();
    if (!u) { notice("Report korte age login koro."); return; }
    var row = { reporter_id: u.id, target_type: "post", target_id: info.id, target_user_id: info.authorId || null, reason: reason };
    var res = await db().from("neaara_reports").insert(row);
    if (res.error) throw res.error;
    notice("Report pathano hoyeche. Dhonnobad.");
  }
  async function blockUser(info, muteOnly) {
    var list = muteOnly ? S.mutedAuthors : S.blocked;
    if (info.authorId && list.indexOf(info.authorId) < 0) list.push(info.authorId);
    save();
    try {
      var u = me();
      if (db() && u && info.authorId) {
        await db().from("neaara_blocks").upsert(
          { blocker_id: u.id, blocked_id: info.authorId, kind: muteOnly ? "mute" : "block" },
          { onConflict: "blocker_id,blocked_id,kind" });
      }
    } catch (e) {}
    notice(muteOnly ? "Mute kora hoyeche, tar post ar dekhba na." : "Block kora hoyeche, tar post ar dekhba na.");
  }
  async function repost(info) {
    var u = me();
    if (!u) { notice("Repost korte age login koro."); return; }
    var content = "🔁 Repost — original: " + info.authorName + "\n" + (info.caption || "") + "\n" + postUrl(info.id);
    var payload = { user_id: u.id, content: content, media_type: "text", original_post_id: info.id, repost_of: info.id };
    var res = await db().from("cma_community_posts").insert(payload).select("id").single();
    if (res.error) {
      res = await db().from("cma_community_posts")
        .insert({ user_id: u.id, content: content, media_type: "text" }).select("id").single();
    }
    if (res.error) throw res.error;
    recordShare(info.id, "repost");
    notice("Repost hoyeche, original creator-er credit shoho.");
  }
  async function shareToDM(info) {
    var u = me();
    if (!u) { notice("DM-e share korte age login koro."); return; }
    var mem = await db().from("cma_conversation_participants").select("conversation_id").eq("user_id", u.id);
    if (mem.error) throw mem.error;
    var ids = (mem.data || []).map(function (x) { return x.conversation_id; });
    if (!ids.length) { notice("Age karo shathe message shuru koro, tarpor DM-e share kora jabe."); return; }
    var parts = await db().from("cma_conversation_participants").select("conversation_id,user_id").in("conversation_id", ids);
    var others = (parts.data || []).filter(function (p) { return p.user_id !== u.id; });
    var profs = await db().from("cma_community_profiles").select("user_id,full_name,username")
      .in("user_id", others.map(function (p) { return p.user_id; }));
    var pmap = {}; (profs.data || []).forEach(function (p) { pmap[p.user_id] = p; });
    var seen = {}, rows = [];
    others.forEach(function (p) {
      if (seen[p.conversation_id]) return; seen[p.conversation_id] = 1;
      var pr = pmap[p.user_id] || {};
      rows.push({ cid: p.conversation_id, name: pr.full_name || pr.username || "Member" });
    });
    var w = sheet("<h2>Kake pathaba?</h2>" + rows.map(function (r) {
      return '<button class="nt5-menu-btn" data-nt5-dm="' + esc(r.cid) + '">' + esc(r.name) + "</button>";
    }).join("") + '<button class="nt5-btn ghost" id="nt5DmClose">Bondho</button>');
    w.querySelector("#nt5DmClose").onclick = function () { w.remove(); };
    w.querySelectorAll("[data-nt5-dm]").forEach(function (btn) {
      btn.onclick = async function () {
        try {
          var text = "🔁 " + info.authorName + "-er post share korlam:\n" + (info.caption || "") + "\n" + postUrl(info.id);
          var ins = await db().from("cma_messages").insert({
            conversation_id: btn.getAttribute("data-nt5-dm"), sender_id: u.id,
            content: text, message_type: "text", status: "sent"
          });
          if (ins.error) throw ins.error;
          recordShare(info.id, "dm"); w.remove(); notice("DM-e pathano hoyeche.");
        } catch (e) { notice("Pathano jay nai, abar try koro."); }
      };
    });
  }
  function openPostMenu(card) {
    var info = cardInfo(card);
    var tags = (info.caption.match(/#[\p{L}\p{N}_]+/gu) || []).slice(0, 3);
    var w = sheet(
      "<h2>Post options</h2><p style='opacity:.75;margin:0'>" + esc(info.authorName) + "</p>" +
      (PHASE >= 3 ? '<button class="nt5-menu-btn" data-a="repost">🔁 Repost (original credit shoho)</button>' +
      '<button class="nt5-menu-btn" data-a="dm">✉️ DM-e share koro</button>' +
      '<button class="nt5-menu-btn" data-a="copy">🔗 Link copy koro</button>' : "") +
      (PHASE >= 4 ? '<button class="nt5-menu-btn" data-a="more">👍 Aro emon dekhao</button>' +
      '<button class="nt5-menu-btn" data-a="notint">👎 Not Interested</button>' +
      (tags.length ? '<button class="nt5-menu-btn" data-a="mutetopic">🔕 Topic mute: ' + esc(tags.join(" ")) + "</button>" : "") : "") +
      '<button class="nt5-menu-btn" data-a="mute">🔇 ' + esc(info.authorName) + "-ke mute koro</button>" +
      '<button class="nt5-menu-btn" data-a="block">🚫 ' + esc(info.authorName) + "-ke block koro</button>" +
      '<button class="nt5-menu-btn" data-a="report">⚠️ Report koro</button>' +
      '<button class="nt5-btn ghost" id="nt5MenuClose">Bondho</button>'
    );
    w.querySelector("#nt5MenuClose").onclick = function () { w.remove(); };
    w.querySelectorAll("[data-a]").forEach(function (btn) {
      btn.onclick = async function () {
        var a = btn.getAttribute("data-a");
        try {
          if (a === "repost") { w.remove(); await repost(info); }
          else if (a === "dm") { w.remove(); await shareToDM(info); }
          else if (a === "copy") {
            await navigator.clipboard.writeText(postUrl(info.id));
            recordShare(info.id, "copy"); w.remove(); notice("Link copy hoyeche.");
          } else if (a === "more") {
            tags.forEach(function (t) { if (S.moreTopics.indexOf(t) < 0) S.moreTopics.push(t); });
            save(); w.remove(); notice("Bujhlam, aro emon post dekhano hobe.");
          } else if (a === "notint") {
            if (S.notInterested.indexOf(info.id) < 0) S.notInterested.push(info.id);
            save(); w.remove(); notice("Post-ta lukano hoyeche.");
          } else if (a === "mutetopic") {
            tags.forEach(function (t) { if (S.mutedTopics.indexOf(t) < 0) S.mutedTopics.push(t); });
            save(); w.remove(); notice("Topic mute kora hoyeche.");
          } else if (a === "mute") { w.remove(); await blockUser(info, true); }
          else if (a === "block") { w.remove(); await blockUser(info, false); }
          else if (a === "report") {
            var reason = prompt("Report-er karon likho (spam / gali / kharap content / onno):", "spam");
            if (!reason) return;
            w.remove(); await reportPost(info, String(reason).slice(0, 200));
          }
        } catch (e) { notice("Kaj-ta hoy nai, abar try koro."); }
      };
    });
  }
  function enhanceCards() {
    document.querySelectorAll("[data-post-id]").forEach(function (card) {
      if (card.dataset.nt5Done) return;
      card.dataset.nt5Done = "1";
      var header = card.querySelector(".cma-post-header, .cma-reel-header") || card;
      var btn = document.createElement("button");
      btn.type = "button"; btn.className = "nt5-more"; btn.textContent = "⋯";
      btn.setAttribute("aria-label", "Post options: report, block, repost");
      btn.onclick = function (e) { e.stopPropagation(); openPostMenu(card); };
      header.appendChild(btn);
      if (PHASE >= 5) { trackView(card); showCaptionLabel(card); } else if (PHASE >= 2) { showCaptionLabel(card); }
    });
  }
  /* ---------- caption / AI label ---------- */
  var postMeta = {};
  async function loadMeta(card) {
    var id = card.getAttribute("data-post-id");
    if (!id || postMeta[id] !== undefined || !db()) return postMeta[id];
    postMeta[id] = null;
    try {
      var r = await db().from("cma_community_posts")
        .select("id,ai_generated,caption_bn,original_post_id").eq("id", id).maybeSingle();
      if (!r.error && r.data) postMeta[id] = r.data;
    } catch (e) {}
    return postMeta[id];
  }
  async function showCaptionLabel(card) {
    var meta = await loadMeta(card);
    if (!meta) return;
    if (meta.ai_generated && !card.querySelector(".nt5-ailabel")) {
      var lab = document.createElement("span");
      lab.className = "nt5-ailabel"; lab.textContent = "🤖 AI diye banano";
      var cap = card.querySelector(".cma-post-caption");
      if (cap) cap.before(lab); else card.prepend(lab);
      if (S.aiLess) card.style.display = "none";
    }
    if (meta.caption_bn && !card.querySelector(".nt5-caption")) {
      var box = document.createElement("div");
      box.className = "nt5-caption"; box.textContent = "💬 " + meta.caption_bn;
      var media = card.querySelector(".cma-post-video-wrap, .cma-post-image, video");
      if (media) media.after(box); else card.appendChild(box);
    }
  }
  function enhanceComposer() {
    var input = document.querySelector("#cmaCreatePostInput");
    if (!input || input.dataset.nt5Done) return;
    input.dataset.nt5Done = "1";
    var box = document.createElement("div");
    box.style.cssText = "padding:10px 4px;font:400 14px system-ui";
    box.innerHTML =
      '<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="nt5AiToggle" style="width:20px;height:20px"> 🤖 Eita AI diye banano (label dekhabe)</label>' +
      (PHASE >= 5 ? '<input type="text" id="nt5CaptionBn" placeholder="Bangla caption likho (sound-off-e bujhar jonno)" ' +
      'style="width:100%;margin-top:9px;padding:10px;border-radius:10px;border:1px solid rgba(127,127,127,.4);background:inherit;color:inherit;box-sizing:border-box">' : '');
    input.after(box);
  }
  /* Post insert-e ai_generated/caption_bn jog kora (fetch intercept,
     column na thakle original request-i abar jabe, post atkabe na). */
  var origFetch = window.fetch;
  window.fetch = async function (input, init) {
    try {
      var url = typeof input === "string" ? input : (input && input.url) || "";
      var method = (init && init.method) || (input && input.method) || "GET";
      if (/\/rest\/v1\/cma_community_posts(\?|$)/.test(url) && method.toUpperCase() === "POST" && (!init || typeof init.body === "string")) {
        if (!init && input && typeof input.clone === "function") {
          init = { method: "POST", headers: input.headers, body: await input.clone().text() };
          input = url;
        }
        var ai = document.querySelector("#nt5AiToggle");
        var cap = document.querySelector("#nt5CaptionBn");
        if ((ai && ai.checked) || (cap && cap.value.trim())) {
          var body = JSON.parse(init.body);
          var rows = Array.isArray(body) ? body : [body];
          rows.forEach(function (r) {
            if (ai && ai.checked) r.ai_generated = true;
            if (cap && cap.value.trim()) r.caption_bn = cap.value.trim().slice(0, 500);
          });
          var res = await origFetch.call(this, input, Object.assign({}, init, { body: JSON.stringify(body) }));
          if (res.ok) return res;
          return origFetch.call(this, input, init);
        }
      }
    } catch (e) {}
    return origFetch.call(this, input, init);
  };
  /* ---------- creator insight + halka view tracking ---------- */
  var viewed = {};
  async function trackView(card) {
    var id = card.getAttribute("data-post-id");
    if (!id || viewed[id]) return;
    viewed[id] = 1;
    if (S.seenPosts.indexOf(id) < 0) {
      S.seenPosts.push(id); if (S.seenPosts.length > 300) S.seenPosts = S.seenPosts.slice(-300);
      try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
    }
    try {
      var u = me(); if (!db() || !u) return;
      await db().from("neaara_post_views").upsert(
        { post_id: id, viewer_id: u.id }, { onConflict: "post_id,viewer_id", ignoreDuplicates: true });
    } catch (e) {}
  }
  async function count(table, col, ids) {
    if (!ids.length) return 0;
    var r = await db().from(table).select("id", { count: "exact", head: true }).in(col, ids);
    return r.error ? 0 : (r.count || 0);
  }
  async function openInsight() {
    var u = me();
    if (!u) { notice("Insight dekhte age login koro."); return; }
    var w = sheet("<h2>Amar Creator Insight</h2><p>Load hocche...</p>");
    try {
      var posts = await db().from("cma_community_posts").select("id,content,media_type,created_at")
        .eq("user_id", u.id).order("created_at", { ascending: false }).limit(50);
      if (posts.error) throw posts.error;
      var rows = posts.data || [], ids = rows.map(function (p) { return p.id; });
      var views = await count("neaara_post_views", "post_id", ids);
      var likes = await count("cma_community_reactions", "post_id", ids);
      var comments = await count("cma_community_comments", "post_id", ids);
      var shares = await count("cma_community_shares", "post_id", ids);
      var best = rows[0];
      w.querySelector(".nt5-card").innerHTML =
        "<h2>Amar Creator Insight</h2><p style='opacity:.75'>Shesh " + rows.length + " post/reel-er hisab</p>" +
        '<div class="nt5-insight"><div><b>' + views + "</b>View</div><div><b>" + likes +
        "</b>Reaction</div><div><b>" + comments + "</b>Comment</div><div><b>" + shares + "</b>Share</div></div>" +
        (best ? "<p><b>Shesh post:</b> " + esc(String(best.content || "(media post)").slice(0, 140)) + "</p>" : "<p>Ekhono post nai.</p>") +
        "<p style='opacity:.75'>Tip: caption-e keyword ar #hashtag dile search-e khuje pawa jay. Bangla caption dile sound-off-eo manush bujhe.</p>" +
        '<button class="nt5-btn" id="nt5InsClose">Bondho</button>';
      w.querySelector("#nt5InsClose").onclick = function () { w.remove(); };
    } catch (e) {
      w.querySelector(".nt5-card").innerHTML = "<h2>Amar Creator Insight</h2><p>Load hoy nai, abar try koro.</p>" +
        '<button class="nt5-btn" id="nt5InsClose">Bondho</button>';
      w.querySelector("#nt5InsClose").onclick = function () { w.remove(); };
    }
  }
  /* ---------- keyword search unnoto: hashtag tap + search hint ---------- */
  document.addEventListener("click", function (e) {
    if (PHASE < 4) return;
    var t = e.target;
    if (t && t.classList && (t.classList.contains("cma-post-caption") || t.classList.contains("cma-reel-caption"))) {
      var m = String(window.getSelection && window.getSelection()).match(/#[\p{L}\p{N}_]+/u);
      if (m) notice(m[0] + " — search-e giye ei hashtag likhle eki topic-er post paba.");
    }
  });
  /* ---------- boot ---------- */
  function boot() {
    styles();
    if (!document.querySelector(".nt5-fab")) {
      var fab = document.createElement("button");
      fab.className = "nt5-fab"; fab.type = "button";
      fab.textContent = "⚙ Data / Safety";
      fab.setAttribute("aria-label", "Data Saver, safety ar interest settings");
      fab.onclick = openSettings;
      document.body.appendChild(fab);
    }
    applyAll();
    var timer = null;
    new MutationObserver(function () {
      clearTimeout(timer); timer = setTimeout(applyAll, 350);
    }).observe(document.body, { childList: true, subtree: true });
    setInterval(applyAll, 5000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
  window.NeaaraTop5 = { openSettings: openSettings, openInsight: openInsight, settings: function () { return S; } };
})();
