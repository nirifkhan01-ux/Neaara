
/* ==========================================
   NEAARA
   COMMUNITY FRIENDS SYSTEM
   Friend Requests + Friends List
========================================== */

(function () {
    "use strict";

    const Core = window.CMACommunityCore;

    if (!Core || !Core.db) {
        console.error("Community Core unavailable.");
        return;
    }

    const db = Core.db;

    let currentUser = null;
    let searchTimer = null;

    const escapeHTML = Core.escapeHTML;

    function notice(message, type = "info") {
        Core.showNotice(message, type);
    }

    function profileURL(userId) {
        return `
            <button
                type="button"
                class="cma-friend-profile"
                data-friend-profile="${escapeHTML(userId)}"
            >
                View Profile
            </button>
        `;
    }

    async function loadProfiles(ids) {
        const uniqueIds = [...new Set(ids.filter(Boolean))];

        if (!uniqueIds.length) return {};

        const { data, error } = await db
            .from("cma_community_profiles")
            .select(
                "user_id,full_name,username,avatar_url,short_description"
            )
            .in("user_id", uniqueIds);

        if (error) {
            console.error("Friend profiles:", error);
            return {};
        }

        const map = {};

        (data || []).forEach(profile => {
            map[profile.user_id] = profile;
        });

        return map;
    }

    function memberCard(profile, userId, actions = "") {
        const name = escapeHTML(
            profile?.full_name || "Community Member"
        );

        const username = escapeHTML(profile?.username || "");

        const avatar = Core.safeImageURL(
            profile?.avatar_url || ""
        );

        const initial = escapeHTML(
            (profile?.full_name || "M").trim().charAt(0).toUpperCase()
        );

        return `
            <article class="cma-friend-card">
                <div class="cma-friend-identity">
                    ${
                        avatar
                        ? `<img src="${avatar}" alt="">`
                        : `<div class="cma-friend-avatar">${initial}</div>`
                    }

                    <div class="cma-friend-info">
                        <strong>${name}</strong>
                        ${username ? `<span class="cma-friend-username">@${username}</span>` : ""}
                        ${profile?.short_description ? `
                        <span>
                            ${escapeHTML(profile.short_description)}
                        </span>` : ""}
                    </div>
                </div>

                <div class="cma-friend-actions">
                    ${actions}
                    ${profileURL(userId)}
                </div>
            </article>
        `;
    }

    function styles() {
        return `
        <style>
        .cma-friends-page {
            padding: 16px 12px 28px;
            color: var(--cma-text);
        }

        .cma-friends-page h2 {
            margin: 2px 4px 14px;
            font-size: 21px;
        }

        .cma-friends-section {
            margin-top: 18px;
        }

        .cma-friends-section h3 {
            font-size: 15px;
            margin: 0 4px 10px;
        }

        .cma-friends-section h3 span {
            color: var(--cma-muted);
            font-weight: 600;
        }

        .cma-friend-search {
            display: flex;
            gap: 8px;
            margin-bottom: 14px;
        }

        .cma-friend-search input {
            min-width: 0;
            flex: 1;
            padding: 12px 14px;
            border-radius: 12px;
            border: 1px solid var(--cma-border);
            background: var(--cma-card);
            color: var(--cma-text);
            outline: none;
            font: inherit;
            font-size: 14px;
        }

        .cma-friend-search input::placeholder {
            color: var(--cma-muted);
        }

        .cma-friend-search input:focus {
            border-color: var(--cma-green);
        }

        .cma-friend-card {
            display: flex;
            flex-direction: column;
            gap: 10px;
            padding: 14px;
            margin-bottom: 10px;
            border: 1px solid var(--cma-border);
            border-radius: 14px;
            background: var(--cma-card);
            box-shadow: 0 1px 2px rgba(16, 24, 40, 0.05);
        }

        .cma-friend-identity {
            display: flex;
            align-items: center;
            gap: 12px;
        }

        .cma-friend-identity img,
        .cma-friend-avatar {
            width: 52px;
            height: 52px;
            flex-shrink: 0;
            border-radius: 50%;
            object-fit: cover;
            background: var(--cma-avatar);
            color: #FFFFFF;
            font-weight: 800;
            font-size: 19px;
        }

        .cma-friend-avatar {
            display: grid;
            place-items: center;
        }

        .cma-friend-info {
            min-width: 0;
            display: flex;
            flex-direction: column;
            gap: 2px;
        }

        .cma-friend-info strong {
            font-size: 15px;
            overflow-wrap: anywhere;
        }

        .cma-friend-info .cma-friend-username {
            color: var(--cma-muted);
            font-size: 13px;
        }

        .cma-friend-info span {
            color: var(--cma-muted);
            font-size: 12px;
            overflow-wrap: anywhere;
        }

        .cma-friend-actions {
            display: flex;
            gap: 8px;
            flex-wrap: wrap;
        }

        .cma-friend-actions button,
        .cma-friend-search button {
            border: 0;
            border-radius: 9px;
            padding: 10px 16px;
            background: var(--cma-green);
            color: #FFFFFF;
            font-weight: 700;
            font-size: 14px;
            cursor: pointer;
        }

        .cma-friend-actions button:active,
        .cma-friend-search button:active {
            opacity: 0.85;
        }

        .cma-friend-actions .secondary {
            background: var(--cma-panel);
            color: var(--cma-text);
        }

        .cma-friend-profile {
            background: transparent !important;
            color: var(--cma-mint) !important;
            padding-left: 0 !important;
        }

        .cma-friends-empty {
            padding: 14px;
            margin-bottom: 10px;
            border: 1px solid var(--cma-border);
            border-radius: 14px;
            background: var(--cma-card);
            color: var(--cma-muted);
            font-size: 13px;
        }

        .cma-friends-message {
            color: var(--cma-muted);
            font-size: 13px;
            padding: 10px 0;
        }
        </style>
        `;
    }

    async function getRelationships(userId) {
        const { data, error } = await db
            .from("cma_community_friendships")
            .select(
                "id,requester_id,addressee_id,status,created_at"
            )
            .or(
                `requester_id.eq.${userId},addressee_id.eq.${userId}`
            )
            .order("created_at", { ascending: false });

        if (error) throw error;

        return data || [];
    }

    async function render(root) {
        root = root || Core.getRoot();

        if (!root) return;

        const session = await Core.loadSession();
        currentUser = session?.user || null;

        if (!currentUser) {
            root.innerHTML = `
                <main class="cma-community">
                    <div class="cma-friends-page">
                        Please log in to use Friends.
                    </div>
                </main>
            `;
            return;
        }

        root.innerHTML = `
            <main class="cma-community">
                ${styles()}

                <div class="cma-friends-page">
                    <h2>Friends</h2>

                    <form class="cma-friend-search"
                        id="cmaFriendSearchForm">

                        <input
                            id="cmaFriendSearchInput"
                            type="search"
                            placeholder="Search community members..."
                            autocomplete="off"
                        >

                        <button type="submit">Search</button>
                    </form>

                    <div id="cmaFriendSearchResults"></div>

                    <section class="cma-friends-section">
                        <h3>Friend Requests <span id="cmaIncomingCount"></span></h3>
                        <div id="cmaIncomingRequests"></div>
                    </section>

                    <section class="cma-friends-section">
                        <h3>People You May Know <span id="cmaSuggestedCount"></span></h3>
                        <div id="cmaSuggestedFriends"></div>
                    </section>

                    <section class="cma-friends-section">
                        <h3>Sent Requests <span id="cmaOutgoingCount"></span></h3>
                        <div id="cmaOutgoingRequests"></div>
                    </section>

                    <section class="cma-friends-section">
                        <h3>My Friends <span id="cmaFriendsCount"></span></h3>
                        <div id="cmaAcceptedFriends"></div>
                    </section>
                </div>
            </main>
        `;

        bindEvents(root);
        await refresh(root);
    }

    async function refresh(root) {
        const incomingBox =
            root.querySelector("#cmaIncomingRequests");

        const outgoingBox =
            root.querySelector("#cmaOutgoingRequests");

        const friendsBox =
            root.querySelector("#cmaAcceptedFriends");

        incomingBox.innerHTML =
            `<p class="cma-friends-message">Loading...</p>`;

        outgoingBox.innerHTML =
            `<p class="cma-friends-message">Loading...</p>`;

        friendsBox.innerHTML =
            `<p class="cma-friends-message">Loading...</p>`;

        try {
            const rows = await getRelationships(currentUser.id);

            const incoming = rows.filter(row =>
                row.status === "pending" &&
                row.addressee_id === currentUser.id
            );

            const outgoing = rows.filter(row =>
                row.status === "pending" &&
                row.requester_id === currentUser.id
            );

            const friends = rows.filter(row =>
                row.status === "accepted"
            );

            const ids = rows.map(row =>
                row.requester_id === currentUser.id
                    ? row.addressee_id
                    : row.requester_id
            );

            const profiles = await loadProfiles(ids);

            const setCount = (id, n) => {
                const el = root.querySelector("#" + id);
                if (el) el.textContent = n ? `(${n})` : "";
            };

            setCount("cmaIncomingCount", incoming.length);
            setCount("cmaOutgoingCount", outgoing.length);
            setCount("cmaFriendsCount", friends.length);

            incomingBox.innerHTML = incoming.length
                ? incoming.map(row => {
                    const id = row.requester_id;

                    return memberCard(
                        profiles[id],
                        id,
                        `
                        <button
                            data-friend-accept="${row.id}"
                        >Accept</button>

                        <button
                            class="secondary"
                            data-friend-delete="${row.id}"
                        >Delete</button>
                        `
                    );
                }).join("")
                : `<p class="cma-friends-empty">
                    No new friend requests.
                   </p>`;

            outgoingBox.innerHTML = outgoing.length
                ? outgoing.map(row => {
                    const id = row.addressee_id;

                    return memberCard(
                        profiles[id],
                        id,
                        `
                        <button
                            class="secondary"
                            data-friend-delete="${row.id}"
                        >Cancel Request</button>
                        `
                    );
                }).join("")
                : `<p class="cma-friends-empty">
                    No sent requests.
                   </p>`;

            friendsBox.innerHTML = friends.length
                ? friends.map(row => {
                    const id =
                        row.requester_id === currentUser.id
                            ? row.addressee_id
                            : row.requester_id;

                    return memberCard(
                        profiles[id],
                        id,
                        `
                        <button
                            class="secondary"
                            data-friend-delete="${row.id}"
                        >Remove Friend</button>
                        `
                    );
                }).join("")
                : `<p class="cma-friends-empty">
                    You have no friends yet.
                   </p>`;

            await loadSuggestions(root, rows);

        } catch (error) {
            console.error("Friends loading:", error);

            incomingBox.innerHTML =
                `<p class="cma-friends-message">
                    Could not load friend requests.
                 </p>`;

            outgoingBox.innerHTML = "";
            friendsBox.innerHTML = "";
        }
    }

    // People You May Know: real members with no relationship
    // to you yet (not self, no request either way, not
    // already friends). Nothing invented — only real rows.
    async function loadSuggestions(root, rows) {
        const box = root.querySelector("#cmaSuggestedFriends");

        if (!box) return;

        box.innerHTML =
            `<p class="cma-friends-message">Loading...</p>`;

        try {
            const excluded = new Set([currentUser.id]);

            (rows || []).forEach(row => {
                excluded.add(row.requester_id);
                excluded.add(row.addressee_id);
            });

            const { data, error } = await db
                .from("cma_community_profiles")
                .select(
                    "user_id,full_name,username,avatar_url,short_description"
                )
                .neq("user_id", currentUser.id)
                .order("full_name", { ascending: true })
                .limit(30);

            if (error) throw error;

            const suggestions = (data || [])
                .filter(p => !excluded.has(p.user_id))
                .slice(0, 10);

            const countEl =
                root.querySelector("#cmaSuggestedCount");

            if (countEl) {
                countEl.textContent = suggestions.length
                    ? `(${suggestions.length})`
                    : "";
            }

            box.innerHTML = suggestions.length
                ? suggestions.map(profile => memberCard(
                    profile,
                    profile.user_id,
                    `
                    <button
                        data-friend-add="${profile.user_id}"
                    >Add Friend</button>
                    `
                )).join("")
                : `<p class="cma-friends-empty">
                    No new people to suggest right now.
                   </p>`;
        } catch (error) {
            console.error("Friend suggestions:", error);
            box.innerHTML = "";
        }
    }

    async function searchMembers(root, query) {
        const box =
            root.querySelector("#cmaFriendSearchResults");

        if (!query || query.length < 2) {
            box.innerHTML =
                `<p class="cma-friends-empty">
                    Enter at least 2 characters.
                 </p>`;
            return;
        }

        box.innerHTML =
            `<p class="cma-friends-message">Searching...</p>`;

        // Strip characters that break ilike/or filters.
        const safe = String(query)
            .replace(/[%,()\\*_]/g, " ")
            .replace(/\s+/g, " ")
            .trim();

        if (!safe) {
            box.innerHTML =
                `<p class="cma-friends-empty">
                    No members found.
                 </p>`;
            return;
        }

        const { data, error } = await db
            .from("cma_community_profiles")
            .select(
                "user_id,full_name,username,avatar_url,short_description"
            )
            .or(
                "full_name.ilike.%" + safe + "%," +
                "username.ilike.%" + safe + "%"
            )
            .neq("user_id", currentUser.id)
            .limit(20);

        if (error) {
            console.error(error);
            box.innerHTML =
                `<p class="cma-friends-empty">
                    Search failed. Please try again.
                 </p>`;
            return;
        }

        const results = data || [];

        if (!results.length) {
            box.innerHTML =
                `<p class="cma-friends-empty">
                    No members found.
                 </p>`;
            return;
        }

        const relationships =
            await getRelationships(currentUser.id);

        box.innerHTML = results.map(profile => {
            const existing = relationships.find(row =>
                row.requester_id === profile.user_id ||
                row.addressee_id === profile.user_id
            );

            let action = "";

            if (!existing) {
                action = `
                    <button
                        data-friend-add="${profile.user_id}"
                    >Add Friend</button>
                `;
            } else if (existing.status === "accepted") {
                action = `
                    <span class="cma-friends-message">
                        Already Friends
                    </span>
                `;
            } else {
                action = `
                    <span class="cma-friends-message">
                        Request Pending
                    </span>
                `;
            }

            return memberCard(
                profile,
                profile.user_id,
                action
            );
        }).join("");
    }

    function bindEvents(root) {
        if (root.dataset.cmaFriendsBound === "true") return;

        root.dataset.cmaFriendsBound = "true";

        root.addEventListener("submit", async event => {
            if (event.target.id !== "cmaFriendSearchForm") {
                return;
            }

            event.preventDefault();

            const query = root.querySelector(
                "#cmaFriendSearchInput"
            ).value.trim();

            await searchMembers(root, query);
        });

        root.addEventListener("click", async event => {
            const button = event.target.closest("button");

            if (!button) return;

            const profileId = button.dataset.friendProfile;

            if (profileId) {
                window.dispatchEvent(
                    new CustomEvent("cma:navigate", {
                        detail: {
                            page: "profile",
                            userId: profileId
                        }
                    })
                );
                return;
            }

            const addId = button.dataset.friendAdd;

            if (addId) {
                button.disabled = true;

                const { error } = await db
                    .from("cma_community_friendships")
                    .insert({
                        requester_id: currentUser.id,
                        addressee_id: addId,
                        status: "pending"
                    });

                if (error) {
                    console.error(error);
                    notice(
                        "Could not send request. Please try again.",
                        "error"
                    );
                } else {
                    notice("Friend request sent.", "success");
                    await refresh(root);

                    const query = root.querySelector(
                        "#cmaFriendSearchInput"
                    ).value.trim();

                    await searchMembers(root, query);
                }

                button.disabled = false;
                return;
            }

            const acceptId = button.dataset.friendAccept;

            if (acceptId) {
                button.disabled = true;

                const { error } = await db
                    .from("cma_community_friendships")
                    .update({
                        status: "accepted",
                        updated_at: new Date().toISOString()
                    })
                    .eq("id", acceptId)
                    .eq("addressee_id", currentUser.id)
                    .eq("status", "pending");

                if (error) {
                    console.error(error);
                    notice("Could not accept request.", "error");
                } else {
                    notice("Friend request accepted.", "success");
                }

                await refresh(root);
                return;
            }

            const deleteId = button.dataset.friendDelete;

            if (deleteId) {
                if (!confirm("Are you sure?")) return;

                button.disabled = true;

                const { error } = await db
                    .from("cma_community_friendships")
                    .delete()
                    .eq("id", deleteId);

                if (error) {
                    console.error(error);
                    notice("Action failed.", "error");
                } else {
                    notice("Updated successfully.", "success");
                }

                await refresh(root);
            }
        });
    }

    window.CMACommunityFriends = {
        render
    };

})();
              
