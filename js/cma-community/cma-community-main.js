/* ==========================================
   NEAARA
   COMMUNITY MAIN
   Stable loading + post management
========================================== */

(function () {
    "use strict";

    const Core = window.CMACommunityCore;
    const Feed = window.CMACommunityFeed;

    if (!Core || !Core.db || !Feed) {
        console.error("Neaara Community modules not loaded.", {
            core: !!Core,
            database: !!Core?.db,
            feed: !!Feed
        });
        return;
    }

    const db = Core.db;
    const BUCKET = Core.BUCKET || "community-media";

    let currentUser = null;
    let selectedImage = null;
    let selectedVideo = null;
    let postsCache = [];
    let photoInput = null;
    let videoInput = null;
    let submittingPost = false;
    let eventsBound = false;

    function getRoot() {
        return Core.getRoot
            ? Core.getRoot()
            : document.getElementById("pageContent");
    }

    function getMetadata(user) {
        return user?.user_metadata || {};
    }

    function getDisplayName(user) {
        const meta = getMetadata(user);

        return (
            meta.full_name ||
            meta.display_name ||
            user?.email?.split("@")[0] ||
            "Community Member"
        );
    }

    function getAvatar(user) {
        const meta = getMetadata(user);

        return (
            meta.avatar_url ||
            meta.picture ||
            meta.avatar ||
            ""
        );
    }

    function notify(message, type = "info") {
        if (Core.showNotice) {
            Core.showNotice(message, type);
        } else {
            console.log(message);
        }
    }

    async function loadSession() {
        try {
            const { data, error } = await db.auth.getUser();

            if (error) throw error;

            currentUser = data?.user || null;

            if (Core.setCurrentUser) {
                Core.setCurrentUser(currentUser);
            }

            return currentUser;

        } catch (error) {
            console.error("Community session error:", error);
            currentUser = null;

            if (Core.setCurrentUser) {
                Core.setCurrentUser(null);
            }

            return null;
        }
    }

    async function ensureUser() {
        if (!currentUser) {
            await loadSession();
        }

        return currentUser;
    }

    async function syncCurrentUserProfile(user) {
        user = user || currentUser;

        if (!user?.id) return null;

        try {
            const { data: existing, error: readError } = await db
                .from("cma_community_profiles")
                .select(
                    "user_id, full_name, short_description, institution, avatar_url"
                )
                .eq("user_id", user.id)
                .maybeSingle();

            if (readError) {
                console.error("Existing profile lookup error:", readError);
            }

            const meta = getMetadata(user);

            const profileData = {
                user_id: user.id,
                full_name:
                    meta.full_name ||
                    meta.display_name ||
                    existing?.full_name ||
                    user.email?.split("@")[0] ||
                    "Community Member",
                avatar_url:
    existing?.avatar_url ||
    meta.avatar_url ||
    meta.picture ||
    meta.avatar ||
    "",
                short_description:
                    existing?.short_description || "",
                institution:
                    existing?.institution || "",
                updated_at: new Date().toISOString()
            };

            const { data, error } = await db
                .from("cma_community_profiles")
                .upsert(profileData, {
                    onConflict: "user_id"
                })
                .select(
                    "user_id, full_name, short_description, institution, avatar_url"
                )
                .single();

            if (error) {
                console.error("Profile sync error:", error);
                return existing || null;
            }

            return data;

        } catch (error) {
            console.error("Profile sync exception:", error);
            return null;
        }
    }

    async function loadPublicProfiles(userIds) {
        const profileMap = {};

        const uniqueIds = [
            ...new Set((userIds || []).filter(Boolean))
        ];

        if (!uniqueIds.length) return profileMap;

        if (
            currentUser?.id &&
            uniqueIds.includes(currentUser.id)
        ) {
            await syncCurrentUserProfile(currentUser);
        }

        try {
            const { data, error } = await db
                .from("cma_community_profiles")
                .select(
                    "user_id, full_name, short_description, institution, avatar_url, username"
                )
                .in("user_id", uniqueIds);

            if (error) throw error;

            (data || []).forEach(profile => {
                profileMap[profile.user_id] = profile;
            });

        } catch (error) {
            console.error("Public profile loading error:", error);
        }

        return profileMap;
    }

    function makeAuthor(userId, profileMap) {
        const profile = profileMap[userId];

        if (profile) {
            return {
                author_name: profile.full_name || "Community Member",
                author_username: profile.username || "",
                avatar_url: profile.avatar_url || "",
                user_id: userId
            };
        }

        if (currentUser?.id === userId) {
            return {
                author_name: getDisplayName(currentUser),
                author_username: "",
                avatar_url: getAvatar(currentUser),
                user_id: userId
            };
        }

        return {
            author_name: "Community Member",
            author_username: "",
            avatar_url: "",
            user_id: userId
        };
    }

    function getPostList(root) {
        if (!root) return null;

        return root.querySelector(
            "#cmaFeedList, #cmaPostList, #cmaCommunityFeed, .cma-post-list"
        );
    }

    function getProfilePostList(root) {
        if (!root) return null;

        return root.querySelector(
            "#cmaProfilePosts, #cmaUserPosts, #cmaProfileTabContent .cma-profile-posts, .cma-profile-posts"
        );
    }

    function clearSelectedPhoto() {
        selectedImage = null;

        if (photoInput) {
            photoInput.value = "";
        }

        const preview = document.getElementById("cmaSelectedPhoto");

        if (preview) {
            preview.innerHTML = "";
        }
    }

    function clearSelectedVideo() {
        selectedVideo = null;

        if (videoInput) {
            videoInput.value = "";
        }

        const preview = document.getElementById("cmaSelectedPhoto");

        if (preview) {
            preview.innerHTML = "";
        }
    }

    // Reels video: 60s + 50 MB cap. Boro hole upload-er age
    // 720p-e compress koro (Core.compressVideoFile).
    async function handleSelectedVideo(file) {
        const allowed = [
            "video/mp4",
            "video/webm",
            "video/quicktime"
        ];

        if (!allowed.includes(file.type)) {
            notify("Shudhu MP4, WEBM ba MOV video deya jabe.", "error");
            if (videoInput) videoInput.value = "";
            return;
        }

        try {
            const dur = await Core.getVideoDuration(file);

            if (dur > 60) {
                notify("Video 60 second-er beshi hote parbe na.", "error");
                if (videoInput) videoInput.value = "";
                return;
            }
        } catch (e) {
            notify("Video-ta pora jay nai. Onno video dao.", "error");
            if (videoInput) videoInput.value = "";
            return;
        }

        let finalFile = file;

        if (file.size > 50 * 1024 * 1024) {
            notify("Video compress hocche, ektu opekkha koro...", "info");

            try {
                const done = await Core.compressVideoFile(file);
                finalFile = done.file;

                if (finalFile.size > 50 * 1024 * 1024) {
                    notify("Video-ta ekhono 50 MB-er beshi — aro choto video dao.", "error");
                    if (videoInput) videoInput.value = "";
                    return;
                }
            } catch (e) {
                notify(e?.message || "Video compress kora jay nai.", "error");
                if (videoInput) videoInput.value = "";
                return;
            }
        }

        // Photo ar video eksathe na — video nile photo sorbe.
        clearSelectedPhoto();
        selectedVideo = finalFile;

        if (typeof Feed.showSelectedVideo === "function") {
            Feed.showSelectedVideo(finalFile);
        }

        notify("Video selected.", "success");
    }

    function createVideoInput() {
        if (videoInput) return videoInput;

        videoInput = document.createElement("input");
        videoInput.type = "file";
        videoInput.accept = "video/mp4,video/webm,video/quicktime";
        videoInput.style.display = "none";
        videoInput.id = "cmaMainVideoInput";

        videoInput.addEventListener("change", async function () {
            const file = videoInput.files?.[0];

            if (!file) return;

            await handleSelectedVideo(file);
        });

        document.body.appendChild(videoInput);

        return videoInput;
    }

    function createPhotoInput() {
        if (photoInput) return photoInput;

        photoInput = document.createElement("input");
        photoInput.type = "file";
        photoInput.accept = "image/jpeg,image/png,image/webp";
        photoInput.style.display = "none";
        photoInput.id = "cmaMainPhotoInput";

        photoInput.addEventListener("change", function () {
            const file = photoInput.files?.[0];

            if (!file) return;

            const allowed = [
                "image/jpeg",
                "image/png",
                "image/webp"
            ];

            if (!allowed.includes(file.type)) {
                notify("Only JPG, PNG and WEBP images are allowed.", "error");
                photoInput.value = "";
                return;
            }

            if (file.size > 5 * 1024 * 1024) {
                notify("Image must be under 5MB.", "error");
                photoInput.value = "";
                return;
            }

            // Photo nile video sorbe — eksathe ekta-i media.
            clearSelectedVideo();
            selectedImage = file;

            if (typeof Feed.showSelectedPhoto === "function") {
                Feed.showSelectedPhoto(file);
            }

            notify("Photo selected.", "success");
        });

        document.body.appendChild(photoInput);

        return photoInput;
    }

    const Main = {

        async init() {
            try {
                await loadSession();

                if (currentUser) {
                    await syncCurrentUserProfile(currentUser);
                }

                this.bindEvents();

                return await this.render();

            } catch (error) {
                console.error("Community initialization error:", error);
                notify("Community could not be loaded. Please refresh the page.", "error");
                throw error;
            }
        },

        async createPost(content, imageFile, videoFile, taggedUserIds, location, soundId, extra) {
            if (submittingPost) return false;

            submittingPost = true;

            try {
                const user = await ensureUser();

                if (!user) {
                    notify("Please login first.", "error");
                    return false;
                }

                await syncCurrentUserProfile(user);

                content = String(content || "").trim();

                // Tag people + Check in (Create Post screen theke ashe).
                const taggedIds = Array.isArray(taggedUserIds)
                    ? [...new Set(taggedUserIds.filter(Boolean))]
                    : [];
                const place = String(location || "").trim() || null;

                if (!content && !imageFile && !videoFile) {
                    notify("Write something or select a photo first.", "error");
                    return false;
                }

                let mediaUrl = "";
                let mediaType = "image";

                if (videoFile) {
                    const allowedVideo = [
                        "video/mp4",
                        "video/webm",
                        "video/quicktime"
                    ];

                    if (!allowedVideo.includes(videoFile.type)) {
                        notify("Shudhu MP4, WEBM ba MOV video deya jabe.", "error");
                        return false;
                    }

                    if (videoFile.size > 50 * 1024 * 1024) {
                        notify("Video 50 MB-er beshi hote parbe na.", "error");
                        return false;
                    }

                    const extensions = {
                        "video/mp4": "mp4",
                        "video/webm": "webm",
                        "video/quicktime": "mov"
                    };

                    const filePath =
                        user.id + "/" +
                        Date.now() + "." +
                        extensions[videoFile.type];

                    const { error: uploadError } = await db
                        .storage
                        .from(BUCKET)
                        .upload(filePath, videoFile, {
                            upsert: false,
                            contentType: videoFile.type
                        });

                    if (uploadError) throw uploadError;

                    const { data: publicData } = db
                        .storage
                        .from(BUCKET)
                        .getPublicUrl(filePath);

                    mediaUrl = publicData?.publicUrl || "";

                    if (!mediaUrl) {
                        throw new Error("Uploaded video URL is unavailable.");
                    }

                    mediaType = "video";
                }

                if (imageFile) {
                    const allowed = [
                        "image/jpeg",
                        "image/png",
                        "image/webp"
                    ];

                    if (!allowed.includes(imageFile.type)) {
                        notify("Only JPG, PNG and WEBP images are allowed.", "error");
                        return false;
                    }

                    if (imageFile.size > 5 * 1024 * 1024) {
                        notify("Image must be under 5MB.", "error");
                        return false;
                    }

                    const extensions = {
                        "image/jpeg": "jpg",
                        "image/png": "png",
                        "image/webp": "webp"
                    };

                    const filePath =
                        user.id + "/" +
                        Date.now() + "." +
                        extensions[imageFile.type];

                    const { error: uploadError } = await db
                        .storage
                        .from(BUCKET)
                        .upload(filePath, imageFile, {
                            upsert: false,
                            contentType: imageFile.type
                        });

                    if (uploadError) throw uploadError;

                    const { data: publicData } = db
                        .storage
                        .from(BUCKET)
                        .getPublicUrl(filePath);

                    mediaUrl = publicData?.publicUrl || "";

                    if (!mediaUrl) {
                        throw new Error("Uploaded image URL is unavailable.");
                    }

                    mediaType = "image";
                }

                // Custom thumbnail (YouTube-style flow): video-r
                // frame-er bodle nijer chhobi (5MB-er niche).
                let thumbUrl = null;
                if (mediaType === "video" && extra && extra.thumbBlob) {
                    try {
                        const tf = extra.thumbBlob;
                        const thumbExts = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
                        if (thumbExts[tf.type] && tf.size <= 5 * 1024 * 1024) {
                            const tPath = user.id + "/thumb-" + Date.now() + "." + thumbExts[tf.type];
                            const { error: tErr } = await db.storage.from(BUCKET).upload(tPath, tf, { upsert: false, contentType: tf.type });
                            if (!tErr) {
                                const { data: tPub } = db.storage.from(BUCKET).getPublicUrl(tPath);
                                thumbUrl = tPub?.publicUrl || null;
                            }
                        }
                    } catch (e) {}
                }

                // Sound: video post-e sound thakle attach hobe.
                // Bechhe neya sound na thakle video-r nijer audio
                // theke ekta "Original audio" sound auto toiri hobe
                // (cma_sounds table/SQL na thakle chupchap bad).
                let autoSound = null;

                if (mediaType === "video" && !soundId) {
                    try {
                        const Sounds = window.CMACommunitySounds;
                        if (Sounds?.createReelSoundForVideo) {
                            autoSound = await Sounds.createReelSoundForVideo(
                                mediaUrl, user.id
                            );
                            if (autoSound?.id) soundId = autoSound.id;
                        }
                    } catch (e) {}
                }

                // Tag/location column duita na thakle (SQL ekhono run
                // hoy nai) insert fail korbe — tokhon column chara
                // abar cheshta koro, jate post kora bondho na hoy.
                const postPayload = {
                    user_id: user.id,
                    content: content,
                    image_url: mediaUrl,
                    media_type: mediaType,
                    tagged_user_ids: taggedIds,
                    location: place
                };

                if (mediaType === "video" && soundId) {
                    postPayload.sound_id = soundId;
                }

                // Video edit (YouTube-style flow): overlay/filter/
                // effect/comments/audience — column na thakle
                // niche retry-te bad pore jabe.
                if (mediaType === "video" && extra) {
                    if (Array.isArray(extra.overlays) && extra.overlays.length) {
                        postPayload.video_overlays = extra.overlays;
                    }
                    if (extra.filter && extra.filter !== "none") {
                        postPayload.video_filter = extra.filter;
                    }
                    if (extra.effect && extra.effect !== "none") {
                        postPayload.video_effect = extra.effect;
                    }
                    if (extra.commentsOn === false) {
                        postPayload.comments_enabled = false;
                    }
                    if (extra.madeForKids) {
                        postPayload.made_for_kids = true;
                    }
                    if (extra.description) {
                        postPayload.description = String(extra.description).slice(0, 5000);
                    }
                    if (extra.hideReactions) {
                        postPayload.hide_reactions = true;
                    }
                }
                if (mediaType === "video" && thumbUrl) {
                    postPayload.thumbnail_url = thumbUrl;
                }

                let insertRes = await db
                    .from("cma_community_posts")
                    .insert(postPayload)
                    .select("id")
                    .single();

                if (
                    insertRes.error &&
                    /tagged_user_ids|location|sound_id|video_overlays|video_filter|video_effect|comments_enabled|made_for_kids|description|thumbnail_url|hide_reactions/.test(
                        insertRes.error.message || ""
                    )
                ) {
                    console.warn(
                        "Post tags/location columns missing — retrying without them. Run supabase/community-post-tags-location-setup.sql.",
                        insertRes.error
                    );

                    insertRes = await db
                        .from("cma_community_posts")
                        .insert({
                            user_id: user.id,
                            content: content,
                            image_url: mediaUrl,
                            media_type: mediaType
                        })
                        .select("id")
                        .single();
                }

                const { data: newPost, error } = insertRes;

                if (error) throw error;

                // Auto sound-er source_post_id bosaw (best-effort —
                // na boshleo sound kaj korbe).
                if (autoSound?.id && newPost?.id) {
                    db.from("cma_sounds")
                        .update({ source_post_id: newPost.id })
                        .eq("id", autoSound.id)
                        .then(function () {}, function () {});
                }

                clearSelectedPhoto();
                clearSelectedVideo();

                const input = document.getElementById("cmaCreatePostInput");
                if (input) input.value = "";

                await this.loadPosts();

                if (window.CMACommunityProfile?.refreshPosts) {
                    await window.CMACommunityProfile.refreshPosts();
                }

                // Post-er point Admin > Point Management > Point Value theke ashe
                var claimedPts = false;
                var postPts = 20;
                if (newPost && newPost.id && window.CMAPoints) {
                    try {
                        postPts = await window.CMAPoints.getSetting("post_points", 20);
                        var cr = await window.CMAPoints.claim("post", String(newPost.id), postPts);
                        claimedPts = !!(cr && cr.ok);
                    } catch (e) { console.warn("post point:", e); }
                }
                notify(claimedPts ? "Post published successfully. +" + postPts + " point!" : "Post published successfully.", "success");
                return true;

            } catch (error) {
                console.error("Create post error:", error);
                notify("Post could not be published. Please try again.", "error");
                return false;

            } finally {
                submittingPost = false;
            }
        },

        async loadPosts() {
            const root = getRoot();
            const list = getPostList(root);

            if (!list) return [];

            try {
                const { data, error } = await db
                    .from("cma_community_posts")
                    .select("*")
                    .order("created_at", {
                        ascending: false
                    });

                if (error) throw error;

                const posts = data || [];
                postsCache = posts;

                const profileMap = await loadPublicProfiles(
                    posts.map(post => post.user_id)
                );

                // Tag kora manush-der profile ekbar-e ano (post card-e
                // "with @user1, @user2" dekhate).
                const taggedMap = await this.loadTaggedProfiles(posts);

                list.innerHTML = "";

                if (!posts.length) {
                    list.innerHTML =
                        '<p class="cma-empty-message">No posts yet.</p>';
                    return [];
                }

                posts.forEach(post => {
                    const author = makeAuthor(post.user_id, profileMap);

                    const card = Feed.createPostCard({
                        ...post,
                        ...author,
                        caption: post.content || "",
                        image_url: post.image_url || "",
                        created_at: post.created_at,
                        tagged_profiles: (post.tagged_user_ids || [])
                            .map(id => taggedMap[id])
                            .filter(Boolean),
                        is_owner: currentUser?.id === post.user_id
                    });

                    if (card) {
                        if (typeof card === "string") {
                            list.insertAdjacentHTML("beforeend", card);
                        } else {
                            list.appendChild(card);
                        }
                    }
                });

                if (Feed.loadRandomComment) {
                    posts.forEach(post => {
                        Feed.loadRandomComment(post.id);
                    });
                }

                return posts;

            } catch (error) {
                console.error("Posts loading error:", error);

                list.innerHTML =
                    '<p class="cma-empty-message">Unable to load posts.</p>';

                throw error;
            }
        },
                // Post card-e tag dekhate: shob post-er tagged_user_ids
        // ekbar-e collect kore profile gulo ek query-te ano.
        async loadTaggedProfiles(posts) {
            const ids = [
                ...new Set(
                    (posts || [])
                        .flatMap(post => post.tagged_user_ids || [])
                        .filter(Boolean)
                )
            ];

            if (!ids.length) return {};

            return loadPublicProfiles(ids);
        },

        async loadUserPosts(user, root) {
            user = user || currentUser;

            if (!user) {
                user = await ensureUser();
            }

            root = root || getRoot();

            if (!user || !root) return [];

            if (currentUser?.id === user.id) {
                await syncCurrentUserProfile(user);
            }

            const postsContainer = getProfilePostList(root);

            if (!postsContainer) return [];

            try {
                const { data, error } = await db
                    .from("cma_community_posts")
                    .select("*")
                    .eq("user_id", user.id)
                    .order("created_at", {
                        ascending: false
                    });

                if (error) throw error;

                const posts = data || [];
                postsContainer.innerHTML = "";

                if (!posts.length) {
                    postsContainer.innerHTML =
                        '<p class="cma-empty-message">No posts yet.</p>';
                    return [];
                }

                const profileMap = await loadPublicProfiles([user.id]);

                const taggedMap = await this.loadTaggedProfiles(posts);

                posts.forEach(post => {
                    const author = makeAuthor(user.id, profileMap);

                    const card = Feed.createPostCard({
                        ...post,
                        ...author,
                        caption: post.content || "",
                        image_url: post.image_url || "",
                        created_at: post.created_at,
                        tagged_profiles: (post.tagged_user_ids || [])
                            .map(id => taggedMap[id])
                            .filter(Boolean),
                        is_owner: currentUser?.id === post.user_id
                    });

                    if (card) {
                        if (typeof card === "string") {
                            postsContainer.insertAdjacentHTML(
                                "beforeend",
                                card
                            );
                        } else {
                            postsContainer.appendChild(card);
                        }
                    }
                });

                if (Feed.loadRandomComment) {
                    posts.forEach(post => {
                        Feed.loadRandomComment(post.id);
                    });
                }

                if (Feed.bindEvents) {
                    Feed.bindEvents(root);
                }

                return posts;

            } catch (error) {
                console.error("User posts loading error:", error);

                postsContainer.innerHTML =
                    '<p class="cma-empty-message">Unable to load posts.</p>';

                return [];
            }
        },

        async updatePost(postId, content) {
            const user = await ensureUser();

            if (!user || !postId) {
                notify("Post could not be identified.", "error");
                return false;
            }

            content = String(content || "").trim();

            if (!content) {
                notify("Post cannot be empty.", "error");
                return false;
            }

            try {
                const { data, error } = await db
                    .from("cma_community_posts")
                    .update({
                        content: content
                    })
                    .eq("id", postId)
                    .eq("user_id", user.id)
                    .select("id");

                if (error) throw error;

                if (!data || data.length === 0) {
                    notify("Post was not updated. Check ownership or permissions.", "error");
                    return false;
                }

                await this.loadPosts();

                if (window.CMACommunityProfile?.refreshPosts) {
                    await window.CMACommunityProfile.refreshPosts();
                }

                notify("Post updated successfully.", "success");
                return true;

            } catch (error) {
                console.error("Update post error:", error);
                notify("Post could not be updated.", "error");
                return false;
            }
        },

        async deletePost(postId) {
            const user = await ensureUser();

            if (!user || !postId) {
                notify("Post could not be identified.", "error");
                return false;
            }

            try {
                const { data, error } = await db
                    .from("cma_community_posts")
                    .delete()
                    .eq("id", postId)
                    .eq("user_id", user.id)
                    .select("id");

                if (error) throw error;

                if (!data || data.length === 0) {
                    notify("Post was not deleted. Check ownership or permissions.", "error");
                    return false;
                }

                postsCache = postsCache.filter(
                    post => post.id !== postId
                );

                document.querySelectorAll("[data-post-id]").forEach(card => {
                    if (card.dataset.postId === postId) {
                        card.remove();
                    }
                });

                await this.loadPosts();

                if (window.CMACommunityProfile?.refreshPosts) {
                    await window.CMACommunityProfile.refreshPosts();
                }

                notify("Post deleted successfully.", "success");
                return true;

            } catch (error) {
                console.error("Delete post error:", error);
                notify("Post could not be deleted. Check Supabase permissions.", "error");
                return false;
            }
        },

        async render() {
            const root = getRoot();

            if (!root) {
                console.error("Community root element was not found.");
                return false;
            }

            try {
                if (Feed.renderHome) {
                    await Feed.renderHome(root);
                }

                await this.loadPosts();
                return true;

            } catch (error) {
                console.error("Community render error:", error);

                root.innerHTML =
                    '<div class="cma-empty-message">Community could not be loaded. Please refresh the page.</div>';

                return false;
            }
        },

        bindEvents() {
            if (eventsBound) return;

            eventsBound = true;

            createPhotoInput();

            document.addEventListener(
                "cma:submit-post",
                async event => {
                    const detail = event.detail || {};

                    const content =
                        detail.content ??
                        document.querySelector(
                            "#cmaPostContent, #cmaCreatePostInput, [name='post_content']"
                        )?.value ??
                        "";

                    const image = detail.image || selectedImage;
                    const video = detail.video || selectedVideo;

                    await this.createPost(
                        content,
                        image,
                        video,
                        detail.taggedUserIds || [],
                        detail.location || null,
                        detail.soundId || null
                    );
                }
            );

            document.addEventListener(
                "cma:select-photo",
                async event => {
                    if (event.detail?.file) {
                        clearSelectedVideo();
                        selectedImage = event.detail.file;

                        if (Feed.showSelectedPhoto) {
                            Feed.showSelectedPhoto(selectedImage);
                        }

                        return;
                    }

                    const user = await ensureUser();

                    if (!user) {
                        notify("Please login first.", "error");
                        return;
                    }

                    createPhotoInput().click();
                }
            );

            document.addEventListener(
                "cma:remove-photo",
                () => {
                    clearSelectedPhoto();
                }
            );

            document.addEventListener(
                "cma:select-video",
                async event => {
                    if (event.detail?.file) {
                        await handleSelectedVideo(event.detail.file);
                        return;
                    }

                    const user = await ensureUser();

                    if (!user) {
                        notify("Please login first.", "error");
                        return;
                    }

                    createVideoInput().click();
                }
            );

            document.addEventListener(
                "cma:remove-video",
                () => {
                    clearSelectedVideo();
                }
            );

            document.addEventListener(
                "cma:delete-post",
                async event => {
                    const postId =
                        event.detail?.postId ||
                        event.detail?.id;

                    if (postId) {
                        await this.deletePost(postId);
                    }
                }
            );

            document.addEventListener(
                "cma:update-post",
                async event => {
                    const postId = event.detail?.postId;
                    const content = event.detail?.content;

                    if (postId) {
                        await this.updatePost(postId, content);
                    }
                }
            );
        },

        getModules() {
            return {
                core: Core,
                feed: Feed,
                main: Main
            };
        },

        getPostsCache() {
            return postsCache.slice();
        },

        // Create Post screen theke: ekhon select kora media
        // (main-er state-e thake) niye sorasori publish kora jay.
        getSelectedMedia() {
            return {
                image: selectedImage,
                video: selectedVideo
            };
        },

        syncCurrentUserProfile
    };

    window.CMACommunityMain = Main;

    window.renderCommunityPage = function () {
        return Main.init();
    };

})();
