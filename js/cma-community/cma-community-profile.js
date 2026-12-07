/* =========================================
   NEAARA
   COMMUNITY PROFILE MODULE
   PART 1 OF 4
========================================= */

(function () {
  "use strict";

  const Core = window.CMACommunityCore;
  const db = window.cmaSupabase;

  let activeTab = "posts";
  let lastRenderedRoot = null;
  let lastRenderedUser = null;
  let lastRenderedIsOwn = false;
  let lastProfileViewCount = null;
  let currentPrivateInfo = {
    mobile_number: "",
    address: ""
  };

  const Icons = {
    home: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 10 9-7 9 7"></path><path d="M5 9v12h14V9"></path><path d="M9 21v-7h6v7"></path></svg>`,
    profile: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"></circle><path d="M4 21a8 8 0 0 1 16 0"></path></svg>`,
    friends: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M20 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>`,
    creator: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="1.5"></rect><rect x="13" y="3" width="8" height="5" rx="1.5"></rect><rect x="13" y="10" width="8" height="11" rx="1.5"></rect><rect x="3" y="13" width="8" height="8" rx="1.5"></rect></svg>`,
    notification: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"></path><path d="M10 21h4"></path></svg>`,
    reels: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="5"></rect><path d="M10 8.75v6.5l5.5-3.25z" fill="currentColor" stroke="none"></path></svg>`,
    search: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"></circle><path d="m16 16 5 5"></path></svg>`,
    message: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 11.5a8.5 8.5 0 0 1-12.2 7.7L3 21l1.8-5.2A8.5 8.5 0 1 1 21 11.5Z"></path><path d="M8 11h8M8 15h5"></path></svg>`,
    menu: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"></path></svg>`,
    eye: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`
  };

  function escape(value) {
    if (Core && Core.escapeHTML) {
      return Core.escapeHTML(String(value ?? ""));
    }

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

  function safeImage(url) {
    if (!url) return "";

    try {
      const parsed = new URL(url);

      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return escape(parsed.href);
      }
    } catch (error) {}

    return "";
  }

  function getUser() {
    return Core && Core.getCurrentUser
      ? Core.getCurrentUser()
      : null;
  }

  function getMetadata(user) {
    return user && user.user_metadata
      ? user.user_metadata
      : {};
  }

  function showNotice(message, type = "info") {
    if (Core && Core.showNotice) {
      Core.showNotice(message, type);
    } else {
      console.log(message);
    }
  }

  function navigateCommunity(page, userId = null) {
    window.dispatchEvent(new CustomEvent("cma:navigate", {
      detail: { page, userId }
    }));
  }

  function getProfileRoot() {
    return lastRenderedRoot ||
      (Core && Core.getRoot
        ? Core.getRoot()
        : document.getElementById("pageContent"));
  }

  function renderNavigation() {
    return `
      <header class="cma-header">
        <div class="cma-header-title">
          <span class="cma-green">Neaara</span>
        </div>

        <div style="display:flex;align-items:center;gap:10px;">
          <button class="cma-icon-button"
            type="button"
            data-cma-profile-action="search"
            aria-label="Search">
            ${Icons.search}
          </button>

          <button class="cma-icon-button"
            type="button"
            data-cma-profile-action="menu"
            aria-label="Menu">
            ${Icons.menu}
          </button>
        </div>
      </header>

      <nav class="cma-navigation" aria-label="Community navigation">
        <button class="cma-nav-item"
          type="button"
          data-cma-profile-page="home"
          aria-label="Home">
          <span class="cma-nav-icon">${Icons.home}</span>
          <span data-i18n="nav.home">Home</span>
        </button>

        <button class="cma-nav-item"
          type="button"
          data-cma-profile-page="friends"
          aria-label="Friends">
          <span class="cma-nav-icon">${Icons.friends}</span>
          <span data-i18n="nav.friends">Friends</span>
        </button>

        <button class="cma-nav-item"
          type="button"
          data-cma-profile-page="reels"
          aria-label="Reels">
          <span class="cma-nav-icon">${Icons.reels}</span>
          <span data-i18n="nav.reels">Reels</span>
        </button>

        <button class="cma-nav-item"
          type="button"
          data-cma-profile-page="notifications"
          aria-label="Notification">
          <span class="cma-nav-icon">${Icons.notification}</span>
          <span data-i18n="nav.notifications">Notification</span>
        </button>

        <button class="cma-nav-item"
          type="button"
          data-cma-profile-page="messaging"
          aria-label="Message">
          <span class="cma-nav-icon">${Icons.message}</span>
          <span data-i18n="nav.message">Message</span>
        </button>
      </nav>
    `;
  }

  function injectStyles() {
    if (document.getElementById("cma-profile-styles")) return;

    const style = document.createElement("style");
    style.id = "cma-profile-styles";

    style.textContent = `
      .cma-profile {
        width: 100%;
        color: var(--cma-text);
      }

      /* Facebook-style cover: kinara gheshe, lomba — kono
         rounded corner na, screen-er dui pashe lege thakbe.
         MAPA (user screenshot 13:28, 360 CSS px frame):
         cover chilo 0..345.5px, dan dike 14.5px faka.
         Karon: profile #pageContent-e render hoy (Core.getRoot),
         .cma-community-r padded box-e NA — tai containing block
         puro viewport; width:100% + margin:0 -14px dile LTR
         over-constrained layout-e box dan dike viewport-14px-e
         theme jay. Fix: margin 0 — width:100% = containing
         block = viewport, faka 0. */
      .cma-profile-cover {
        position: relative;
        width: 100%;
        height: 200px;
        isolation: isolate;
        margin: 0 0 55px;
        border-radius: 0;
        overflow: visible;
        background: linear-gradient(135deg,var(--cma-panel),var(--cma-deep),var(--cma-green));
        cursor: pointer;
      }

      .cma-profile-cover > img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        border-radius: 0;
        pointer-events: none;
      }

      /* Profile viewers — TikTok-style eye + count,
         @username-er niche. */
      .cma-profile-views {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        margin-top: 8px;
        padding: 4px 10px 4px 7px;
        border: 1px solid var(--cma-border);
        border-radius: 20px;
        background: var(--cma-panel);
        color: var(--cma-muted);
        font-family: inherit;
        font-size: 12px;
        font-weight: 700;
        line-height: 1;
        cursor: pointer;
      }

      .cma-profile-views svg {
        width: 16px;
        height: 16px;
        fill: none;
        stroke: currentColor;
        stroke-width: 1.8;
        stroke-linecap: round;
        stroke-linejoin: round;
      }

      .cma-profile-viewers-list {
        display: flex;
        flex-direction: column;
        max-height: 55vh;
        overflow-y: auto;
        margin: 6px 0 12px;
      }

      .cma-profile-viewer-row {
        display: flex;
        align-items: center;
        gap: 10px;
        width: 100%;
        padding: 9px 2px;
        background: none;
        border: none;
        border-bottom: 1px solid var(--cma-border);
        color: var(--cma-text);
        font-family: inherit;
        font-size: 13px;
        text-align: left;
        cursor: pointer;
      }

      .cma-profile-viewer-row:last-child {
        border-bottom: 0;
      }

      .cma-profile-viewer-avatar {
        flex: none;
        width: 40px;
        height: 40px;
        min-width: 40px;
        border-radius: 50%;
        background: var(--cma-soft, #EDE9FE);
        color: var(--cma-green);
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        font-size: 17px;
        font-weight: 800;
      }

      .cma-profile-viewer-avatar img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }

      .cma-profile-viewer-main {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 1px;
      }

      .cma-profile-viewer-name {
        font-weight: 800;
        overflow-wrap: anywhere;
      }

      .cma-profile-viewer-sub {
        color: var(--cma-muted);
        font-size: 11px;
      }

      .cma-profile-viewer-time {
        flex: none;
        color: var(--cma-muted);
        font-size: 11px;
        text-align: right;
      }

      .cma-profile-avatar {
        position: absolute;
        left: 17px;
        bottom: -43px;
        z-index: 10;
        width: 86px;
        height: 86px;
        border-radius: 50%;
        background: var(--cma-card);
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        font-size: 35px;
        cursor: pointer;
      }

      .cma-profile-avatar img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        pointer-events: none;
      }

      /* Pic fullfill — chhobir charpashe kono shada faka jayga na;
         ring akdom pic gheshe boshe. */
      .cma-profile-avatar.on {
        box-shadow: 0 0 0 3px var(--cma-mint);
      }

      .cma-profile-active {
        position: absolute;
        left: 90px;
        bottom: -30px;
        z-index: 21;
        transform: translate(-50%, 50%);
        width: 28px;
        height: 28px;
        min-width: 28px;
        padding: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 50%;
        border: 2px solid var(--cma-bg);
        background: #8A94A3;
        color: #fff;
        font-size: 11px;
        font-weight: 800;
        line-height: 1;
        pointer-events: none;
      }

      .cma-photo-sheet {
        position: fixed;
        inset: 0;
        z-index: 9999;
        display: flex;
        align-items: flex-end;
        justify-content: center;
        background: rgba(0, 0, 0, .5);
        animation: cmaPhotoSheetIn .18s ease both;
      }

      .cma-photo-sheet-card {
        width: 100%;
        max-width: 480px;
        background: var(--cma-card, #fff);
        border-radius: 18px 18px 0 0;
        padding: 8px 10px 20px;
        box-shadow: 0 -4px 24px rgba(0, 0, 0, .2);
      }

      .cma-photo-sheet-title {
        text-align: center;
        font-size: 14px;
        font-weight: 800;
        color: var(--cma-muted, #64748B);
        padding: 10px 0 6px;
      }

      .cma-photo-sheet-btn {
        display: block;
        width: 100%;
        padding: 14px 10px;
        border: 0;
        border-bottom: 1px solid rgba(0, 0, 0, .07);
        background: transparent;
        font-size: 16px;
        font-weight: 700;
        color: #0B1F4D;
        cursor: pointer;
        font-family: inherit;
      }

      .cma-photo-sheet-btn:active {
        background: rgba(0, 0, 0, .04);
      }

      .cma-photo-sheet-cancel {
        color: #C92A44;
        border-bottom: 0;
      }

      @keyframes cmaPhotoSheetIn {
        from { opacity: 0; }
        to { opacity: 1; }
      }

      .cma-profile-heading {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 10px;
        margin: 0 2px 17px;
      }

      .cma-profile-name {
        font-size: 19px;
        font-weight: 800;
        overflow-wrap: anywhere;
      }

      .cma-profile-id {
        color: var(--cma-muted);
        font-size: 11px;
        margin-top: 4px;
      }

      .cma-profile-description {
        color: var(--cma-muted);
        font-size: 12px;
        line-height: 1.5;
        margin-top: 6px;
      }

      .cma-profile-edit {
        border: 1px solid var(--cma-border);
        border-radius: 20px;
        padding: 8px 12px;
        background: var(--cma-panel);
        color: var(--cma-mint);
        font-family: inherit;
        font-size: 11px;
        font-weight: 700;
        white-space: nowrap;
        cursor: pointer;
      }

      .cma-profile-section {
        background: var(--cma-panel);
        border-radius: 15px;
        padding: 14px;
        margin-bottom: 14px;
      }

      .cma-profile-section-title {
        font-size: 14px;
        font-weight: 800;
        margin-bottom: 12px;
      }

      .cma-profile-info-row {
        padding: 9px 0;
        border-bottom: 1px solid var(--cma-border);
        font-size: 12px;
        overflow-wrap: anywhere;
      }

      .cma-profile-info-row:last-child {
        border-bottom: 0;
      }

      .cma-profile-info-label {
        color: var(--cma-muted);
        display: block;
        font-size: 10px;
        margin-bottom: 4px;
      }

      .cma-profile-tabs {
        display: flex;
        justify-content: space-between;
        gap: 4px;
        border-bottom: 1px solid var(--cma-border);
        margin: 15px 0;
      }

      .cma-profile-tab {
        flex: 1;
        padding: 11px 2px;
        border: 0;
        border-bottom: 2px solid transparent;
        background: transparent;
        color: var(--cma-muted);
        font-family: inherit;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
      }

      .cma-profile-tab.active {
        color: var(--cma-green);
        border-bottom-color: var(--cma-green);
      }

      .cma-profile-empty {
        padding: 28px 12px;
        text-align: center;
        color: var(--cma-muted);
        font-size: 12px;
      }

      .cma-profile-posts {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }

      .cma-profile-actions {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
        margin: 0 2px 17px;
      }

      .cma-profile-action-button {
        min-height: 38px;
        padding: 9px 15px;
        border: 0;
        border-radius: 20px;
        background: var(--cma-green);
        color: #FFFFFF;
        font-family: inherit;
        font-size: 12px;
        font-weight: 800;
        cursor: pointer;
      }

      .cma-profile-action-button.secondary {
        background: var(--cma-border);
        color: var(--cma-text);
      }

      .cma-profile-action-button:disabled {
        opacity: .65;
        cursor: not-allowed;
      }

      .cma-profile-friends-list {
        display: flex;
        flex-direction: column;
      }

      .cma-profile-friend-card {
        display: flex;
        align-items: center;
        gap: 11px;
        padding: 12px 0;
        border-bottom: 1px solid var(--cma-border);
      }

      .cma-profile-friend-card:last-child {
        border-bottom: 0;
      }

      .cma-profile-friend-avatar {
        width: 43px;
        height: 43px;
        flex-shrink: 0;
        border-radius: 50%;
        object-fit: cover;
        background: var(--cma-card);
      }

      .cma-profile-friend-details {
        min-width: 0;
        flex: 1;
      }

      .cma-profile-friend-name {
        color: var(--cma-text);
        font-size: 13px;
        font-weight: 800;
        overflow-wrap: anywhere;
      }

      .cma-profile-friend-description {
        color: var(--cma-muted);
        font-size: 11px;
        margin-top: 3px;
      }

      .cma-profile-friend-view {
        padding: 7px 11px;
        border: 1px solid var(--cma-border);
        border-radius: 18px;
        background: transparent;
        color: var(--cma-mint);
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
      }

      .cma-profile-modal {
        position: fixed;
        inset: 0;
        z-index: 10000;
        display: none;
        align-items: center;
        justify-content: center;
        padding: 16px;
        background: #000b;
      }

      .cma-profile-modal.show {
        display: flex;
      }

      .cma-profile-modal-content {
        width: 100%;
        max-width: 430px;
        max-height: 85vh;
        overflow-y: auto;
        padding: 18px;
        border-radius: 17px;
        background: var(--cma-bg);
        border: 1px solid var(--cma-border);
      }

      .cma-profile-modal-title {
        font-size: 17px;
        font-weight: 800;
        margin-bottom: 16px;
      }

      .cma-profile-field {
        display: block;
        width: 100%;
        margin-bottom: 13px;
      }

      .cma-profile-field span {
        display: block;
        color: var(--cma-muted);
        font-size: 11px;
        margin-bottom: 6px;
      }

      .cma-profile-field input,
      .cma-profile-field textarea {
        width: 100%;
        box-sizing: border-box;
        padding: 11px;
        border: 1px solid var(--cma-border);
        border-radius: 10px;
        outline: none;
        background: var(--cma-deep);
        color: var(--cma-text);
        font-family: inherit;
        font-size: 13px;
      }

      .cma-profile-field textarea {
        min-height: 75px;
        resize: vertical;
      }

      .cma-profile-privacy-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin: -5px 0 13px;
        color: var(--cma-muted);
        font-size: 11px;
      }

      .cma-profile-privacy-row select {
        padding: 7px 9px;
        border: 1px solid var(--cma-border);
        border-radius: 8px;
        background: var(--cma-deep);
        color: var(--cma-text);
        font: inherit;
      }

      .cma-profile-save {
        width: 100%;
        padding: 12px;
        border: 0;
        border-radius: 22px;
        background: var(--cma-green);
        color: #FFFFFF;
        font-family: inherit;
        font-size: 13px;
        font-weight: 800;
        cursor: pointer;
      }

      .cma-profile-save:disabled {
        opacity: .6;
      }

      .cma-profile-cancel {
        width: 100%;
        padding: 10px;
        margin-top: 7px;
        border: 0;
        background: transparent;
        color: var(--cma-muted);
        font-family: inherit;
        cursor: pointer;
      }

      /* File input kokhono display:none kora jabe NA — Android-e
         scripted .click()-e picker khole na, chupchap kisu hoy na.
         Input render-e thakbe, kintu chokhe dekha jabe na. */
      .cma-profile-file-input {
        position: absolute;
        width: 1px;
        height: 1px;
        margin: -1px;
        padding: 0;
        border: 0;
        opacity: 0;
        overflow: hidden;
        pointer-events: none;
      }

      .cma-profile-composer {
        margin: 0 0 15px;
      }

      .cma-profile-composer .cma-avatar {
        flex-shrink: 0;
        overflow: hidden;
      }

      .cma-profile-composer .cma-avatar img {
        width: 100%;
        height: 100%;
        border-radius: 50%;
        object-fit: cover;
      }
    `;

    document.head.appendChild(style);
  }

  function renderProfileComposer(user) {
    const Feed = window.CMACommunityFeed;

    if (!Feed || typeof Feed.renderComposer !== "function") {
        console.error("Community Feed Composer is not available.");
        return "";
    }

    return `
      <div class="cma-profile-composer">
        ${Feed.renderComposer()}
      </div>
    `;
  }

  function loadProfileComposerAvatar(root) {
    const Feed = window.CMACommunityFeed;

    if (
      !root ||
      !root.querySelector(".cma-profile-composer") ||
      !Feed ||
      typeof Feed.loadComposerAvatar !== "function"
    ) {
      return;
    }

    Feed.loadComposerAvatar(root);
  }

  function renderFriendActionsPlaceholder(isOwnProfile) {
    if (isOwnProfile) return "";

    return `
      <div class="cma-profile-actions" id="cmaProfileFriendActions">
        <button type="button"
          class="cma-profile-action-button secondary"
          disabled>
          Loading...
        </button>

        <button type="button"
          class="cma-profile-action-button secondary"
          data-cma-profile-action="message">
          Message
        </button>
      </div>
    `;
  }

  // Shesh active shomoy, choto kore: 1m / 17m / 2h / 3d.
  function shortAgo(value) {
    if (!value) return "";
    const s = Math.max(
      0,
      Math.floor((Date.now() - new Date(value).getTime()) / 1000)
    );
    if (s < 90) return "1m";
    if (s < 3600) return Math.floor(s / 60) + "m";
    if (s < 86400) return Math.floor(s / 3600) + "h";
    return Math.floor(s / 86400) + "d";
  }

  // Profile badge live update: online hole avatar-e ring (dot na),
  // offline hole dot-er bhitore shesh active shomoy; 60s por por
  // "17m"→"18m".
  function updateProfileBadge() {
    const badge = document.querySelector(
      ".cma-profile-active[data-presence-user]"
    );
    const avatar = document.querySelector(
      ".cma-profile-avatar[data-presence-user]"
    );
    if (!badge && !avatar) return;
    if (typeof Core.isUserOnline !== "function") return;

    const userId = (badge || avatar).dataset.presenceUser;
    const online = Core.isUserOnline(userId);

    if (avatar) avatar.classList.toggle("on", online);

    if (!badge) return;
    if (online) {
      badge.style.display = "none";
    } else {
      const t = shortAgo(badge.dataset.lastSeen);
      badge.textContent = t;
      badge.style.display = t ? "" : "none";
    }
  }

  if (typeof Core.onPresenceChange === "function") {
    Core.onPresenceChange(updateProfileBadge);
  }
  setInterval(updateProfileBadge, 60000);

  function renderProfileContent(user, isOwnProfile, viewCount) {
    const metadata = getMetadata(user);
    const fullName = metadata.full_name || "Community Member";
    const description = metadata.short_description || "";
    const institution = metadata.institution || "";
    const avatar = safeImage(
      metadata.avatar_url || metadata.picture || ""
    );
    const cover = safeImage(metadata.cover_url || "");

    const memberId = user.id
      ? String(user.id).slice(0, 8).toUpperCase()
      : "MEMBER";

    // Profile pic-er kunar badge: online hole shobuj dot,
    // offline hole shesh active shomoy (2h / 17m).
    const lastSeen = metadata.last_seen || "";
    const username = metadata.username || "";
    const currentUserEmail =
      (typeof getUser === "function" && getUser() && getUser().email) || "";
    const profileOnline =
      typeof Core.isUserOnline === "function" &&
      !!user.id &&
      Core.isUserOnline(user.id);
    const badgeText = profileOnline ? "" : shortAgo(lastSeen);

    const mobilePublic = metadata.mobile_number_is_public === true;
    const addressPublic = metadata.address_is_public === true;

    return `
      <main class="cma-profile">

        
<div class="cma-profile-hero">

  <section class="cma-profile-cover"
    ${
      isOwnProfile
        ? `data-cma-profile-action="change-cover"
           role="button"
           tabindex="0"
           aria-label="Change cover photo"`
        : (cover
          ? `data-cma-profile-action="view-cover"
             role="button"
             tabindex="0"
             aria-label="View cover photo"`
          : "")
    }>
    ${cover ? `<img src="${cover}" alt="Profile cover">` : ""}
  </section>

  <div class="cma-profile-avatar${profileOnline ? " on" : ""}"
    data-presence-user="${escape(user.id)}"
    ${
      isOwnProfile
        ? `data-cma-profile-action="change-avatar"
           role="button"
           tabindex="0"
           aria-label="Change profile photo"`
        : (avatar
          ? `data-cma-profile-action="view-avatar"
             role="button"
             tabindex="0"
             aria-label="View profile photo"`
          : "")
    }>
    ${
      avatar
        ? `<img src="${avatar}" alt="${escape(fullName)}">`
        : `<span>${escape(fullName.charAt(0).toUpperCase())}</span>`
    }
  </div>

  <span class="cma-profile-active"
    data-presence-user="${escape(user.id)}"
    data-last-seen="${escape(lastSeen)}"
    style="${profileOnline || !badgeText ? "display:none" : ""}">${profileOnline ? "" : escape(badgeText)}</span>

</div>


        <input type="file"
          id="cmaProfileAvatarInput"
          class="cma-profile-file-input"
          accept="image/jpeg,image/png,image/webp">

        <input type="file"
          id="cmaProfileCoverInput"
          class="cma-profile-file-input"
          accept="image/jpeg,image/png,image/webp">

        <div class="cma-profile-heading">
          <div>
            <div class="cma-profile-name">${escape(fullName)}</div>
            <div class="cma-profile-id">
              ${username ? `@${escape(username)}` : `Member ID: ${escape(memberId)}`}
            </div>
            ${
              description
                ? `<div class="cma-profile-description">${escape(description)}</div>`
                : ""
            }
            ${viewCount !== null && viewCount !== undefined ? `
            <button type="button"
              class="cma-profile-views"
              data-cma-profile-action="open-viewers"
              aria-label="Profile viewers">
              ${Icons.eye}<span>${viewCount}</span>
            </button>` : ""}
          </div>

          ${
            isOwnProfile
              ? `<button type="button"
                  class="cma-profile-edit"
                  data-cma-profile-action="edit-profile"
                  data-i18n="profile.edit">
                  Edit
                </button>`
              : ""
          }
        </div>

        ${renderFriendActionsPlaceholder(isOwnProfile)}

        <section class="cma-profile-section">
          <div class="cma-profile-section-title" data-i18n="profile.personalInfo">
            Personal Information
          </div>

          <div class="cma-profile-info-row">
            <span class="cma-profile-info-label">Institution</span>
            ${institution ? escape(institution) : "Not added"}
          </div>

          <div class="cma-profile-info-row">
            <span class="cma-profile-info-label">Mobile Number</span>
            ${
              isOwnProfile
                ? escape(currentPrivateInfo.mobile_number || "Not added")
                : (mobilePublic ? "Public contact information" : "Private")
            }
          </div>

          <div class="cma-profile-info-row">
            <span class="cma-profile-info-label">Address</span>
            ${
              isOwnProfile
                ? escape(currentPrivateInfo.address || "Not added")
                : (addressPublic ? "Public address information" : "Private")
            }
          </div>
        </section>

        ${isOwnProfile ? `
        <section class="cma-profile-section">
          <div class="cma-profile-section-title" data-i18n="profile.account">
            Account
          </div>

          <div class="cma-profile-info-row">
            <span class="cma-profile-info-label" data-i18n="profile.points">Points</span>
            <span id="cmaAccountPoints">…</span>
          </div>

          <div class="cma-profile-info-row">
            <span class="cma-profile-info-label" data-i18n="profile.email">Email</span>
            ${escape(currentUserEmail) || "Not added"}
          </div>

          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px;">
            <button type="button"
              class="cma-profile-edit"
              data-cma-profile-action="redeem-points"
              data-i18n="profile.redeem">
              Redeem points
            </button>
            <button type="button"
              class="cma-profile-edit"
              data-cma-profile-action="logout"
              data-i18n="profile.logout">
              Logout
            </button>
          </div>
        </section>
        ` : ""}

        <div class="cma-profile-tabs">
          <button type="button"
            class="cma-profile-tab ${activeTab === "posts" ? "active" : ""}"
            data-cma-profile-tab="posts"
            data-i18n="profile.posts">
            Posts
          </button>

          <button type="button"
            class="cma-profile-tab ${activeTab === "photos" ? "active" : ""}"
            data-cma-profile-tab="photos"
            data-i18n="profile.photos">
            Photos
          </button>

          <button type="button"
            class="cma-profile-tab ${activeTab === "reacted" ? "active" : ""}"
            data-cma-profile-tab="reacted"
            data-i18n="profile.reacted">
            Reacted On
          </button>

          <button type="button"
            class="cma-profile-tab ${activeTab === "friends" ? "active" : ""}"
            data-cma-profile-tab="friends"
            data-i18n="profile.friends">
            Friends
          </button>
        </div>

        <section id="cmaProfileTabContent">
          ${
            activeTab === "posts"
              ? `<div class="cma-profile-posts" id="cmaProfilePosts"></div>`
              : `<div class="cma-profile-empty">Loading...</div>`
          }
        </section>
      </main>
    `;
  }
   /* =========================================
   NEAARA
   COMMUNITY PROFILE MODULE
   PART 2 OF 4
========================================= */

  async function loadOwnPrivateInfo(userId) {
    currentPrivateInfo = {
      mobile_number: "",
      address: ""
    };

    if (!userId) return currentPrivateInfo;

    const { data, error } = await db
      .from("cma_community_private_info")
      .select("mobile_number,address")
      .eq("user_id", userId)
      .maybeSingle();

    if (error) {
      console.warn(
        "Private profile information could not be loaded:",
        error.message
      );

      return currentPrivateInfo;
    }

    if (data) {
      currentPrivateInfo = {
        mobile_number: data.mobile_number || "",
        address: data.address || ""
      };
    }

    return currentPrivateInfo;
  }

  async function loadFriendship(viewedUserId) {
    const currentUser = getUser();

    if (
      !currentUser ||
      !viewedUserId ||
      currentUser.id === viewedUserId
    ) {
      return {
        status: "none",
        relationship: null
      };
    }

    const { data, error } = await db
      .from("cma_community_friendships")
      .select("id,requester_id,addressee_id,status")
      .or(
        `and(requester_id.eq.${currentUser.id},addressee_id.eq.${viewedUserId}),and(requester_id.eq.${viewedUserId},addressee_id.eq.${currentUser.id})`
      )
      .limit(1)
      .maybeSingle();

    if (error) {
      console.warn("Friendship lookup failed:", error.message);

      return {
        status: "error",
        relationship: null
      };
    }

    if (!data) {
      return {
        status: "none",
        relationship: null
      };
    }

    if (data.status === "accepted") {
      return {
        status: "accepted",
        relationship: data
      };
    }

    if (data.requester_id === currentUser.id) {
      return {
        status: "sent",
        relationship: data
      };
    }

    return {
      status: "incoming",
      relationship: data
    };
  }

  async function renderFriendActions(root, viewedUserId) {
    const container = root.querySelector(
      "#cmaProfileFriendActions"
    );

    if (!container) return;

    const state = await loadFriendship(viewedUserId);

    let button = "";

    if (state.status === "error") {
      button = `
        <button type="button"
          class="cma-profile-action-button secondary"
          disabled>
          Try Again Later
        </button>
      `;
    } else if (state.status === "accepted") {
      button = `
        <button type="button"
          class="cma-profile-action-button secondary"
          data-cma-friend-action="unfriend">
          ✓ Friends
        </button>
      `;
    } else if (state.status === "sent") {
      button = `
        <button type="button"
          class="cma-profile-action-button secondary"
          data-cma-friend-action="cancel">
          Request Sent
        </button>
      `;
    } else if (state.status === "incoming") {
      button = `
        <button type="button"
          class="cma-profile-action-button"
          data-cma-friend-action="accept">
          Accept Request
        </button>

        <button type="button"
          class="cma-profile-action-button secondary"
          data-cma-friend-action="decline">
          Delete
        </button>
      `;
    } else {
      button = `
        <button type="button"
          class="cma-profile-action-button"
          data-cma-friend-action="add">
          Add Friend
        </button>
      `;
    }

    container.innerHTML = `
      ${button}

      <button type="button"
        class="cma-profile-action-button secondary"
        data-cma-profile-action="message">
        Message
      </button>
    `;
  }

  async function notifyFriendshipChanged(currentUserId, otherUserId) {
    window.dispatchEvent(new CustomEvent(
      "cma:friendship-changed",
      {
        detail: {
          userId: currentUserId,
          otherUserId
        }
      }
    ));
  }

  async function performFriendAction(
    root,
    viewedUserId,
    action
  ) {
    const currentUser = getUser();

    if (!currentUser || !viewedUserId) return;

    if (currentUser.id === viewedUserId) return;

    const state = await loadFriendship(viewedUserId);

    if (state.status === "error") {
      showNotice(
        "Could not check friendship status. Please try again.",
        "error"
      );
      return;
    }

    let result = null;

    try {
      if (action === "add") {
        if (state.status !== "none") return;

        result = await db
          .from("cma_community_friendships")
          .insert({
            requester_id: currentUser.id,
            addressee_id: viewedUserId,
            status: "pending"
          });

      } else if (action === "accept") {
        if (
          state.status !== "incoming" ||
          !state.relationship
        ) return;

        result = await db
          .from("cma_community_friendships")
          .update({
            status: "accepted",
            updated_at: new Date().toISOString()
          })
          .eq("id", state.relationship.id)
          .eq("addressee_id", currentUser.id)
          .eq("status", "pending");

      } else if (
        action === "cancel" ||
        action === "decline" ||
        action === "unfriend"
      ) {
        if (!state.relationship) return;

        if (
          action === "unfriend" &&
          state.status !== "accepted"
        ) return;

        if (
          action === "cancel" &&
          state.status !== "sent"
        ) return;

        if (
          action === "decline" &&
          state.status !== "incoming"
        ) return;

        result = await db
          .from("cma_community_friendships")
          .delete()
          .eq("id", state.relationship.id);
      }

      if (!result) return;

      if (result.error) throw result.error;

      if (action === "add") {
        showNotice("Friend request sent.", "success");
      } else if (action === "accept") {
        showNotice("Friend request accepted.", "success");
      } else if (action === "unfriend") {
        showNotice("Friend removed.", "success");
      } else {
        showNotice("Friend request updated.", "success");
      }

      await notifyFriendshipChanged(
        currentUser.id,
        viewedUserId
      );

      await renderFriendActions(root, viewedUserId);

      if (activeTab === "friends" && lastRenderedUser) {
        await loadProfileFriends(
          lastRenderedUser.id,
          root
        );
      }

    } catch (error) {
      console.error("Friend action failed:", error);

      showNotice(
        error.message ||
        "Could not update friendship. Please try again.",
        "error"
      );

      await renderFriendActions(root, viewedUserId);
    }
  }

  async function loadProfileFriends(profileUserId, root) {
    const target = root.querySelector(
      "#cmaProfileTabContent"
    );

    if (!target) return;

    target.innerHTML = `
      <div class="cma-profile-empty">
        Loading friends...
      </div>
    `;

    const { data: relationships, error } = await db
      .from("cma_community_friendships")
      .select("requester_id,addressee_id")
      .eq("status", "accepted")
      .or(
        `requester_id.eq.${profileUserId},addressee_id.eq.${profileUserId}`
      );

    if (error) {
      console.error("Profile friends load failed:", error);

      target.innerHTML = `
        <div class="cma-profile-empty">
          Could not load friends right now.
        </div>
      `;

      return;
    }

    const friendIds = (relationships || []).map((item) => {
      return item.requester_id === profileUserId
        ? item.addressee_id
        : item.requester_id;
    });

    if (!friendIds.length) {
      target.innerHTML = `
        <div class="cma-profile-empty">
          No friends to show yet.
        </div>
      `;

      return;
    }

    const { data: profiles, error: profileError } = await db
      .from("cma_community_profiles")
      .select(
        "user_id,full_name,short_description,avatar_url"
      )
      .in("user_id", friendIds);

    if (profileError) {
      console.error(
        "Friend profiles load failed:",
        profileError
      );

      target.innerHTML = `
        <div class="cma-profile-empty">
          Could not load friend profiles.
        </div>
      `;

      return;
    }

    const profileMap = new Map(
      (profiles || []).map((profile) => [
        profile.user_id,
        profile
      ])
    );

    const orderedProfiles = friendIds
      .map((id) => profileMap.get(id))
      .filter(Boolean);

    if (!orderedProfiles.length) {
      target.innerHTML = `
        <div class="cma-profile-empty">
          No friends to show yet.
        </div>
      `;

      return;
    }

    target.innerHTML = `
      <div class="cma-profile-section">
        <div class="cma-profile-section-title">
          Friends (${orderedProfiles.length})
        </div>

        <div class="cma-profile-friends-list">
          ${orderedProfiles.map((friend) => {
            const avatar = safeImage(friend.avatar_url || "");
            const name = friend.full_name || "Community Member";

            return `
              <div class="cma-profile-friend-card">
                ${
                  avatar
                    ? `<img
                        class="cma-profile-friend-avatar"
                        src="${avatar}"
                        alt="">`
                    : `<div class="cma-profile-friend-avatar"></div>`
                }

                <div class="cma-profile-friend-details">
                  <div class="cma-profile-friend-name">
                    ${escape(name)}
                  </div>

                  <div class="cma-profile-friend-description">
                    ${escape(friend.short_description || "")}
                  </div>
                </div>

                <button type="button"
                  class="cma-profile-friend-view"
                  data-cma-open-profile="${escape(friend.user_id)}">
                  View
                </button>
              </div>
            `;
          }).join("")}
        </div>
      </div>
    `;
       }
    /* =========================================
   NEAARA
   COMMUNITY PROFILE MODULE
   PART 3 OF 4
========================================= */

  async function loadUserPosts(profileUserId, root) {
    const container = root.querySelector("#cmaProfilePosts");

    if (!container) return;

    container.innerHTML = `
      <div class="cma-profile-empty">Loading posts...</div>
    `;

    const Main = window.CMACommunityMain;

    if (!Main || typeof Main.loadUserPosts !== "function") {
      container.innerHTML = `
        <div class="cma-profile-empty">
          Profile posts are temporarily unavailable.
        </div>
      `;
      return;
    }

    try {
      await Main.loadUserPosts(
        { id: profileUserId },
        root
      );

      if (!container.children.length) {
        container.innerHTML = `
          <div class="cma-profile-empty">
            No posts yet.
          </div>
        `;
      }

    } catch (error) {
      console.error("Profile post loading failed:", error);

      container.innerHTML = `
        <div class="cma-profile-empty">
          Could not load posts. Please try again.
        </div>
      `;
    }
  }

  async function loadPublicProfile(userId) {
    const { data, error } = await db
      .from("cma_community_profiles")
      .select(`
        user_id,
        full_name,
        short_description,
        institution,
        avatar_url,
        cover_url,
        username,
        last_seen,
        mobile_number_is_public,
        address_is_public
      `)
      .eq("user_id", userId)
      .maybeSingle();

    if (error) throw error;

    return data;
  }

  function makeProfileUser(profile) {
    return {
      id: profile.user_id,

      user_metadata: {
        full_name: profile.full_name || "",
        short_description: profile.short_description || "",
        institution: profile.institution || "",
        avatar_url: profile.avatar_url || "",
        cover_url: profile.cover_url || "",
        username: profile.username || "",
        last_seen: profile.last_seen || "",

        mobile_number_is_public:
          profile.mobile_number_is_public === true,

        address_is_public:
          profile.address_is_public === true
      }
    };
  }

  // ---------- Profile views (TikTok-style eye) ----------
  // Protibar onner profile khulle ekta view record hoy
  // (nijer profile-e na). Ek viewer-er jonno ek row — notun
  // view purano row-r viewed_at update kore (upsert).
  // Viewers list shudhu malik dekhte pare (RLS); count
  // shob logged-in user RPC diye pabe.

  async function recordProfileView(profileUserId, viewerId) {
    if (!db || !profileUserId || !viewerId || profileUserId === viewerId) {
      return false;
    }

    try {
      const { error } = await db
        .from("cma_profile_views")
        .upsert(
          {
            profile_id: profileUserId,
            viewer_id: viewerId,
            viewed_at: new Date().toISOString()
          },
          { onConflict: "profile_id,viewer_id" }
        );

      if (error) {
        console.error(
          "Profile view could not be recorded:",
          error.message,
          error
        );
        return false;
      }

      return true;
    } catch (error) {
      console.error(
        "Profile view could not be recorded:",
        error && error.message ? error.message : error,
        error
      );
      return false;
    }
  }

  async function getProfileViewCount(profileUserId) {
    if (!db || !profileUserId) return null;

    try {
      const { data, error } = await db.rpc(
        "cma_profile_view_count",
        { p_profile_id: profileUserId }
      );

      if (error) {
        console.warn(
          "Profile view count could not be loaded:",
          error.message
        );
        return null;
      }

      return typeof data === "number" ? data : null;
    } catch (error) {
      console.warn(
        "Profile view count could not be loaded:",
        error && error.message ? error.message : error
      );
      return null;
    }
  }

  async function loadProfileViewers(profileUserId) {
    const { data, error } = await db
      .from("cma_profile_views")
      .select("viewer_id, viewed_at")
      .eq("profile_id", profileUserId)
      .order("viewed_at", { ascending: false })
      .limit(100);

    if (error) throw error;

    const ids = [...new Set((data || []).map(function (row) {
      return row.viewer_id;
    }))];

    let map = {};

    if (ids.length) {
      const { data: profiles, error: profilesError } = await db
        .from("cma_community_profiles")
        .select("user_id,full_name,username,avatar_url")
        .in("user_id", ids);

      if (profilesError) throw profilesError;

      (profiles || []).forEach(function (p) {
        map[p.user_id] = p;
      });
    }

    return (data || []).map(function (row) {
      return {
        viewer_id: row.viewer_id,
        viewed_at: row.viewed_at,
        profile: map[row.viewer_id] || null
      };
    });
  }

  function formatDhakaTime(value) {
    try {
      return new Date(value).toLocaleString("en-GB", {
        timeZone: "Asia/Dhaka",
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true
      });
    } catch (error) {
      return String(value || "");
    }
  }

  function closeViewersModal(root) {
    const modal = (root || getProfileRoot()).querySelector(
      "#cmaProfileViewersModal"
    );
    if (modal) modal.remove();
  }

  function openViewersModal(root) {
    root = root || getProfileRoot();
    if (!root || !lastRenderedUser) return;

    closeViewersModal(root);

    const title = window.neaaraLang
      ? window.neaaraLang.t("profile.viewers")
      : "Profile viewers";

    const modal = document.createElement("div");
    modal.id = "cmaProfileViewersModal";
    modal.className = "cma-profile-modal show";

    modal.innerHTML = `
      <div class="cma-profile-modal-content">
        <div class="cma-profile-modal-title">${escape(title)}</div>
        <div class="cma-profile-viewers-list">
          <p style="color:var(--cma-muted);font-size:13px;">Loading...</p>
        </div>
        <button type="button"
          class="cma-profile-cancel"
          data-cma-profile-action="close-viewers">
          ${escape(window.neaaraLang ? window.neaaraLang.t("common.close") : "Close")}
        </button>
      </div>
    `;

    modal.addEventListener("click", (event) => {
      if (event.target === modal) {
        closeViewersModal(root);
      }
    });

    root.appendChild(modal);

    const list = modal.querySelector(".cma-profile-viewers-list");

    loadProfileViewers(lastRenderedUser.id)
      .then(function (rows) {
        if (!list.isConnected) return;

        if (!rows.length) {
          list.innerHTML = `<p style="color:var(--cma-muted);font-size:13px;">${escape(
            window.neaaraLang
              ? window.neaaraLang.t("profile.viewersEmpty")
              : "No one has viewed this profile yet."
          )}</p>`;
          return;
        }

        list.innerHTML = rows.map(function (row) {
          const p = row.profile;
          const name = p && p.full_name
            ? p.full_name
            : (p && p.username ? "@" + p.username : "Neaara user");
          const username = p && p.username ? "@" + p.username : "";
          const avatar = p ? safeImage(p.avatar_url || "") : "";
          const initial = String(name || "?").trim().charAt(0).toUpperCase() || "?";

          return `
            <button type="button"
              class="cma-profile-viewer-row"
              data-cma-open-profile="${escape(row.viewer_id)}">
              <span class="cma-profile-viewer-avatar">
                ${avatar
                  ? `<img src="${avatar}" alt="">`
                  : `<span>${escape(initial)}</span>`}
              </span>
              <span class="cma-profile-viewer-main">
                <span class="cma-profile-viewer-name">${escape(name)}</span>
                ${username ? `<span class="cma-profile-viewer-sub">${escape(username)}</span>` : ""}
              </span>
              <span class="cma-profile-viewer-time">${escape(formatDhakaTime(row.viewed_at))}</span>
            </button>
          `;
        }).join("");
      })
      .catch(function (error) {
        console.error("Profile viewers could not be loaded:", error);
        if (list.isConnected) {
          list.innerHTML = `<p style="color:var(--cma-muted);font-size:13px;">Could not load viewers. Please try again.</p>`;
        }
      });
  }

  function syncProfileComposer(root, shouldShow, user) {
    if (!root) return null;

    const existing = Array.from(
      root.querySelectorAll(".cma-profile-composer")
    );

    if (!shouldShow) {
      existing.forEach((composer) => composer.remove());
      return null;
    }

    const tabs = root.querySelector(".cma-profile-tabs");
    if (!tabs) return null;

    // Keep one existing Composer, or create one if none exists.
    let composer = existing.shift() || null;

    // Remove every duplicate before placing the single Composer.
    existing.forEach((duplicate) => duplicate.remove());

    if (!composer) {
      tabs.insertAdjacentHTML(
        "afterend",
        renderProfileComposer(user)
      );
      composer = root.querySelector(".cma-profile-composer");
    } else if (tabs.nextElementSibling !== composer) {
      composer.remove();
      tabs.insertAdjacentElement("afterend", composer);
    }

    return composer;
  }

  async function loadTab(tab, root, profileUser) {
    activeTab = tab;

    root.querySelectorAll("[data-cma-profile-tab]")
      .forEach((button) => {
        button.classList.toggle(
          "active",
          button.dataset.cmaProfileTab === tab
        );
      });

    const target = root.querySelector(
      "#cmaProfileTabContent"
    );

    if (!target) return;

    if (tab === "posts") {
      target.innerHTML = `
        <div class="cma-profile-posts"
          id="cmaProfilePosts"></div>
      `;

      const isOwnProfile =
        !!lastRenderedUser &&
        lastRenderedUser.id === getUser()?.id;

      syncProfileComposer(
        root,
        isOwnProfile,
        lastRenderedUser
      );

      if (isOwnProfile) {
        loadProfileComposerAvatar(root);
      }

      await loadUserPosts(profileUser.id, root);
      return;
    }

    syncProfileComposer(root, false, profileUser);

    if (tab === "friends") {
      await loadProfileFriends(profileUser.id, root);
      return;
    }

    const label = tab === "photos"
      ? "Photos"
      : "Reacted posts";

    target.innerHTML = `
      <div class="cma-profile-empty">
        ${label} will appear here.
      </div>
    `;
  }

  async function refreshPosts() {
    if (!lastRenderedRoot || !lastRenderedUser) return;

    if (activeTab === "posts") {
      await loadTab(
        "posts",
        lastRenderedRoot,
        lastRenderedUser
      );
    }
  }

  function closeEditModal(root) {
    const modal = root.querySelector(
      "#cmaProfileEditModal"
    );

    if (modal) modal.remove();
  }

  function openEditModal(root, user) {
    const metadata = getMetadata(user);

    const modal = document.createElement("div");
    modal.id = "cmaProfileEditModal";
    modal.className = "cma-profile-modal show";

    modal.innerHTML = `
      <div class="cma-profile-modal-content">
        <div class="cma-profile-modal-title">
          Edit Personal Information
        </div>

        <label class="cma-profile-field">
          <span>Full Name</span>
          <input id="cmaEditFullName"
            maxlength="100"
            value="${escape(metadata.full_name || "")}">
        </label>

        <label class="cma-profile-field">
          <span>Short Description</span>
          <textarea id="cmaEditDescription"
            maxlength="250">${escape(metadata.short_description || "")}</textarea>
        </label>

        <label class="cma-profile-field">
          <span>Institution</span>
          <input id="cmaEditInstitution"
            maxlength="150"
            value="${escape(metadata.institution || "")}">
        </label>

        <label class="cma-profile-field">
          <span>Mobile Number</span>
          <input id="cmaEditMobile"
            type="tel"
            maxlength="30"
            value="${escape(currentPrivateInfo.mobile_number || "")}">
        </label>

        <div class="cma-profile-privacy-row">
          <span>Mobile Number visibility</span>

          <select id="cmaEditMobilePrivacy">
            <option value="private"
              ${metadata.mobile_number_is_public === true ? "" : "selected"}>
              Private
            </option>

            <option value="public"
              ${metadata.mobile_number_is_public === true ? "selected" : ""}>
              Public
            </option>
          </select>
        </div>

        <label class="cma-profile-field">
          <span>Address</span>
          <textarea id="cmaEditAddress"
            maxlength="300">${escape(currentPrivateInfo.address || "")}</textarea>
        </label>

        <div class="cma-profile-privacy-row">
          <span>Address visibility</span>

          <select id="cmaEditAddressPrivacy">
            <option value="private"
              ${metadata.address_is_public === true ? "" : "selected"}>
              Private
            </option>

            <option value="public"
              ${metadata.address_is_public === true ? "selected" : ""}>
              Public
            </option>
          </select>
        </div>

        <button type="button"
          class="cma-profile-save"
          data-cma-profile-action="save-profile">
          Save Changes
        </button>

        <button type="button"
          class="cma-profile-cancel"
          data-cma-profile-action="close-edit">
          Cancel
        </button>
      </div>
    `;

    modal.addEventListener("click", (event) => {
      if (event.target === modal) {
        closeEditModal(root);
      }
    });

    root.appendChild(modal);
  }

  async function saveProfileChanges(root, user) {
    const saveButton = root.querySelector(
      '[data-cma-profile-action="save-profile"]'
    );

    if (saveButton) {
      saveButton.disabled = true;
      saveButton.textContent = "Saving...";
    }

    const fullName =
      root.querySelector("#cmaEditFullName")?.value.trim() || "";

    const description =
      root.querySelector("#cmaEditDescription")?.value.trim() || "";

    const institution =
      root.querySelector("#cmaEditInstitution")?.value.trim() || "";

    const mobile =
      root.querySelector("#cmaEditMobile")?.value.trim() || "";

    const address =
      root.querySelector("#cmaEditAddress")?.value.trim() || "";

    const mobilePublic =
      root.querySelector("#cmaEditMobilePrivacy")?.value === "public";

    const addressPublic =
      root.querySelector("#cmaEditAddressPrivacy")?.value === "public";

    if (!fullName) {
      showNotice("Please enter your full name.", "error");

      if (saveButton) {
        saveButton.disabled = false;
        saveButton.textContent = "Save Changes";
      }

      return;
    }

    try {
      const profileResult = await db
        .from("cma_community_profiles")
        .upsert({
          user_id: user.id,
          full_name: fullName,
          short_description: description,
          institution,
          mobile_number_is_public: mobilePublic,
          address_is_public: addressPublic,
          updated_at: new Date().toISOString()
        }, {
          onConflict: "user_id"
        });

      if (profileResult.error) {
        throw profileResult.error;
      }

      const privateResult = await db
        .from("cma_community_private_info")
        .upsert({
          user_id: user.id,
          mobile_number: mobile,
          address,
          updated_at: new Date().toISOString()
        }, {
          onConflict: "user_id"
        });

      if (privateResult.error) {
        throw privateResult.error;
      }

      const metadataResult = await db.auth.updateUser({
        data: {
          full_name: fullName,
          short_description: description,
          institution,
          mobile_number_is_public: mobilePublic,
          address_is_public: addressPublic
        }
      });

      if (metadataResult.error) {
        throw metadataResult.error;
      }

      currentPrivateInfo = {
        mobile_number: mobile,
        address
      };

      showNotice(
        "Profile updated successfully.",
        "success"
      );

      closeEditModal(root);

      await Profile.render(root, user.id);

    } catch (error) {
      console.error("Profile update failed:", error);

      showNotice(
        error.message || "Could not save profile changes.",
        "error"
      );

      if (saveButton) {
        saveButton.disabled = false;
        saveButton.textContent = "Save Changes";
      }
    }
                              }
    /* =========================================
   NEAARA
   COMMUNITY PROFILE MODULE
   PART 4 OF 4
========================================= */

  
  // Nijer photo-te click korle 2 ta option: View photo / Upload photo
  function openPhotoSheet(root, imageType, imageUrl) {
    closePhotoSheet();

    const isAvatar = imageType === "avatar";
    const title = isAvatar ? "Profile photo" : "Cover photo";

    const sheet = document.createElement("div");
    sheet.className = "cma-photo-sheet";
    sheet.id = "cmaPhotoSheet";

    sheet.innerHTML =
      '<div class="cma-photo-sheet-card" role="dialog" aria-label="' +
      title +
      '">' +
      '<div class="cma-photo-sheet-title">' +
      title +
      "</div>" +
      (imageUrl
        ? '<button type="button" class="cma-photo-sheet-btn" data-photo-sheet="view">View photo</button>'
        : "") +
      '<button type="button" class="cma-photo-sheet-btn" data-photo-sheet="upload">Upload photo</button>' +
      '<button type="button" class="cma-photo-sheet-btn cma-photo-sheet-cancel" data-photo-sheet="cancel">Cancel</button>' +
      "</div>";

    sheet.addEventListener("click", function (event) {
      if (event.target === sheet) {
        closePhotoSheet();
        return;
      }

      const btn = event.target.closest("[data-photo-sheet]");
      if (!btn) return;

      const which = btn.dataset.photoSheet;
      closePhotoSheet();

      if (which === "view") {
        if (Core.openPhotoViewer) {
          Core.openPhotoViewer(imageUrl, title);
        }
      } else if (which === "upload") {
        const input = root.querySelector(
          isAvatar ? "#cmaProfileAvatarInput" : "#cmaProfileCoverInput"
        );

        if (input) {
          input.click();
        } else {
          showNotice(
            "Photo picker could not be opened. Please refresh and try again.",
            "error"
          );
        }
      }
    });

    document.body.appendChild(sheet);
  }

  function closePhotoSheet() {
    const el = document.getElementById("cmaPhotoSheet");
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }

async function uploadProfileImage(root, user, file, imageType) {
    const db = window.cmaSupabase;

    if (!db || !user || !user.id || !file) {
        alert("Upload information is missing.");
        return;
    }

    if (!["avatar", "cover"].includes(imageType)) {
        alert("Invalid image type.");
        return;
    }

    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

    if (!allowedTypes.includes(file.type)) {
        alert("Only JPG, PNG and WEBP images are allowed.");
        return;
    }

    if (file.size > 5 * 1024 * 1024) {
        alert("Image size must be 5MB or less.");
        return;
    }

    const extension = file.type === "image/png"
        ? "png"
        : file.type === "image/webp"
            ? "webp"
            : "jpg";

    const column = imageType === "avatar"
        ? "avatar_url"
        : "cover_url";

    const filePath =
    `${user.id}/${imageType}-${Date.now()}.${extension}`;
   
    try {
        const { data: uploadData, error: uploadError } =
            await db.storage
                .from("community-media")
                .upload(filePath, file, {
                    cacheControl: "3600",
                    upsert: false,
                    contentType: file.type
                });

        if (uploadError) throw uploadError;

        const { data: publicData } = db.storage
            .from("community-media")
            .getPublicUrl(uploadData.path);

        const imageUrl = publicData?.publicUrl;

        if (!imageUrl) {
            throw new Error("Could not create image URL.");
        }
       
console.log("AVATAR DEBUG:", {
    userId: user.id,
    imageType: imageType,
    column: column,
    imageUrl: imageUrl
});
        const { data: savedProfile, error: saveError } = await db
    .from("cma_community_profiles")
    .update({
        [column]: imageUrl,
        updated_at: new Date().toISOString()
    })
    .eq("user_id", user.id)
    .select("user_id, avatar_url, cover_url")
    .single();

if (saveError) throw saveError;

if (!savedProfile) {
    throw new Error("Profile update could not be confirmed.");
}

if (savedProfile[column] !== imageUrl) {
    throw new Error(
        "Image uploaded, but the new URL was not saved in the database."
    );
}

        if (saveError) throw saveError;

        if (!savedProfile) {
            throw new Error("Profile update could not be confirmed.");
        }

// Auth metadata-o notun URL-e update kori, jate profile sync
// (Core.loadSession -> syncPublicProfile) purono metadata diye
// avatar/cover-ta ar na bodle fele. Best-effort: fail korle
// upload fail hobe na, DB row-i asol.
try {
    const metaField = imageType === "avatar" ? "avatar_url" : "cover_url";
    await db.auth.updateUser({ data: { [metaField]: imageUrl } });
} catch (metaError) {
    console.warn("Auth metadata sync skipped:", metaError);
}

        alert(
            imageType === "avatar"
                ? "Profile picture updated successfully!"
                : "Cover photo updated successfully!"
        );

        await window.CMACommunityProfile.render(root, user.id);

    } catch (error) {
        console.error("Profile image upload error:", error);

        alert(
            "Image upload failed: " +
            (error.message || "Unknown error")
        );
    }
}
   
  // Neaara Account section: Community theke joma point balance.
  async function loadAccountPoints(root) {
    const el = root ? root.querySelector("#cmaAccountPoints") : null;
    if (!el) return;

    try {
      let CP = window.CMAPoints;
      if (!CP && window.CMAPointsReady) CP = await window.CMAPointsReady;
      if (!CP) { el.textContent = "—"; return; }
      const balance = await CP.getBalance();
      el.textContent = CP.fmt ? CP.fmt(balance) : String(balance);
    } catch (e) {
      el.textContent = "—";
    }
  }

function bindEvents(root) {
    if (root.dataset.cmaProfileEvents === "true") {
      return;
    }

    root.dataset.cmaProfileEvents = "true";

    root.addEventListener("click", async (event) => {
      const navButton = event.target.closest(
        "[data-cma-profile-page]"
      );

      if (navButton) {
        navigateCommunity(
          navButton.dataset.cmaProfilePage
        );
        return;
      }

      const tabButton = event.target.closest(
        "[data-cma-profile-tab]"
      );

      if (tabButton) {
        if (!lastRenderedUser) return;

        await loadTab(
          tabButton.dataset.cmaProfileTab,
          root,
          lastRenderedUser
        );

        return;
      }

      const friendAction = event.target.closest(
        "[data-cma-friend-action]"
      );

      if (friendAction) {
        const action = friendAction.dataset.cmaFriendAction;

        if (!lastRenderedUser) return;

        friendAction.disabled = true;

        await performFriendAction(
          root,
          lastRenderedUser.id,
          action
        );

        return;
      }

const avatarAction = event.target.closest(
  '[data-cma-profile-action="change-avatar"]'
);

if (avatarAction) {
  event.preventDefault();
  event.stopPropagation();

  const img = avatarAction.querySelector("img");
  openPhotoSheet(root, "avatar", img ? img.src : "");

  return;
}
       
      const profileAction = event.target.closest(
        "[data-cma-profile-action]"
      );

      if (profileAction) {
        const action = profileAction.dataset.cmaProfileAction;

        if (action === "search") {
          navigateCommunity("search");

        } else if (action === "menu") {
          navigateCommunity("menu");

        } else if (action === "edit-profile") {
          if (lastRenderedUser) {
            openEditModal(root, lastRenderedUser);
          }

        } else if (action === "close-edit") {
          closeEditModal(root);

        } else if (action === "save-profile") {
          if (lastRenderedUser) {
            await saveProfileChanges(
              root,
              lastRenderedUser
            );
          }

        
} else if (action === "change-avatar") {
  event.stopPropagation();

  const img = profileAction.querySelector("img");
  openPhotoSheet(root, "avatar", img ? img.src : "");

        } else if (action === "change-cover") {
          const img = profileAction.querySelector("img");
          openPhotoSheet(root, "cover", img ? img.src : "");

        } else if (action === "view-avatar" || action === "view-cover") {
          const img = profileAction.querySelector("img");
          if (img && img.src && Core.openPhotoViewer) {
            Core.openPhotoViewer(
              img.src,
              action === "view-avatar" ? "Profile photo" : "Cover photo"
            );
          }

                } else if (action === "message") {
          if (!lastRenderedUser?.id) return;

          try {
            await loadCommunityFile(
              "js/cma-community/cma-community-messaging.js"
            );

            const messaging = window.CMACommunityMessaging;

            if (
              !messaging ||
              typeof messaging.openDirect !== "function"
            ) {
              throw new Error("Messaging module is not ready.");
            }

            await messaging.openDirect(lastRenderedUser.id);

          } catch (error) {
            console.error("Could not open chat:", error);

            showNotice(
              error.message || "Could not open chat.",
              "error"
            );
          }
        } else if (action === "redeem-points") {
          // Account section: point redeem page (account.js).
          if (typeof window.renderRedeemPage === "function") {
            window.renderRedeemPage(getUser());
          }

        } else if (action === "logout") {
          // Account section: sign out, tarpor login screen.
          try {
            if (db && db.auth) await db.auth.signOut();
          } catch (e) {}
          window.cmaStudentSession = null;
          document.body.classList.remove("logged-in");
          window.dispatchEvent(new CustomEvent("cma:navigate", {
            detail: { page: "home" }
          }));

        } else if (action === "open-viewers") {
          // Eye icon: malik hole viewers list, onno keu hole janiye deo.
          if (lastRenderedIsOwn) {
            openViewersModal(root);
          } else {
            showNotice(
              window.neaaraLang
                ? window.neaaraLang.t("profile.viewersOnlyOwner")
                : "Only the profile owner can see who viewed this profile.",
              "info"
            );
          }

        } else if (action === "close-viewers") {
          closeViewersModal(root);
        }

        return;
      }

      const openProfile = event.target.closest(
        "[data-cma-open-profile]"
      );

      if (openProfile) {
        navigateCommunity(
          "profile",
          openProfile.dataset.cmaOpenProfile
        );
      }
    });

    root.addEventListener("keydown", (event) => {
      if (
        event.key !== "Enter" &&
        event.key !== " "
      ) {
        return;
      }

      const imageTarget = event.target.closest(
        '[data-cma-profile-action="change-avatar"],' +
        '[data-cma-profile-action="change-cover"],' +
        '[data-cma-profile-action="view-avatar"],' +
        '[data-cma-profile-action="view-cover"]'
      );

      if (!imageTarget) return;

      event.preventDefault();
      imageTarget.click();
    });

    root.addEventListener("change", async (event) => {
      if (!lastRenderedUser) {
        showNotice(
          "Please refresh and try again.",
          "error"
        );
        return;
      }

      if (event.target.id === "cmaProfileAvatarInput") {
        const file = event.target.files?.[0];

        await uploadProfileImage(
          root,
          lastRenderedUser,
          file,
          "avatar"
        );

        event.target.value = "";
      }

      if (event.target.id === "cmaProfileCoverInput") {
        const file = event.target.files?.[0];

        await uploadProfileImage(
          root,
          lastRenderedUser,
          file,
          "cover"
        );

        event.target.value = "";
      }
    });
  }

  const Profile = {
    async render(root, targetUserId = null) {
      if (!Core || !db) {
        console.error(
          "Community Core or Supabase is missing."
        );
        return;
      }

      root = root ||
        (Core.getRoot ? Core.getRoot() : null);

      if (!root) return;

      injectStyles();

      await Core.loadSession();

      const currentUser = getUser();

      if (!currentUser) {
        root.innerHTML = `
          <div class="cma-profile-empty">
            Please login to view the Community Profile.
          </div>
        `;
        return;
      }

      const profileUserId = targetUserId || currentUser.id;
      const isOwnProfile =
        profileUserId === currentUser.id;

      try {
        const profile = await loadPublicProfile(
          profileUserId
        );

        if (!profile) {
          root.innerHTML = `
            <div class="cma-profile-empty">
              This profile could not be found.
            </div>
          `;
          return;
        }

        const profileUser = makeProfileUser(profile);

        if (isOwnProfile) {
          await loadOwnPrivateInfo(currentUser.id);
        } else {
          currentPrivateInfo = {
            mobile_number: "",
            address: ""
          };
        }

        // Profile view: onner profile khulle record koro (nijer ta na),
        // tarpor count ano — eye-te dekhabe. Table/SQL na thakle
        // fail korleo profile thik moto khulbe (eye lukano thakbe).
        let viewCount = null;

        if (!isOwnProfile) {
          await recordProfileView(profileUserId, currentUser.id);
        }

        viewCount = await getProfileViewCount(profileUserId);

        lastRenderedRoot = root;
        lastRenderedUser = profileUser;
        lastRenderedIsOwn = isOwnProfile;
        lastProfileViewCount = viewCount;

        root.innerHTML =
          renderNavigation() +
          renderProfileContent(
            profileUser,
            isOwnProfile,
            viewCount
          );

        bindEvents(root);

        if (isOwnProfile) {
          loadAccountPoints(root);
        }

        if (!isOwnProfile) {
          await renderFriendActions(
            root,
            profileUserId
          );
        }

        await loadTab(
          activeTab,
          root,
          profileUser
        );

        if (
          window.CMACommunityFeed &&
          typeof window.CMACommunityFeed.bindEvents === "function"
        ) {
          window.CMACommunityFeed.bindEvents(root);
        }

      } catch (error) {
        console.error("Profile render failed:", error);

        root.innerHTML = `
          <div class="cma-profile-empty">
            Could not load this profile.
            Please refresh and try again.
          </div>
        `;
      }
    },

    refreshPosts,

    clearComposerPhoto() {
      const root = getProfileRoot();

      if (!root) return;

      const preview = root.querySelector(
        "#cmaSelectedPhoto"
      );

      if (preview) {
        preview.innerHTML = "";
        preview.classList.remove("show");
      }
    }
  };

  window.CMACommunityProfile = Profile;

})(); 
