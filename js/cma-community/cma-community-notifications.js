
/* ==========================================
   NEAARA
   COMMUNITY NOTIFICATIONS
   ========================================== */

(function () {
    "use strict";

    const Core = window.CMACommunityCore;

    if (!Core?.db) {
        console.error("Community Core unavailable.");
        return;
    }

    const db = Core.db;

    let currentUser = null;
    let loading = false;

    const escapeHTML = Core.escapeHTML;

    function notice(message, type = "info") {
        Core.showNotice(message, type);
    }

    function getMessage(item, senderName) {
        const name = escapeHTML(senderName || "A member");

        const messages = {
            reaction: `${name} reacted to your post.`,
            comment_reaction: `${name} reacted to your comment.`,
            comment: `${name} commented on your post.`,
            reply: `${name} replied to a comment.`,
            friend_request: `${name} sent you a friend request.`,
            friend_accept: `${name} accepted your friend request.`
        };

        return messages[item.notification_type] ||
            "You have a new notification.";
    }

    // Small white glyph on the brand-coloured badge that sits
    // on the sender's avatar (Facebook style: avatar + type
    // badge). Inline SVG — no emoji.
    function getBadge(type) {
        const paths = {
            reaction: '<path fill="currentColor" stroke="none" d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>',
            comment_reaction: '<path fill="currentColor" stroke="none" d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>',
            comment: '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>',
            reply: '<polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/>',
            friend_request: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/>',
            friend_accept: '<polyline points="20 6 9 17 4 12"/>'
        };

        const inner = paths[type] ||
            '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>';

        return `<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
    }

    function formatDate(date) {
        if (Core.formatRelativeTime) {
            return Core.formatRelativeTime(date);
        }

        return new Date(date).toLocaleString();
    }

    function styles() {
        return `
        <style>
        .cma-notifications-page {
            padding: 16px 12px 28px;
            color: var(--cma-text);
        }

        .cma-notifications-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 10px;
            margin: 2px 4px 14px;
        }

        .cma-notifications-header h2 {
            font-size: 21px;
            margin: 0;
        }

        .cma-notifications-read-all {
            background: transparent;
            border: 0;
            color: var(--cma-mint);
            font-size: 12px;
            font-weight: 700;
            cursor: pointer;
        }

        #cmaNotificationsList {
            display: flex;
            flex-direction: column;
            gap: 6px;
        }

        .cma-notification-item {
            display: flex;
            gap: 12px;
            align-items: flex-start;
            padding: 12px;
            border-radius: 14px;
            cursor: pointer;
        }

        .cma-notification-item.unread {
            background: rgba(var(--cma-acc-rgb), .10);
        }

        .cma-notification-avatar {
            position: relative;
            width: 46px;
            height: 46px;
            flex-shrink: 0;
        }

        .cma-notification-avatar img,
        .cma-notification-avatar-letter {
            width: 46px;
            height: 46px;
            border-radius: 50%;
            object-fit: cover;
        }

        .cma-notification-avatar-letter {
            display: grid;
            place-items: center;
            background: var(--cma-avatar);
            color: #FFFFFF;
            font-weight: 800;
            font-size: 18px;
        }

        .cma-notification-badge {
            position: absolute;
            right: -2px;
            bottom: -2px;
            width: 20px;
            height: 20px;
            border-radius: 50%;
            border: 2px solid var(--cma-card);
            background: var(--cma-green);
            color: #FFFFFF;
            display: grid;
            place-items: center;
        }

        .cma-notification-content {
            min-width: 0;
            flex: 1;
        }

        .cma-notification-content p {
            margin: 2px 0 6px;
            font-size: 14px;
            line-height: 1.5;
        }

        .cma-notification-time {
            color: var(--cma-muted);
            font-size: 11px;
        }

        .cma-notification-unread-dot {
            width: 8px;
            height: 8px;
            border-radius: 50%;
            background: var(--cma-green);
            margin-top: 7px;
            flex-shrink: 0;
        }

        .cma-notifications-empty {
            text-align: center;
            color: var(--cma-muted);
            padding: 35px 10px;
            font-size: 13px;
        }

        .cma-notifications-error {
            color: var(--cma-danger);
            font-size: 13px;
            padding: 15px 0;
        }

        .cma-notification-sender {
            border: 0;
            background: transparent;
            color: var(--cma-mint);
            padding: 0;
            font: inherit;
            font-weight: 700;
            cursor: pointer;
        }
        </style>
        `;
    }

    async function loadNotifications(root) {
        if (loading) return;

        loading = true;

        const list = root.querySelector(
            "#cmaNotificationsList"
        );

        const count = root.querySelector(
            "#cmaNotificationsCount"
        );

        if (!list) {
            loading = false;
            return;
        }

        list.innerHTML =
            `<p class="cma-notifications-empty">Loading notifications...</p>`;

        try {
            const { data, error } = await db
                .from("cma_community_notifications")
                .select(
                    "id,recipient_id,sender_id,post_id,target_user_id,notification_type,is_read,created_at"
                )
                .eq("recipient_id", currentUser.id)
                .order("created_at", { ascending: false })
                .limit(100);

            if (error) throw error;

            const notifications = data || [];

            const unread = notifications.filter(
                item => !item.is_read
            ).length;

            if (count) {
                count.textContent = unread
                    ? `${unread} unread`
                    : "All caught up";
            }

            if (!notifications.length) {
                list.innerHTML = `
                    <div class="cma-notifications-empty">
                        <div style="color:var(--cma-muted);margin-bottom:10px">
                            <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
                        </div>
                        You have no notifications yet.
                    </div>
                `;
                loading = false;
                return;
            }

            const senderIds = [
                ...new Set(
                    notifications
                        .map(item => item.sender_id)
                        .filter(Boolean)
                )
            ];

            let profileMap = {};

            if (senderIds.length) {
                const { data: profiles, error: profileError } =
                    await db
                        .from("cma_community_profiles")
                        .select("user_id,full_name,avatar_url")
                        .in("user_id", senderIds);

                if (profileError) {
                    console.error(
                        "Notification profile error:",
                        profileError
                    );
                }

                (profiles || []).forEach(profile => {
                    profileMap[profile.user_id] = profile;
                });
            }

            list.innerHTML = notifications.map(item => {
                const sender = profileMap[item.sender_id];

                const senderName = sender?.full_name ||
                    "A community member";

                const message = getMessage(item, senderName);

                const senderButton = item.sender_id
                    ? `
                        <button
                            type="button"
                            class="cma-notification-sender"
                            data-notification-profile="${escapeHTML(item.sender_id)}"
                        >
                            ${escapeHTML(senderName)}
                        </button>
                    `
                    : escapeHTML(senderName);

                const finalMessage = message.replace(
                    escapeHTML(senderName),
                    senderButton
                );

                const senderAvatar = sender?.avatar_url
                    ? `<img src="${escapeHTML(sender.avatar_url)}" alt="">`
                    : `<div class="cma-notification-avatar-letter">${escapeHTML(senderName.trim().charAt(0).toUpperCase() || "N")}</div>`;

                return `
                    <article
                        class="cma-notification-item ${
                            item.is_read ? "" : "unread"
                        }"
                        data-notification-id="${escapeHTML(item.id)}"
                        data-notification-type="${escapeHTML(item.notification_type)}"
                        data-notification-post="${escapeHTML(item.post_id || "")}"
                    >
                        <div class="cma-notification-avatar">
                            ${senderAvatar}
                            <span class="cma-notification-badge">${getBadge(item.notification_type)}</span>
                        </div>

                        <div class="cma-notification-content">
                            <p>${finalMessage}</p>

                            <span class="cma-notification-time">
                                ${escapeHTML(formatDate(item.created_at))}
                            </span>
                        </div>

                        ${
                            item.is_read
                            ? ""
                            : `<span class="cma-notification-unread-dot"></span>`
                        }
                    </article>
                `;
            }).join("");

        } catch (error) {
            console.error("Notifications loading:", error);

            list.innerHTML = `
                <p class="cma-notifications-error">
                    Notifications could not be loaded.
                    Please refresh and try again.
                </p>
            `;
        }

        loading = false;
    }

    async function markRead(notificationId) {
        const { error } = await db
            .from("cma_community_notifications")
            .update({ is_read: true })
            .eq("id", notificationId)
            .eq("recipient_id", currentUser.id);

        if (error) {
            console.error("Mark notification read:", error);
            return false;
        }

        return true;
    }

    async function markAllRead(root) {
        const button = root.querySelector(
            "#cmaNotificationsReadAll"
        );

        if (button) button.disabled = true;

        const { error } = await db
            .from("cma_community_notifications")
            .update({ is_read: true })
            .eq("recipient_id", currentUser.id)
            .eq("is_read", false);

        if (error) {
            console.error("Mark all read:", error);
            notice("Could not update notifications.", "error");
        } else {
            notice("All notifications marked as read.", "success");
        }

        await loadNotifications(root);

        if (button) button.disabled = false;
    }

    function navigateForNotification(type, postId) {
        if (
            type === "friend_request" ||
            type === "friend_accept"
        ) {
            window.dispatchEvent(
                new CustomEvent("cma:navigate", {
                    detail: { page: "friends" }
                })
            );
            return;
        }

        window.dispatchEvent(
            new CustomEvent("cma:navigate", {
                detail: { page: "home" }
            })
        );

        if (postId) {
            window.dispatchEvent(
                new CustomEvent("cma:open-post-comments", {
                    detail: { postId }
                })
            );
        }
    }

    function bindEvents(root) {
        if (root.dataset.cmaNotificationsBound === "true") {
            return;
        }

        root.dataset.cmaNotificationsBound = "true";

        root.addEventListener("click", async event => {
            const profileButton = event.target.closest(
                "[data-notification-profile]"
            );

            if (profileButton) {
                event.stopPropagation();

                const userId =
                    profileButton.dataset.notificationProfile;

                window.dispatchEvent(
                    new CustomEvent("cma:navigate", {
                        detail: {
                            page: "profile",
                            userId
                        }
                    })
                );

                return;
            }

            if (
                event.target.closest("#cmaNotificationsReadAll")
            ) {
                await markAllRead(root);
                return;
            }

            const item = event.target.closest(
                "[data-notification-id]"
            );

            if (!item) return;

            const id = item.dataset.notificationId;
            const type = item.dataset.notificationType;
            const postId = item.dataset.notificationPost;

            if (item.classList.contains("unread")) {
                await markRead(id);
            }

            navigateForNotification(type, postId);
        });
    }

    async function render(root) {
        root = root || Core.getRoot();

        if (!root) return;

        const session = await Core.loadSession();
        currentUser = session?.user || null;

        if (!currentUser) {
            root.innerHTML = `
                <main class="cma-community">
                    <div class="cma-notifications-page">
                        Please log in to view notifications.
                    </div>
                </main>
            `;
            return;
        }

        root.innerHTML = `
            <main class="cma-community">
                ${styles()}

                <section class="cma-notifications-page">
                    <div class="cma-notifications-header">
                        <div>
                            <h2>Notifications</h2>
                            <div
                                id="cmaNotificationsCount"
                                class="cma-notification-time"
                            ></div>
                        </div>

                        <button
                            type="button"
                            id="cmaNotificationsReadAll"
                            class="cma-notifications-read-all"
                        >
                            Mark all as read
                        </button>
                    </div>

                    <div id="cmaNotificationsList"></div>
                </section>
            </main>
        `;

        bindEvents(root);
        await loadNotifications(root);
    }

    window.CMACommunityNotifications = {
        render,
        refresh: loadNotifications
    };

})();
