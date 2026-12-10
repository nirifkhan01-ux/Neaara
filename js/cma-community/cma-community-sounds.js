// ==================================================
// NEAARA
// SOUNDS — "USE THIS SOUND" SYSTEM
// Dui rokom sound:
//   1. Reel-er audio — prottek video post korlei tar
//      nijer audio theke ekta sound auto toiri hoy
//      ("Original audio · @username").
//   2. Library — admin/creator alada gan/audio upload
//      kore; sobai picker theke bechhe use korte pare.
// Reel-e sound thakle rail-e disc button + "♪ title"
// line dekhabe. Disc-e tap = oi reel-er sound on/off.
// Sound page-e gele "Use this sound" diye oi sound
// niye notun reel banano jay.
// Audio kokhono re-encode hoy na: nijer sound hole
// video-r nijer audio cholbe, onno sound hole alada
// <audio> element-e sound-ta cholbe (video muted).
// ==================================================

(function () {
    "use strict";

    const Core = window.CMACommunityCore || {};
    const db = window.cmaSupabase || null;
    const BUCKET = Core.BUCKET || "community-media";

    const UPLOAD_ROLES = ["admin", "creator", "developer", "moderator"];
    const MAX_AUDIO_MB = 10;

    const MUSIC_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>';
    const PLAY_SVG = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
    const PAUSE_SVG = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>';
    const BACK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>';
    const SEARCH_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>';
    const BOOKMARK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>';
    const BOOKMARK_FILL_SVG = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>';
    const CAMERA_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>';
    const CLOSE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>';

    // Save kora sound — ei device-e (localStorage).
    const SAVED_KEY = "neaara_saved_sounds";

    function esc(value) {
        if (typeof Core.escapeHTML === "function") {
            return Core.escapeHTML(value);
        }
        return String(value == null ? "" : value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    function notice(message, type) {
        if (typeof Core.showNotice === "function") {
            Core.showNotice(message, type);
            return;
        }
        if (typeof Core.notice === "function") {
            Core.notice(message, type);
        }
    }

    // Ekta shared <audio> element — reel-er sound ar
    // picker-er preview, duitar jonnoi ektai.
    let audioEl = null;
    let audioUrl = "";
    let soundOn = false;
    let previewId = null;
    let uploadRoleCache = { userId: null, allowed: false };

    const soundCache = new Map();

    function ensureAudio() {
        if (!audioEl) {
            audioEl = new Audio();
            audioEl.loop = true;
            audioEl.preload = "auto";
        }
        return audioEl;
    }

    function playAudioUrl(url) {
        if (!url) return;
        const el = ensureAudio();
        if (audioUrl !== url) {
            el.src = url;
            audioUrl = url;
        }
        const p = el.play();
        if (p && typeof p.catch === "function") {
            p.catch(function () {});
        }
    }

    function pauseAudio() {
        if (audioEl) audioEl.pause();
        previewId = null;
    }

    const Sounds = {
        pendingSound: null,

        takePendingSound() {
            const s = Sounds.pendingSound;
            Sounds.pendingSound = null;
            return s;
        },

        // ================= DATA =================

        async getSound(id) {
            if (!id || !db) return null;
            if (soundCache.has(id)) return soundCache.get(id);

            try {
                const { data, error } = await db
                    .from("cma_sounds")
                    .select("*")
                    .eq("id", id)
                    .maybeSingle();

                if (error || !data) return null;
                soundCache.set(id, data);
                return data;
            } catch (e) {
                return null;
            }
        },

        async getSoundsByIds(ids) {
            const list = (ids || []).filter(Boolean);
            if (!list.length || !db) return [];

            try {
                const { data, error } = await db
                    .from("cma_sounds")
                    .select("*")
                    .in("id", list);

                if (error) return [];
                const rows = data || [];
                rows.forEach(function (s) { soundCache.set(s.id, s); });
                return rows;
            } catch (e) {
                return [];
            }
        },

        async listLibrarySounds(limit) {
            if (!db) return [];

            try {
                const { data, error } = await db
                    .from("cma_sounds")
                    .select("*")
                    .eq("source_type", "library")
                    .order("created_at", { ascending: false })
                    .limit(limit || 30);

                if (error) return [];
                return data || [];
            } catch (e) {
                return [];
            }
        },

        // Sobcheye beshi reel-e use howa sound gulo.
        async listTrendingSounds(limit) {
            if (!db) return [];

            try {
                const { data: posts, error } = await db
                    .from("cma_community_posts")
                    .select("sound_id")
                    .not("sound_id", "is", null)
                    .order("created_at", { ascending: false })
                    .limit(200);

                if (error || !posts || !posts.length) return [];

                const counts = {};
                posts.forEach(function (p) {
                    if (!p.sound_id) return;
                    counts[p.sound_id] = (counts[p.sound_id] || 0) + 1;
                });

                const ids = Object.keys(counts)
                    .sort(function (a, b) { return counts[b] - counts[a]; })
                    .slice(0, limit || 20);

                const sounds = await Sounds.getSoundsByIds(ids);
                const byId = {};
                sounds.forEach(function (s) { byId[s.id] = s; });

                return ids
                    .map(function (id) {
                        const s = byId[id];
                        if (!s) return null;
                        return Object.assign({}, s, { uses: counts[id] || 0 });
                    })
                    .filter(Boolean);
            } catch (e) {
                return [];
            }
        },

        async countUses(soundId) {
            if (!soundId || !db) return 0;

            try {
                const { count, error } = await db
                    .from("cma_community_posts")
                    .select("id", { count: "exact", head: true })
                    .eq("sound_id", soundId);

                if (error) return 0;
                return count || 0;
            } catch (e) {
                return 0;
            }
        },

        async reelsUsing(soundId, limit) {
            if (!soundId || !db) return [];

            try {
                const { data, error } = await db
                    .from("cma_community_posts")
                    .select("id,user_id,image_url,media_type,created_at")
                    .eq("sound_id", soundId)
                    .eq("media_type", "video")
                    .order("created_at", { ascending: false })
                    .limit(limit || 30);

                if (error) return [];
                return data || [];
            } catch (e) {
                return [];
            }
        },

        // Video post-er jonno tar nijer audio theke sound
        // banaw (post insert-er AGE call hoy — source_post_id
        // pore best-effort boshe).
        async createReelSoundForVideo(videoUrl, userId) {
            if (!db || !videoUrl || !userId) return null;

            try {
                let label = "Original audio";

                try {
                    const { data: prof } = await db
                        .from("cma_community_profiles")
                        .select("username,full_name")
                        .eq("user_id", userId)
                        .maybeSingle();

                    if (prof && prof.username) {
                        label = "Original audio · @" + prof.username;
                    } else if (prof && prof.full_name) {
                        label = "Original audio · " + prof.full_name;
                    }
                } catch (e) {}

                const { data, error } = await db
                    .from("cma_sounds")
                    .insert({
                        title: label,
                        audio_url: videoUrl,
                        source_type: "reel",
                        source_post_id: null,
                        author_id: userId
                    })
                    .select("*")
                    .single();

                if (error || !data) return null;
                soundCache.set(data.id, data);
                return data;
            } catch (e) {
                return null;
            }
        },

        async canUploadSound() {
            const user = typeof Core.getCurrentUser === "function"
                ? Core.getCurrentUser()
                : null;

            if (!user || !db) return false;
            if (uploadRoleCache.userId === user.id) {
                return uploadRoleCache.allowed;
            }

            let allowed = false;

            try {
                const { data, error } = await db
                    .from("community_creator_roles")
                    .select("role")
                    .eq("user_id", user.id);

                if (!error) {
                    const held = (data || []).map(function (r) { return r.role; });
                    allowed = UPLOAD_ROLES.some(function (r) {
                        return held.indexOf(r) !== -1;
                    });
                }
            } catch (e) {}

            uploadRoleCache = { userId: user.id, allowed: allowed };
            return allowed;
        },

        // Library-te gan/audio upload (admin/creator).
        async uploadLibrarySound(title, file) {
            const user = typeof Core.getCurrentUser === "function"
                ? Core.getCurrentUser()
                : null;

            if (!user) {
                notice("Please login first.", "error");
                return null;
            }

            title = String(title || "").trim();
            if (!title) {
                notice("Sound-er ekta naam dao.", "error");
                return null;
            }

            if (!file || String(file.type || "").indexOf("audio/") !== 0) {
                notice("Shudhu audio file deya jabe (MP3, WAV, OGG).", "error");
                return null;
            }

            if (file.size > MAX_AUDIO_MB * 1024 * 1024) {
                notice("Audio " + MAX_AUDIO_MB + " MB-er beshi hote parbe na.", "error");
                return null;
            }

            const extMap = {
                "audio/mpeg": "mp3",
                "audio/mp3": "mp3",
                "audio/wav": "wav",
                "audio/x-wav": "wav",
                "audio/ogg": "ogg",
                "audio/webm": "webm",
                "audio/mp4": "m4a",
                "audio/x-m4a": "m4a"
            };
            const ext = extMap[file.type] || "mp3";
            const path = "sounds/" + user.id + "/" + Date.now() + "." + ext;

            try {
                const { error: uploadError } = await db
                    .storage
                    .from(BUCKET)
                    .upload(path, file, {
                        upsert: false,
                        contentType: file.type
                    });

                if (uploadError) throw uploadError;

                const { data: publicData } = db
                    .storage
                    .from(BUCKET)
                    .getPublicUrl(path);

                const audioUrl = publicData && publicData.publicUrl;
                if (!audioUrl) throw new Error("Audio URL unavailable.");

                const { data, error } = await db
                    .from("cma_sounds")
                    .insert({
                        title: title,
                        audio_url: audioUrl,
                        source_type: "library",
                        source_post_id: null,
                        author_id: user.id
                    })
                    .select("*")
                    .single();

                if (error || !data) throw error || new Error("Sound save failed.");

                soundCache.set(data.id, data);
                return data;
            } catch (e) {
                console.error("Library sound upload error:", e);
                notice("Sound upload hoy nai. Abar cheshta koro.", "error");
                return null;
            }
        },

        // ================= SOUND PAGE =================

        openSoundPage(soundId) {
            if (!soundId) return;
            document.dispatchEvent(new CustomEvent("cma:navigate", {
                detail: { page: "sound", userId: soundId }
            }));
        },

        async render(root) {
            root = root || (typeof Core.getRoot === "function" ? Core.getRoot() : null);
            if (!root) return;

            document.body.classList.remove("cma-reels-open");

            const params = new URLSearchParams(window.location.search);
            const soundId = params.get("soundId") || "";

            root.innerHTML = `
                <main class="cma-community cma-sound-page">
                    <div class="cma-sound-head">
                        <button type="button" class="cma-sound-back" data-cma-sound-back aria-label="Back">${BACK_SVG}</button>
                        <span class="cma-sound-head-title">Sound</span>
                    </div>
                    <p class="cma-empty-message">Loading sound...</p>
                </main>
            `;

            root.querySelector("[data-cma-sound-back]")
                .addEventListener("click", function () {
                    if (window.history.length > 1) {
                        window.history.back();
                    } else {
                        document.dispatchEvent(new CustomEvent("cma:navigate", {
                            detail: { page: "home" }
                        }));
                    }
                });

            if (!soundId) {
                root.querySelector(".cma-empty-message").textContent =
                    "Sound khuje pawa jay nai.";
                return;
            }

            const sound = await Sounds.getSound(soundId);

            if (!sound) {
                root.querySelector(".cma-empty-message").textContent =
                    "Sound khuje pawa jay nai.";
                return;
            }

            let authorName = "";
            let authorUser = "";

            try {
                if (sound.author_id && db) {
                    const { data: prof } = await db
                        .from("cma_community_profiles")
                        .select("full_name,username")
                        .eq("user_id", sound.author_id)
                        .maybeSingle();

                    if (prof) {
                        authorName = prof.full_name || "";
                        authorUser = prof.username || "";
                    }
                }
            } catch (e) {}

            const uses = await Sounds.countUses(sound.id);
            const reels = await Sounds.reelsUsing(sound.id, 30);

            // Explore more sounds — ei sound-ta baad diye
            // trending + library theke aro sound.
            let explore = [];
            try {
                const trending = await Sounds.listTrendingSounds(20);
                const library = await Sounds.listLibrarySounds(20);
                const seen = {};
                seen[sound.id] = true;
                explore = trending.concat(library).filter(function (s) {
                    if (!s || seen[s.id]) return false;
                    seen[s.id] = true;
                    return true;
                }).slice(0, 8);
            } catch (e) {}

            const isReelSound = sound.source_type === "reel";
            const coverHTML = isReelSound && sound.audio_url
                ? `<video class="cma-sound-cover-video" src="${esc(sound.audio_url)}" muted loop autoplay playsinline preload="metadata"></video>`
                : `<div class="cma-sound-disc-big">${MUSIC_SVG}</div>`;

            const saved = Sounds.isSoundSaved(sound.id);
            const main = root.querySelector(".cma-sound-page");

            main.innerHTML = `
                <div class="cma-sound-head">
                    <button type="button" class="cma-sound-back" data-cma-sound-back aria-label="Back">${BACK_SVG}</button>
                    <span class="cma-sound-head-title">Sound</span>
                </div>
                <div class="cma-sound-hero">
                    <div class="cma-sound-cover">${coverHTML}</div>
                    <div class="cma-sound-hero-text">
                        <strong class="cma-sound-title">${esc(sound.title)}</strong>
                        <span class="cma-sound-author">${authorUser ? "@" + esc(authorUser) : esc(authorName) || "Neaara"}</span>
                        <span class="cma-sound-uses">${uses} reel${uses === 1 ? "" : "s"} use this sound</span>
                    </div>
                </div>
                <div class="cma-sound-actions">
                    <button type="button" class="cma-sound-act-btn" data-cma-sound-preview-btn>${PLAY_SVG}<span>Preview</span></button>
                    <button type="button" class="cma-sound-act-btn ${saved ? "saved" : ""}" data-cma-sound-save-btn>${saved ? BOOKMARK_FILL_SVG : BOOKMARK_SVG}<span>${saved ? "Saved" : "Save"}</span></button>
                </div>
                ${explore.length ? `
                <div class="cma-sound-explore">
                    <h3 class="cma-sound-section-title">Explore more sounds</h3>
                    <div class="cma-sound-explore-list">
                        ${explore.map(function (s) {
                            const thumb = s.source_type === "reel" && s.audio_url
                                ? `<video src="${esc(s.audio_url)}" muted playsinline preload="metadata"></video>`
                                : `<span class="cma-sound-row-disc">${MUSIC_SVG}</span>`;
                            return `
                            <div class="cma-sound-row" data-cma-sound-id="${esc(s.id)}">
                                <span class="cma-sound-row-cover">${thumb}</span>
                                <button type="button" class="cma-sound-info" data-cma-sound-open="${esc(s.id)}">
                                    <span class="cma-sound-row-title">${esc(s.title)}</span>
                                    <span class="cma-sound-row-sub">${s.source_type === "reel" ? "Original audio" : "Library"}${s.uses != null ? " · " + s.uses + " uses" : ""}</span>
                                </button>
                                <button type="button" class="cma-sound-row-use" data-cma-sound-explore-use="${esc(s.id)}" aria-label="Use this sound">${CAMERA_SVG}</button>
                            </div>`;
                        }).join("")}
                    </div>
                </div>` : ""}
                <div class="cma-sound-grid-wrap">
                    <h3 class="cma-sound-section-title">${uses} reel${uses === 1 ? "" : "s"} use this sound</h3>
                    <div class="cma-sound-grid">
                        ${reels.length ? reels.map(function (p) {
                            const src = esc(p.image_url || "");
                            return `
                                <button type="button" class="cma-sound-grid-item" data-cma-sound-reel="${esc(p.id)}" aria-label="Open reel">
                                    <video src="${src}" muted playsinline preload="metadata"></video>
                                </button>`;
                        }).join("") : '<p class="cma-empty-message">Ekhono kono reel ei sound use kore nai.</p>'}
                    </div>
                </div>
                <div class="cma-sound-use-bar">
                    <button type="button" class="cma-sound-use-btn" data-cma-sound-use>Use this sound</button>
                </div>
            `;

            main.querySelector("[data-cma-sound-back]")
                .addEventListener("click", function () {
                    if (window.history.length > 1) {
                        window.history.back();
                    } else {
                        document.dispatchEvent(new CustomEvent("cma:navigate", {
                            detail: { page: "home" }
                        }));
                    }
                });

            // Preview: sound-ta bajbe / thambe.
            const previewBtn = main.querySelector("[data-cma-sound-preview-btn]");
            if (previewBtn) {
                previewBtn.addEventListener("click", function () {
                    if (previewId === sound.id) {
                        pauseAudio();
                        previewBtn.innerHTML = PLAY_SVG + "<span>Preview</span>";
                    } else {
                        pauseAudio();
                        previewId = sound.id;
                        playAudioUrl(sound.audio_url);
                        previewBtn.innerHTML = PAUSE_SVG + "<span>Pause</span>";
                    }
                });
            }

            // Save / Unsave.
            const saveBtn = main.querySelector("[data-cma-sound-save-btn]");
            if (saveBtn) {
                saveBtn.addEventListener("click", function () {
                    const nowSaved = Sounds.toggleSaveSound(sound.id);
                    saveBtn.classList.toggle("saved", nowSaved);
                    saveBtn.innerHTML = (nowSaved ? BOOKMARK_FILL_SVG : BOOKMARK_SVG) +
                        "<span>" + (nowSaved ? "Saved" : "Save") + "</span>";
                    notice(nowSaved ? "Sound save hoyeche." : "Save theke sorano hoyeche.", "success");
                });
            }

            main.querySelector("[data-cma-sound-use]")
                .addEventListener("click", function () {
                    Sounds.pendingSound = sound;
                    const Feed = window.CMACommunityFeed;
                    if (Feed && typeof Feed.openCreatePost === "function") {
                        Feed.openCreatePost("video");
                    } else {
                        notice("Composer khola jay nai. Abar cheshta koro.", "error");
                    }
                });

            main.querySelectorAll("[data-cma-sound-reel]").forEach(function (btn) {
                btn.addEventListener("click", function () {
                    const postId = btn.getAttribute("data-cma-sound-reel");
                    document.dispatchEvent(new CustomEvent("cma:navigate", {
                        detail: { page: "reels", postId: postId }
                    }));
                });
            });

            main.querySelectorAll("[data-cma-sound-open]").forEach(function (btn) {
                btn.addEventListener("click", function () {
                    Sounds.openSoundPage(btn.getAttribute("data-cma-sound-open"));
                });
            });

            main.querySelectorAll("[data-cma-sound-explore-use]").forEach(function (btn) {
                btn.addEventListener("click", async function () {
                    const id = btn.getAttribute("data-cma-sound-explore-use");
                    const s = await Sounds.getSound(id);
                    if (!s) return;
                    Sounds.pendingSound = s;
                    const Feed = window.CMACommunityFeed;
                    if (Feed && typeof Feed.openCreatePost === "function") {
                        Feed.openCreatePost("video");
                    }
                });
            });
        },
        // ================= AUDIO LIBRARY (Facebook/YouTube-er moto) =================

        // Save kora sound — ei device-e (localStorage).
        getSavedSoundIds() {
            try {
                const raw = localStorage.getItem(SAVED_KEY);
                const arr = raw ? JSON.parse(raw) : [];
                return Array.isArray(arr) ? arr.filter(Boolean) : [];
            } catch (e) {
                return [];
            }
        },

        isSoundSaved(id) {
            if (!id) return false;
            return Sounds.getSavedSoundIds().indexOf(id) !== -1;
        },

        toggleSaveSound(id) {
            if (!id) return false;
            const ids = Sounds.getSavedSoundIds();
            const i = ids.indexOf(id);
            if (i !== -1) {
                ids.splice(i, 1);
            } else {
                ids.unshift(id);
            }
            try {
                localStorage.setItem(SAVED_KEY, JSON.stringify(ids.slice(0, 100)));
            } catch (e) {}
            return i === -1;
        },

        async getSavedSounds() {
            const ids = Sounds.getSavedSoundIds();
            if (!ids.length) return [];
            const sounds = await Sounds.getSoundsByIds(ids);
            const byId = {};
            sounds.forEach(function (s) { byId[s.id] = s; });
            return ids.map(function (id) { return byId[id]; }).filter(Boolean);
        },

        // ================= SOUND PICKER (COMPOSER) =================

        // "Add sound"-e tap korle full-screen Audio Library
        // khulbe — Trending / Library / Saved tab, search,
        // preview, Use button. Shudhu video post-er jonno.
        async openSoundPicker(opts) {
            opts = opts || {};
            const onPick = opts.onPick;
            const currentId = opts.currentId || null;

            const overlay = document.createElement("div");
            overlay.className = "cma-audio-library-overlay";
            overlay.innerHTML = `
                <div class="cma-audio-library" role="dialog" aria-modal="true" aria-label="Add sound">
                    <div class="cma-audio-lib-head">
                        <button type="button" class="cma-audio-lib-close" data-cma-lib-close aria-label="Close">${CLOSE_SVG}</button>
                        <span class="cma-audio-lib-title">Add sound</span>
                        <span class="cma-audio-lib-spacer"></span>
                    </div>
                    <label class="cma-audio-lib-search">
                        ${SEARCH_SVG}
                        <input type="search" id="cmaAudioLibSearch" placeholder="Search sounds" autocomplete="off">
                    </label>
                    <div class="cma-audio-lib-tabs">
                        <button type="button" class="cma-audio-lib-tab on" data-cma-lib-tab="trending">Trending</button>
                        <button type="button" class="cma-audio-lib-tab" data-cma-lib-tab="library">Library</button>
                        <button type="button" class="cma-audio-lib-tab" data-cma-lib-tab="saved">Saved</button>
                    </div>
                    <div class="cma-sound-upload cma-audio-lib-upload" id="cmaAudioLibUpload" hidden>
                        <input type="text" id="cmaSoundTitle" placeholder="Sound-er naam" maxlength="80">
                        <label class="cma-sound-file-btn">
                            Audio file bechho
                            <input type="file" id="cmaSoundFile" accept="audio/*" hidden>
                        </label>
                        <span class="cma-sound-file-name" id="cmaSoundFileName"></span>
                        <button type="button" class="cma-sound-upload-btn" id="cmaSoundUploadBtn">Upload sound</button>
                    </div>
                    <div class="cma-audio-lib-list" id="cmaAudioLibList">
                        <p class="cma-create-sub-hint">Loading sounds...</p>
                    </div>
                </div>
            `;

            document.body.appendChild(overlay);

            const close = function () {
                pauseAudio();
                if (keyHandler) {
                    document.removeEventListener("keydown", keyHandler, true);
                }
                overlay.remove();
            };

            // Escape-e library bondho hobe, composer khola thakbe.
            const keyHandler = function (event) {
                if (event.key !== "Escape") return;
                event.preventDefault();
                event.stopPropagation();
                close();
            };
            document.addEventListener("keydown", keyHandler, true);

            overlay
                .querySelectorAll("[data-cma-lib-close]")
                .forEach(function (el) {
                    el.addEventListener("click", close);
                });

            let tab = "trending";
            let library = [];
            let trending = [];
            let saved = [];
            let query = "";

            const listEl = overlay.querySelector("#cmaAudioLibList");
            const uploadBox = overlay.querySelector("#cmaAudioLibUpload");

            const coverFor = function (s) {
                if (s.source_type === "reel" && s.audio_url) {
                    return `<video src="${esc(s.audio_url)}" muted playsinline preload="metadata"></video>`;
                }
                return `<span class="cma-sound-row-disc">${MUSIC_SVG}</span>`;
            };

            const renderList = function () {
                const rows = (tab === "library" ? library : tab === "saved" ? saved : trending)
                    .filter(function (s) {
                        if (!query) return true;
                        return String(s.title || "")
                            .toLowerCase()
                            .indexOf(query) !== -1;
                    });

                if (!rows.length) {
                    listEl.innerHTML = '<p class="cma-create-sub-hint">' +
                        (tab === "library"
                            ? "Library-te ekhono kono sound nai."
                            : tab === "saved"
                                ? "Ekhono kono sound save koro nai."
                                : "Ekhono kono trending sound nai.") +
                        "</p>";
                    return;
                }

                listEl.innerHTML = rows.map(function (s) {
                    const uses = (s.uses != null ? s.uses : null);
                    return `
                        <div class="cma-sound-row" data-cma-sound-id="${esc(s.id)}">
                            <span class="cma-sound-row-cover">${coverFor(s)}</span>
                            <button type="button" class="cma-sound-preview" data-cma-sound-preview="${esc(s.id)}" aria-label="Preview">${PLAY_SVG}</button>
                            <button type="button" class="cma-sound-info" data-cma-sound-pick="${esc(s.id)}">
                                <span class="cma-sound-row-title">${esc(s.title)}</span>
                                <span class="cma-sound-row-sub">${s.source_type === "reel" ? "Original audio" : "Library"}${uses != null ? " · " + uses + " uses" : ""}</span>
                            </button>
                            <button type="button" class="cma-sound-use" data-cma-sound-pick="${esc(s.id)}">${currentId === s.id ? "Selected" : "Use"}</button>
                        </div>`;
                }).join("");
            };

            // Preview: row-er play button-e tap korle oi sound-ta
            // bajbe; abar tap korle thambe.
            listEl.addEventListener("click", function (event) {
                const prev = event.target.closest("[data-cma-sound-preview]");
                if (prev) {
                    const id = prev.getAttribute("data-cma-sound-preview");
                    const all = library.concat(trending, saved);
                    const s = all.find(function (x) { return x.id === id; });
                    if (!s) return;

                    if (previewId === id) {
                        pauseAudio();
                        prev.innerHTML = PLAY_SVG;
                    } else {
                        pauseAudio();
                        previewId = id;
                        playAudioUrl(s.audio_url);
                        listEl.querySelectorAll("[data-cma-sound-preview]")
                            .forEach(function (b) { b.innerHTML = PLAY_SVG; });
                        prev.innerHTML = PAUSE_SVG;
                    }
                    return;
                }

                const pick = event.target.closest("[data-cma-sound-pick]");
                if (pick) {
                    const id = pick.getAttribute("data-cma-sound-pick");
                    const all = library.concat(trending, saved);
                    const s = all.find(function (x) { return x.id === id; });
                    if (!s) return;
                    close();
                    if (typeof onPick === "function") onPick(s);
                }
            });

            overlay
                .querySelectorAll("[data-cma-lib-tab]")
                .forEach(function (btn) {
                    btn.addEventListener("click", function () {
                        tab = btn.getAttribute("data-cma-lib-tab");
                        overlay
                            .querySelectorAll("[data-cma-lib-tab]")
                            .forEach(function (b) {
                                b.classList.toggle(
                                    "on",
                                    b.getAttribute("data-cma-lib-tab") === tab
                                );
                            });
                        uploadBox.hidden = tab !== "library";
                        renderList();
                    });
                });

            const searchInput = overlay.querySelector("#cmaAudioLibSearch");
            if (searchInput) {
                searchInput.addEventListener("input", function () {
                    query = String(searchInput.value || "")
                        .trim()
                        .toLowerCase();
                    renderList();
                });
            }

            // Library upload — shudhu admin/creator dekhbe.
            if (await Sounds.canUploadSound()) {
                uploadBox.hidden = false;

                const fileInput = overlay.querySelector("#cmaSoundFile");
                const fileName = overlay.querySelector("#cmaSoundFileName");

                fileInput.addEventListener("change", function () {
                    const f = fileInput.files && fileInput.files[0];
                    fileName.textContent = f ? f.name : "";
                });

                overlay
                    .querySelector("#cmaSoundUploadBtn")
                    .addEventListener("click", async function () {
                        const titleInput = overlay.querySelector("#cmaSoundTitle");
                        const f = fileInput.files && fileInput.files[0];
                        const made = await Sounds.uploadLibrarySound(
                            titleInput ? titleInput.value : "",
                            f
                        );

                        if (!made) return;

                        notice("Sound upload hoyeche.", "success");
                        library.unshift(made);
                        if (titleInput) titleInput.value = "";
                        fileInput.value = "";
                        fileName.textContent = "";
                        renderList();
                    });
            }

            library = await Sounds.listLibrarySounds(30);
            trending = await Sounds.listTrendingSounds(20);
            saved = await Sounds.getSavedSounds();
            renderList();
        },
        // ================= REEL HOOKS =================

        // Reel slide-e disc button + "♪ title" line bosaw.
        enhanceReelSlide(slide, post, sound) {
            if (!slide || !post || !sound) return;

            slide._cmaSound = sound;

            // Disc — rail-er ekdom niche, "..." button-er
            // corner-e (YouTube-er moto). Prottek audio-r
            // nijer cover: reel sound hole video-r frame,
            // library sound hole music note.
            if (!slide.querySelector("[data-cma-reel-sound-disc]")) {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "cma-reel-sound-disc";
                btn.setAttribute("data-cma-reel-sound-disc", post.id);
                btn.setAttribute("aria-label", "Sound on/off");
                if (sound.source_type === "reel" && sound.audio_url) {
                    btn.innerHTML = '<span class="cma-disc-cover"><video src="' +
                        esc(sound.audio_url) +
                        '" muted playsinline preload="metadata"></video></span>';
                } else {
                    btn.innerHTML = '<span class="cma-disc-note">' + MUSIC_SVG + "</span>";
                }
                slide.appendChild(btn);
            }

            const overlay = slide.querySelector(".cma-reel-overlay");

            if (overlay && !overlay.querySelector("[data-cma-reel-sound-open]")) {
                const line = document.createElement("button");
                line.type = "button";
                line.className = "cma-reel-sound-line";
                line.setAttribute("data-cma-reel-sound-open", sound.id);
                line.innerHTML =
                    '<span class="cma-reel-sound-ico">' + MUSIC_SVG + "</span>" +
                    '<span class="cma-reel-sound-title">' + esc(sound.title) + "</span>";
                overlay.appendChild(line);
            }
        },

        // Mute button-e tap: oi reel-er sound on/off.
        toggleSoundForSlide(slide) {
            if (!slide || !slide._cmaSound) return;

            const video = slide.querySelector("video[data-cma-reel-video]");
            if (!video) return;

            soundOn = !soundOn;

            if (soundOn && video.paused) {
                delete video.dataset.cmaUserPaused;
                video.play().catch(function () {});
            }

            Sounds.syncWithVideo(video);
        },

        // Reel observer / tap theke call hoy: video cholle
        // sound cholbe, thamle sound thambe.
        syncWithVideo(video) {
            if (!video) return;

            const slide = video.closest(".cma-reel");
            const sound = slide && slide._cmaSound ? slide._cmaSound : null;
            const postId = slide ? slide.dataset.postId : null;

            if (!video.isConnected) {
                pauseAudio();
                Sounds.markDiscs();
                return;
            }

            if (video.paused || !sound || !soundOn) {
                if (sound && sound.source_post_id === postId) {
                    video.muted = true;
                }
                pauseAudio();
                Sounds.markDiscs();
                return;
            }

            if (sound.source_post_id === postId) {
                // Nijer sound — video-r nijer audio-i cholbe.
                pauseAudio();
                video.muted = false;
            } else {
                // Onno karo sound / library — alada audio chalaw,
                // video mute rakho.
                video.muted = true;
                playAudioUrl(sound.audio_url);
            }

            Sounds.markDiscs();
        },

        // Kon disc-ta ghurbe (shudhu je reel-er sound cholche).
        markDiscs() {
            document
                .querySelectorAll(".cma-reel-sound-disc")
                .forEach(function (disc) {
                    const slide = disc.closest(".cma-reel");
                    const video = slide
                        ? slide.querySelector("video[data-cma-reel-video]")
                        : null;

                    const playing = !!(
                        soundOn &&
                        slide &&
                        slide._cmaSound &&
                        video &&
                        !video.paused
                    );

                    disc.classList.toggle("playing", playing);
                });

            // Mute button-er icon-o eki state follow korbe.
            document
                .querySelectorAll(".cma-reel-mute")
                .forEach(function (btn) {
                    const slide = btn.closest(".cma-reel");
                    const video = slide
                        ? slide.querySelector("video[data-cma-reel-video]")
                        : null;
                    const playing = !!(
                        soundOn &&
                        slide &&
                        slide._cmaSound &&
                        video &&
                        !video.paused
                    );
                    btn.classList.toggle("on", playing);
                });
        }
    };

    // Onno page-e gele reel-er sound thambe (audio element
    // DOM theke shora video-r sathe thambe na, tai nije thamaw).
    document.addEventListener("cma:navigate", function () {
        pauseAudio();
    });

    window.CMACommunitySounds = Sounds;
})();

