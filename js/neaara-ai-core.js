// ==================================================
// NEAARA — NEAARA AI CORE (headless chat logic for the Messages thread)
//   - text prosno  -> likhe likhe (streaming) uttor
//   - photo upload -> AI photo pore uttor dey
//   - single thread -> phone-e save (localStorage), kono multi-chat drawer nai
// Backend: POST /api/neaara  (api/neaara.js, Gemini free tier)
// NOTE: kono page UI nai, kono DOM chat rendering nai, kono router dependency nai.
// Messages thread (caller) UI render + input handling nijer moto korbe,
// ar streaming / storage-r jonno ei helper-ke call korbe.
// ==================================================
(function () {
  "use strict";

  var KEY = "neaaraAiChats"; // legacy single thread (chat_id null)
  var CURRENT_KEY = "neaaraAiCurrentChat";

  function getCurrentChatId() {
    try { return localStorage.getItem(CURRENT_KEY) || null; }
    catch (e) { return null; }
  }
  function setCurrentChatId(id) {
    try {
      if (id) localStorage.setItem(CURRENT_KEY, id);
      else localStorage.removeItem(CURRENT_KEY);
    } catch (e) {}
  }
  function storageKey() {
    var id = getCurrentChatId();
    return id ? "neaaraAiChat:" + id : KEY;
  }
  function keyForChat(id) {
    return id ? "neaaraAiChat:" + id : KEY;
  }
  function loadMessagesFor(id) {
    try {
      var d = JSON.parse(localStorage.getItem(keyForChat(id)) || "[]");
      if (!Array.isArray(d)) return [];
      return d.filter(function (m) {
        return m && (m.role === "user" || m.role === "assistant") &&
          typeof m.content === "string";
      });
    } catch (e) { return []; }
  }
  function saveMessagesFor(id, msgs) {
    msgs = (msgs || []).slice(-MAX_MSGS_PER_CHAT);
    try {
      localStorage.setItem(keyForChat(id), JSON.stringify(msgs));
    } catch (e) {}
    return msgs;
  }
  var MAX_MSGS_PER_CHAT = 60;
  var SEND_HISTORY = 16;
  var IMG_MAX_SIDE = 1280;   // AI-r jonno photo-r max width/height
  var THUMB_SIDE = 150;      // thread-e rakha chhoto copy
  var MAX_TEXT_LEN = 2000;
  var MAX_FILE_SIZE = 20 * 1024 * 1024;

  var FAIL_MSG = "Neaara AI উত্তর দিতে পারলো না।";
  var OFFLINE_MSG = "ইন্টারনেট সংযোগ নেই।";

  var busy = false;
  var ctrl = null;
  var generation = 0;   // stop/switch hole purono kaj batil
  var pollTimer = null;

  // ---------- storage (single thread) ----------
  function loadMessages() {
    try {
      var d = JSON.parse(localStorage.getItem(storageKey()) || "[]");
      if (!Array.isArray(d)) return [];
      return d.filter(function (m) {
        return m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string";
      });
    } catch (e) { return []; }
  }

  function saveMessages(msgs) {
    msgs = (msgs || []).slice(-MAX_MSGS_PER_CHAT);
    try {
      localStorage.setItem(storageKey(), JSON.stringify(msgs));
    } catch (e) {
      // jaiga shesh hole chhoto photo-gulo (thumb) bad diye abar try
      try {
        msgs.forEach(function (m) { delete m.img; });
        localStorage.setItem(storageKey(), JSON.stringify(msgs));
      } catch (e2) {}
    }
    return msgs;
  }

  function getLastMessage() {
    var msgs = loadMessages();
    for (var i = msgs.length - 1; i >= 0; i--) {
      var m = msgs[i];
      if (m.role === "assistant" || m.role === "user") {
        return { text: m.content || (m.img ? "[ছবি]" : ""), time: m.created_at || 0 };
      }
    }
    return null;
  }

  function clearMessages() {
    try { localStorage.removeItem(storageKey()); } catch (e) {}
  }

  // ---------- photo ----------
  function loadImage(file) {
    return new Promise(function (ok, bad) {
      var url = URL.createObjectURL(file);
      var im = new Image();
      im.onload = function () { URL.revokeObjectURL(url); ok(im); };
      im.onerror = function () { URL.revokeObjectURL(url); bad(new Error("decode")); };
      im.src = url;
    });
  }
  function shrink(im, maxSide, q) {
    var w = im.naturalWidth, h = im.naturalHeight;
    var s = Math.min(1, maxSide / Math.max(w, h));
    var c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w * s));
    c.height = Math.max(1, Math.round(h * s));
    var g = c.getContext("2d");
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(im, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", q);
  }


  // ---------- server sync (reply app bondho thakleo ashbe) ----------
  function dbClient() {
    return window.cmaSupabase || null;
  }

  function syncFromDb() {
    var client = dbClient();
    if (!client) return Promise.resolve();
    return client.auth.getSession().then(function (r) {
      var user = r && r.data && r.data.session && r.data.session.user;
      if (!user) return;
      var chatId = getCurrentChatId();
      var query = client
        .from("cma_ai_messages")
        .select("role,content,created_at")
        .eq("user_id", user.id);
      query = chatId
        ? query.eq("chat_id", chatId)
        : query.is("chat_id", null);
      return query
        .order("created_at", { ascending: false })
        .limit(60)
        .then(function (res) {
          if (!res || res.error || !Array.isArray(res.data)) return;
          var rows = res.data.slice().reverse();
          var local = loadMessages();
          var seen = {};
          local.forEach(function (m) {
            seen[m.role + "|" + m.content] = true;
          });
          var changed = false;
          rows.forEach(function (row) {
            var key = row.role + "|" + row.content;
            if (!seen[key]) {
              local.push({
                role: row.role,
                content: row.content,
                created_at: Date.parse(row.created_at) || Date.now()
              });
              seen[key] = true;
              changed = true;
            }
          });
          if (changed) {
            local.sort(function (a, b) {
              return (a.created_at || 0) - (b.created_at || 0);
            });
            saveMessages(local);
          }
        });
    }).catch(function () {});
  }

  // Login thakle server path: message DB-te jay, server reply baniye
  // save kore + phone-e push pathay. App theke ber hoye geleo reply ashbe.
  function sendViaServer(text, userMsg, cb) {
    var client = dbClient();
    if (!client) return Promise.resolve(false);
    var gen = generation;
    return client.auth.getSession().then(function (r) {
      var user = r && r.data && r.data.session && r.data.session.user;
      if (!user) return false;
      busy = true;
      return ensureChat(client, user, text).then(function (chatId) {
        return client
        .from("cma_ai_messages")
        .insert({
          user_id: user.id,
          role: "user",
          content: text,
          chat_id: chatId
        })
        .select("created_at")
        .single()
        .then(function (res) {
          if (!res || res.error) throw new Error("insert failed");
          var since = res.data.created_at;
          var pollChatId = chatId;
          var started = Date.now();
          return new Promise(function (resolve) {
            var timer = setInterval(function () {
              if (gen !== generation) {
                clearInterval(timer);
                if (pollTimer === timer) pollTimer = null;
                resolve(true);
                return;
              }
              if (Date.now() - started > 60000) {
                clearInterval(timer);
                if (pollTimer === timer) pollTimer = null;
                busy = false;
                cb.onError(FAIL_MSG + " আবার চেষ্টা করো।");
                resolve(true);
                return;
              }
              var pollQuery = client
                .from("cma_ai_messages")
                .select("content,created_at")
                .eq("user_id", user.id)
                .eq("role", "assistant")
                .gt("created_at", since);
              pollQuery = pollChatId
                ? pollQuery.eq("chat_id", pollChatId)
                : pollQuery.is("chat_id", null);
              pollQuery
                .order("created_at", { ascending: true })
                .limit(1)
                .then(function (q) {
                  if (q && !q.error && q.data && q.data.length) {
                    clearInterval(timer);
                    if (pollTimer === timer) pollTimer = null;
                    if (gen !== generation) { resolve(true); return; }
                    busy = false;
                    var reply = q.data[0].content;
                    var cur = loadMessagesFor(pollChatId);
                    var exists = cur.some(function (m) {
                      return m.role === "assistant" && m.content === reply;
                    });
                    if (!exists) {
                      cur.push({
                        role: "assistant",
                        content: reply,
                        created_at:
                          Date.parse(q.data[0].created_at) || Date.now()
                      });
                      saveMessagesFor(pollChatId, cur);
                    }
                    cb.onDone(reply);
                    resolve(true);
                  }
                })
                .catch(function () {});
            }, 1000);
            pollTimer = timer;
          });
        })
        .catch(function () {
          busy = false;
          return false;
        });
      });
    }).catch(function () { return false; });
  }


  // ---------- multi-chat ----------
  function ensureChat(client, user, firstText) {
    var existing = getCurrentChatId();
    if (existing && existing.indexOf("local-") === 0) {
      var localMsgs = loadMessagesFor(existing);
      return client
        .from("cma_ai_chats")
        .insert({
          user_id: user.id,
          title: String(firstText || "New chat").slice(0, 60)
        })
        .select("id")
        .single()
        .then(function (res) {
          if (res && !res.error && res.data && res.data.id) {
            setCurrentChatId(res.data.id);
            saveMessagesFor(res.data.id, localMsgs);
            try { localStorage.removeItem(keyForChat(existing)); } catch (e) {}
            return res.data.id;
          }
          return null;
        })
        .catch(function () { return null; });
    }
    if (existing) {
      // Faka chat-e prothom message: title bosiye dao
      if (!loadMessages().some(function (m) { return m.role === "user"; })) {
        client
          .from("cma_ai_chats")
          .update({ title: String(firstText || "New chat").slice(0, 60) })
          .eq("id", existing)
          .then(function () {})
          .catch(function () {});
      }
      return Promise.resolve(existing);
    }
    var title = String(firstText || "New chat").slice(0, 60);
    return client
      .from("cma_ai_chats")
      .insert({ user_id: user.id, title: title })
      .select("id")
      .single()
      .then(function (res) {
        if (res && !res.error && res.data && res.data.id) {
          // Legacy local thread-ta notun chat-e niye asho
          var legacy = [];
          try {
            legacy = JSON.parse(localStorage.getItem(KEY) || "[]");
          } catch (e) {}
          setCurrentChatId(res.data.id);
          if (legacy.length) saveMessages(legacy);
          return res.data.id;
        }
        return null;
      })
      .catch(function () { return null; });
  }

  function listChats() {
    var client = dbClient();
    if (!client) return Promise.resolve([]);
    return client.auth.getSession().then(function (r) {
      var user = r && r.data && r.data.session && r.data.session.user;
      if (!user) return [];
      return client
        .from("cma_ai_chats")
        .select("id,title,created_at,updated_at")
        .eq("user_id", user.id)
        .order("updated_at", { ascending: false })
        .limit(50)
        .then(function (res) {
          return res && !res.error && Array.isArray(res.data)
            ? res.data
            : [];
        });
    }).catch(function () { return []; });
  }

  function localChatId() {
    return "local-" + Date.now().toString(36) +
      Math.random().toString(36).slice(2, 7);
  }

  function newChat() {
    stop();
    var client = dbClient();
    if (!client) {
      var lid = localChatId();
      setCurrentChatId(lid);
      saveMessages([]);
      return Promise.resolve(lid);
    }
    return client.auth.getSession().then(function (r) {
      var user = r && r.data && r.data.session && r.data.session.user;
      if (!user) {
        var lid2 = localChatId();
        setCurrentChatId(lid2);
        saveMessages([]);
        return lid2;
      }
      return client
        .from("cma_ai_chats")
        .insert({ user_id: user.id, title: "New chat" })
        .select("id")
        .single()
        .then(function (res) {
          var id =
            res && !res.error && res.data ? res.data.id : localChatId();
          setCurrentChatId(id);
          saveMessages([]);
          return id;
        });
    }).catch(function () {
      var lid3 = localChatId();
      setCurrentChatId(lid3);
      saveMessages([]);
      return lid3;
    });
  }

  function renameChat(id, title) {
    title = String(title || "").trim().slice(0, 80);
    if (!id || !title) return Promise.resolve(false);
    if (id.indexOf("local-") === 0) return Promise.resolve(true);
    var client = dbClient();
    if (!client) return Promise.resolve(false);
    return client
      .from("cma_ai_chats")
      .update({ title: title })
      .eq("id", id)
      .then(function (res) { return !(res && res.error); })
      .catch(function () { return false; });
  }

  function deleteChat(id) {
    if (!id) return Promise.resolve(false);
    if (getCurrentChatId() === id) stop();
    try { localStorage.removeItem(keyForChat(id)); } catch (e) {}
    if (id.indexOf("local-") === 0) {
      if (getCurrentChatId() === id) setCurrentChatId(null);
      return Promise.resolve(true);
    }
    var client = dbClient();
    if (!client) return Promise.resolve(false);
    return client
      .from("cma_ai_chats")
      .delete()
      .eq("id", id)
      .then(function (res) {
        var ok = !(res && res.error);
        if (ok && getCurrentChatId() === id) setCurrentChatId(null);
        return ok;
      })
      .catch(function () { return false; });
  }

  function switchChat(id) {
    stop();
    setCurrentChatId(id || null);
    return syncFromDb().then(function () {
      return loadMessages();
    });
  }

  // ---------- send / stream ----------
  function isSending() { return busy; }
  function stop() {
    generation++;
    busy = false;
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    if (ctrl) { try { ctrl.abort(); } catch (e) {} ctrl = null; }
  }

  function send(userText, imageFile, cb, opts) {
    opts = opts || {};
    cb = cb || {};
    function onUserMessage(m) { if (typeof cb.onUserMessage === "function") cb.onUserMessage(m); }
    function onChunk(t) { if (typeof cb.onChunk === "function") cb.onChunk(t); }
    function onDone(t) { if (typeof cb.onDone === "function") cb.onDone(t); }
    function onError(m) { if (typeof cb.onError === "function") cb.onError(m); }

    if (busy) stop();

    var text = String(userText == null ? "" : userText).trim().slice(0, MAX_TEXT_LEN);

    // photo thakle age shrink kore nao; user message store-e jabe shrink howar pore
    var photoPromise;
    if (imageFile) {
      if (!/^image\//.test(imageFile.type || "")) {
        onError("শুধু ছবি দেওয়া যাবে।");
        return;
      }
      if (imageFile.size > MAX_FILE_SIZE) {
        onError("ছবিটা অনেক বড়। ছোট ছবি দাও।");
        return;
      }
      photoPromise = loadImage(imageFile).then(function (im) {
        return {
          data: shrink(im, IMG_MAX_SIDE, 0.82).split(",")[1],
          mime: "image/jpeg",
          thumb: shrink(im, THUMB_SIDE, 0.6)
        };
      }).catch(function () {
        throw new Error("ছবিটা খোলা গেল না। JPG বা PNG ছবি দাও।");
      });
    } else {
      photoPromise = Promise.resolve(null);
    }

    if (!text && !imageFile) return;

    photoPromise.then(function (img) {
      if (!text && !img) return;

      var msgs = loadMessages();
      var userMsg = {
        role: "user",
        content: text || "[ছবি]",
        created_at: Date.now()
      };
      if (img) userMsg.img = img.thumb;
      if (!opts.skipUser) {
        msgs.push(userMsg);
        msgs = saveMessages(msgs);
      }
      onUserMessage(userMsg);

      // Text message + login thakle server path (push shoho).
      // Photo ba login na thakle purono streaming path.
      if (!img && text) {
        sendViaServer(text, userMsg, {
          onDone: onDone,
          onError: onError
        }).then(function (handled) {
          if (!handled) streamReply();
        });
        return;
      }
      streamReply();

      function streamReply() {
      var history = msgs.slice(-SEND_HISTORY).map(function (m) {
        return { role: m.role, content: m.content || (m.img ? "[ছবি]" : "") };
      });
      var payload = { messages: history };
      if (img) payload.image = { mime: img.mime, data: img.data };

      busy = true;
      ctrl = typeof AbortController === "function" ? new AbortController() : null;
      var full = "";

      function finish(errText) {
        busy = false;
        ctrl = null;
        var cur = loadMessages();
        if (full) {
          cur.push({ role: "assistant", content: full, created_at: Date.now() });
          saveMessages(cur);
          onDone(full);
        } else if (errText) {
          // fail hole just-add kora user message tule dei, jate abar pathano jay
          if (cur.length && cur[cur.length - 1] === userMsg) cur.pop();
          else {
            // saveMessages slice korle reference bodle jete pare; content+time miliye khujo
            for (var i = cur.length - 1; i >= 0; i--) {
              if (cur[i].role === "user" && cur[i].created_at === userMsg.created_at) { cur.splice(i, 1); break; }
            }
          }
          saveMessages(cur);
          onError(errText);
        } else {
          // abort, kichhu aseni: user message tule dei, kono error janai na
          for (var j = cur.length - 1; j >= 0; j--) {
            if (cur[j].role === "user" && cur[j].created_at === userMsg.created_at) { cur.splice(j, 1); break; }
          }
          saveMessages(cur);
        }
      }

      fetch("/api/neaara", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: ctrl ? ctrl.signal : undefined
      }).then(function (r) {
        var type = r.headers.get("content-type") || "";
        if (!r.ok || type.indexOf("text/event-stream") === -1) {
          return r.json().catch(function () { return {}; }).then(function (d) {
            throw new Error(d.error || FAIL_MSG);
          });
        }
        var parse = function (line) {
          if (line.indexOf("data:") !== 0) return;
          var j; try { j = JSON.parse(line.slice(5)); } catch (e) { return; }
          if (j.t) { full += j.t; onChunk(full); }
          if (j.done) { /* stream shesh, response emnitei shesh hobe */ }
          if (j.error) throw new Error(j.error);
        };
        if (!r.body || !r.body.getReader) {
          return r.text().then(function (t) { t.split("\n").forEach(parse); });
        }
        var reader = r.body.getReader(), dec = new TextDecoder(), buf = "";
        return (function pump() {
          return reader.read().then(function (x) {
            if (x.done) { if (buf) parse(buf); return; }
            buf += dec.decode(x.value, { stream: true });
            var i;
            while ((i = buf.indexOf("\n")) >= 0) { parse(buf.slice(0, i).replace(/\r$/, "")); buf = buf.slice(i + 1); }
            return pump();
          });
        })();
      }).then(function () {
        finish("");
      }).catch(function (err) {
        var msg;
        if (err && err.name === "AbortError") msg = "";
        else if (typeof navigator !== "undefined" && navigator.onLine === false) msg = OFFLINE_MSG;
        else msg = (err && err.message) || "কিছু একটা সমস্যা হয়েছে।";
        finish(msg);
      });
      }
    }).catch(function (err) {
      onError((err && err.message) || FAIL_MSG);
    });
  }


  function regenerate(cb) {
    cb = cb || {};
    var msgs = loadMessages();
    var lastUser = null;
    for (var i = msgs.length - 1; i >= 0; i--) {
      if (msgs[i].role === "user") { lastUser = msgs[i]; break; }
    }
    if (!lastUser) {
      if (typeof cb.onError === "function") cb.onError("আগের কোনো প্রশ্ন নেই।");
      return;
    }
    // Sesh assistant reply-ta soriye dao
    while (msgs.length && msgs[msgs.length - 1].role === "assistant") {
      msgs.pop();
    }
    saveMessages(msgs);
    send(lastUser.content, null, cb, { skipUser: true });
  }

  window.NeaaraAI = {
    loadMessages: loadMessages,
    saveMessages: saveMessages,
    getLastMessage: getLastMessage,
    clearMessages: clearMessages,
    send: send,
    stop: stop,
    isSending: isSending,
    syncFromDb: syncFromDb,
    listChats: listChats,
    newChat: newChat,
    renameChat: renameChat,
    deleteChat: deleteChat,
    regenerate: regenerate,
    switchChat: switchChat,
    getCurrentChatId: getCurrentChatId
  };

  // App khulle / fire ele server-er reply local thread-e niye asho.
  setTimeout(syncFromDb, 1500);
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) syncFromDb();
  });
})();
