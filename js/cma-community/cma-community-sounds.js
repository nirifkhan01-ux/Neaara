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

            const main = root.querySelector(".cma-sound-page");

            main.innerHTML = `
                <div class="cma-sound-head">
                    <button type="button" class="cma-sound-back" data-cma-sound-back aria-label="Back">${BACK_SVG}</button>
                    <span class="cma-sound-head-title">Sound</span>
                </div>
                <div class="cma-sound-hero">
                    <div class="cma-sound-disc-big">${MUSIC_SVG}</div>
                    <div class="cma-sound-hero-text">
                        <strong class="cma-sound-title">${esc(sound.title)}</strong>
                        <span class="cma-sound-author">${authorUser ? "@" + esc(authorUser) : esc(authorName) || "Neaara"}</span>
                        <span class="cma-sound-uses">${uses} reel${uses === 1 ? "" : "s"} use this sound</span>
                    </div>
                </div>
                <button type="button" class="cma-sound-use-btn" data-cma-sound-use>Use this sound</button>
                <div class="cma-sound-grid">
                    ${reels.length ? reels.map(function (p) {
                        const src = esc(p.image_url || "");
                        return `
                            <button type="button" class="cma-sound-grid-item" data-cma-sound-reel="${esc(p.id)}" aria-label="Open reel">
                                <video src="${src}" muted playsinline preload="metadata"></video>
                            </button>`;
                    }).join("") : '<p class="cma-empty-message">Ekhono kono reel ei sound use kore nai.</p>'}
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
        },

        // ================= SOUND PICKER (COMPOSER) =================

        // Composer-er subsheet-e picker khole. onPick(sound)
        // call hobe jokhon user ekta sound bechhe nebe.
        async openSoundPicker(opts) {
            opts = opts || {};
            const onPick = opts.onPick;
            const currentId = opts.currentId || null;

            const host = document.querySelector(
                "#cmaCreatePostOverlay #cmaCreateSubSheet"
            );

            let sheetHost = host;
            let ownOverlay = null;

            if (!sheetHost) {
                ownOverlay = document.createElement("div");
                ownOverlay.className = "cma-sound-picker-overlay";
                document.body.appendChild(ownOverlay);
                sheetHost = ownOverlay;
            }

            sheetHost.innerHTML = `
                <div class="cma-create-sub">
                    <div class="cma-create-sub-backdrop" data-cma-sound-picker-close></div>
                    <div class="cma-create-sub-card cma-sound-picker">
                        <div class="cma-create-sub-head">
                            <button type="button" class="cma-create-sub-back" data-cma-sound-picker-close aria-label="Back">${BACK_SVG}</button>
                            <span class="cma-create-sub-title">Add sound</span>
                            <span class="cma-create-sub-done" data-cma-sound-picker-close>Done</span>
                        </div>
                        <div class="cma-sound-tabs">
                            <button type="button" class="cma-sound-tab on" data-cma-sound-tab="library">Library</button>
                            <button type="button" class="cma-sound-tab" data-cma-sound-tab="trending">Trending</button>
                        </div>
                        <label class="cma-create-sub-search">
                            ${SEARCH_SVG}
                            <input type="search" id="cmaSoundSearch" placeholder="Search sounds" autocomplete="off">
                        </label>
                        <div class="cma-sound-upload" id="cmaSoundUpload" hidden>
                            <input type="text" id="cmaSoundTitle" placeholder="Sound-er naam" maxlength="80">
                            <label class="cma-sound-file-btn">
                                Audio file bechho
                                <input type="file" id="cmaSoundFile" accept="audio/*" hidden>
                            </label>
                            <span class="cma-sound-file-name" id="cmaSoundFileName"></span>
                            <button type="button" class="cma-sound-upload-btn" id="cmaSoundUploadBtn">Upload sound</button>
                        </div>
                        <div class="cma-create-sub-list cma-sound-list" id="cmaSoundList">
                            <p class="cma-create-sub-hint">Loading sounds...</p>
                        </div>
                    </div>
                </div>
            `;

            const close = function () {
                pauseAudio();
                if (ownOverlay) {
                    ownOverlay.remove();
                } else if (sheetHost) {
                    sheetHost.innerHTML = "";
                }
            };

            sheetHost
                .querySelectorAll("[data-cma-sound-picker-close]")
                .forEach(function (el) {
                    el.addEventListener("click", close);
                });

            let tab = "library";
            let library = [];
            let trending = [];
            let query = "";

            const listEl = sheetHost.querySelector("#cmaSoundList");
            const uploadBox = sheetHost.querySelector("#cmaSoundUpload");

            const renderList = function () {
                const rows = (tab === "library" ? library : trending)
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
                            : "Ekhono kono trending sound nai.") +
                        "</p>";
                    return;
                }

                listEl.innerHTML = rows.map(function (s) {
                    const uses = (s.uses != null ? s.uses : null);
                    return `
                        <div class="cma-sound-row" data-cma-sound-id="${esc(s.id)}">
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
                    const all = library.concat(trending);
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
                    const all = library.concat(trending);
                    const s = all.find(function (x) { return x.id === id; });
                    if (!s) return;
                    close();
                    if (typeof onPick === "function") onPick(s);
                }
            });

            sheetHost
                .querySelectorAll("[data-cma-sound-tab]")
                .forEach(function (btn) {
                    btn.addEventListener("click", function () {
                        tab = btn.getAttribute("data-cma-sound-tab");
                        sheetHost
                            .querySelectorAll("[data-cma-sound-tab]")
                            .forEach(function (b) {
                                b.classList.toggle(
                                    "on",
                                    b.getAttribute("data-cma-sound-tab") === tab
                                );
                            });
                        uploadBox.hidden = tab !== "library";
                        renderList();
                    });
                });

            const searchInput = sheetHost.querySelector("#cmaSoundSearch");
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

                const fileInput = sheetHost.querySelector("#cmaSoundFile");
                const fileName = sheetHost.querySelector("#cmaSoundFileName");

                fileInput.addEventListener("change", function () {
                    const f = fileInput.files && fileInput.files[0];
                    fileName.textContent = f ? f.name : "";
                });

                sheetHost
                    .querySelector("#cmaSoundUploadBtn")
                    .addEventListener("click", async function () {
                        const titleInput = sheetHost.querySelector("#cmaSoundTitle");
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
            renderList();
        },

        // ================= REEL HOOKS =================

        // Reel slide-e disc button + "♪ title" line bosaw.
        enhanceReelSlide(slide, post, sound) {
            if (!slide || !post || !sound) return;

            slide._cmaSound = sound;

            const actions = slide.querySelector(".cma-reel-actions");

            if (actions && !actions.querySelector("[data-cma-reel-sound-disc]")) {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "cma-reel-action cma-reel-sound-disc";
                btn.setAttribute("data-cma-reel-sound-disc", post.id);
                btn.setAttribute("aria-label", "Sound on/off");
                btn.innerHTML = '<span class="cma-disc-note">' + MUSIC_SVG + "</span>";
                actions.appendChild(btn);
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

        // Disc-e tap: oi reel-er sound on/off.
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
        }
    };

    // Onno page-e gele reel-er sound thambe (audio element
    // DOM theke shora video-r sathe thambe na, tai nije thamaw).
    document.addEventListener("cma:navigate", function () {
        pauseAudio();
    });

    window.CMACommunitySounds = Sounds;
})();
