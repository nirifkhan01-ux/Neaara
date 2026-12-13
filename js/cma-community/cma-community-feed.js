
/* =========================================
   NEAARA
   COMMUNITY FEED MODULE
   Standard Post Card + Composer + Events
   PART 1 OF 3
========================================= */

(function () {
    "use strict";

    const Core = window.CMACommunityCore;

    if (!Core || !Core.db) {
        console.error("Community Core is not loaded.");
        return;
    }

    const db = Core.db;

    // Presence ring live update: keu online/offline hole feed-o
    // comment-er avatar ring-er rong sathe sathe bodle jabe.
    // (Core.onPresenceChange na thakle — purono core cache —
    // render-er shomoy-er class-i thakbe.)
    function refreshFeedPresence() {
        const rootEl = document.getElementById("pageContent");
        if (!rootEl || typeof Core.isUserOnline !== "function") return;

        rootEl.querySelectorAll("[data-presence-user]").forEach(function (node) {
            const online = Core.isUserOnline(node.dataset.presenceUser);
            node.classList.toggle("cma-presence-on", online);
            node.classList.toggle("cma-presence-off", !online);
        });
    }

    if (typeof Core.onPresenceChange === "function") {
        Core.onPresenceChange(refreshFeedPresence);
    }

    // Facebook-style reactions: 6 emoji (post + comment — ek-i set).
    const REACTION_TYPES = [
        { type: "like", emoji: "👍", label: "Like" },
        { type: "love", emoji: "❤️", label: "Love" },
        { type: "haha", emoji: "😂", label: "Haha" },
        { type: "wow", emoji: "😮", label: "Wow" },
        { type: "sad", emoji: "😢", label: "Sad" },
        { type: "angry", emoji: "😡", label: "Angry" }
    ];

    const REACTION_EMOJI = {};
    REACTION_TYPES.forEach(r => { REACTION_EMOJI[r.type] = r.emoji; });

    // Stories (24h): row-er data + viewer state.
    let storyGroups = [];
    let storySeenIds = new Set();
    let storyViewerState = null;

    // Photo viewer (feed photo tap): khola thakle state,
    // na thakle null. Story viewer-er motoi pattern.
    let photoViewerState = null;
    let storyInput = null;

    // Long-press (Like dhore rakha) picker-er jonno shared state.
    let longPressTimer = null;
    let longPressFired = false;
    let suppressNextClick = false;

    // Reels video: single tap (pause/play) vs double-tap (like)
    // alada korte prothom tap-e 280ms wait — Instagram-er moto.
    let reelTapTimer = null;
    let reelTapLastTime = 0;
    let reelTapVideo = null;

    // Create Post screen (Facebook-style): khola thakle state,
    // na thakle null. tags = Map(user_id -> profile).
    let createPostState = null;

    const Icons = {
        home: `<svg viewBox="0 0 24 24"><path d="m3 10 9-7 9 7M5 9v12h14V9M9 21v-7h6v7"/></svg>`,
        profile: `<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>`,
        friends: `<svg viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
        creator: `<svg viewBox="0 0 24 24"><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="5" rx="1.5"/><rect x="13" y="10" width="8" height="11" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/></svg>`,
        notification: `<svg viewBox="0 0 24 24"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>`,
        reels: `<svg viewBox="0 0 24 24"><rect x="2.5" y="2.5" width="19" height="19" rx="5"/><path d="M10 8.75v6.5l5.5-3.25z" fill="currentColor" stroke="none"/></svg>`,
        shop: `<svg viewBox="0 0 24 24"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>`,
        search: `<svg viewBox="0 0 24 24"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg>`,
        menu: `<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg>`,
 message: `<svg viewBox="0 0 24 24"><path d="M21 11.5a8.5 8.5 0 0 1-12.2 7.7L3 21l1.8-5.2A8.5 8.5 0 1 1 21 11.5Z"/><path d="M8 11h8M8 15h5"/></svg>`,
        thumb: `<svg viewBox="0 0 24 24"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3z"/><path d="M7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/></svg>`,
        heart: `<svg viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`,
        share: `<svg viewBox="0 0 24 24"><polyline points="15 14 20 9 15 4"/><path d="M4 20v-7a4 4 0 0 1 4-4h12"/></svg>`,
        soundOff: `<svg viewBox="0 0 24 24"><path d="M11 5 6 9H2v6h4l5 4z"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`,
        soundOn: `<svg viewBox="0 0 24 24"><path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>`,
        globe: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.7 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.7-3.8-9S9.5 5.6 12 3Z"/></svg>`,
        photo: `<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.5"/><path d="m21 15-5-5L5 20"/></svg>`,
        video: `<svg viewBox="0 0 24 24"><rect x="2" y="5" width="15" height="14" rx="2"/><path d="m17 10 5-3v10l-5-3z"/></svg>`,
        camera: `<svg viewBox="0 0 24 24"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>`,
        tag: `<svg viewBox="0 0 24 24"><path d="M20.59 13.41 12 22 2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82Z"/><circle cx="7" cy="7" r="1.2" fill="currentColor" stroke="none"/></svg>`,
        pin: `<svg viewBox="0 0 24 24"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0Z"/><circle cx="12" cy="10" r="3"/></svg>`,
        back: `<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>`,
        x: `<svg viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg>`,
        check: `<svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg>`,
        music: `<svg viewBox="0 0 24 24"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`
    };

    const Feed = {
        activePostId: null,
        activeReplyId: null,
        activeReplyName: "",
        boundCommentLayers: new WeakSet(),

        openMemberProfile(userId) {
            if (!userId) return;

            window.dispatchEvent(new CustomEvent("cma:navigate", {
                detail: {
                    page: "profile",
                    userId
                }
            }));
        },

        // Facebook-style entry, ek line-e: avatar + pill + Photo/Video.
        // Age duita row chilo (pill upore, button niche) — tai composer
        // lomba hoye beshi space nito. Ekhon FB-er moto ek row.
        renderComposer() {
            return `
                <section class="cma-composer">

                    <div class="cma-composer-top">

                        <div id="cmaComposerAvatar" class="cma-composer-avatar"
                            role="button" tabindex="0"
                            data-cma-action="open-profile"
                            aria-label="Open your profile">
                            <svg viewBox="0 0 24 24"
                                width="22" height="22"
                                fill="none" stroke="var(--cma-text)"
                                stroke-width="1.7">
                                <circle cx="12" cy="8" r="4"/>
                                <path d="M4 21a8 8 0 0 1 16 0"/>
                            </svg>
                        </div>

                        <button
                            type="button"
                            class="cma-composer-pill"
                            data-cma-action="create-post"
                            aria-label="Create a post"
                            data-i18n="composer.whatsOnMind">
                            What's on your mind?
                        </button>

                        <button
                            type="button"
                            class="cma-photo-button"
                            data-cma-action="photo">
                            <svg viewBox="0 0 24 24"
                                width="20" height="20"
                                fill="none" stroke="currentColor"
                                stroke-width="1.8"
                                stroke-linecap="round"
                                stroke-linejoin="round">
                                <rect x="3" y="4" width="18" height="16" rx="2"/>
                                <circle cx="8.5" cy="9" r="1.5"/>
                                <path d="m21 15-5-5L5 20"/>
                            </svg>
                            <span data-i18n="feed.photo">Photo</span>
                        </button>

                        <button
                            type="button"
                            class="cma-photo-button"
                            data-cma-action="video">
                            <svg viewBox="0 0 24 24"
                                width="20" height="20"
                                fill="none" stroke="currentColor"
                                stroke-width="1.8"
                                stroke-linecap="round"
                                stroke-linejoin="round">
                                <rect x="2" y="5" width="15" height="14" rx="2"/>
                                <path d="m17 10 5-3v10l-5-3z"/>
                            </svg>
                            <span data-i18n="feed.video">Video</span>
                        </button>

                    </div>

                </section>
            `;
        },

       async loadComposerAvatar(root) {
    const avatarBox = root?.querySelector("#cmaComposerAvatar");
    const user = Core.getCurrentUser();

    if (!avatarBox || !user) return;

    try {
        const { data, error } = await db
            .from("cma_community_profiles")
            .select("avatar_url")
            .eq("user_id", user.id)
            .maybeSingle();

        if (error) throw error;

        const avatarURL = Core.safeImageURL(data?.avatar_url);

        if (!avatarURL) return;

        const image = document.createElement("img");

        image.src = avatarURL;
        image.alt = "Profile picture";
        image.style.width = "100%";
        image.style.height = "100%";
        image.style.objectFit = "cover";
        image.style.display = "block";

        image.onerror = () => {
            image.remove();
        };

        avatarBox.innerHTML = "";
        avatarBox.appendChild(image);

    } catch (error) {
        console.error("Composer avatar loading error:", error);
    }
},
       

        // Facebook-style top icon nav — Home / Friends / Reels /
        // Notification / Message. Home + Reels ekhanei banano
        // hoy; baki page-er nav router/profile theke ashe
        // (Reels button observer diye jog hoy).
        // withMarketplace=true hole dan sheshe Marketplace (shop)
        // icon-o thakbe — Reels page-e Facebook-er moto 6 ta icon.
        // Marketplace router-er page na (Menu-r view), tai er
        // button-e data-cma-page na — data-cma-marketplace, click
        // handler renderReels-e boshe.
        topNavHTML(activePage, withMarketplace) {
            const items = [
                ["home", "Home", Icons.home],
                ["friends", "Friends", Icons.friends],
                ["reels", "Reels", Icons.reels],
                ["notifications", "Notification", Icons.notification],
                ["messaging", "Message", Icons.message]
            ];

            return `
                <nav class="cma-navigation">
                    ${items.map(item => `
                        <button class="cma-nav-item${item[0] === activePage ? " active" : ""}"
                            type="button" data-cma-page="${item[0]}"
                            aria-label="${item[1]}">
                            <span class="cma-nav-icon">${item[2]}</span>
                            <span data-i18n="${item[0] === "messaging" ? "nav.message" : "nav." + item[0]}">${item[1]}</span>
                        </button>
                    `).join("")}
                    ${withMarketplace ? `
                        <button class="cma-nav-item"
                            type="button" data-cma-marketplace
                            aria-label="Marketplace">
                            <span class="cma-nav-icon">${Icons.shop}</span>
                            <span data-i18n="nav.marketplace">Marketplace</span>
                        </button>
                    ` : ""}
                </nav>
            `;
        },

        async renderHome(root) {
            root = root || Core.getRoot?.();
            if (!root) return;

            root.innerHTML = `
                <main class="cma-community">

                    <header class="cma-header">
                        <a href="?" class="cma-header-title"
            style="color:inherit;text-decoration:none;"
            aria-label="Back to main page">
                            <span class="cma-green">Neaara</span>
                        </a>

                        <div style="display:flex;align-items:center;gap:10px;">
    <button class="cma-icon-button"
        type="button" data-cma-action="search"
        aria-label="Search">
        ${Icons.search}
    </button>

    <button class="cma-icon-button"
        type="button" data-cma-action="menu"
        aria-label="Menu">
        ${Icons.menu}
    </button>
</div>
                    </header>

                    ${this.topNavHTML("home")}

                    ${this.renderComposer()}

                    <section class="cma-story-row" id="cmaStoryRow"
                        aria-label="Stories"></section>

                    <section class="cma-feed-list" id="cmaFeedList">
                        <div class="cma-empty-feed">
                            <div class="cma-empty-icon">✦</div>
                            <p>Welcome to Neaara</p>
                            <span>Community posts will appear here.</span>
                        </div>
                    </section>

                </main>

                <div id="cmaPostMenuLayer"></div>
                <div id="cmaCommentsLayer"></div>
            `;

            this.bindEvents(root);
           this.loadComposerAvatar(root);
            this.loadStories(root);
        },

        // ==================================================
        // REELS — vertical full-screen video, ekta kore
        // scroll-snap-e. Video post = cma_community_posts
        // jekhane media_type = 'video'. Like / Comment /
        // Share ager post card-er motoi kaj kore.
        // ==================================================

        async renderReels(root, options) {
            root = root || Core.getRoot?.();
            if (!root) return;

            // Reels khulle body kalo rakho — upore/niche kono
            // shada strip thakleo kalo dekhabe (video-r moto).
            document.body.classList.add("cma-reels-open");

            this.closeStoryViewer();
            this.closePhotoViewer();

            root.innerHTML = `
                <main class="cma-community cma-reels-page">

                    ${this.topNavHTML("reels", true)}

                    <section class="cma-reels" id="cmaReelsList">
                        <p class="cma-empty-message">Loading reels...</p>
                    </section>

                </main>

                <div id="cmaPostMenuLayer"></div>
                <div id="cmaCommentsLayer"></div>
            `;

            this.bindEvents(root);

            const list = root.querySelector("#cmaReelsList");
            if (!list) return;

            try {
                const { data, error } = await db
                    .from("cma_community_posts")
                    .select("*")
                    .eq("media_type", "video")
                    .order("created_at", { ascending: false })
                    .limit(50);

                if (error) throw error;

                const posts = data || [];

                if (!posts.length) {
                    list.innerHTML =
                        '<p class="cma-empty-message">Ekhono kono Reels nai.<br>Prothom Reels-ta tumi post koro!</p>';
                    return;
                }

                // Follow button-er state: amar shob friendship row
                // ekbar-e ene author onujayi map koro (Friends
                // page-er getRelationships-er motoi).
                const followMap = await this.loadReelFollowMap();
                const me = Core.getCurrentUser();

                const ids = [...new Set(posts.map(p => p.user_id))];
                let profileMap = {};

                if (ids.length) {
                    const { data: profiles } = await db
                        .from("cma_community_profiles")
                        .select("user_id,full_name,avatar_url,username")
                        .in("user_id", ids);

                    (profiles || []).forEach(p => {
                        profileMap[p.user_id] = p;
                    });
                }

                // Sound: reel gulo kon sound use kore, ek query-te
                // ene map koro (cma_sounds table na thakle khali).
                let soundMap = {};
                try {
                    const soundIds = [...new Set(
                        posts.map(p => p.sound_id).filter(Boolean)
                    )];
                    if (soundIds.length &&
                        window.CMACommunitySounds?.getSoundsByIds) {
                        const sounds = await window.CMACommunitySounds
                            .getSoundsByIds(soundIds);
                        sounds.forEach(s => { soundMap[s.id] = s; });
                    }
                } catch (e) {}

                list.innerHTML = "";

                posts.forEach(post => {
                    const profile = profileMap[post.user_id] || {};
                    const name = Core.escapeHTML(
                        profile.full_name || "Member"
                    );
                    const username = Core.escapeHTML(profile.username || "");
                    const avatarURL = Core.safeImageURL(profile.avatar_url || "");
                    const videoURL = Core.safeImageURL(post.image_url || "");
                    const caption = Core.escapeHTML(post.content || "");
                    const time = Core.escapeHTML(
                        Core.formatRelativeTime(post.created_at)
                    );
                    const authorId = Core.escapeHTML(post.user_id || "");
                    const postId = Core.escapeHTML(post.id || "");

                    // Follow button: nijer reel-e thakbe na; na
                    // thakle "Follow", pending hole "Requested"
                    // (ami pathale) ba "Accept" (se pathale),
                    // accepted hole "Friends".
                    const isOwnReel = !!me?.id && me.id === post.user_id;
                    const fstate = isOwnReel
                        ? null
                        : (followMap[post.user_id] || "follow");
                    const followLabel = fstate === "friends"
                        ? "Friends"
                        : fstate === "requested"
                            ? "Requested"
                            : fstate === "accept"
                                ? "Accept"
                                : "Follow";
                    const followHTML = !fstate ? "" : `
                        <button type="button" class="cma-reel-follow"
                            data-cma-reel-follow="${authorId}"
                            data-cma-reel-follow-state="${fstate}"
                            ${(fstate === "requested" || fstate === "friends") ? "disabled" : ""}>
                            ${followLabel}
                        </button>`;

                    const authorOnline =
                        typeof Core.isUserOnline === "function" &&
                        !!post.user_id &&
                        Core.isUserOnline(post.user_id);
                    const presenceCls = authorOnline
                        ? "cma-presence-on"
                        : "cma-presence-off";

                    const avatarHTML = avatarURL
                        ? `<img class="cma-avatar ${presenceCls}"
                            data-presence-user="${authorId}"
                            src="${avatarURL}" alt="">`
                        : `<div class="cma-avatar ${presenceCls}"
                            data-presence-user="${authorId}"></div>`;

                    const slide = document.createElement("section");
                    slide.className = "cma-reel";
                    slide.dataset.postId = post.id;
                    slide._cmaDesc = post.description || "";
                    if (post.hide_reactions) slide.classList.add("cma-reel-hide-reactions");

                    // Video edit: filter + text/sticker overlay + effect.
                    const vf = window.CMACommunityVideo?.FILTERS?.[post.video_filter];
                    const reelFilterAttr = vf && vf.css ? ` style="filter: ${vf.css}"` : "";
                    let reelOverlayHTML = "";
                    try {
                        const ovs = typeof post.video_overlays === "string"
                            ? JSON.parse(post.video_overlays)
                            : post.video_overlays;
                        const eff = post.video_effect && post.video_effect !== "none" ? post.video_effect : "";
                        if ((Array.isArray(ovs) && ovs.length) || eff) {
                            const items = (Array.isArray(ovs) ? ovs : []).map(function (o) {
                                const x = Math.max(0, Math.min(100, Number(o.x) || 50));
                                const y = Math.max(0, Math.min(100, Number(o.y) || 50));
                                const size = Math.max(12, Math.min(64, Number(o.size) || 20));
                                const cls = o.kind === "sticker" ? "cma-reel-ov-sticker" : "cma-reel-ov-text";
                                return `<span class="cma-reel-ov ${cls}" style="left:${x}%;top:${y}%;font-size:${size}px">${Core.escapeHTML(String(o.text || ""))}</span>`;
                            }).join("");
                            reelOverlayHTML = `<div class="cma-reel-overlays" aria-hidden="true">${eff ? `<i class="cma-reel-ov-effect cma-reel-ov-effect-${Core.escapeHTML(eff)}"></i>` : ""}${items}</div>`;
                        }
                    } catch (e) {}

                    slide.innerHTML = `
                        <video class="cma-reel-video"
                            src="${videoURL}"
                            ${post.thumbnail_url ? `poster="${Core.escapeHTML(post.thumbnail_url)}"` : ""}
                            muted loop playsinline
                            preload="metadata"
                            data-cma-reel-video${reelFilterAttr}></video>
                        ${reelOverlayHTML}

                        <button type="button" class="cma-reel-mute" data-cma-reel-mute="${postId}" aria-label="Sound on/off"><span class="cma-mute-ico-off">${Icons.soundOff}</span><span class="cma-mute-ico-on">${Icons.soundOn}</span></button>

                        <div class="cma-reel-play-state" aria-hidden="true"></div>

                        <div class="cma-reel-like-burst" aria-hidden="true"></div>

                        <div class="cma-reel-overlay">
                            <div class="cma-reel-author">
                                <button type="button"
                                    data-cma-open-profile="${authorId}"
                                    style="border:0;background:none;padding:0;cursor:pointer;">
                                    ${avatarHTML}
                                </button>
                                <div class="cma-reel-author-text">
                                    <div class="cma-reel-name-row">
                                        <button type="button"
                                            data-cma-open-profile="${authorId}">
                                            <strong>${name}</strong>
                                        </button>
                                        <span class="cma-reel-globe"
                                            title="Public"
                                            aria-label="Public post">${Icons.globe}</span>
                                        ${followHTML}
                                    </div>
                                    ${username ? `
                                    <button type="button"
                                        data-cma-open-profile="${authorId}"
                                        class="cma-post-user">
                                        @${username}
                                    </button>` : ""}
                                    <span class="cma-reel-time">${time}</span>
                                </div>
                            </div>
                            ${caption ? `<button type="button" class="cma-reel-caption" data-cma-reel-desc="${postId}">${caption}</button>` : ""}
                        </div>

                        <div class="cma-reel-actions">
                            <button type="button"
                                class="cma-reel-action cma-like-btn"
                                data-cma-like="${postId}" aria-pressed="false">
                                <span class="cma-like-emoji">${Icons.thumb}</span>
                                <span class="cma-reel-count"
                                    data-cma-reel-like-count></span>
                            </button>
                            <button type="button"
                                class="cma-reel-action cma-action-btn"
                                data-cma-comments="${postId}"${post.comments_enabled === false ? ' data-cma-comments-off="1"' : ""}>
                                <span class="cma-action-emoji">${Icons.message}</span>
                                <span class="cma-reel-count"
                                    data-cma-reel-comment-count></span>
                            </button>
                            <button type="button"
                                class="cma-reel-action cma-action-btn"
                                data-cma-share="${postId}">
                                <span class="cma-action-emoji">${Icons.share}</span>
                                <span class="cma-reel-count"
                                    data-cma-reel-share-count></span>
                            </button>
                        </div>

                        <button type="button" class="cma-reel-more"
                            data-cma-reel-more="${postId}"
                            aria-label="More options">
                            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.8" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.8" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.8" fill="currentColor" stroke="none"/></svg>
                        </button>

                        <div class="cma-reel-progress" aria-hidden="true">
                            <div class="cma-reel-progress-fill"
                                data-cma-reel-progress-fill></div>
                        </div>
                    `;

                    list.appendChild(slide);

                    this.loadPostReactions(post.id);
                    this.loadReelCommentCount(post.id, slide);
                    this.loadReelShareCount(post.id, slide);

                    // Sound thakle disc + "♪ title" bosaw.
                    try {
                        const snd = post.sound_id
                            ? soundMap[post.sound_id]
                            : null;
                        if (snd && window.CMACommunitySounds?.enhanceReelSlide) {
                            window.CMACommunitySounds.enhanceReelSlide(
                                slide, post, snd
                            );
                        }
                    } catch (e) {}
                });

                scanReelVideos();

                // Homepage theke video-te tap kore ashle oi
                // video-ta shamne ano — 50-ta reel-er moddhe
                // khuje scroll koro. Observer (0.6) tokhon
                // shetai auto-play korbe. Na pele (purono
                // video, list-er baire) prothom reel-i thakbe.
                const targetId = options?.postId;

                if (targetId) {
                    const target = list.querySelector(
                        '.cma-reel[data-post-id="' +
                        String(targetId).replace(/"/g, "") +
                        '"]'
                    );

                    if (target) {
                        target.scrollIntoView({
                            behavior: "auto",
                            block: "start"
                        });
                    }
                }

            } catch (e) {
                // media_type column ekhono toiri na hole (SQL run
                // hoy nai) ekhane ashbe — khali dekhabe.
                console.warn("Reels load:", e?.message || e);
                list.innerHTML =
                    '<p class="cma-empty-message">Reels load kora jay nai.</p>';
            }
        },

        // Reels rail-er count: Facebook-er moto compact — 1000 -> "1K",
        // 59000 -> "59K", 1200000 -> "1.2M". 0 hole khali string
        // (number lukano thakbe, ager motoi).
        formatReelCount(n) {
            n = Number(n) || 0;
            if (n <= 0) return "";
            if (n < 1000) return String(n);
            if (n < 1000000) {
                const k = n / 1000;
                const s = k >= 100
                    ? String(Math.round(k))
                    : String(Math.round(k * 10) / 10).replace(/\.0$/, "");
                return s + "K";
            }
            const m = n / 1000000;
            const s = m >= 100
                ? String(Math.round(m))
                : String(Math.round(m * 10) / 10).replace(/\.0$/, "");
            return s + "M";
        },

        async loadReelCommentCount(postId, slide) {
            if (!postId || !slide) return;

            try {
                const { count, error } = await db
                    .from("cma_community_comments")
                    .select("id", { count: "exact", head: true })
                    .eq("post_id", postId);

                if (error) throw error;

                const el = slide.querySelector("[data-cma-reel-comment-count]");
                if (el) el.textContent = this.formatReelCount(count);
            } catch (e) {
                console.warn("Reel comment count:", e?.message || e);
            }
        },

        // Reels-er Share count: cma_community_shares table-e koyta
        // share row ache. 0 hole number lukano thakbe (khali span).
        async loadReelShareCount(postId, slide) {
            if (!postId || !slide) return;

            try {
                const { count, error } = await db
                    .from("cma_community_shares")
                    .select("id", { count: "exact", head: true })
                    .eq("post_id", postId);

                if (error) throw error;

                const el = slide.querySelector("[data-cma-reel-share-count]");
                if (el) el.textContent = this.formatReelCount(count);
            } catch (e) {
                // Shares table ekhono toiri na hole (SQL run hoy nai)
                // count shudhu lukano thakbe — Reels cholbe.
                console.warn("Reel share count:", e?.message || e);
            }
        },

        // Reels-er Follow button-er state: amar shob friendship
        // row ekbar-e ene author onujayi map koro. Friends
        // page-er getRelationships-er motoi (cma-community-
        // friends.js): status "pending"/"accepted". Map-er
        // value: "friends" | "requested" (ami pathaisi) |
        // "accept" (se pathaise) | (na thakle "follow").
        async loadReelFollowMap() {
            const map = {};
            const me = Core.getCurrentUser();
            if (!me?.id) return map;
            try {
                const { data } = await db.from("cma_community_friendships")
                    .select("requester_id, addressee_id, status")
                    .or(`requester_id.eq.${me.id},addressee_id.eq.${me.id}`);
                (data || []).forEach(row => {
                    const other = row.requester_id === me.id
                        ? row.addressee_id
                        : row.requester_id;
                    if (row.status === "accepted") {
                        map[other] = "friends";
                    } else if (row.status === "pending") {
                        map[other] = row.requester_id === me.id
                            ? "requested"
                            : "accept";
                    }
                });
            } catch (err) {
                console.warn("Reel follow state load hoy nai:", err);
            }
            return map;
        },

        // Reels-er Follow button: Friends page-er add-friend
        // flow-er motoi (cma-community-friendships insert) —
        // notun "follow" system na. "Follow" tap korle
        // request jay, button "Requested" hoye jay; "Accept"
        // tap korle request accept hoye "Friends" hoye jay.
        async sendReelFollow(btn) {
            if (!btn) return;
            const userId = btn.getAttribute("data-cma-reel-follow");
            const state = btn.getAttribute("data-cma-reel-follow-state");
            if (!userId) return;
            if (state === "requested" || state === "friends") return;
            const me = Core.getCurrentUser();
            if (!me?.id) {
                Core.notice("Friend request pathate age log in koro.");
                return;
            }
            btn.disabled = true;
            try {
                if (state === "accept") {
                    const { error } = await db
                        .from("cma_community_friendships")
                        .update({ status: "accepted" })
                        .eq("requester_id", userId)
                        .eq("addressee_id", me.id)
                        .eq("status", "pending");
                    if (error) throw error;
                    btn.textContent = "Friends";
                    btn.setAttribute("data-cma-reel-follow-state", "friends");
                    Core.notice("Friend request accept kora hoyeche.");
                } else {
                    const { error } = await db
                        .from("cma_community_friendships")
                        .insert({
                            requester_id: me.id,
                            addressee_id: userId,
                            status: "pending"
                        });
                    if (error) throw error;
                    btn.textContent = "Requested";
                    btn.setAttribute("data-cma-reel-follow-state", "requested");
                    Core.notice("Friend request pathano hoyeche.");
                }
            } catch (err) {
                btn.disabled = false;
                Core.notice("Friend request pathano jay nai, abar try koro.");
            }
        },

        // Reels-er "..." menu: shudhu je action-gulo asholei
        // kaaj kore seguloi thakbe. Share = sharePost (Web
        // Share API na thakle link copy + share count jog).
        // Copy link = post-er URL clipboard-e. Save post /
        // Report app-e kothao nai (openPostMenu-teo sudhu
        // Edit/Delete), tai fake button banano hoy nai —
        // menu-te nei.
        openReelMoreMenu(btn) {
            if (!btn) return;
            const postId = btn.getAttribute("data-cma-reel-more");
            if (!postId) return;
            const old = document.querySelector(".cma-reel-more-menu");
            if (old) old.remove();
            const menu = document.createElement("div");
            menu.className = "cma-reel-more-menu";
            menu.innerHTML = `
                <button type="button" data-cma-reel-more-share="${postId}">Share</button>
                <button type="button" data-cma-reel-more-copy="${postId}">Copy link</button>
            `;
            btn.parentElement.appendChild(menu);
            requestAnimationFrame(() => menu.classList.add("open"));
            const close = (ev) => {
                if (!menu.contains(ev.target)) {
                    menu.remove();
                    document.removeEventListener("click", close);
                }
            };
            setTimeout(() => document.addEventListener("click", close), 0);
        },

        // Post-er link copy: sharePost-er URL-ta (/?page=
        // community&post=<id>) clipboard-e boshay. Share
        // count ekhane bare na — count shudhu ashol Share-e.
        async copyPostLink(postId) {
            if (!postId) return;
            const url = window.location.origin + "/?page=community&post=" + postId;
            try {
                if (navigator.clipboard?.writeText) {
                    await navigator.clipboard.writeText(url);
                } else {
                    const t = document.createElement("textarea");
                    t.value = url;
                    document.body.appendChild(t);
                    t.select();
                    document.execCommand("copy");
                    t.remove();
                }
                Core.notice("Post link copy hoyeche.");
            } catch (err) {
                Core.notice("Link copy kora jay nai.");
            }
        },

        // Facebook: double-tap = like + boro thumbs-up burst.
        // Double-tap kokhono unlike kore na — age thekei kono
        // reaction thakle shudhu burst dekhabe.
        async doubleTapLikeReel(slide) {
            if (!slide) return;

            flashReelLikeBurst(slide);

            const postId = slide.dataset.postId;
            if (!postId) return;

            const already = this.myPostReactions &&
                this.myPostReactions[postId];
            if (already) return;

            try {
                await this.toggleReaction(postId, "like");
            } catch (e) {
                // toggleReaction nijei error notice dey.
            }
        },

        // ==================================================
        // STORIES (24 ghonta) — Facebook-style
        // Row: Create story + gol circle (na dekha = lal ring,
        // dekha = dhushor). Tap korle full-screen viewer:
        // progress bar, auto-advance, dan/bam tap, close.
        // ==================================================

        async loadStories(root) {
            const row = (root || Core.getRoot?.())?.querySelector("#cmaStoryRow");
            if (!row) return;

            try {
                const nowIso = new Date().toISOString();

                const { data: stories, error } = await db
                    .from("cma_stories")
                    .select("id,user_id,media_url,media_type,created_at,expires_at")
                    .gt("expires_at", nowIso)
                    .order("created_at", { ascending: false })
                    .limit(100);

                if (error) throw error;

                const list = stories || [];
                const me = Core.getCurrentUser();

                let seen = new Set();

                if (me?.id && list.length) {
                    const { data: views } = await db
                        .from("cma_story_views")
                        .select("story_id")
                        .eq("user_id", me.id)
                        .in("story_id", list.map(s => s.id));

                    (views || []).forEach(v => seen.add(v.story_id));
                }

                storySeenIds = seen;

                const authorIds = [...new Set(list.map(s => s.user_id))];
                let profileMap = {};

                if (authorIds.length) {
                    const { data: profiles } = await db
                        .from("cma_community_profiles")
                        .select("user_id,full_name,avatar_url,username")
                        .in("user_id", authorIds);

                    (profiles || []).forEach(p => {
                        profileMap[p.user_id] = p;
                    });
                }

                const groupsMap = {};
                const order = [];

                list.forEach(s => {
                    if (!groupsMap[s.user_id]) {
                        groupsMap[s.user_id] = { user_id: s.user_id, stories: [] };
                        order.push(s.user_id);
                    }
                    groupsMap[s.user_id].stories.push(s);
                });

                storyGroups = order.map(uid => {
                    const g = groupsMap[uid];
                    const p = profileMap[uid] || {};

                    return {
                        user_id: uid,
                        name: p.full_name || "Member",
                        username: p.username || "",
                        avatar_url: p.avatar_url || "",
                        stories: g.stories,
                        unseen: g.stories.some(s => !seen.has(s.id))
                    };
                });

                this.renderStoryRow(row);

            } catch (e) {
                // Table ekhono toiri na hole (SQL run hoy nai)
                // row khali thakbe — feed cholbe.
                console.warn("Stories load:", e?.message || e);
                row.innerHTML = "";
            }
        },

        renderStoryRow(row) {
            if (!row) return;

            const me = Core.getCurrentUser();
            const meta = me?.user_metadata || {};
            const myAvatar = Core.safeImageURL(
                meta.avatar_url || meta.picture || meta.avatar || ""
            );
            const myName = (meta.full_name || meta.display_name ||
                me?.email?.split("@")[0] || "You");

            // Facebook-style story CARD (lomba rectangle, gol circle na):
            // Create card = nijer chobi upore + niche + button;
            // story card = notun story-r chobi bhore + upore-baam choto
            // gol avatar + naam niche. data-cma-* attribute + unseen/
            // seen class aki thake — viewer + seen-toggle bodlay na.
            const myMedia = myAvatar
                ? `<img src="${myAvatar}" alt="">`
                : `<span>${Core.escapeHTML(String(myName).charAt(0).toUpperCase())}</span>`;

            let html = `
                <button type="button" class="cma-story-card cma-story-create"
                    data-cma-story-create>
                    <span class="cma-story-card-media">${myMedia}</span>
                    <span class="cma-story-card-plus">+</span>
                    <span class="cma-story-card-name">Create story</span>
                </button>
            `;

            storyGroups.forEach((g, i) => {
                const latest = (g.stories && g.stories[0]) || {};
                let cover = "";
                if (latest.media_url) {
                    const url = Core.safeImageURL(latest.media_url);
                    cover = latest.media_type === "video"
                        ? `<video src="${url}" muted playsinline preload="metadata"></video>`
                        : `<img src="${url}" alt="">`;
                } else if (g.avatar_url) {
                    cover = `<img src="${Core.safeImageURL(g.avatar_url)}" alt="">`;
                } else {
                    cover = `<span>${Core.escapeHTML(String(g.name).charAt(0).toUpperCase())}</span>`;
                }

                const ava = g.avatar_url
                    ? `<img src="${Core.safeImageURL(g.avatar_url)}" alt="">`
                    : `<span>${Core.escapeHTML(String(g.name).charAt(0).toUpperCase())}</span>`;

                html += `
                    <button type="button"
                        class="cma-story-card ${g.unseen ? "cma-story-unseen" : "cma-story-seen"}"
                        data-cma-story-group="${i}">
                        <span class="cma-story-card-media">${cover}</span>
                        <span class="cma-story-card-ava">${ava}</span>
                        <span class="cma-story-card-name">${Core.escapeHTML(g.name)}</span>
                    </button>
                `;
            });

            row.innerHTML = html;
        },

        openStoryPicker() {
            if (!Core.requireLogin()) return;

            if (!storyInput) {
                storyInput = document.createElement("input");
                storyInput.type = "file";
                storyInput.accept = "image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime";
                storyInput.style.display = "none";

                storyInput.addEventListener("change", async () => {
                    const file = storyInput.files?.[0];
                    storyInput.value = "";
                    if (file) await this.uploadStory(file);
                });

                document.body.appendChild(storyInput);
            }

            storyInput.click();
        },

        async uploadStory(file) {
            const user = Core.getCurrentUser();

            if (!user) {
                Core.showNotice("Please login first.", "error");
                return;
            }

            const isVideo = file.type.startsWith("video/");
            const isImage = file.type.startsWith("image/");

            if (!isVideo && !isImage) {
                Core.showNotice("Shudhu photo ba video deya jabe.", "error");
                return;
            }

            if (isImage) {
                if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
                    Core.showNotice("Shudhu JPG, PNG ba WEBP photo deya jabe.", "error");
                    return;
                }

                if (file.size > 5 * 1024 * 1024) {
                    Core.showNotice("Photo 5 MB-er beshi hote parbe na.", "error");
                    return;
                }
            }

            let uploadFile = file;
            const mediaType = isVideo ? "video" : "image";

            try {
                if (isVideo) {
                    const dur = await Core.getVideoDuration(file);

                    if (dur > 30) {
                        Core.showNotice("Story video 30 second-er beshi hote parbe na.", "error");
                        return;
                    }

                    if (file.size > 50 * 1024 * 1024) {
                        Core.showNotice("Video compress hocche, ektu opekkha koro...", "info");

                        const done = await Core.compressVideoFile(file);
                        uploadFile = done.file;

                        if (uploadFile.size > 50 * 1024 * 1024) {
                            Core.showNotice("Video-ta ekhono 50 MB-er beshi — aro choto video dao.", "error");
                            return;
                        }
                    }
                }

                const ext = String(
                    (uploadFile.name.split(".").pop() || "") || (isVideo ? "mp4" : "jpg")
                ).toLowerCase().replace(/[^a-z0-9]/g, "") || (isVideo ? "mp4" : "jpg");

                // Storage policy: community-media bucket-e upload-er
                // poth-er PROTHOM folder-ta nijer user id hote hobe
                // (foldername(name)[1] = auth.uid()). "stories/..." diye
                // shuru korle prothom folder "stories" hoy, tai RLS
                // error dito — user id age, tarpor stories/ folder.
                const path = user.id + "/stories/" + Date.now() + "." + ext;

                const { error: upErr } = await db.storage
                    .from(Core.BUCKET || "community-media")
                    .upload(path, uploadFile, {
                        upsert: false,
                        contentType: uploadFile.type
                    });

                if (upErr) throw upErr;

                const { data: pub } = db.storage
                    .from(Core.BUCKET || "community-media")
                    .getPublicUrl(path);

                const url = pub?.publicUrl || "";
                if (!url) throw new Error("Story URL hoy nai.");

                const expires = new Date(Date.now() + 24 * 3600 * 1000).toISOString();

                const { error: insErr } = await db
                    .from("cma_stories")
                    .insert({
                        user_id: user.id,
                        media_url: url,
                        media_type: mediaType,
                        expires_at: expires
                    });

                if (insErr) throw insErr;

                Core.showNotice("Story published!", "success");
                await this.loadStories();

            } catch (e) {
                console.error("Story upload:", e);
                Core.showNotice(
                    e?.message || "Story deya jay nai. Abar cheshta koro.",
                    "error"
                );
            }
        },

        async markStorySeen(storyId) {
            const user = Core.getCurrentUser();
            if (!user || !storyId) return;

            try {
                await db.from("cma_story_views").upsert(
                    { story_id: storyId, user_id: user.id },
                    { onConflict: "story_id,user_id" }
                );

                storySeenIds.add(storyId);

                // Ring update: oi author-er shob story dekha
                // hoye gele ring dhushor hoye jabe.
                storyGroups.forEach((g, i) => {
                    if (!g.stories.some(s => s.id === storyId)) return;
                    g.unseen = g.stories.some(s => !storySeenIds.has(s.id));

                    const btn = document.querySelector(
                        `[data-cma-story-group="${i}"]`
                    );
                    if (!btn) return;
                    btn.classList.toggle("cma-story-unseen", g.unseen);
                    btn.classList.toggle("cma-story-seen", !g.unseen);
                });

            } catch (e) {
                console.warn("Story seen:", e?.message || e);
            }
        },

        openStoryViewer(groupIndex, storyIndex) {
            if (!storyGroups.length) return;

            groupIndex = Math.max(0, Math.min(groupIndex, storyGroups.length - 1));
            const group = storyGroups[groupIndex];
            if (!group?.stories?.length) return;

            storyIndex = Math.max(0, Math.min(storyIndex || 0, group.stories.length - 1));

            this.closeStoryViewer();

            const me = Core.getCurrentUser();
            const isOwn = !!me?.id && group.user_id === me.id;

            const overlay = document.createElement("div");
            overlay.className = "cma-story-viewer";
            overlay.id = "cmaStoryViewer";
            overlay.innerHTML = `
                <div class="cma-story-progress"></div>
                <div class="cma-story-viewer-head">
                    <span class="cma-story-viewer-ava"></span>
                    <span class="cma-story-viewer-name"></span>
                    <span class="cma-story-viewer-time"></span>
                    <span class="cma-story-viewer-spacer"></span>
                    ${isOwn ? `<button type="button" class="cma-story-delete"
                        data-cma-story-delete aria-label="Delete story"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/></svg></button>` : ""}
                    <button type="button" class="cma-story-close"
                        data-cma-story-close aria-label="Close">×</button>
                </div>
                <div class="cma-story-media"></div>
            `;

            document.body.appendChild(overlay);

            storyViewerState = {
                overlay,
                groupIndex,
                storyIndex,
                timer: null,
                video: null,
                keyHandler: null
            };

            overlay.addEventListener("click", (event) => {
                if (event.target.closest("[data-cma-story-close]")) {
                    this.closeStoryViewer();
                    return;
                }

                if (event.target.closest("[data-cma-story-delete]")) {
                    this.deleteCurrentStory();
                    return;
                }

                if (event.target.closest("[data-cma-story-mute]")) {
                    const v = storyViewerState?.video;
                    if (v) {
                        v.muted = !v.muted;
                        event.target.closest("[data-cma-story-mute]").innerHTML =
                            v.muted ? Icons.soundOff : Icons.soundOn;
                    }
                    return;
                }

                // Dan dike tap = porer story, bam dike = ager story.
                const x = event.clientX || 0;
                const w = window.innerWidth || 1;
                this.storyAdvance(x < w * 0.35 ? -1 : 1);
            });

            storyViewerState.keyHandler = (event) => {
                if (event.key === "Escape") this.closeStoryViewer();
                if (event.key === "ArrowRight") this.storyAdvance(1);
                if (event.key === "ArrowLeft") this.storyAdvance(-1);
            };
            document.addEventListener("keydown", storyViewerState.keyHandler);

            this.showStoryInViewer();
        },

        showStoryInViewer() {
            const st = storyViewerState;
            if (!st || !st.overlay) return;

            const group = storyGroups[st.groupIndex];
            if (!group) return this.closeStoryViewer();

            const story = group.stories[st.storyIndex];
            if (!story) return this.closeStoryViewer();

            if (st.timer) { clearTimeout(st.timer); st.timer = null; }
            if (st.video) { try { st.video.pause(); } catch (e) {} st.video = null; }

            // Header: avatar + nam + shomoy.
            const avaEl = st.overlay.querySelector(".cma-story-viewer-ava");
            const nameEl = st.overlay.querySelector(".cma-story-viewer-name");
            const timeEl = st.overlay.querySelector(".cma-story-viewer-time");

            if (avaEl) {
                avaEl.innerHTML = group.avatar_url
                    ? `<img src="${Core.safeImageURL(group.avatar_url)}" alt="">`
                    : `<span>${Core.escapeHTML(String(group.name).charAt(0).toUpperCase())}</span>`;
            }
            if (nameEl) nameEl.textContent = group.name;
            if (timeEl) timeEl.textContent = Core.formatRelativeTime(story.created_at);

            // Progress bar: ager gulo vora, ekhon-ta cholbe, porer gulo khali.
            const prog = st.overlay.querySelector(".cma-story-progress");
            if (prog) {
                prog.innerHTML = group.stories.map((s, i) => {
                    const fill = i < st.storyIndex ? "100%"
                        : i === st.storyIndex ? "0%" : "0%";
                    return `<span class="cma-story-seg"><span class="cma-story-seg-fill"
                        style="width:${fill}"></span></span>`;
                }).join("");

                const current = prog.querySelectorAll(".cma-story-seg-fill")[st.storyIndex];
                if (current) {
                    requestAnimationFrame(() => {
                        const secs = story.media_type === "video" ? 0 : 5;
                        if (secs) {
                            current.style.transition = "width 5s linear";
                            current.style.width = "100%";
                        }
                    });
                }
            }

            // Media.
            const mediaBox = st.overlay.querySelector(".cma-story-media");
            if (!mediaBox) return;
            mediaBox.innerHTML = "";

            this.markStorySeen(story.id);

            if (story.media_type === "video") {
                const v = document.createElement("video");
                v.src = story.media_url;
                v.playsInline = true;
                v.autoplay = true;
                v.preload = "auto";

                v.onloadedmetadata = () => {
                    const secs = isFinite(v.duration) ? v.duration : 0;
                    const current = st.overlay.querySelectorAll(".cma-story-seg-fill")[st.storyIndex];
                    if (current && secs > 0) {
                        current.style.transition = "width " + secs + "s linear";
                        current.style.width = "100%";
                    }
                    // Backup timer: video kono karone na thamle.
                    if (secs > 0) {
                        st.timer = setTimeout(() => this.storyAdvance(1), secs * 1000 + 2000);
                    }
                };

                v.onended = () => this.storyAdvance(1);

                const muteBtn = document.createElement("button");
                muteBtn.type = "button";
                muteBtn.className = "cma-story-mute";
                muteBtn.setAttribute("data-cma-story-mute", "");
                muteBtn.setAttribute("aria-label", "Sound on/off");
                muteBtn.innerHTML = Icons.soundOff;
                mediaBox.appendChild(muteBtn);

                mediaBox.appendChild(v);
                st.video = v;
                v.muted = true;
                v.play().catch(() => {});
            } else {
                const img = document.createElement("img");
                img.src = story.media_url;
                img.alt = "Story";
                mediaBox.appendChild(img);
                st.timer = setTimeout(() => this.storyAdvance(1), 5000);
            }
        },

        storyAdvance(dir) {
            const st = storyViewerState;
            if (!st) return;

            const group = storyGroups[st.groupIndex];
            if (!group) return this.closeStoryViewer();

            const ni = st.storyIndex + dir;

            if (ni < 0) {
                if (st.groupIndex > 0) {
                    st.groupIndex -= 1;
                    st.storyIndex = storyGroups[st.groupIndex].stories.length - 1;
                    this.showStoryInViewer();
                }
                return;
            }

            if (ni >= group.stories.length) {
                if (st.groupIndex < storyGroups.length - 1) {
                    st.groupIndex += 1;
                    st.storyIndex = 0;
                    this.showStoryInViewer();
                } else {
                    this.closeStoryViewer();
                }
                return;
            }

            st.storyIndex = ni;
            this.showStoryInViewer();
        },

        async deleteCurrentStory() {
            const st = storyViewerState;
            if (!st) return;

            const group = storyGroups[st.groupIndex];
            const story = group?.stories?.[st.storyIndex];
            if (!story) return;

            const user = Core.getCurrentUser();
            if (!user || story.user_id !== user.id) return;

            if (!window.confirm("Ei story-ta muche felbe?")) return;

            try {
                const { error } = await db
                    .from("cma_stories")
                    .delete()
                    .eq("id", story.id)
                    .eq("user_id", user.id);

                if (error) throw error;

                // Storage thekeo file-ta soriye dao (URL theke path ber kore).
                try {
                    const path = String(story.media_url || "").split("/community-media/")[1];
                    if (path) {
                        await db.storage
                            .from(Core.BUCKET || "community-media")
                            .remove([decodeURIComponent(path)]);
                    }
                } catch (e) {}

                this.closeStoryViewer();
                Core.showNotice("Story deleted.", "success");
                await this.loadStories();

            } catch (e) {
                console.error("Story delete:", e);
                Core.showNotice("Story mocha jay nai. Abar cheshta koro.", "error");
            }
        },

        closeStoryViewer() {
            const st = storyViewerState;
            storyViewerState = null;

            if (!st) {
                document.getElementById("cmaStoryViewer")?.remove();
                return;
            }

            if (st.timer) clearTimeout(st.timer);
            if (st.video) { try { st.video.pause(); } catch (e) {} }
            if (st.keyHandler) {
                document.removeEventListener("keydown", st.keyHandler);
            }
            if (st.overlay) st.overlay.remove();
        },

        // ==================================================
        // PHOTO VIEWER — feed-er chobi-te tap korle
        // full-screen viewer (Facebook-er moto): boro chobi,
        // author + caption + Like / Comment / Share.
        // Style design.css-e na — ekhan thekei inject hoy,
        // jate design.css-er version bump na lage.
        // ==================================================

        ensurePhotoViewerStyles() {
            if (document.getElementById("cma-photo-viewer-styles")) {
                return;
            }

            const style = document.createElement("style");
            style.id = "cma-photo-viewer-styles";
            style.textContent = `
.cma-photo-viewer {
    position: fixed; inset: 0; z-index: 10050;
    background: rgba(0,0,0,.94); color: #fff;
    display: flex; flex-direction: column;
}
.cma-photo-viewer-top {
    display: flex; align-items: center; gap: 10px;
    padding: 14px 14px 10px;
}
.cma-photo-viewer-author {
    display: flex; align-items: center; gap: 10px;
    min-width: 0; flex: 1;
}
.cma-photo-viewer-author .cma-avatar {
    width: 40px; height: 40px; flex-shrink: 0;
}
.cma-photo-viewer-author-text { min-width: 0; }
.cma-photo-viewer-author-text strong {
    display: block; font-size: 15px;
    overflow-wrap: anywhere;
}
.cma-photo-viewer-author-text span {
    display: block; font-size: 12px;
    color: rgba(255,255,255,.7); margin-top: 2px;
    overflow-wrap: anywhere;
}
.cma-photo-viewer-close {
    width: 40px; height: 40px; flex: none;
    border: 0; border-radius: 50%;
    background: rgba(255,255,255,.14); color: #fff;
    cursor: pointer; display: grid; place-items: center;
}
.cma-photo-viewer-close svg {
    width: 20px; height: 20px;
    fill: none; stroke: currentColor; stroke-width: 2;
    stroke-linecap: round; stroke-linejoin: round;
}
.cma-photo-viewer-body {
    flex: 1; min-height: 0;
    display: flex; align-items: center; justify-content: center;
    padding: 0 0 8px;
}
.cma-photo-viewer-body img {
    max-width: 100%; max-height: 100%;
    object-fit: contain;
}
.cma-photo-viewer-bottom { padding: 4px 16px 20px; }
.cma-photo-viewer-caption {
    margin: 0 0 12px; font-size: 15px; line-height: 1.55;
    white-space: pre-wrap; overflow-wrap: anywhere;
    max-height: 22vh; overflow-y: auto;
}
.cma-photo-viewer-actions {
    display: flex; gap: 8px;
    border-top: 1px solid rgba(255,255,255,.16);
    padding-top: 12px;
}
.cma-photo-viewer-actions button {
    flex: 1; display: flex; align-items: center;
    justify-content: center; gap: 7px;
    min-height: 44px; border: 0; border-radius: 10px;
    background: rgba(255,255,255,.12); color: #fff;
    font: inherit; font-size: 14px; font-weight: 700;
    cursor: pointer;
}
.cma-photo-viewer-actions button:active { opacity: .8; }
.cma-photo-viewer-actions button.cma-pv-liked {
    background: var(--cma-green);
}
.cma-photo-viewer-actions svg {
    width: 19px; height: 19px;
    fill: none; stroke: currentColor; stroke-width: 2;
    stroke-linecap: round; stroke-linejoin: round;
}
`;

            document.head.appendChild(style);
        },

        openPhotoViewer(card) {
            if (!card) return;

            this.closePhotoViewer();
            this.ensurePhotoViewerStyles();

            const img = card.querySelector("img.cma-post-image");
            const src = img ? (img.getAttribute("src") || "") : "";
            if (!src) return;

            const postId = card.dataset.postId || "";

            const caption = (
                card.querySelector(".cma-post-caption")?.textContent ||
                ""
            ).trim();

            const name = (
                card.querySelector(".cma-post-author strong")?.textContent ||
                "Member"
            ).trim();

            const username = (
                card.querySelector(".cma-post-author .cma-post-user")
                    ?.textContent || ""
            ).trim();

            const time = (
                card.querySelector(
                    ".cma-post-author > span:not(.cma-post-tagged)" +
                    ":not(.cma-post-location)"
                )?.textContent || ""
            ).trim();

            const avatarEl = card.querySelector(
                ".cma-post-header .cma-avatar"
            );

            const avatarHTML = avatarEl ? avatarEl.outerHTML : "";

            const likeBtn = card.querySelector("[data-cma-like]");

            const liked = likeBtn?.getAttribute("aria-pressed") === "true";

            const sub = [username, time].filter(Boolean).join(" · ");

            const overlay = document.createElement("div");
            overlay.className = "cma-photo-viewer";
            overlay.id = "cmaPhotoViewer";
            overlay.setAttribute("role", "dialog");
            overlay.setAttribute("aria-modal", "true");

            overlay.innerHTML = `
                <div class="cma-photo-viewer-top">
                    <div class="cma-photo-viewer-author">
                        ${avatarHTML}
                        <div class="cma-photo-viewer-author-text">
                            <strong>${Core.escapeHTML(name)}</strong>
                            ${sub ? `<span>${Core.escapeHTML(sub)}</span>` : ""}
                        </div>
                    </div>
                    <button type="button"
                        class="cma-photo-viewer-close"
                        data-cma-photo-close
                        aria-label="Close">${Icons.x}</button>
                </div>
                <div class="cma-photo-viewer-body">
                    <img src="${Core.escapeHTML(src)}" alt="Post image">
                </div>
                <div class="cma-photo-viewer-bottom">
                    ${caption ? `<p class="cma-photo-viewer-caption">${Core.escapeHTML(caption)}</p>` : ""}
                    <div class="cma-photo-viewer-actions">
                        <button type="button" data-cma-photo-like
                            class="${liked ? "cma-pv-liked" : ""}">${Icons.thumb}<span>Like</span></button>
                        <button type="button" data-cma-photo-comment>${Icons.message}<span>Comment</span></button>
                        <button type="button" data-cma-photo-share>${Icons.share}<span>Share</span></button>
                    </div>
                </div>
            `;

            document.body.appendChild(overlay);

            const self = this;

            photoViewerState = {
                overlay,
                keyHandler(event) {
                    if (event.key === "Escape") self.closePhotoViewer();
                }
            };

            document.addEventListener(
                "keydown",
                photoViewerState.keyHandler
            );

            overlay.addEventListener("click", async (event) => {
                if (event.target.closest("[data-cma-photo-close]")) {
                    self.closePhotoViewer();
                    return;
                }

                if (event.target.closest("[data-cma-photo-like]")) {
                    const btn = event.target.closest(
                        "[data-cma-photo-like]"
                    );

                    await self.toggleReaction(postId, "like");

                    // Card-er Like button live DOM-e update hoy —
                    // shekhan theke notun state poro.
                    const liveLike = document.querySelector(
                        '[data-cma-like="' +
                        String(postId).replace(/"/g, "") +
                        '"]'
                    );

                    const nowLiked = liveLike?.getAttribute(
                        "aria-pressed"
                    ) === "true";

                    btn.classList.toggle("cma-pv-liked", nowLiked);
                    return;
                }

                if (event.target.closest("[data-cma-photo-comment]")) {
                    self.closePhotoViewer();
                    self.openComments(postId);
                    return;
                }

                if (event.target.closest("[data-cma-photo-share]")) {
                    await self.sharePost(postId);
                    return;
                }

                // Backdrop-e tap (chobi / caption / button-er baire).
                if (
                    event.target === overlay ||
                    event.target.classList.contains("cma-photo-viewer-body")
                ) {
                    self.closePhotoViewer();
                }
            });
        },

        closePhotoViewer() {
            const st = photoViewerState;
            photoViewerState = null;

            if (!st) {
                document.getElementById("cmaPhotoViewer")?.remove();
                return;
            }

            if (st.keyHandler) {
                document.removeEventListener("keydown", st.keyHandler);
            }
            if (st.overlay) st.overlay.remove();
        },

        bindEvents(root) {
            if (!root || root.dataset.cmaFeedBound === "true") return;

            root.dataset.cmaFeedBound = "true";

            // Composer avatar: keyboard-eo profile khola jay.
            root.addEventListener("keydown", event => {
                if (
                    (event.key === "Enter" || event.key === " ") &&
                    event.target && event.target.id === "cmaComposerAvatar"
                ) {
                    event.preventDefault();
                    window.dispatchEvent(new CustomEvent("cma:navigate", {
                        detail: { page: "profile" }
                    }));
                }
            });

            root.addEventListener("click", async event => {
                const profileButton = event.target.closest(
                    "[data-cma-open-profile]"
                );

                if (profileButton) {
                    event.preventDefault();
                    event.stopPropagation();

                    this.openMemberProfile(
                        profileButton.dataset.cmaOpenProfile
                    );
                    return;
                }

                const button = event.target.closest(
                    "[data-cma-action], [data-cma-page], " +
                    "[data-cma-marketplace], [data-cma-reel-follow], " +
                    "[data-cma-reel-more], [data-cma-reel-more-share], " +
                    "[data-cma-reel-more-copy], " +
                    "[data-cma-post-menu], [data-cma-like], " +
                    "[data-cma-reel-sound-disc], [data-cma-reel-mute], " +
                    "[data-cma-reel-sound-open], [data-cma-reel-desc], " +
                    "[data-cma-react-summary], [data-cma-share], " +
                    "[data-cma-comments], [data-cma-remove-photo], " +
                    "[data-cma-video-sound], video[data-cma-video], " +
                    "video[data-cma-reel-video], img.cma-post-image, " +
                    "[data-cma-story-create], [data-cma-story-group]"
                );

                if (!button) return;

                if (button.dataset.cmaPage) {
                    window.dispatchEvent(new CustomEvent("cma:navigate", {
                        detail: { page: button.dataset.cmaPage }
                    }));
                    return;
                }

                // Reels-er top nav-er Marketplace (shop) icon:
                // Menu-r ashol Marketplace page kholo (menu.js
                // openView("marketplace") — ?page=community-menu
                // &view=marketplace + pushState, tarpor openPage).
                if (button.hasAttribute("data-cma-marketplace")) {
                    window.dispatchEvent(new CustomEvent("cma:navigate", {
                        detail: {
                            page: "menu",
                            view: "marketplace"
                        }
                    }));
                    return;
                }

                // Story row: Create circle / karo story kholo.
                if (button.hasAttribute("data-cma-story-create")) {
                    this.openStoryPicker();
                    return;
                }

                if (button.dataset.cmaStoryGroup !== undefined) {
                    this.openStoryViewer(
                        Number(button.dataset.cmaStoryGroup) || 0,
                        0
                    );
                    return;
                }

                // Feed video: sound button-e tap korle mute on/off.
                if (button.hasAttribute("data-cma-video-sound")) {
                    const card = button.closest("[data-post-id]");
                    const video = card?.querySelector("video[data-cma-video]");

                    if (video) {
                        video.muted = !video.muted;
                        button.innerHTML = video.muted
                            ? Icons.soundOff
                            : Icons.soundOn;
                    }

                    return;
                }

                // Feed photo-te tap korle full-screen photo viewer
                // (Facebook-er moto: boro chobi + caption).
                if (button.tagName === "IMG" &&
                    button.classList.contains("cma-post-image")) {
                    const card = button.closest("[data-post-id]");
                    if (card) this.openPhotoViewer(card);
                    return;
                }

                // Feed video-te tap korle play/pause na — Reels
                // page-e oi video-ta shamne dekhabe (deep-link).
                if (button.tagName === "VIDEO" &&
                    button.hasAttribute("data-cma-video")) {
                    const card = button.closest("[data-post-id]");
                    const postId = card ? card.dataset.postId || "" : "";

                    window.dispatchEvent(new CustomEvent("cma:navigate", {
                        detail: { page: "reels", postId }
                    }));

                    return;
                }

                const action = button.dataset.cmaAction;

                if (action === "search") {
                    window.dispatchEvent(
                        new CustomEvent("cma:open-search")
                    );
                    return;
                }

                if (action === "menu") {
                    window.dispatchEvent(new CustomEvent("cma:navigate", {
                        detail: { page: "menu" }
                    }));
                    return;
                }

                if (action === "open-profile") {
                    window.dispatchEvent(new CustomEvent("cma:navigate", {
                        detail: { page: "profile" }
                    }));
                    return;
                }

                if (action === "create-post") {
                    this.openCreatePost(null);
                    return;
                }

                if (action === "photo") {
                    // Screen khule sathe sathe photo picker.
                    this.openCreatePost("photo");
                    return;
                }

                if (action === "video") {
                    // Screen khule sathe sathe video picker.
                    this.openCreatePost("video");
                    return;
                }

                // Reels video: single tap = play/pause, double-tap =
                // like (Facebook). Duita tap-er parthokko korte
                // prothom tap-e 280ms wait — dwitiyo tap ashle
                // double-tap, na ashle single-tap.
                if (button.tagName === "VIDEO" &&
                    button.hasAttribute("data-cma-reel-video")) {
                    const slide = button.closest(".cma-reel");
                    const now = Date.now();

                    if (reelTapTimer && reelTapVideo === button &&
                        (now - reelTapLastTime) < 300) {
                        clearTimeout(reelTapTimer);
                        reelTapTimer = null;
                        reelTapVideo = null;
                        this.doubleTapLikeReel(slide);
                        return;
                    }

                    reelTapLastTime = now;
                    reelTapVideo = button;
                    clearTimeout(reelTapTimer);
                    reelTapTimer = setTimeout(() => {
                        reelTapTimer = null;
                        reelTapVideo = null;
                        if (button.paused) {
                            delete button.dataset.cmaUserPaused;
                            button.play().catch(() => {});
                            flashReelPlayState(slide, "play");
                        } else {
                            button.pause();
                            button.dataset.cmaUserPaused = "1";
                            flashReelPlayState(slide, "pause");
                        }
                    }, 280);

                    return;
                }

                if (button.dataset.cmaPostMenu) {
                    this.openPostMenu(button.dataset.cmaPostMenu);
                    return;
                }

                if (button.dataset.cmaLike) {
                    // Long-press-er por click ashle sheta ignore koro.
                    if (suppressNextClick) {
                        suppressNextClick = false;
                        return;
                    }

                    // Choto tap = Like toggle (age like thakle sorbe,
                    // onno react thakle like-e bodlabe, na thakle like hobe).
                    await this.toggleReaction(
                        button.dataset.cmaLike,
                        "like"
                    );
                    return;
                }

                if (button.dataset.cmaReactSummary !== undefined) {
                    const postId = button.dataset.cmaReactSummary;

                    this.openWhoReacted("post", postId);
                    return;
                }

                if (button.dataset.cmaShare) {
                    this.sharePost(button.dataset.cmaShare);
                    return;
                }

                if (button.dataset.cmaComments) {
                    if (button.dataset.cmaCommentsOff === "1") {
                        Core.showNotice("Ei reel-e comments off.", "info");
                        return;
                    }
                    this.openComments(button.dataset.cmaComments);
                    return;
                }

                // Reels-er Follow pill: Friends page-er add-friend
                // flow (sendReelFollow) — nijer reel-e button
                // thake na, tai ekhane self-check lagbe na.
                if (button.hasAttribute("data-cma-reel-follow")) {
                    await this.sendReelFollow(button);
                    return;
                }

                // Reels-er "..." menu kholo (Share / Copy link).
                if (button.hasAttribute("data-cma-reel-more")) {
                    this.openReelMoreMenu(button);
                    return;
                }

                if (button.dataset.cmaReelMoreShare) {
                    document.querySelector(".cma-reel-more-menu")?.remove();
                    this.sharePost(button.dataset.cmaReelMoreShare);
                    return;
                }

                if (button.dataset.cmaReelMoreCopy) {
                    document.querySelector(".cma-reel-more-menu")?.remove();
                    this.copyPostLink(button.dataset.cmaReelMoreCopy);
                    return;
                }

                // Reel-er sound button (chouko cover): sound page kholo.
                if (button.closest("[data-cma-reel-sound-disc]")) {
                    const slide = button.closest(".cma-reel");
                    const sid = slide && slide._cmaSound ? slide._cmaSound.id : null;
                    if (sid && window.CMACommunitySounds?.openSoundPage) {
                        window.CMACommunitySounds.openSoundPage(sid);
                    }
                    return;
                }

                // Reel-er mute button (upor-dan): oi reel-er sound on/off.
                if (button.closest("[data-cma-reel-mute]")) {
                    const slide = button.closest(".cma-reel");
                    if (window.CMACommunitySounds?.toggleSoundForSlide) {
                        window.CMACommunitySounds.toggleSoundForSlide(slide);
                    }
                    return;
                }

                // Reel-er title/caption: YouTube-er moto description sheet.
                if (button.dataset.cmaReelDesc !== undefined) {
                    this.openReelDescription(button.dataset.cmaReelDesc);
                    return;
                }

                // Reel-er "♪ title" line: sound page kholo.
                if (button.closest("[data-cma-reel-sound-open]")) {
                    const sid = button
                        .closest("[data-cma-reel-sound-open]")
                        .getAttribute("data-cma-reel-sound-open");
                    if (window.CMACommunitySounds?.openSoundPage) {
                        window.CMACommunitySounds.openSoundPage(sid);
                    }
                    return;
                }
            });

            // Long-press: Like dhore rakhle 6 emoji-r picker khulbe.
            // (Post + comment — duitar Like button-ei kaj korbe.)
            root.addEventListener("pointerdown", event => {
                const likeBtn = event.target.closest(
                    "[data-cma-like], [data-cma-clike]"
                );

                if (!likeBtn) return;

                longPressFired = false;

                clearTimeout(longPressTimer);

                longPressTimer = setTimeout(() => {
                    longPressFired = true;
                    suppressNextClick = true;

                    const kind = likeBtn.hasAttribute("data-cma-like")
                        ? "post"
                        : "comment";

                    const targetId = kind === "post"
                        ? likeBtn.dataset.cmaLike
                        : likeBtn.dataset.cmaClike;

                    this.openReactPicker(likeBtn, kind, targetId);
                }, 500);
            });

            const cancelLongPress = () => {
                clearTimeout(longPressTimer);
            };

            root.addEventListener("pointerup", cancelLongPress);
            root.addEventListener("pointercancel", cancelLongPress);
            root.addEventListener("pointerleave", cancelLongPress);

            // Long-press-e phone-er context menu jeno na khole.
            root.addEventListener("contextmenu", event => {
                if (event.target.closest("[data-cma-like], [data-cma-clike]")) {
                    event.preventDefault();
                }
            });
        },

        showSelectedPhoto(file) {
            const preview = document.getElementById(
                "cmaSelectedPhoto"
            );

            if (!preview || !file) return;

            if (!file.type || !file.type.startsWith("image/")) {
                Core.showNotice(
                    "শুধু Image নির্বাচন করা যাবে।",
                    "error"
                );
                return;
            }

            // Photo nile ager video preview sorbe.
            const videoPreview = document.getElementById(
                "cmaSelectedVideo"
            );

            if (videoPreview) videoPreview.innerHTML = "";

            if (preview.dataset.objectUrl) {
                URL.revokeObjectURL(preview.dataset.objectUrl);
            }

            const url = URL.createObjectURL(file);
            preview.dataset.objectUrl = url;

            preview.innerHTML = `
                <img
                    src="${url}"
                    alt="Selected photo preview"
                    style="max-width:100%;max-height:220px;
                    border-radius:12px;margin-top:10px;">

                <button
                    type="button"
                    class="cma-create-media-x"
                    data-cma-remove-photo
                    aria-label="Remove photo">
                    ${Icons.x}
                </button>
            `;

            if (typeof this.updateCreatePostState === "function") {
                this.updateCreatePostState();
            }
        },

        showSelectedVideo(file) {
            const preview = document.getElementById(
                "cmaSelectedVideo"
            );

            if (!preview || !file) return;

            if (!file.type || !file.type.startsWith("video/")) {
                Core.showNotice(
                    "Shudhu MP4, WEBM ba MOV video deya jabe.",
                    "error"
                );
                return;
            }

            // Video nile ager photo preview sorbe.
            const photoPreview = document.getElementById(
                "cmaSelectedPhoto"
            );

            if (photoPreview) photoPreview.innerHTML = "";

            if (preview.dataset.objectUrl) {
                URL.revokeObjectURL(preview.dataset.objectUrl);
            }

            const url = URL.createObjectURL(file);
            preview.dataset.objectUrl = url;

            preview.innerHTML = `
                <video
                    src="${url}"
                    controls muted loop playsinline
                    style="max-width:100%;max-height:260px;
                    border-radius:12px;margin-top:10px;"></video>

                <button
                    type="button"
                    class="cma-create-media-x"
                    data-cma-remove-video
                    aria-label="Remove video">
                    ${Icons.x}
                </button>
            `;

            if (typeof this.updateCreatePostState === "function") {
                this.updateCreatePostState();
            }
        },

        // ==================================================
        // CREATE POST SCREEN — Facebook-style.
        // Feed-e pill-e tap korle khule: header (back +
        // "Create post" + Post), author + Public, boro
        // textarea, media preview, tag chips, location,
        // option list (Photo / Video / Camera / Tag people /
        // Check in). Publish Main.createPost diye hoy.
        // ==================================================

        openCreatePost(initialAction) {
            if (!Core.requireLogin()) return;

            // Screen khola thakle shudhu picker kholo.
            if (createPostState) {
                if (initialAction === "photo") {
                    this.triggerCreatePostPhoto();
                } else if (initialAction === "video") {
                    this.triggerCreatePostVideo();
                }
                return;
            }

            // Notun screen shob shomoy khali theke shuru hobe.
            document.dispatchEvent(new CustomEvent("cma:remove-photo"));
            document.dispatchEvent(new CustomEvent("cma:remove-video"));

            const me = Core.getCurrentUser();
            const meta = me?.user_metadata || {};
            const name = Core.escapeHTML(
                meta.full_name ||
                meta.display_name ||
                (me?.email ? me.email.split("@")[0] : "") ||
                "Community Member"
            );

            const composerAvatar = document.querySelector(
                "#cmaComposerAvatar img"
            );
            const avatarURL = Core.safeImageURL(
                composerAvatar?.getAttribute("src") ||
                meta.avatar_url ||
                meta.picture ||
                ""
            );
            const avatarHTML = avatarURL
                ? `<img src="${avatarURL}" alt="Profile picture">`
                : Icons.profile;

            const overlay = document.createElement("div");
            overlay.className = "cma-create-overlay";
            overlay.id = "cmaCreatePostOverlay";
            overlay.innerHTML = `
                <div class="cma-create-sheet" role="dialog" aria-modal="true" aria-label="Create post">
                    <div class="cma-create-head">
                        <button type="button" class="cma-create-back" data-cma-create-close aria-label="Back">${Icons.back}</button>
                        <span class="cma-create-title">Create post</span>
                        <button type="button" class="cma-create-post-btn" data-cma-create-submit disabled>Post</button>
                    </div>
                    <div class="cma-video-flow" id="cmaVideoFlow" hidden>
                        <div class="cma-video-flow-top">
                            <button type="button" class="cma-video-add-sound" data-cma-video-add-sound>
                                <span class="cma-video-add-sound-ico">${Icons.music}</span><span id="cmaVideoAddSoundLabel">Add sound</span>
                            </button>
                        </div>
                        <div class="cma-video-flow-preview" id="cmaVideoFlowPreview"></div>
                        <div class="cma-video-flow-actions">
                            <button type="button" class="cma-video-next" data-cma-video-next>Next</button>
                        </div>
                    </div>
                    <div class="cma-create-body">
                        <div class="cma-create-author">
                            <span class="cma-create-ava">${avatarHTML}</span>
                            <span class="cma-create-who">
                                <strong>${name}</strong>
                                <span class="cma-create-public">${Icons.globe}<span>Public</span></span>
                            </span>
                        </div>
                        <textarea class="cma-create-input" id="cmaCreatePostInput" placeholder="What's on your mind?" data-i18n-placeholder="composer.whatsOnMind" rows="3" aria-label="What's on your mind?"></textarea>
                        <div class="cma-create-error" id="cmaCreatePostError" role="alert" hidden></div>
                        <div class="cma-create-media">
                            <div id="cmaSelectedPhoto" class="cma-selected-photo"></div>
                            <div id="cmaSelectedVideo" class="cma-composer-media"></div>
                        </div>
                        <div class="cma-create-chips" id="cmaCreatePostChips"></div>
                        <div class="cma-create-loc" id="cmaCreatePostLocation"></div>
                        <div class="cma-create-sound" id="cmaCreatePostSound"></div>
                        <div class="cma-create-options">
                            <button type="button" class="cma-create-opt" data-cma-create-opt="photo">
                                <span class="cma-create-opt-icon" style="--cma-opt-c:#16a34a">${Icons.photo}</span><span data-i18n="feed.photo">Photo</span>
                            </button>
                            <button type="button" class="cma-create-opt" data-cma-create-opt="video">
                                <span class="cma-create-opt-icon" style="--cma-opt-c:#C92A44">${Icons.video}</span><span data-i18n="feed.video">Video</span>
                            </button>
                            <button type="button" class="cma-create-opt" data-cma-create-opt="camera">
                                <span class="cma-create-opt-icon" style="--cma-opt-c:#D97706">${Icons.camera}</span><span>Camera</span>
                            </button>
                            <button type="button" class="cma-create-opt" data-cma-create-opt="tag">
                                <span class="cma-create-opt-icon" style="--cma-opt-c:#6B7482">${Icons.tag}</span><span>Tag people</span>
                            </button>
                            <button type="button" class="cma-create-opt" data-cma-create-opt="checkin">
                                <span class="cma-create-opt-icon" style="--cma-opt-c:#C92A44">${Icons.pin}</span><span>Check in</span>
                            </button>
                            <button type="button" class="cma-create-opt" data-cma-create-opt="sound">
                                <span class="cma-create-opt-icon" style="--cma-opt-c:#7C3AED">${Icons.music}</span><span>Sound</span>
                            </button>
                        </div>
                    </div>
                </div>
                <div id="cmaCreateSubSheet"></div>
            `;

            document.body.appendChild(overlay);

            // Camera: pichoner camera khulbe (mobile); desktop-e picker.
            const cameraInput = document.createElement("input");
            cameraInput.type = "file";
            cameraInput.accept = "image/*";
            cameraInput.setAttribute("capture", "environment");
            cameraInput.style.display = "none";
            cameraInput.id = "cmaCreateCameraInput";
            cameraInput.addEventListener("change", () => {
                const file = cameraInput.files?.[0];
                cameraInput.value = "";
                if (!file) return;

                const allowed = ["image/jpeg", "image/png", "image/webp"];
                if (!allowed.includes(file.type)) {
                    Core.showNotice("Only JPG, PNG and WEBP images are allowed.", "error");
                    return;
                }
                if (file.size > 5 * 1024 * 1024) {
                    Core.showNotice("Image must be under 5MB.", "error");
                    return;
                }

                document.dispatchEvent(new CustomEvent("cma:select-photo", {
                    detail: { file }
                }));
            });
            overlay.appendChild(cameraInput);

            createPostState = {
                overlay,
                cameraInput,
                tags: new Map(),
                tagWorking: null,
                tagResults: [],
                tagToken: 0,
                location: "",
                sound: null,
                videoFlow: false,
                videoStep: "pick",
                submitting: false,
                keyHandler: null,
                navHandler: null
            };

            // Screen-er shob tap ekhanei dhora hoy (feed-er
            // root delegation body-te thaka overlay-e kaj kore na).
            overlay.addEventListener("click", (event) => {
                this.handleCreatePostClick(event);
            });

            overlay.addEventListener("input", (event) => {
                if (event.target.id === "cmaCreatePostInput") {
                    const ta = event.target;
                    ta.style.height = "auto";
                    ta.style.height = Math.min(ta.scrollHeight, 320) + "px";
                    this.hideCreatePostError();
                    this.updateCreatePostState();
                }
                if (event.target.id === "cmaCreateTagSearch") {
                    this.onCreatePostTagSearch(event.target.value);
                }
            });

            createPostState.keyHandler = (event) => {
                if (event.key !== "Escape") return;
                event.preventDefault();
                if (overlay.querySelector("#cmaCreateSubSheet .cma-create-sub")) {
                    this.closeCreatePostSubSheet();
                    return;
                }
                this.closeCreatePost(false);
            };
            document.addEventListener("keydown", createPostState.keyHandler);

            // Onno page-e gele screen bondho hobe (draft muche jabe).
            createPostState.navHandler = () => {
                this.closeCreatePost(true);
            };
            window.addEventListener("cma:navigate", createPostState.navHandler);

            document.body.style.overflow = "hidden";

            // Sound page theke "Use this sound" kore ashle oi
            // sound-ta age thekei bechhe thakbe.
            try {
                const pending = window.CMACommunitySounds?.takePendingSound
                    ? window.CMACommunitySounds.takePendingSound()
                    : null;
                if (pending) {
                    createPostState.sound = pending;
                    this.renderCreatePostSound();
                }
            } catch (e) {}

            const textarea = overlay.querySelector("#cmaCreatePostInput");
            if (textarea) textarea.focus();

            this.updateCreatePostState();

            if (initialAction === "photo") {
                this.triggerCreatePostPhoto();
            } else if (initialAction === "video") {
                if (window.CMACommunityVideo?.openVideoFlow) {
                    window.CMACommunityVideo.openVideoFlow({ sound: createPostState?.sound || null });
                } else {
                    this.triggerCreatePostVideo();
                }
            }
        },

        triggerCreatePostPhoto() {
            document.dispatchEvent(new CustomEvent("cma:select-photo"));
        },

        triggerCreatePostVideo() {
            document.dispatchEvent(new CustomEvent("cma:select-video"));
        },

        handleCreatePostOption(kind) {
            const st = createPostState;
            if (!st) return;

            if (kind === "photo") {
                this.triggerCreatePostPhoto();
            } else if (kind === "video" || kind === "camera") {
                // YouTube-style video flow: camera -> edit -> details.
                if (window.CMACommunityVideo?.openVideoFlow) {
                    window.CMACommunityVideo.openVideoFlow({ sound: st.sound || null });
                } else {
                    this.triggerCreatePostVideo();
                }
            } else if (kind === "tag") {
                this.openTagPicker();
            } else if (kind === "checkin") {
                this.openCheckIn();
            } else if (kind === "sound") {
                this.openSoundPicker();
            }
        },

        handleCreatePostClick(event) {
            const st = createPostState;
            if (!st) return;

            const target = event.target;

            // Desktop backdrop-e tap = bondho (mobile-e sheet
            // puro screen jure, tai ekhane tap porbe na).
            if (target === st.overlay) {
                this.closeCreatePost(false);
                return;
            }

            if (target.closest("[data-cma-create-close]")) {
                // Video flow-er details step-e back = pick step-e fero.
                if (st.videoFlow && st.videoStep === "details") {
                    this.setVideoStep("pick");
                    return;
                }
                this.closeCreatePost(false);
                return;
            }

            if (target.closest("[data-cma-create-submit]")) {
                this.submitCreatePost();
                return;
            }


            if (target.closest("[data-cma-video-add-sound]")) {
                this.openSoundPicker();
                return;
            }

            if (target.closest("[data-cma-video-next]")) {
                this.setVideoStep("details");
                return;
            }
            const opt = target.closest("[data-cma-create-opt]");
            if (opt) {
                this.handleCreatePostOption(opt.dataset.cmaCreateOpt);
                return;
            }

            if (target.closest("[data-cma-remove-photo]")) {
                document.dispatchEvent(new CustomEvent("cma:remove-photo"));
                const p = st.overlay.querySelector("#cmaSelectedPhoto");
                if (p) p.innerHTML = "";
                this.updateCreatePostState();
                return;
            }

            if (target.closest("[data-cma-remove-video]")) {
                document.dispatchEvent(new CustomEvent("cma:remove-video"));
                const p = st.overlay.querySelector("#cmaSelectedVideo");
                if (p) p.innerHTML = "";
                this.updateCreatePostState();
                return;
            }

            const untag = target.closest("[data-cma-create-untag]");
            if (untag) {
                st.tags.delete(untag.dataset.cmaCreateUntag);
                this.renderCreatePostTags();
                this.updateCreatePostState();
                return;
            }

            if (target.closest("[data-cma-create-unloc]")) {
                st.location = "";
                this.renderCreatePostLocation();
                return;
            }

            if (target.closest("[data-cma-create-unsound]")) {
                st.sound = null;
                this.renderCreatePostSound();
                return;
            }

            if (target.closest("[data-cma-create-tag-done]")) {
                if (st.tagWorking) {
                    st.tags = new Map(st.tagWorking);
                    st.tagWorking = null;
                }
                this.renderCreatePostTags();
                this.updateCreatePostState();
                this.closeCreatePostSubSheet();
                return;
            }

            if (target.closest("[data-cma-create-checkin-done]")) {
                const input = st.overlay.querySelector("#cmaCreateCheckInInput");
                st.location = String(input?.value || "").trim();
                this.renderCreatePostLocation();
                this.closeCreatePostSubSheet();
                return;
            }

            if (target.closest("[data-cma-create-discard]")) {
                this.closeCreatePost(true);
                return;
            }

            if (target.closest("[data-cma-create-sub-close]") ||
                target.closest("[data-cma-create-keep]")) {
                this.closeCreatePostSubSheet();
                return;
            }

            const tagRow = target.closest("[data-cma-create-tag-row]");
            if (tagRow) {
                const id = tagRow.dataset.cmaCreateTagRow;
                if (st.tagWorking) {
                    if (st.tagWorking.has(id)) {
                        st.tagWorking.delete(id);
                    } else {
                        const found = (st.tagResults || [])
                            .find(p => p.user_id === id);
                        if (found) st.tagWorking.set(id, found);
                    }
                    tagRow.classList.toggle(
                        "on",
                        !!st.tagWorking.has(id)
                    );
                }
                return;
            }
        },

        updateCreatePostState() {
            const st = createPostState;
            if (!st) return;

            const ta = st.overlay.querySelector("#cmaCreatePostInput");
            const hasText = !!ta?.value.trim();
            const hasPhoto = !!st.overlay.querySelector("#cmaSelectedPhoto img");
            const hasVideo = !!st.overlay.querySelector("#cmaSelectedVideo video");

            // Video ashle YouTube-style video flow-e dhuko;
            // video sorle ager composer-e fero.
            if (hasVideo && !st.videoFlow) {
                this.enterVideoFlow();
            } else if (!hasVideo && st.videoFlow) {
                this.exitVideoFlow();
            }

            const btn = st.overlay.querySelector("[data-cma-create-submit]");
            if (btn) {
                if (st.videoFlow) {
                    // Pick step-e Next-i CTA; details step-e Upload.
                    btn.style.display = st.videoStep === "details" ? "" : "none";
                    btn.disabled = st.submitting;
                    btn.textContent = st.submitting ? "Uploading..." : "Upload";
                } else {
                    btn.style.display = "";
                    btn.disabled = !(hasText || hasPhoto || hasVideo) || st.submitting;
                    btn.textContent = st.submitting ? "Posting..." : "Post";
                }
            }
        },

        // Video flow-e dhuko: "Add sound" pill + boro
        // preview + Next. Shudhu video post-er jonno.
        enterVideoFlow() {
            const st = createPostState;
            if (!st || st.videoFlow) return;

            st.videoFlow = true;
            st.videoStep = "pick";
            st.overlay.classList.add("cma-create-video-flow", "cma-create-video-pick");

            const flow = st.overlay.querySelector("#cmaVideoFlow");
            if (flow) flow.hidden = false;

            const media = st.overlay.querySelector("#cmaSelectedVideo");
            const prev = st.overlay.querySelector("#cmaVideoFlowPreview");
            if (media && prev) {
                prev.appendChild(media);
                const v = media.querySelector("video");
                if (v) v.style.maxHeight = "62vh";
            }

            this.renderCreatePostSound();
        },

        exitVideoFlow() {
            const st = createPostState;
            if (!st || !st.videoFlow) return;

            st.videoFlow = false;
            st.videoStep = "pick";
            st.overlay.classList.remove(
                "cma-create-video-flow",
                "cma-create-video-pick",
                "cma-create-video-details"
            );

            const flow = st.overlay.querySelector("#cmaVideoFlow");
            if (flow) flow.hidden = true;

            const media = st.overlay.querySelector("#cmaSelectedVideo");
            const holder = st.overlay.querySelector(".cma-create-media");
            if (media && holder) {
                holder.appendChild(media);
                const v = media.querySelector("video");
                if (v) v.style.maxHeight = "260px";
            }
        },

        // pick = video + sound bechho; details = caption +
        // visibility + Upload (YouTube-er "Add details").
        setVideoStep(step) {
            const st = createPostState;
            if (!st || !st.videoFlow) return;

            st.videoStep = step;
            st.overlay.classList.toggle("cma-create-video-pick", step === "pick");
            st.overlay.classList.toggle("cma-create-video-details", step === "details");

            const media = st.overlay.querySelector("#cmaSelectedVideo");
            if (step === "details") {
                // Choto thumb hishebe body-te ferot.
                const holder = st.overlay.querySelector(".cma-create-media");
                if (media && holder) {
                    holder.appendChild(media);
                    const v = media.querySelector("video");
                    if (v) v.style.maxHeight = "96px";
                }
            } else {
                const prev = st.overlay.querySelector("#cmaVideoFlowPreview");
                if (media && prev) {
                    prev.appendChild(media);
                    const v = media.querySelector("video");
                    if (v) v.style.maxHeight = "62vh";
                }
            }

            this.updateCreatePostState();
        },

        isCreatePostDirty() {
            const st = createPostState;
            if (!st) return false;

            const ta = st.overlay.querySelector("#cmaCreatePostInput");
            return !!(
                ta?.value.trim() ||
                st.tags.size ||
                st.location ||
                st.sound ||
                st.overlay.querySelector("#cmaSelectedPhoto img") ||
                st.overlay.querySelector("#cmaSelectedVideo video")
            );
        },

        closeCreatePost(force) {
            const st = createPostState;
            if (!st) return;

            if (!force && this.isCreatePostDirty()) {
                this.openDiscardSheet();
                return;
            }

            // Draft muche felo (media state main-er kache thake).
            document.dispatchEvent(new CustomEvent("cma:remove-photo"));
            document.dispatchEvent(new CustomEvent("cma:remove-video"));

            // Preview-er object URL gulo chere dao.
            ["cmaSelectedPhoto", "cmaSelectedVideo"].forEach(id => {
                const preview = st.overlay.querySelector("#" + id);
                if (preview?.dataset.objectUrl) {
                    URL.revokeObjectURL(preview.dataset.objectUrl);
                    delete preview.dataset.objectUrl;
                }
            });

            if (st.keyHandler) {
                document.removeEventListener("keydown", st.keyHandler);
            }
            if (st.navHandler) {
                window.removeEventListener("cma:navigate", st.navHandler);
            }

            document.body.style.overflow = "";
            st.overlay.remove();
            createPostState = null;
        },

        showCreatePostError(message) {
            const st = createPostState;
            if (!st) return;
            const el = st.overlay.querySelector("#cmaCreatePostError");
            if (!el) return;
            el.textContent = message;
            el.hidden = false;
        },

        hideCreatePostError() {
            const st = createPostState;
            if (!st) return;
            const el = st.overlay.querySelector("#cmaCreatePostError");
            if (el) el.hidden = true;
        },

        createPostTagAvatar(profile) {
            const url = Core.safeImageURL(profile?.avatar_url || "");
            if (url) return `<img src="${url}" alt="">`;
            const initial = String(profile?.full_name || "M")
                .trim().charAt(0).toUpperCase() || "M";
            return Core.escapeHTML(initial);
        },

        renderCreatePostTags() {
            const st = createPostState;
            if (!st) return;
            const host = st.overlay.querySelector("#cmaCreatePostChips");
            if (!host) return;

            host.innerHTML = [...st.tags.values()].map(p => `
                <span class="cma-create-chip">
                    <span class="cma-create-chip-ava">${this.createPostTagAvatar(p)}</span>
                    <span>${Core.escapeHTML(p.full_name || "Member")}</span>
                    <button type="button" data-cma-create-untag="${Core.escapeHTML(p.user_id)}" aria-label="Remove tag">${Icons.x}</button>
                </span>`).join("");
        },

        renderCreatePostLocation() {
            const st = createPostState;
            if (!st) return;
            const host = st.overlay.querySelector("#cmaCreatePostLocation");
            if (!host) return;

            host.innerHTML = st.location
                ? `<span class="cma-create-loc-row">${Icons.pin}<span>${Core.escapeHTML(st.location)}</span><button type="button" data-cma-create-unloc aria-label="Remove location">${Icons.x}</button></span>`
                : "";
        },

        // Composer-e sound picker: video thakle sound bechha
        // jabe. Sound shudhu video post-e lage — photo/text
        // post-e sound attach hoy na.
        openSoundPicker() {
            const st = createPostState;
            if (!st) return;

            const hasVideo = !!st.overlay.querySelector(
                "#cmaSelectedVideo video"
            );

            if (!hasVideo) {
                Core.showNotice(
                    "Sound add korte age ekta video select koro.",
                    "error"
                );
                return;
            }

            if (!window.CMACommunitySounds?.openSoundPicker) {
                Core.showNotice("Sound ekhono ready hoy nai.", "error");
                return;
            }

            window.CMACommunitySounds.openSoundPicker({
                currentId: st.sound?.id || null,
                onPick: (sound) => {
                    if (!createPostState) return;
                    createPostState.sound = sound || null;
                    this.renderCreatePostSound();
                }
            });
        },

        renderCreatePostSound() {
            const st = createPostState;
            if (!st) return;

            const host = st.overlay.querySelector("#cmaCreatePostSound");
            if (host) {
                if (!st.sound) {
                    host.innerHTML = "";
                } else {
                    host.innerHTML = `
                        <span class="cma-create-sound-chip">
                            <span class="cma-create-sound-ico">${Icons.music}</span>
                            <span class="cma-create-sound-name">${Core.escapeHTML(st.sound.title || "Sound")}</span>
                            <button type="button" class="cma-create-sound-x" data-cma-create-unsound aria-label="Remove sound">${Icons.x}</button>
                        </span>
                    `;
                }
            }

            // Video flow-er "Add sound" pill-eo naam dekhaw.
            const pillLabel = st.overlay.querySelector("#cmaVideoAddSoundLabel");
            if (pillLabel) {
                pillLabel.textContent = st.sound
                    ? (st.sound.title || "Sound")
                    : "Add sound";
            }
        },

        openTagPicker() {
            const st = createPostState;
            if (!st) return;

            st.tagWorking = new Map(st.tags);

            const host = st.overlay.querySelector("#cmaCreateSubSheet");
            if (!host) return;

            host.innerHTML = `
                <div class="cma-create-sub">
                    <div class="cma-create-sub-backdrop" data-cma-create-sub-close></div>
                    <div class="cma-create-sub-card">
                        <div class="cma-create-sub-head">
                            <button type="button" class="cma-create-sub-back" data-cma-create-sub-close aria-label="Back">${Icons.back}</button>
                            <span class="cma-create-sub-title">Tag people</span>
                            <button type="button" class="cma-create-sub-done" data-cma-create-tag-done>Done</button>
                        </div>
                        <label class="cma-create-sub-search">
                            ${Icons.search}
                            <input type="search" id="cmaCreateTagSearch" placeholder="Search people" autocomplete="off">
                        </label>
                        <div class="cma-create-sub-list" id="cmaCreateTagList">
                            <p class="cma-create-sub-hint">খুঁজতে নাম বা @username লিখো।</p>
                        </div>
                    </div>
                </div>
            `;

            const input = host.querySelector("#cmaCreateTagSearch");
            if (input) input.focus();

            this.loadCreatePostTagSuggestions();
        },

        async loadCreatePostTagSuggestions() {
            const st = createPostState;
            if (!st) return;
            const token = ++st.tagToken;

            try {
                const list = await this.searchTagPeople("");
                if (token !== st.tagToken || createPostState !== st) return;
                st.tagResults = list;
                this.renderTagResults(list);
            } catch (e) {
                console.error("Tag suggestions error:", e);
            }
        },

        async onCreatePostTagSearch(value) {
            const st = createPostState;
            if (!st) return;
            const token = ++st.tagToken;
            const query = String(value || "").trim();

            await new Promise(r => setTimeout(r, 250));

            if (token !== st.tagToken || createPostState !== st) return;

            try {
                const list = await this.searchTagPeople(query);
                if (token !== st.tagToken || createPostState !== st) return;
                st.tagResults = list;
                this.renderTagResults(list);
            } catch (e) {
                console.error("Tag search error:", e);
                const listEl = st.overlay.querySelector("#cmaCreateTagList");
                if (listEl) {
                    listEl.innerHTML = `<p class="cma-create-sub-hint">খোঁজা যায় নাই। আবার চেষ্টা করো।</p>`;
                }
            }
        },

        async searchTagPeople(query) {
            const me = Core.getCurrentUser();
            const safe = String(query || "")
                .replace(/[%,()\\*_]/g, " ")
                .replace(/\s+/g, " ")
                .trim();

            let req;
            if (safe) {
                req = db.from("cma_community_profiles")
                    .select("user_id, full_name, avatar_url, username")
                    .or("full_name.ilike.%" + safe + "%,username.ilike.%" + safe + "%")
                    .neq("user_id", me?.id || "")
                    .limit(20);
            } else {
                req = db.from("cma_community_profiles")
                    .select("user_id, full_name, avatar_url, username")
                    .neq("user_id", me?.id || "")
                    .order("full_name", { ascending: true })
                    .limit(20);
            }

            const { data, error } = await req;
            if (error) throw error;
            return data || [];
        },

        renderTagResults(list) {
            const st = createPostState;
            if (!st) return;
            const host = st.overlay.querySelector("#cmaCreateTagList");
            if (!host) return;

            if (!list?.length) {
                host.innerHTML = `<p class="cma-create-sub-hint">কাউকে পাওয়া যায় নাই।</p>`;
                return;
            }

            host.innerHTML = list.map(p => {
                const on = !!st.tagWorking?.has(p.user_id);
                const uname = p.username || p.full_name || "member";
                return `
                <button type="button" class="cma-create-tag-row${on ? " on" : ""}" data-cma-create-tag-row="${Core.escapeHTML(p.user_id)}">
                    <span class="cma-create-tag-ava">${this.createPostTagAvatar(p)}</span>
                    <span class="cma-create-tag-who">
                        <strong>${Core.escapeHTML(p.full_name || "Member")}</strong>
                        <span>@${Core.escapeHTML(uname)}</span>
                    </span>
                    <span class="cma-create-tag-check">${Icons.check}</span>
                </button>`;
            }).join("");
        },

        openCheckIn() {
            const st = createPostState;
            if (!st) return;

            const host = st.overlay.querySelector("#cmaCreateSubSheet");
            if (!host) return;

            host.innerHTML = `
                <div class="cma-create-sub">
                    <div class="cma-create-sub-backdrop" data-cma-create-sub-close></div>
                    <div class="cma-create-sub-card">
                        <div class="cma-create-sub-head">
                            <button type="button" class="cma-create-sub-back" data-cma-create-sub-close aria-label="Back">${Icons.back}</button>
                            <span class="cma-create-sub-title">Check in</span>
                            <button type="button" class="cma-create-sub-done" data-cma-create-checkin-done>Done</button>
                        </div>
                        <label class="cma-create-sub-search">
                            ${Icons.pin}
                            <input type="text" id="cmaCreateCheckInInput" placeholder="Where are you? (e.g. Mymensingh)" value="${Core.escapeHTML(st.location)}" autocomplete="off">
                        </label>
                        <p class="cma-create-sub-hint">জায়গার নাম লিখো — GPS লাগবে না।</p>
                    </div>
                </div>
            `;

            const input = host.querySelector("#cmaCreateCheckInInput");
            if (input) input.focus();
        },

        openDiscardSheet() {
            const st = createPostState;
            if (!st) return;

            const host = st.overlay.querySelector("#cmaCreateSubSheet");
            if (!host) return;

            host.innerHTML = `
                <div class="cma-create-sub">
                    <div class="cma-create-sub-backdrop" data-cma-create-sub-close></div>
                    <div class="cma-create-sub-card cma-create-sub-confirm">
                        <p class="cma-create-confirm-title">পোস্ট বাতিল করবে?</p>
                        <p class="cma-create-confirm-text">এখন চলে গেলে তোমার লেখা, ছবি, ট্যাগ আর লোকেশন মুছে যাবে।</p>
                        <div class="cma-create-confirm-actions">
                            <button type="button" class="cma-create-confirm-keep" data-cma-create-keep>এডিট চালিয়ে যাও</button>
                            <button type="button" class="cma-create-confirm-discard" data-cma-create-discard>বাতিল করো</button>
                        </div>
                    </div>
                </div>
            `;
        },

        closeCreatePostSubSheet() {
            const st = createPostState;
            if (!st) return;
            const host = st.overlay.querySelector("#cmaCreateSubSheet");
            if (host) host.innerHTML = "";
            st.tagWorking = null;
        },

        async submitCreatePost() {
            const st = createPostState;
            if (!st || st.submitting) return;

            const textarea = st.overlay.querySelector("#cmaCreatePostInput");
            const content = String(textarea?.value || "").trim();
            const hasPhoto = !!st.overlay.querySelector("#cmaSelectedPhoto img");
            const hasVideo = !!st.overlay.querySelector("#cmaSelectedVideo video");

            if (!content && !hasPhoto && !hasVideo) {
                this.showCreatePostError("কিছু লিখো অথবা একটি ছবি/ভিডিও নির্বাচন করো।");
                return;
            }

            const Main = window.CMACommunityMain;
            if (!Main || typeof Main.createPost !== "function") {
                this.showCreatePostError("পোস্ট করা যায় নাই। আবার চেষ্টা করো।");
                return;
            }

            st.submitting = true;
            this.updateCreatePostState();

            const media = typeof Main.getSelectedMedia === "function"
                ? Main.getSelectedMedia()
                : { image: null, video: null };

            let ok = false;
            try {
                ok = await Main.createPost(
                    content,
                    media.image || null,
                    media.video || null,
                    [...st.tags.keys()],
                    st.location || null,
                    st.sound?.id || null
                );
            } catch (e) {
                console.error("Create post submit error:", e);
                ok = false;
            }

            if (!createPostState) return;

            if (ok) {
                this.closeCreatePost(true);
                return;
            }

            st.submitting = false;
            this.showCreatePostError("পোস্ট করা যায় নাই। আবার চেষ্টা করো।");
            this.updateCreatePostState();
        },

        createPostCard(post) {
            const item = post || {};
            const user = Core.getCurrentUser();

            const authorName =
                item.author_name ||
                item.full_name ||
                item.user_name ||
                "Member";

            const postContent =
                item.content ??
                item.caption ??
                "";

            const author = Core.escapeHTML(authorName);
            const authorUsername = Core.escapeHTML(item.author_username || "");
            const caption = Core.escapeHTML(postContent);

            const time = Core.escapeHTML(
                Core.formatRelativeTime(item.created_at)
            );

            const imageURL = Core.safeImageURL(item.image_url);
            const isVideo = (item.media_type || "image") === "video";
            const avatarURL = Core.safeImageURL(item.avatar_url);

            const isOwner =
                !!user &&
                !!item.user_id &&
                item.user_id === user.id;

            const postId = Core.escapeHTML(item.id || "");
            const authorId = Core.escapeHTML(item.user_id || "");

            // Tag people: "with @user1, @user2 +N more" — prottek
            // @username-e tap korle oi profile khulbe.
            const taggedProfiles = Array.isArray(item.tagged_profiles)
                ? item.tagged_profiles.filter(Boolean)
                : [];
            const taggedShown = taggedProfiles.slice(0, 2);
            const taggedExtra = taggedProfiles.length - taggedShown.length;

            const taggedLine = taggedShown.length
                ? `
                    <span class="cma-post-tagged">with ${taggedShown.map(tp => `
                        <button
                            type="button"
                            data-cma-open-profile="${Core.escapeHTML(tp.user_id || "")}"
                            class="cma-post-user"
                            aria-label="Open ${Core.escapeHTML(tp.full_name || "")}'s profile">@${Core.escapeHTML(tp.username || tp.full_name || "member")}</button>`).join(", ")}${taggedExtra > 0 ? ` +${taggedExtra} more` : ""}
                    </span>`
                : "";

            // Check in: jaygar naam alada subtle line-e.
            const locationText = String(item.location || "").trim();
            const locationLine = locationText
                ? `
                    <span class="cma-post-location">${Icons.pin}<span>${Core.escapeHTML(locationText)}</span></span>`
                : "";

            // Avatar ring = presence: active hole theme accent
            // (light-e lal, dark-e nil), offline hole dhushor.
            // Na jana thakle offline (dhushor) — vul kore active na.
            const authorOnline =
                typeof Core.isUserOnline === "function" &&
                !!item.user_id &&
                Core.isUserOnline(item.user_id);
            const presenceCls = authorOnline
                ? "cma-presence-on"
                : "cma-presence-off";

            const avatarHTML = avatarURL
                ? `
                    <img
                        class="cma-avatar ${presenceCls}"
                        data-presence-user="${authorId}"
                        src="${avatarURL}"
                        alt="Profile picture">
                `
                : `<div class="cma-avatar ${presenceCls}" data-presence-user="${authorId}"></div>`;

            const cardHTML = `
                <article
                    class="cma-post-card${item.hide_reactions ? " cma-hide-reactions" : ""}"
                    data-post-id="${postId}">

                    <div class="cma-post-header">

                        <button
                            type="button"
                            data-cma-open-profile="${authorId}"
                            aria-label="Open ${author}'s profile"
                            style="border:0;background:none;
                            padding:0;cursor:pointer;">
                            ${avatarHTML}
                        </button>

                        <div class="cma-post-author">
                            <button
                                type="button"
                                data-cma-open-profile="${authorId}"
                                style="border:0;background:none;padding:0;
                                color:inherit;font:inherit;
                                font-weight:inherit;cursor:pointer;
                                text-align:left;">
                                <strong>${author}</strong>
                            </button>
                            ${authorUsername ? `
                            <button
                                type="button"
                                data-cma-open-profile="${authorId}"
                                class="cma-post-user"
                                aria-label="Open ${author}'s profile">
                                @${authorUsername}
                            </button>` : ""}

                            <span>${time}</span>
                            ${taggedLine}
                            ${locationLine}
                        </div>

                        ${
                            isOwner
                                ? `
                                    <button
                                        class="cma-post-menu"
                                        type="button"
                                        aria-label="Post options"
                                        data-cma-post-menu="${postId}">
                                        ⋯
                                    </button>
                                `
                                : ""
                        }

                    </div>

                    ${
                        caption
                            ? `<div class="cma-post-caption">${caption}</div>`
                            : ""
                    }

                    ${
                        imageURL
                            ? (isVideo
                                ? `
                                    <div class="cma-post-video-wrap">
                                        <video
                                            class="cma-post-video"
                                            src="${imageURL}"
                                            muted loop playsinline
                                            preload="metadata"
                                            data-cma-video></video>
                                        <button type="button"
                                            class="cma-video-sound"
                                            data-cma-video-sound="${postId}"
                                            aria-label="Sound on/off">${Icons.soundOff}</button>
                                    </div>
                                `
                                : `
                                    <img
                                        class="cma-post-image"
                                        src="${imageURL}"
                                        alt="Post image"
                                        loading="lazy">
                                `)
                            : ""
                    }

                    <div class="cma-react-row" style="display:none">
                        <div class="cma-react-summary" data-cma-react-summary="${postId}"></div>
                        <button type="button" class="cma-rs-comments"
                            data-cma-comment-count="${postId}"
                            data-cma-comments="${postId}"${item.comments_enabled === false ? ' data-cma-comments-off="1"' : ""}></button>
                    </div>

                    <div class="cma-react-bar">
                        <button type="button" class="cma-like-btn"
                            data-cma-like="${postId}" aria-pressed="false">
                            <span class="cma-like-emoji">${Icons.thumb}</span>
                            <span class="cma-like-label">Like</span>
                        </button>
                        <button type="button" class="cma-action-btn"
                            data-cma-comments="${postId}"${item.comments_enabled === false ? ' data-cma-comments-off="1"' : ""}>
                            <span class="cma-action-emoji">${Icons.message}</span>
                            <span>Comment</span>
                        </button>
                        <button type="button" class="cma-action-btn"
                            data-cma-share="${postId}">
                            <span class="cma-action-emoji">${Icons.share}</span>
                            <span>Share</span>
                        </button>
                    </div>

                    <div
                        class="cma-comment-preview"
                        data-cma-random-comment="${postId}">
                        Comments will appear here.
                    </div>

                    <button
                        class="cma-comment-input"
                        type="button"
                        data-cma-comments="${postId}"${item.comments_enabled === false ? ' data-cma-comments-off="1"' : ""}
                        aria-label="Write a comment">
                        <span class="cma-comment-placeholder">
                            Write a comment...
                        </span>
                        <span class="cma-comment-send-icon"
                            aria-hidden="true">➤</span>
                    </button>

                </article>
            `;

            if (item.id) {
                this.loadPostReactions(item.id);
            }

            return cardHTML;
        },

        async toggleReaction(postId, reactionType) {
            if (!Core.requireLogin() || !postId) return;

            const user = Core.getCurrentUser();
            if (!user) return;

            const allowed = REACTION_TYPES.map(r => r.type);
            if (!allowed.includes(reactionType)) return;

            try {
                const { data: existing, error: readError } = await db
                    .from("cma_community_reactions")
                    .select("id,reaction_type")
                    .eq("post_id", postId)
                    .eq("user_id", user.id)
                    .maybeSingle();

                if (readError) throw readError;

                if (existing && existing.reaction_type === reactionType) {
                    const { error } = await db
                        .from("cma_community_reactions")
                        .delete()
                        .eq("id", existing.id)
                        .eq("user_id", user.id);

                    if (error) throw error;

                } else if (existing) {
                    const { error } = await db
                        .from("cma_community_reactions")
                        .update({ reaction_type: reactionType })
                        .eq("id", existing.id)
                        .eq("user_id", user.id);

                    if (error) throw error;

                } else {
                    const { error } = await db
                        .from("cma_community_reactions")
                        .insert({
                            post_id: postId,
                            user_id: user.id,
                            reaction_type: reactionType
                        });

                    if (error) throw error;
                }

                // Summary + Like button notun kore load koro.
                await this.loadPostReactions(postId);

            } catch (error) {
                console.error("Reaction error:", error);
                Core.showNotice(
                    "Reaction দেওয়া যায়নি। আবার চেষ্টা করো।",
                    "error"
                );
            }
        },

        async toggleCommentReaction(commentId, reactionType) {
            if (!Core.requireLogin() || !commentId) return;

            const user = Core.getCurrentUser();
            if (!user) return;

            const allowed = REACTION_TYPES.map(r => r.type);
            if (!allowed.includes(reactionType)) return;

            try {
                const { data: existing, error: readError } = await db
                    .from("cma_community_comment_reactions")
                    .select("id,reaction_type")
                    .eq("comment_id", commentId)
                    .eq("user_id", user.id)
                    .maybeSingle();

                if (readError) throw readError;

                if (existing && existing.reaction_type === reactionType) {
                    const { error } = await db
                        .from("cma_community_comment_reactions")
                        .delete()
                        .eq("id", existing.id)
                        .eq("user_id", user.id);

                    if (error) throw error;

                } else if (existing) {
                    const { error } = await db
                        .from("cma_community_comment_reactions")
                        .update({ reaction_type: reactionType })
                        .eq("id", existing.id)
                        .eq("user_id", user.id);

                    if (error) throw error;

                } else {
                    const { error } = await db
                        .from("cma_community_comment_reactions")
                        .insert({
                            comment_id: commentId,
                            user_id: user.id,
                            reaction_type: reactionType
                        });

                    if (error) throw error;
                }

                await this.loadCommentReactions(commentId);

            } catch (error) {
                console.error("Comment reaction error:", error);
                Core.showNotice(
                    "Reaction দেওয়া যায়নি। আবার চেষ্টা করো।",
                    "error"
                );
            }
        },

        // Ekta post-er shob reaction load kore Like button + summary boshao.
        async loadPostReactions(postId) {
            if (!postId) return;

            try {
                const { data, error } = await db
                    .from("cma_community_reactions")
                    .select("reaction_type,user_id")
                    .eq("post_id", postId);

                if (error) throw error;

                this.updatePostReactionUI(postId, data || []);

            } catch (error) {
                console.error("Post reactions loading error:", error);
            }
        },

        updatePostReactionUI(postId, rows) {
            const myId = Core.getCurrentUser()?.id || null;
            const mine = myId
                ? rows.find(r => r.user_id === myId)
                : null;

            this.myPostReactions = this.myPostReactions || {};
            this.myPostReactions[postId] = mine?.reaction_type || null;

            const counts = {};
            rows.forEach(r => {
                counts[r.reaction_type] = (counts[r.reaction_type] || 0) + 1;
            });

            const total = rows.length;

            // Top 3 emoji (beshi count age, soman hole fixed order).
            const top = Object.entries(counts)
                .sort((a, b) => {
                    if (b[1] !== a[1]) return b[1] - a[1];
                    return REACTION_TYPES.findIndex(r => r.type === a[0]) -
                        REACTION_TYPES.findIndex(r => r.type === b[0]);
                })
                .slice(0, 3)
                .map(([type]) => REACTION_EMOJI[type] || "👍");

            document.querySelectorAll("[data-post-id]").forEach(card => {
                if (card.dataset.postId !== postId) return;

                const likeBtn = card.querySelector("[data-cma-like]");
                if (likeBtn) {
                    const myType = mine?.reaction_type || null;
                    const emojiEl = likeBtn.querySelector(".cma-like-emoji");
                    const labelEl = likeBtn.querySelector(".cma-like-label");

                    // Reels-er rail-e shudhu thumb (Facebook): like
                    // hole .cma-liked-e brand rong-e vore jay. Feed
                    // card-er thumb/emoji ekhane bodlay na.
                    if (emojiEl) {
                        emojiEl.innerHTML = likeBtn.closest(".cma-reel")
                            ? Icons.thumb
                            : (myType ? REACTION_EMOJI[myType] : Icons.thumb);
                    }
                    if (labelEl) {
                        labelEl.textContent = myType
                            ? (REACTION_TYPES.find(r => r.type === myType)?.label || "Like")
                            : "Like";
                    }

                    likeBtn.setAttribute("aria-pressed", myType ? "true" : "false");
                    likeBtn.classList.toggle("cma-liked", !!myType);

                    // Reels-er like count (rail-er pashe number).
                    const reelCount = likeBtn.querySelector("[data-cma-reel-like-count]");
                    if (reelCount) reelCount.textContent = this.formatReelCount(total);
                }

                const summary = card.querySelector("[data-cma-react-summary]");
                if (summary) {
                    summary.innerHTML = total
                        ? `
                            <span class="cma-rs-emojis">${top.map(e => `<span>${e}</span>`).join("")}</span>
                            <span class="cma-rs-count">${total}</span>
                        `
                        : "";
                    summary.style.display = total ? "" : "none";
                }
            });

            this.syncReactRow(postId);
        },

        // Reaction row (emoji + comment count) — duitar ektao na
        // thakle row-ta lukao, ekta thaklei dekhao.
        syncReactRow(postId) {
            const card = document.querySelector(
                `[data-post-id="${CSS.escape(postId)}"]`
            );
            if (!card) return;
            const row = card.querySelector(".cma-react-row");
            if (!row) return;
            const summary = card.querySelector("[data-cma-react-summary]");
            const countEl = card.querySelector("[data-cma-comment-count]");
            const hasReact = summary && summary.innerHTML.trim();
            const hasCount = countEl && countEl.textContent.trim();
            row.style.display = (hasReact || hasCount) ? "" : "none";
        },

        // Post share: phone-er native share sheet, na thakle
        // link copy kore dao. Share hole DB-te akta row pore —
        // Reels-er share count-er jonno (recordReelShare).
        async sharePost(postId) {
            if (!postId) return;
            const url = window.location.origin +
                window.location.pathname + "?page=community";
            const text = "Neaara post";
            if (navigator.share) {
                try {
                    await navigator.share({
                        title: "Neaara",
                        text,
                        url
                    });
                    this.recordReelShare(postId);
                    return;
                } catch (e) {
                    if (e && e.name === "AbortError") return;
                }
            }
            try {
                await navigator.clipboard.writeText(url);
                Core.showNotice("Post link copy hoyeche.", "success");
                this.recordReelShare(postId);
            } catch (e) {
                Core.showNotice("Share kora jayni.", "error");
            }
        },

        // Share korle cma_community_shares-e akta row — Reels-er
        // share count-er jonno. Table na thakle (SQL run hoy nai)
        // chupchap kichu hobe na; count pore SQL run korle ashbe.
        async recordReelShare(postId) {
            if (!postId) return;
            try {
                const myId = Core.getCurrentUser?.()?.id || null;
                const { error } = await db
                    .from("cma_community_shares")
                    .insert({ post_id: postId, user_id: myId });
                if (error) throw error;

                document.querySelectorAll("[data-post-id]").forEach(card => {
                    if (card.dataset.postId !== postId) return;
                    this.loadReelShareCount(postId, card);
                });
            } catch (e) {
                console.warn("Reel share record:", e?.message || e);
            }
        },

        // Ekta comment-er shob reaction load kore Like button + badge boshao.
        async loadCommentReactions(commentId) {
            if (!commentId) return;

            try {
                const { data, error } = await db
                    .from("cma_community_comment_reactions")
                    .select("reaction_type,user_id")
                    .eq("comment_id", commentId);

                if (error) throw error;

                this.updateCommentReactionUI(commentId, data || []);

            } catch (error) {
                console.error("Comment reactions loading error:", error);
            }
        },

        updateCommentReactionUI(commentId, rows) {
            const myId = Core.getCurrentUser()?.id || null;
            const mine = myId
                ? rows.find(r => r.user_id === myId)
                : null;

            this.myCommentReactions = this.myCommentReactions || {};
            this.myCommentReactions[commentId] = mine?.reaction_type || null;

            const counts = {};
            rows.forEach(r => {
                counts[r.reaction_type] = (counts[r.reaction_type] || 0) + 1;
            });

            const total = rows.length;

            const top = Object.entries(counts)
                .sort((a, b) => {
                    if (b[1] !== a[1]) return b[1] - a[1];
                    return REACTION_TYPES.findIndex(r => r.type === a[0]) -
                        REACTION_TYPES.findIndex(r => r.type === b[0]);
                })
                .slice(0, 3)
                .map(([type]) => REACTION_EMOJI[type] || "👍");

            const wrap = document.querySelector(
                `[data-comment-id="${CSS.escape(commentId)}"]`
            );
            if (!wrap) return;

            // Comment-er Like button-e react dekhano hobe NA —
            // react shudhu badge-e (emoji + shonkha) dekhabe,
            // naile double hoye jay. Button shobshomoy "Like"-i thakbe.
            // (myCommentReactions tracking uporei ase — picker-er
            //  jonno dorkar, tai oita thakbe.)
            const badge = wrap.querySelector("[data-cma-creact-summary]");
            if (badge) {
                badge.innerHTML = total
                    ? `
                        <span class="cma-rs-emojis">${top.map(e => `<span>${e}</span>`).join("")}</span>
                        <span class="cma-rs-count">${total}</span>
                    `
                    : "";
                badge.style.display = total ? "" : "none";
            }
        },

        // Long-press picker: 6 emoji-r popup, Like button-er upore boshe.
        openReactPicker(anchorBtn, kind, targetId) {
            this.closeReactPicker();

            if (!anchorBtn || !targetId) return;

            const myType = kind === "post"
                ? (this.myPostReactions || {})[targetId]
                : (this.myCommentReactions || {})[targetId];

            const pop = document.createElement("div");
            pop.id = "cmaReactPicker";
            pop.className = "cma-react-picker";
            pop.innerHTML = REACTION_TYPES.map(r => `
                <button type="button"
                    class="${r.type === myType ? "sel" : ""}"
                    data-cma-pick-react="${r.type}"
                    data-cma-pick-kind="${kind}"
                    data-cma-pick-id="${Core.escapeHTML(targetId)}"
                    aria-label="${r.label}">${r.emoji}</button>
            `).join("");

            document.body.appendChild(pop);

            // Picker-er emoji-te chaple sei react-ta boshao.
            pop.addEventListener("click", async event => {
                const pickBtn = event.target.closest(
                    "[data-cma-pick-react]"
                );

                if (!pickBtn) return;

                const kind = pickBtn.dataset.cmaPickKind;
                const targetId = pickBtn.dataset.cmaPickId;
                const type = pickBtn.dataset.cmaPickReact;

                this.closeReactPicker();

                if (kind === "post") {
                    await this.toggleReaction(targetId, type);
                } else {
                    await this.toggleCommentReaction(targetId, type);
                }
            });

            const rect = anchorBtn.getBoundingClientRect();
            const w = pop.offsetWidth;
            const h = pop.offsetHeight;

            let top = rect.top - h - 10;
            if (top < 8) top = rect.bottom + 10;

            let left = rect.left + rect.width / 2 - w / 2;
            left = Math.max(8, Math.min(left, window.innerWidth - w - 8));

            pop.style.top = top + "px";
            pop.style.left = left + "px";

            // Bahire chaple picker bondho.
            setTimeout(() => {
                document.addEventListener("click", this._closePickerOnOutside, true);
            }, 0);
        },

        _closePickerOnOutside(event) {
            // Long-press-er click-ta picker bondho korbe na.
            if (suppressNextClick) return;

            const pop = document.getElementById("cmaReactPicker");
            if (pop && !pop.contains(event.target)) {
                Feed.closeReactPicker();
            }
        },

        closeReactPicker() {
            const pop = document.getElementById("cmaReactPicker");
            if (pop) pop.remove();

            document.removeEventListener("click", this._closePickerOnOutside, true);
        },

        // Ke ke react dise — modal-e nam + emoji-r list.
        async openWhoReacted(kind, targetId) {
            if (!targetId) return;

            this.closeWhoReacted();

            const table = kind === "post"
                ? "cma_community_reactions"
                : "cma_community_comment_reactions";

            const idCol = kind === "post" ? "post_id" : "comment_id";

            const modal = document.createElement("div");
            modal.id = "cmaWhoReacted";
            modal.className = "cma-who-reacted";
            modal.innerHTML = `
                <div class="cma-who-backdrop" data-cma-close-who></div>
                <div class="cma-who-card">
                    <div class="cma-who-head">
                        <strong>Reactions</strong>
                        <button type="button" data-cma-close-who aria-label="Close">×</button>
                    </div>
                    <div class="cma-who-list">Loading...</div>
                </div>
            `;

            document.body.appendChild(modal);

            modal.addEventListener("click", event => {
                if (event.target.closest("[data-cma-close-who]")) {
                    this.closeWhoReacted();
                }
            });

            try {
                const { data, error } = await db
                    .from(table)
                    .select("reaction_type,user_id")
                    .eq(idCol, targetId)
                    .order("created_at", { ascending: true });

                if (error) throw error;

                const list = modal.querySelector(".cma-who-list");

                if (!data?.length) {
                    list.innerHTML = `<p class="cma-who-empty">No reactions yet.</p>`;
                    return;
                }

                const userIds = [...new Set(data.map(r => r.user_id).filter(Boolean))];

                let profiles = {};
                if (userIds.length) {
                    const { data: rows } = await db
                        .from("cma_community_profiles")
                        .select("user_id,full_name,avatar_url,username")
                        .in("user_id", userIds);

                    (rows || []).forEach(p => { profiles[p.user_id] = p; });
                }

                list.innerHTML = data.map(r => {
                    const p = profiles[r.user_id] || {};
                    const name = Core.escapeHTML(p.full_name || "Community Member");
                    const username = Core.escapeHTML(p.username || "");
                    const avatar = Core.safeImageURL(p.avatar_url);
                    const emoji = REACTION_EMOJI[r.reaction_type] || "👍";

                    return `
                        <div class="cma-who-row">
                            ${avatar
                                ? `<img src="${avatar}" alt="" class="cma-who-avatar">`
                                : `<div class="cma-who-avatar cma-who-avatar--empty"></div>`}
                            <span class="cma-who-name">${name}</span>
                            ${username ? `<span class="cma-who-user">@${username}</span>` : ""}
                            <span class="cma-who-emoji">${emoji}</span>
                        </div>
                    `;
                }).join("");

            } catch (error) {
                console.error("Who reacted error:", error);
                const list = modal.querySelector(".cma-who-list");
                if (list) list.innerHTML = `<p class="cma-who-empty">Load করা যায়নি।</p>`;
            }
        },

        closeWhoReacted() {
            const modal = document.getElementById("cmaWhoReacted");
            if (modal) modal.remove();
        },

        async loadRandomComment(postId) {
            if (!postId) return;

            try {
                const { data, error } = await db
                    .from("cma_community_comments")
                    .select("id,content,created_at,user_id")
                    .eq("post_id", postId)
                    .is("parent_id", null)
                    .order("created_at", { ascending: false })
                    .limit(2);

                if (error) throw error;

                // Reaction row-er dan dike comment count.
                const { count: commentCount } = await db
                    .from("cma_community_comments")
                    .select("id", { count: "exact", head: true })
                    .eq("post_id", postId)
                    .is("parent_id", null);

                const countEl = document.querySelector(
                    `[data-cma-comment-count="${CSS.escape(postId)}"]`
                );
                if (countEl) {
                    countEl.textContent = commentCount
                        ? `${commentCount} comment${commentCount > 1 ? "s" : ""}`
                        : "";
                }
                this.syncReactRow(postId);

                const preview = document.querySelector(
                    `[data-cma-random-comment="${CSS.escape(postId)}"]`
                );

                if (!preview) return;

                if (!data || !data.length) {
                    preview.textContent = "Be the first to comment.";
                    return;
                }

                const userIds = [
                    ...new Set(
                        data.map(item => item.user_id).filter(Boolean)
                    )
                ];

                let profiles = {};

                if (userIds.length) {
                    const { data: profileRows, error: profileError } =
                        await db
                            .from("cma_community_profiles")
                            .select("user_id,full_name,avatar_url,username")
                            .in("user_id", userIds);

                    if (!profileError) {
                        (profileRows || []).forEach(profile => {
                            profiles[profile.user_id] = profile;
                        });
                    }
                }

                preview.innerHTML = data.reverse().map(comment => {
                    const name = Core.escapeHTML(
                        profiles[comment.user_id]?.full_name || "Member"
                    );
                    const username = Core.escapeHTML(
                        profiles[comment.user_id]?.username || ""
                    );

                    const content = Core.escapeHTML(
                        comment.content || ""
                    );

                    const avatarURL = Core.safeImageURL(
                        profiles[comment.user_id]?.avatar_url
                    );
                    const avatarHTML = avatarURL
                        ? `<img class="cma-cp-avatar" src="${avatarURL}" alt="">`
                        : `<span class="cma-cp-avatar cma-cp-avatar--empty"></span>`;

                    return `
                        <div class="cma-comment-preview-item">
                            ${avatarHTML}
                            <div class="cma-cp-bubble">
                                <strong>${name}</strong>
                                ${username ? `<span class="cma-cp-user">@${username}</span>` : ""}
                                <span>${content}</span>
                            </div>
                        </div>
                    `;
                }).join("");

            } catch (error) {
                console.error("Comment preview error:", error);
            }
        },

        openPostMenu(postId) {
            const user = Core.getCurrentUser();
            if (!user || !postId) return;

            const card = document.querySelector(
                `[data-post-id="${CSS.escape(postId)}"]`
            );

            if (!card) return;

            let menuLayer = document.getElementById("cmaPostMenuLayer");

            if (!menuLayer) {
                menuLayer = document.createElement("div");
                menuLayer.id = "cmaPostMenuLayer";
                document.body.appendChild(menuLayer);
            }

            menuLayer.innerHTML = `
                <div class="cma-post-menu-backdrop"
                    data-cma-close-menu
                    style="position:fixed;inset:0;z-index:9998;">
                </div>

                <div class="cma-post-menu-panel"
                    style="position:fixed;z-index:9999;
                    right:16px;top:120px;background:var(--cma-card);
                    padding:12px;border-radius:14px;
                    min-width:170px;box-shadow:0 8px 30px #0006;">

                    <button type="button"
                        data-cma-edit="${Core.escapeHTML(postId)}"
                        style="display:block;width:100%;padding:12px;
                        text-align:left;background:transparent;
                        color:white;border:0;">
                        ✏️ Edit Post
                    </button>

                    <button type="button"
                        data-cma-delete="${Core.escapeHTML(postId)}"
                        style="display:block;width:100%;padding:12px;
                        text-align:left;background:transparent;
                        color:var(--cma-danger);border:0;">
                        🗑 Delete Post
                    </button>
                </div>
            `;

            menuLayer.onclick = async event => {
                if (event.target.closest("[data-cma-close-menu]")) {
                    menuLayer.innerHTML = "";
                    return;
                }

                const edit = event.target.closest("[data-cma-edit]");
                const remove = event.target.closest("[data-cma-delete]");

                if (edit) {
                    menuLayer.innerHTML = "";

                    const caption = card.querySelector(
                        ".cma-post-caption"
                    );

                    const newText = window.prompt(
                        "Edit your post:",
                        caption?.textContent || ""
                    );

                    if (newText === null) return;

                    const Main = window.CMACommunityMain;

                    if (Main && typeof Main.updatePost === "function") {
                        await Main.updatePost(postId, newText);
                        return;
                    }

                    // Main-e updatePost na thakle sorasori update
                    try {
                        const { data, error } = await db
                            .from("cma_community_posts")
                            .update({ content: newText.trim() })
                            .eq("id", postId)
                            .eq("user_id", user.id)
                            .select("id");

                        if (error) throw error;
                        if (!data?.length) throw new Error("No permission");

                        if (caption) caption.textContent = newText.trim();
                        Core.showNotice("Post updated.");
                    } catch (error) {
                        console.error("Post edit error:", error);
                        Core.showNotice(
                            "Post edit kora jayni.",
                            "error"
                        );
                    }
                    return;
                }

                if (remove) {
                    menuLayer.innerHTML = "";

                    if (!window.confirm(
                        "তুমি কি নিজের এই Post Delete করতে চাও?"
                    )) {
                        return;
                    }

                    document.dispatchEvent(
                        new CustomEvent("cma:delete-post", {
                            detail: { postId }
                        })
                    );
                }
            };
        },

        // YouTube-er moto description sheet: title + author + description.
        openReelDescription(postId) {
            if (!postId) return;
            const slide = document.querySelector('.cma-reel[data-post-id="' + postId + '"]');
            if (!slide) return;
            const titleEl = slide.querySelector(".cma-reel-caption");
            const title = titleEl ? titleEl.textContent.trim() : "";
            const authorEl = slide.querySelector(".cma-post-user");
            const author = authorEl ? authorEl.textContent.trim() : "";
            const timeEl = slide.querySelector(".cma-reel-time");
            const time = timeEl ? timeEl.textContent.trim() : "";
            const desc = slide._cmaDesc || "";

            let layer = document.getElementById("cmaDescLayer");
            if (!layer) {
                layer = document.createElement("div");
                layer.id = "cmaDescLayer";
                document.body.appendChild(layer);
            }
            layer.innerHTML = `
                <div data-cma-close-desc
                    style="position:fixed;inset:0;
                    background:#0008;z-index:9998;">
                </div>

                <section
                    style="position:fixed;bottom:0;left:0;right:0;
                    max-height:75vh;z-index:9999;
                    background:var(--cma-bg);color:var(--cma-text);
                    border-radius:20px 20px 0 0;padding:16px;
                    display:flex;flex-direction:column;
                    box-shadow:0 -8px 30px #0005;">

                    <div style="width:42px;height:4px;
                        background:var(--cma-mint);border-radius:10px;
                        margin:0 auto 14px;">
                    </div>

                    <div style="display:flex;align-items:center;
                        justify-content:space-between;
                        border-bottom:1px solid var(--cma-border);
                        padding-bottom:12px;">

                        <strong>Description</strong>

                        <button type="button"
                            data-cma-close-desc
                            style="background:none;border:0;
                            color:var(--cma-muted);font-size:24px;">
                            ×
                        </button>
                    </div>

                    <div style="overflow-y:auto;padding:14px 2px;">
                        ${title ? `<p style="font-weight:700;font-size:15px;margin:0 0 6px;white-space:pre-wrap;">${Core.escapeHTML(title)}</p>` : ""}
                        ${author ? `<p style="color:var(--cma-muted);font-size:13px;margin:0 0 12px;">${Core.escapeHTML(author)}${time ? " · " + Core.escapeHTML(time) : ""}</p>` : ""}
                        ${desc ? `<p style="font-size:14px;line-height:1.6;white-space:pre-wrap;margin:0;">${Core.escapeHTML(desc)}</p>` : `<p style="color:var(--cma-muted);font-size:14px;margin:0;">Kono description deoa hoy nai.</p>`}
                    </div>
                </section>`;

            const closeDesc = function () { layer.innerHTML = ""; document.removeEventListener("keydown", onDescKey); };
            const onDescKey = function (e) { if (e.key === "Escape") closeDesc(); };
            document.addEventListener("keydown", onDescKey);
            layer.onclick = function (e) {
                if (e.target.closest("[data-cma-close-desc]")) closeDesc();
            };
        },

        async openComments(postId) {
            if (!postId) return;

            this.activePostId = postId;
            this.activeReplyId = null;
            this.activeReplyName = "";

            const layer = document.getElementById("cmaCommentsLayer");
            if (!layer) return;

            layer.innerHTML = `
                <div data-cma-close-comments
                    style="position:fixed;inset:0;
                    background:#0008;z-index:9998;">
                </div>

                <section id="cmaCommentsSheet"
                    style="position:fixed;bottom:0;left:0;right:0;
                    height:75vh;max-height:650px;z-index:9999;
                    background:var(--cma-bg);color:var(--cma-text);
                    border-radius:20px 20px 0 0;padding:16px;
                    display:flex;flex-direction:column;
                    box-shadow:0 -8px 30px #0005;">

                    <div style="width:42px;height:4px;
                        background:var(--cma-mint);border-radius:10px;
                        margin:0 auto 14px;">
                    </div>

                    <div style="display:flex;align-items:center;
                        justify-content:space-between;
                        border-bottom:1px solid var(--cma-border);
                        padding-bottom:12px;">

                        <strong>Comments</strong>

                        <button type="button"
                            data-cma-close-comments
                            style="background:none;border:0;
                            color:var(--cma-muted);font-size:24px;">
                            ×
                        </button>
                    </div>

                    <div id="cmaCommentsList"
                        style="flex:1;overflow-y:auto;padding:12px 0;">
                        Loading comments...
                    </div>

                    <div id="cmaReplyStatus"
                        style="font-size:12px;color:var(--cma-mint);padding:4px 2px;">
                    </div>

                    <div class="cma-comment-compose">
                        <textarea
                            id="cmaCommentInput"
                            rows="1"
                            placeholder="Write a comment..."
                            aria-label="Write a comment"></textarea>

                        <button type="button"
                            data-cma-send-comment="${Core.escapeHTML(postId)}">
                            Send
                        </button>
                    </div>
                </section>
            `;

            const input = layer.querySelector("#cmaCommentInput");
            if (input) this.autoResizeTextarea(input);

            if (!this.boundCommentLayers.has(layer)) {
                this.boundCommentLayers.add(layer);

                layer.addEventListener("input", event => {
                    if (event.target.id === "cmaCommentInput") {
                        this.autoResizeTextarea(event.target);
                    }
                });

                layer.addEventListener("click", async event => {
                    const profileButton = event.target.closest(
                        "[data-cma-open-profile]"
                    );

                    if (profileButton) {
                        this.openMemberProfile(
                            profileButton.dataset.cmaOpenProfile
                        );
                        return;
                    }

                    const close = event.target.closest(
                        "[data-cma-close-comments]"
                    );

                    if (close) {
                        layer.innerHTML = "";
                        this.activePostId = null;
                        this.activeReplyId = null;
                        this.activeReplyName = "";
                        return;
                    }

                    const reply = event.target.closest("[data-cma-reply]");

                    if (reply) {
                        this.activeReplyId = reply.dataset.cmaReply;
                        this.activeReplyName =
                            reply.dataset.replyName || "Member";

                        const input = layer.querySelector(
                            "#cmaCommentInput"
                        );

                        if (input) {
                            input.placeholder =
                                "Replying to " +
                                this.activeReplyName + "...";
                            input.focus();
                        }

                        const status = layer.querySelector(
                            "#cmaReplyStatus"
                        );

                        if (status) {
                            status.innerHTML = `
                                Replying to
                                <strong>${Core.escapeHTML(this.activeReplyName)}</strong>

                                <button type="button"
                                    data-cma-cancel-reply
                                    style="border:0;background:none;
                                    color:var(--cma-mint);margin-left:8px;">
                                    Cancel
                                </button>
                            `;
                        }

                        return;
                    }

                    const cancel = event.target.closest(
                        "[data-cma-cancel-reply]"
                    );

                    if (cancel) {
                        this.activeReplyId = null;
                        this.activeReplyName = "";

                        const input = layer.querySelector(
                            "#cmaCommentInput"
                        );

                        if (input) {
                            input.placeholder = "Write a comment...";
                        }

                        const status = layer.querySelector(
                            "#cmaReplyStatus"
                        );

                        if (status) status.innerHTML = "";

                        return;
                    }

                    const editBtn = event.target.closest(
                        "[data-cma-comment-edit]"
                    );

                    if (editBtn) {
                        this.startEditComment(
                            editBtn.dataset.cmaCommentEdit
                        );
                        return;
                    }

                    const saveBtn = event.target.closest(
                        "[data-cma-comment-save]"
                    );

                    if (saveBtn) {
                        await this.saveEditComment(
                            saveBtn.dataset.cmaCommentSave
                        );
                        return;
                    }

                    if (event.target.closest("[data-cma-comment-cancel]")) {
                        await this.loadComments(this.activePostId);
                        return;
                    }

                    const delBtn = event.target.closest(
                        "[data-cma-comment-delete]"
                    );

                    if (delBtn) {
                        await this.deleteComment(
                            delBtn.dataset.cmaCommentDelete
                        );
                        return;
                    }

                    const clikeBtn = event.target.closest(
                        "[data-cma-clike]"
                    );

                    if (clikeBtn) {
                        // Long-press-er por click ashle sheta ignore koro.
                        if (suppressNextClick) {
                            suppressNextClick = false;
                            return;
                        }

                        // Choto tap = Like toggle.
                        await this.toggleCommentReaction(
                            clikeBtn.dataset.cmaClike,
                            "like"
                        );
                        return;
                    }

                    const creactSummary = event.target.closest(
                        "[data-cma-creact-summary]"
                    );

                    if (creactSummary) {
                        this.openWhoReacted(
                            "comment",
                            creactSummary.dataset.cmaCreactSummary
                        );
                        return;
                    }

                    const send = event.target.closest(
                        "[data-cma-send-comment]"
                    );

                    if (send) {
                        await this.sendComment(
                            send.dataset.cmaSendComment
                        );
                    }
                });

                layer.addEventListener("keydown", async event => {
                    if (
                        event.key === "Enter" &&
                        !event.shiftKey &&
                        event.target.id === "cmaCommentInput"
                    ) {
                        event.preventDefault();

                        const sendButton = layer.querySelector(
                            "[data-cma-send-comment]"
                        );

                        if (sendButton) {
                            await this.sendComment(
                                sendButton.dataset.cmaSendComment
                            );
                        }
                    }
                });
            }

            await this.loadComments(postId);
        },
                       
        autoResizeTextarea(textarea) {
            if (!textarea) return;

            textarea.style.height = "auto";

            const maxHeight = 120;
            const nextHeight = Math.min(
                textarea.scrollHeight,
                maxHeight
            );

            textarea.style.height = nextHeight + "px";
            textarea.style.overflowY =
                textarea.scrollHeight > maxHeight ? "auto" : "hidden";
        },

        formatCommentTime(value) {
            if (!value) return "";

            const date = new Date(value);

            if (Number.isNaN(date.getTime())) return "";

            return date.toLocaleString("en-BD", {
                day: "numeric",
                month: "short",
                year: "numeric",
                hour: "numeric",
                minute: "2-digit"
            });
        },

        async loadComments(postId) {
            const list = document.getElementById("cmaCommentsList");

            if (!list || !db) return;

            list.textContent = "Loading comments...";

            try {
                const { data, error } = await db
                    .from("cma_community_comments")
                    .select("*")
                    .eq("post_id", postId)
                    .order("created_at", { ascending: true });

                if (error) throw error;

                if (!data?.length) {
                    list.innerHTML = `
                        <p style="text-align:center;color:var(--cma-muted);
                            padding:30px 0;">
                            No comments yet. Be the first to comment!
                        </p>
                    `;
                    return;
                }

                const userIds = [
                    ...new Set(
                        data.map(item => item.user_id).filter(Boolean)
                    )
                ];

                let profiles = {};

                if (userIds.length) {
                    const { data: profileRows, error: profileError } =
                        await db
                            .from("cma_community_profiles")
                            .select("user_id,full_name,avatar_url,username")
                            .in("user_id", userIds);

                    if (profileError) {
                        console.error(
                            "Comment profiles error:",
                            profileError
                        );
                    } else {
                        (profileRows || []).forEach(profile => {
                            profiles[profile.user_id] = profile;
                        });
                    }
                }

                const nodes = new Map();

                data.forEach(item => {
                    const profile = profiles[item.user_id] || {};

                    nodes.set(item.id, {
                        ...item,
                        author_name:
                            profile.full_name || "Community Member",
                        author_username: profile.username || "",
                        avatar_url: profile.avatar_url || "",
                        children: []
                    });
                });

                const rootComments = [];

                nodes.forEach(node => {
                    if (
                        node.parent_id &&
                        nodes.has(node.parent_id)
                    ) {
                        nodes.get(node.parent_id).children.push(node);
                    } else {
                        rootComments.push(node);
                    }
                });

                this.commentNodes = nodes;

                // Shob comment-er reaction ek query-te ano.
                let commentReactions = {};
                const allCommentIds = [...nodes.keys()];

                if (allCommentIds.length) {
                    try {
                        const { data: reactRows, error: reactError } =
                            await db
                                .from("cma_community_comment_reactions")
                                .select("comment_id,reaction_type,user_id")
                                .in("comment_id", allCommentIds);

                        if (reactError) {
                            console.error(
                                "Comment reactions error:",
                                reactError
                            );
                        } else {
                            (reactRows || []).forEach(row => {
                                (commentReactions[row.comment_id] =
                                    commentReactions[row.comment_id] || [])
                                    .push(row);
                            });
                        }
                    } catch (reactError) {
                        console.error(
                            "Comment reactions error:",
                            reactError
                        );
                    }
                }

                this.commentReactions = commentReactions;
                const myUserId = Core.getCurrentUser()?.id || null;

                // Comment-er badge HTML (top emoji + count).
                const reactionBadgeHTML = (commentId) => {
                    const rows = commentReactions[commentId] || [];
                    if (!rows.length) return "";

                    const counts = {};
                    rows.forEach(r => {
                        counts[r.reaction_type] =
                            (counts[r.reaction_type] || 0) + 1;
                    });

                    const top = Object.entries(counts)
                        .sort((a, b) => {
                            if (b[1] !== a[1]) return b[1] - a[1];
                            return REACTION_TYPES.findIndex(x => x.type === a[0]) -
                                REACTION_TYPES.findIndex(x => x.type === b[0]);
                        })
                        .slice(0, 3)
                        .map(([type]) => REACTION_EMOJI[type] || "👍");

                    return `<span class="cma-rs-emojis">${top.map(e => `<span>${e}</span>`).join("")}</span><span class="cma-rs-count">${rows.length}</span>`;
                };

                const myCommentReaction = (commentId) => {
                    const rows = commentReactions[commentId] || [];
                    const mine = myUserId
                        ? rows.find(r => r.user_id === myUserId)
                        : null;
                    return mine?.reaction_type || null;
                };

                const renderComment = (comment, level = 0) => {
                    const author = Core.escapeHTML(
                        comment.author_name
                    );

                    const authorUsername = Core.escapeHTML(
                        comment.author_username || ""
                    );

                    const content = Core.escapeHTML(
                        comment.content || ""
                    );

                    const avatar = Core.safeImageURL(
                        comment.avatar_url
                    );

                    const createdTime = this.formatCommentTime(
                        comment.created_at
                    );

                    const authorId = Core.escapeHTML(
                        comment.user_id || ""
                    );

                    // Avatar ring = presence (post-er motoi).
                    const commentOnline =
                        typeof Core.isUserOnline === "function" &&
                        !!comment.user_id &&
                        Core.isUserOnline(comment.user_id);
                    const presenceCls = commentOnline
                        ? "cma-presence-on"
                        : "cma-presence-off";

                    const updatedTime =
                        comment.updated_at &&
                        new Date(comment.updated_at).getTime() >
                            new Date(comment.created_at).getTime() + 1000
                            ? this.formatCommentTime(comment.updated_at)
                            : "";

                    const avatarHTML = avatar
                        ? `
                            <img class="cma-cc-avatar ${presenceCls}" data-presence-user="${authorId}" src="${avatar}" alt="Profile picture">
                        `
                        : `
                            <span class="cma-cc-avatar cma-cc-avatar--empty ${presenceCls}" data-presence-user="${authorId}"></span>
                        `;

                    const repliesHTML = comment.children
                        .map(reply => renderComment(reply, level + 1))
                        .join("");

                    const isMine =
                        !!myUserId && comment.user_id === myUserId;

                    return `
                        <div data-comment-id="${Core.escapeHTML(comment.id)}"
                            style="
                            margin-bottom:10px;
                            margin-left:${Math.min(level * 18, 54)}px;
                            min-width:0;
                        ">
                            <div class="cma-comment-card">

                                <div class="cma-cc-head">
                                    <button type="button"
                                        data-cma-open-profile="${authorId}"
                                        aria-label="Open ${author}'s profile"
                                        class="cma-cc-avatar-btn">
                                        ${avatarHTML}
                                    </button>
                                    <button type="button"
                                        data-cma-open-profile="${authorId}"
                                        class="cma-cc-name">
                                        ${author}
                                    </button>
                                    ${authorUsername ? `
                                    <button type="button"
                                        data-cma-open-profile="${authorId}"
                                        class="cma-cc-user"
                                        aria-label="Open ${author}'s profile">
                                        @${authorUsername}
                                    </button>` : ""}
                                    <span class="cma-cc-time">${Core.escapeHTML(createdTime)}${updatedTime ? ` • Edited ${Core.escapeHTML(updatedTime)}` : ""}</span>
                                </div>

                                <div data-cma-comment-content class="cma-cc-body">${content}</div>

                                <div class="cma-cc-actions">
                                    <button type="button"
                                        class="cma-clike-btn"
                                        data-cma-clike="${Core.escapeHTML(comment.id)}"
                                        aria-pressed="false">
                                        <span class="cma-clike-emoji">${Icons.thumb}</span>
                                        <span class="cma-clike-label">Like</span>
                                    </button>
                                    <button type="button"
                                        data-cma-reply="${Core.escapeHTML(comment.id)}"
                                        data-reply-name="${Core.escapeHTML(comment.author_name)}"
                                        class="cma-cc-reply">
                                        Reply
                                    </button>
                                    ${isMine ? `
                                        <button type="button"
                                            data-cma-comment-edit="${Core.escapeHTML(comment.id)}"
                                            class="cma-cc-edit">
                                            Edit
                                        </button>
                                        <button type="button"
                                            data-cma-comment-delete="${Core.escapeHTML(comment.id)}"
                                            class="cma-cc-delete">
                                            Delete
                                        </button>
                                    ` : ""}
                                    <button type="button"
                                        class="cma-creact-badge"
                                        data-cma-creact-summary="${Core.escapeHTML(comment.id)}"
                                        style="display:${(commentReactions[comment.id] || []).length ? "" : "none"};">
                                        ${reactionBadgeHTML(comment.id)}
                                    </button>
                                </div>
                            </div>

                            ${repliesHTML}
                        </div>
                    `;
                };

                list.innerHTML = rootComments
                    .map(comment => renderComment(comment))
                    .join("");

            } catch (error) {
                console.error("Comments loading error:", error);

                list.innerHTML = `
                    <p style="text-align:center;color:var(--cma-danger);padding:20px;">
                        Comments load করা যায়নি। আবার চেষ্টা করো।
                    </p>
                `;
            }
        },

        startEditComment(id) {
            const wrap = document.querySelector(
                `[data-comment-id="${CSS.escape(id)}"]`
            );

            const box = wrap?.querySelector("[data-cma-comment-content]");
            if (!box) return;

            const original = this.commentNodes?.get(id)?.content || "";

            box.innerHTML = `
                <textarea data-cma-edit-input rows="2"
                    style="width:100%;min-width:200px;box-sizing:border-box;
                    background:var(--cma-bg);color:var(--cma-text);border:1px solid var(--cma-border);
                    border-radius:8px;padding:6px;font:inherit;"></textarea>
                <div style="display:flex;gap:10px;margin-top:6px;">
                    <button type="button"
                        data-cma-comment-save="${Core.escapeHTML(id)}"
                        style="border:0;background:var(--cma-acc2);color:#fff;
                        border-radius:8px;padding:5px 12px;font-size:12px;">
                        Save
                    </button>
                    <button type="button" data-cma-comment-cancel
                        style="border:0;background:none;color:var(--cma-muted);
                        font-size:12px;">
                        Cancel
                    </button>
                </div>
            `;

            const ta = box.querySelector("[data-cma-edit-input]");
            ta.value = original;
            ta.focus();
        },

        async saveEditComment(id) {
            const user = Core.getCurrentUser();
            if (!user) return;

            const wrap = document.querySelector(
                `[data-comment-id="${CSS.escape(id)}"]`
            );

            const content = (
                wrap?.querySelector("[data-cma-edit-input]")?.value || ""
            ).trim();

            if (!content) {
                Core.showNotice("Comment khali rakha jabe na.", "error");
                return;
            }

            try {
                const { data, error } = await db
                    .from("cma_community_comments")
                    .update({
                        content,
                        updated_at: new Date().toISOString()
                    })
                    .eq("id", id)
                    .eq("user_id", user.id)
                    .select("id");

                if (error) throw error;

                if (!data?.length) {
                    throw new Error("Permission nai (SQL policy lagbe).");
                }

                await this.loadComments(this.activePostId);
                await this.loadRandomComment(this.activePostId);
                Core.showNotice("Comment updated.");

            } catch (error) {
                console.error("Comment edit error:", error);
                Core.showNotice(
                    "Edit kora jayni. " + (error.message || ""),
                    "error"
                );
            }
        },

        async deleteComment(id) {
            const user = Core.getCurrentUser();
            if (!user) return;

            if (!window.confirm("Ei comment ta delete korte chao?")) return;

            try {
                const { data, error } = await db
                    .from("cma_community_comments")
                    .delete()
                    .eq("id", id)
                    .eq("user_id", user.id)
                    .select("id");

                if (error) {
                    // reply thakle FK atkay: text muche dao
                    if (error.code === "23503") {
                        const { error: softError } = await db
                            .from("cma_community_comments")
                            .update({
                                content: "This comment was deleted",
                                updated_at: new Date().toISOString()
                            })
                            .eq("id", id)
                            .eq("user_id", user.id);

                        if (softError) throw softError;
                    } else {
                        throw error;
                    }
                } else if (!data?.length) {
                    throw new Error("Permission nai (SQL policy lagbe).");
                }

                await this.loadComments(this.activePostId);
                await this.loadRandomComment(this.activePostId);
                Core.showNotice("Comment deleted.");

            } catch (error) {
                console.error("Comment delete error:", error);
                Core.showNotice(
                    "Delete kora jayni. " + (error.message || ""),
                    "error"
                );
            }
        },

        async sendComment(postId) {
            if (!Core.requireLogin()) return;

            const user = Core.getCurrentUser();

            const input = document.querySelector(
                "#cmaCommentInput"
            );

            if (!user || !input || !postId) return;

            const content = input.value.trim();

            if (!content) {
                Core.showNotice("আগে Comment লিখো।", "error");
                return;
            }

            try {
                const { data: newComment, error } = await db
                    .from("cma_community_comments")
                    .insert({
                        post_id: postId,
                        user_id: user.id,
                        parent_id: this.activeReplyId || null,
                        content
                    })
                    .select("id")
                    .single();

                if (error) throw error;

                input.value = "";
                input.placeholder = "Write a comment...";
                this.autoResizeTextarea(input);

                this.activeReplyId = null;
                this.activeReplyName = "";

                const status = document.querySelector(
                    "#cmaReplyStatus"
                );

                if (status) status.innerHTML = "";

                await this.loadComments(postId);
                await this.loadRandomComment(postId);

                var claimedPts = false;
                var commentPts = 10;
                if (newComment && newComment.id && window.CMAPoints) {
                    try {
                        commentPts = await window.CMAPoints.getSetting("comment_points", 10);
                        var cr = await window.CMAPoints.claim("comment", String(newComment.id), commentPts);
                        claimedPts = !!(cr && cr.ok);
                    } catch (e) { console.warn("comment point:", e); }
                }
                Core.showNotice(claimedPts ? "Comment posted successfully! +" + commentPts + " point" : "Comment posted successfully!");

            } catch (error) {
                console.error("Comment sending error:", error);

                Core.showNotice(
                    "Comment পাঠানো যায়নি। আবার চেষ্টা করো।",
                    "error"
                );
            }
        }
    };

    window.CMACommunityFeed = Feed;

    // ==================================================
    // FACEBOOK-STYLE TOP NAV — Reels
    // Home + Profile nav-e Reels button template-ei ache.
    // Router-er topbar (Friends / Creator / Notifications)
    // router.js-e banano — oi file dhora jabe na, tai
    // MutationObserver diye Reels button jog koro.
    // "reels" router-er allowedPages-e nai, tai cma:navigate
    // ashle router chup thake — ekhanei dhore renderReels chalao.

    window.addEventListener("cma:navigate", function (event) {
        const page = event.detail?.page;
        // Reels khulle body kalo, onno page-e gele shoriye dao —
        // naile shob page kalo hoye thakbe.
        document.body.classList.toggle("cma-reels-open", page === "reels");
        if (!event || page !== "reels") return;

        if (typeof Feed.renderReels === "function") {
            const root = (Core.getRoot && Core.getRoot()) ||
                document.getElementById("pageContent");
            Feed.renderReels(root, { postId: event.detail?.postId });
        }
    });

    // Notification / search theke post-er comments kholo.
    // Age kono listener chilo na — notification-e tap korle
    // shudhu home-e jeto, comments khulto na. Feed render
    // howa porjonto wait koro (layer na thakle retry).
    window.addEventListener("cma:open-post-comments", function (event) {
        const postId = event.detail?.postId;
        if (!postId || typeof Feed.openComments !== "function") return;

        let tries = 0;
        const timer = setInterval(function () {
            tries += 1;

            if (document.getElementById("cmaCommentsLayer")) {
                clearInterval(timer);
                Feed.openComments(postId);
            } else if (tries >= 15) {
                clearInterval(timer);
            }
        }, 200);
    });

    // Photo viewer khola thakle onno page-e gele bondho koro.
    window.addEventListener("cma:navigate", function () {
        if (typeof Feed.closePhotoViewer === "function") {
            Feed.closePhotoViewer();
        }
    });

    function injectReelsNavItem(nav) {
        if (!nav || nav.dataset.cmaReelsInjected === "1") return;

        if (nav.querySelector(
            '[data-cma-page="reels"], [data-cma-topbar-page="reels"], ' +
            '[data-cma-profile-page="reels"]'
        )) {
            nav.dataset.cmaReelsInjected = "1";
            return;
        }

        const profileBtn = nav.querySelector(
            '[data-cma-page="profile"], [data-cma-topbar-page="profile"], ' +
            '[data-cma-profile-page="profile"]'
        );

        if (!profileBtn) return;

        const attr = profileBtn.hasAttribute("data-cma-topbar-page")
            ? "data-cma-topbar-page"
            : profileBtn.hasAttribute("data-cma-profile-page")
                ? "data-cma-profile-page"
                : "data-cma-page";

        const btn = document.createElement("button");
        btn.className = "cma-nav-item";
        btn.type = "button";
        btn.setAttribute(attr, "reels");
        btn.innerHTML =
            '<span class="cma-nav-icon">' + Icons.reels + "</span>" +
            "<span>Reels</span>";

        profileBtn.insertAdjacentElement("afterend", btn);
        nav.dataset.cmaReelsInjected = "1";
    }

    function scanCommunityNavs() {
        document.querySelectorAll(".cma-navigation").forEach(
            injectReelsNavItem
        );
    }

    let cmaNavScanQueued = false;

    function queueNavScan() {
        if (cmaNavScanQueued) return;
        cmaNavScanQueued = true;

        requestAnimationFrame(function () {
            cmaNavScanQueued = false;
            scanCommunityNavs();
            scanFeedVideos();
        });
    }

    new MutationObserver(queueNavScan).observe(document.body, {
        childList: true,
        subtree: true
    });

    scanCommunityNavs();

    // Feed-er video post: chokhe porle muted autoplay, sore
    // gele pause — naile shob video ekshathe cholte thakto.
    const feedVideoObserver = ("IntersectionObserver" in window)
        ? new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                const v = entry.target;

                if (entry.isIntersecting && entry.intersectionRatio >= 0.35) {
                    v.play().catch(function () {});
                } else {
                    v.pause();
                }
            });
        }, { threshold: [0, 0.35, 1] })
        : null;

    function scanFeedVideos() {
        if (!feedVideoObserver) return;

        document.querySelectorAll("video[data-cma-video]").forEach(function (v) {
            if (v.dataset.cmaVideoObserved === "1") return;
            v.dataset.cmaVideoObserved = "1";
            feedVideoObserver.observe(v);
        });
    }

    scanFeedVideos();

    // Reels video: porday ashle muted autoplay, sore gele
    // pause. Feed-er theke alada observer — 0.6 threshold,
    // karon ek somoy ekta reel-i dekha jay.
    // Tap kore pause/play korle reel-er majhkhane icon-ta khanik
    // dekhiye abar lukiye felo (Facebook/Instagram-er moto).
    function flashReelPlayState(slide, kind) {
        if (!slide) return;
        const el = slide.querySelector(".cma-reel-play-state");
        if (!el) return;

        el.innerHTML = kind === "pause"
            ? '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>'
            : '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';

        el.classList.add("show");
        clearTimeout(el._hideTimer);
        el._hideTimer = setTimeout(function () {
            el.classList.remove("show");
        }, 700);
    }

    // Instagram: double-tap-e majhkhane boro shada heart —
    // khanik boro hoye fade hoye jay.
    function flashReelLikeBurst(slide) {
        if (!slide) return;
        const el = slide.querySelector(".cma-reel-like-burst");
        if (!el) return;

        el.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3z"/><path d="M7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/></svg>';

        el.classList.remove("show");
        void el.offsetWidth;
        el.classList.add("show");
        clearTimeout(el._hideTimer);
        el._hideTimer = setTimeout(function () {
            el.classList.remove("show");
        }, 900);
    }

    const reelVideoObserver = ("IntersectionObserver" in window)
        ? new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                const v = entry.target;

                if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
                    // User nije pause korle auto-play koro na — tap kore
                    // play korlei cholbe.
                    if (v.dataset.cmaUserPaused !== "1") {
                        v.play().catch(function () {});
                    }
                    // Sound: play event-e sync hobe (play() async,
                    // ekhuni paused=true thake).
                } else {
                    v.pause();
                    // Reel chokh-er baire gele manual pause-ta muche dao,
                    // jate fire ashle abar auto-play hoy.
                    delete v.dataset.cmaUserPaused;
                    if (window.CMACommunitySounds?.syncWithVideo) {
                        window.CMACommunitySounds.syncWithVideo(v);
                    }
                }
            });
        }, { threshold: [0, 0.6, 1] })
        : null;

    function scanReelVideos() {
        if (!reelVideoObserver) return;

        document.querySelectorAll("video[data-cma-reel-video]").forEach(function (v) {
            if (v.dataset.cmaReelObserved === "1") return;
            v.dataset.cmaReelObserved = "1";
            reelVideoObserver.observe(v);

            // Sound: video play/pause hole sound-tao cholbe/thambe.
            v.addEventListener("play", function () {
                if (window.CMACommunitySounds?.syncWithVideo) {
                    window.CMACommunitySounds.syncWithVideo(v);
                }
            });
            v.addEventListener("pause", function () {
                if (window.CMACommunitySounds?.syncWithVideo) {
                    window.CMACommunitySounds.syncWithVideo(v);
                }
            });

            // Progress bar: video-r currentTime/duration
            // theke slide-er nicher thin bar-ta bhorbe.
            v.addEventListener("timeupdate", function () {
                const slide = v.closest(".cma-reel");
                const fill = slide && slide.querySelector("[data-cma-reel-progress-fill]");
                if (!fill) return;
                const d = v.duration;
                fill.style.width = (d && isFinite(d) && d > 0)
                    ? Math.min(100, (v.currentTime / d) * 100) + "%"
                    : "0%";
            });
        });
    }

    scanReelVideos();

})();


/* =========================================
   RED DOT BADGES (tab bar + message icon)
   Message dot: ready. Baki 3 ta CONFIG-e table nam boshale cholbe.
========================================= */

(function () {
    "use strict";

    const Core = window.CMACommunityCore;
    const db = window.cmaSupabase || Core?.db;
    if (!Core || !db) return;

    /* ---- CONFIG: ekhane table-er nam boshao ----
       table: null thakle oi dot ta off thake.
       userColumn: kar jonno (receiver) / ke likhse (author) column
       mode "mine"   -> userColumn == ami (je row amar jonno)
       mode "others" -> userColumn != ami (onner likha notun post)
       where: extra filter [column, "eq", value]
       sinceSeen: true hole tab-e dhukle dot soriye jay                    */
    const SOURCES = {
        friends: {
            table: "cma_community_friendships",
            userColumn: "addressee_id", // je request pabe tar column
            mode: "mine",
            where: [["status", "eq", "pending"]],
            sinceSeen: false,
            show: ["friends", "home"]  // kon kon tab-e dot dekhabe
        },
        notifications: {
            table: "cma_community_notifications",
            userColumn: "recipient_id",
            mode: "mine",
            where: [["is_read", "eq", false]],
            sinceSeen: false,
            show: ["notifications"]
        },
        creator: {
            table: null,               // e.g. "cma_creator_posts"
            userColumn: "user_id",
            mode: "others",
            where: [],
            sinceSeen: true,
            show: ["creator"]
        }
    };

    const TARGETS = {
        messages: '[data-cma-page="messaging"], [data-cma-topbar-page="messaging"]',
        friends: '[data-cma-page="friends"] .cma-nav-icon, [data-cma-topbar-page="friends"] .cma-nav-icon',
        home: '[data-cma-page="home"] .cma-nav-icon, [data-cma-topbar-page="home"] .cma-nav-icon',
        notifications: '[data-cma-page="notifications"] .cma-nav-icon, [data-cma-topbar-page="notifications"] .cma-nav-icon',
        creator: '[data-cma-page="creator"] .cma-nav-icon, [data-cma-topbar-page="creator"] .cma-nav-icon'
    };

    const SEEN_KEYS = {
        friends: "friends",
        notifications: "notifications",
        creator: "creator"
    };

    let myId = null;
    let dots = { messages: false, friends: false, home: false, notifications: false, creator: false };
    let channels = [];
    let timer = null;

    function injectCSS() {
        if (document.getElementById("cmaBadgeStyles")) return;
        const s = document.createElement("style");
        s.id = "cmaBadgeStyles";
        s.textContent = `
            .cma-has-dot { position:relative; }
            .cma-has-dot::after {
                content:"";
                position:absolute;
                top:-2px; right:-4px;
                width:9px; height:9px;
                border-radius:50%;
                background:#ff3b30;
                border:2px solid var(--cma-bg);
                box-sizing:content-box;
                pointer-events:none;
                z-index:5;
            }
            .cma-icon-button.cma-has-dot::after { top:8px; right:8px; }
        `;
        document.head.appendChild(s);
    }

    function paint() {
        Object.keys(TARGETS).forEach(key => {
            document.querySelectorAll(TARGETS[key]).forEach(el => {
                el.classList.toggle("cma-has-dot", !!dots[key]);
            });
        });
    }

    function seenKey(tab) { return "cma_badge_seen_" + myId + "_" + tab; }

    function getSeen(tab) {
        try { return localStorage.getItem(seenKey(tab)) || new Date(0).toISOString(); }
        catch (e) { return new Date(0).toISOString(); }
    }

    function setSeen(tab) {
        try { localStorage.setItem(seenKey(tab), new Date().toISOString()); } catch (e) {}
    }

    async function checkMessages() {
        const { count, error } = await db
            .from("cma_messages")
            .select("id", { count: "exact", head: true })
            .neq("sender_id", myId)
            .neq("status", "seen")
            .is("deleted_at", null);

        if (error) { console.warn("Badge messages:", error.message); return; }
        dots.messages = (count || 0) > 0;
    }

    async function checkSource(name) {
        const cfg = SOURCES[name];
        if (!cfg.table) return;

        let q = db.from(cfg.table).select("*", { count: "exact", head: true });

        q = cfg.mode === "mine"
            ? q.eq(cfg.userColumn, myId)
            : q.neq(cfg.userColumn, myId);

        (cfg.where || []).forEach(([col, op, val]) => { q = q[op](col, val); });

        if (cfg.sinceSeen) q = q.gt("created_at", getSeen(SEEN_KEYS[name]));

        const { count, error } = await q;
        if (error) { console.warn("Badge " + name + ":", error.message); return; }

        const on = (count || 0) > 0;
        cfg.show.forEach(tab => { dots[tab] = on; });
    }

    async function refreshAll() {
        if (!myId) return;
        try {
            await Promise.all([
                checkMessages(),
                ...Object.keys(SOURCES).map(checkSource)
            ]);
        } catch (e) {
            console.warn("Badge refresh:", e);
        }
        paint();
    }

    function refreshSoon() {
        clearTimeout(timer);
        timer = setTimeout(refreshAll, 350);
    }

    function listen(table) {
        const ch = db
            .channel("cma-badge-" + table + "-" + myId)
            .on("postgres_changes", { event: "*", schema: "public", table }, refreshSoon)
            .subscribe();
        channels.push(ch);
    }

    function stop() {
        channels.forEach(ch => db.removeChannel(ch));
        channels = [];
        Object.keys(dots).forEach(k => { dots[k] = false; });
        paint();
    }

    function start(user) {
        if (!user || myId === user.id) return;
        stop();
        myId = user.id;

        listen("cma_messages");
        Object.keys(SOURCES).forEach(n => {
            if (SOURCES[n].table) listen(SOURCES[n].table);
        });

        refreshAll();
    }

    injectCSS();

    // tab-e dhukle oi tab-er dot soriye dao
    window.addEventListener("cma:navigate", event => {
        const page = event.detail?.page;
        if (!myId || !page) return;

        Object.keys(SOURCES).forEach(name => {
            if (page === name || (name === "friends" && page === "friends")) {
                setSeen(SEEN_KEYS[name]);
                SOURCES[name].show.forEach(tab => { dots[tab] = false; });
            }
        });

        paint();
        refreshSoon();
    });

    // page render holei dot abar boshao
    let paintQueued = false;
    new MutationObserver(() => {
        if (paintQueued) return;
        paintQueued = true;
        requestAnimationFrame(() => { paintQueued = false; paint(); });
    }).observe(document.body, { childList: true, subtree: true });

    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) refreshSoon();
    });

    (async function init() {
        try {
            const { data } = await db.auth.getUser();
            if (data?.user) start(data.user);
        } catch (e) {}
    })();

    db.auth?.onAuthStateChange?.((event, session) => {
        if (session?.user) start(session.user);
        else { myId = null; stop(); }
    });

    window.CMABadges = { refresh: refreshAll };
})();

