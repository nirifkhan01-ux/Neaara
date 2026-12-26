/* =========================================
   NEAARA
   COMMUNITY MENU MODULE
   Facebook-style Menu page + feature pages:
   Saved, Memories, Birthdays, Help & support,
   Groups, Pages, Marketplace, Events, Ad center.
   Shob tile-i ashol kaj kore — kono "Coming soon" na.
========================================= */

(function () {
  "use strict";

  const Core = window.CMACommunityCore;
  const db = window.cmaSupabase;

  const VIEWS = [
    "saved", "memories", "birthdays", "help",
    "groups", "pages", "marketplace", "events", "adcenter"
  ];

  const VIEW_TITLES = {
    saved: "Saved",
    memories: "Memories",
    birthdays: "Birthdays",
    help: "Help & support",
    groups: "Groups",
    pages: "Pages",
    marketplace: "Marketplace",
    events: "Events",
    adcenter: "Ad center"
  };

  let currentView = null;
  let lastRoot = null;
  let themeLangListenersBound = false;
  let pointsBalance = null;
  let pointsBalanceLoading = false;

  // ---------- helpers ----------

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

  function showNotice(message, type) {
    if (Core && Core.showNotice) {
      Core.showNotice(message, type || "info");
    } else {
      console.log(message);
    }
  }

  function formatTime(value) {
    if (Core && Core.formatRelativeTime) {
      return Core.formatRelativeTime(value);
    }
    try {
      return new Date(value).toLocaleDateString();
    } catch (error) {
      return "";
    }
  }

  function formatDate(value) {
    try {
      return new Date(value + "T00:00:00").toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric"
      });
    } catch (error) {
      return String(value || "");
    }
  }

  function go(page, userId) {
    window.dispatchEvent(new CustomEvent("cma:navigate", {
      detail: { page: page, userId: userId || null }
    }));
  }

  function openView(view) {
    const params = new URLSearchParams(window.location.search);
    params.set("page", "community-menu");
    if (view) {
      params.set("view", view);
    } else {
      params.delete("view");
    }
    history.pushState({}, "", "?" + params.toString());
    if (typeof window.openPage === "function") {
      window.openPage("community-menu");
    }
  }

  function openAiThread() {
    // Messages kholar por AI thread-e dhukiye deoar flag
    // (messaging.js render()-e pore).
    window.cmaOpenNeaaraAi = true;
    go("messaging");
  }

  async function doLogout() {
    try {
      if (db && db.auth) await db.auth.signOut();
    } catch (error) {}
    window.cmaStudentSession = null;
    document.body.classList.remove("logged-in");
    go("home");
  }

  async function doAddAccount() {
    const ok = window.confirm(
      "Add account? Tumi ekhon sign out hobe, tarpor onno " +
      "account diye login korte parbe."
    );
    if (!ok) return;
    try {
      if (db && db.auth) await db.auth.signOut();
    } catch (error) {}
    window.cmaStudentSession = null;
    document.body.classList.remove("logged-in");
    if (typeof window.openPage === "function") {
      window.openPage("account");
    }
  }

  async function doInvite() {
    const url = window.location.origin + "/";
    const text = "Join me on Neaara";
    if (navigator.share) {
      try {
        await navigator.share({ title: "Neaara", text: text, url: url });
        return;
      } catch (error) {
        if (error && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      showNotice("Invite link copied — share it with your friends.", "info");
    } catch (error) {
      showNotice("Invite link: " + url, "info");
    }
  }

  async function loadProfiles(ids) {
    const uniqueIds = [...new Set((ids || []).filter(Boolean))];
    if (!uniqueIds.length || !db) return {};
    const { data, error } = await db
      .from("cma_community_profiles")
      .select("user_id,full_name,username,avatar_url")
      .in("user_id", uniqueIds);
    if (error) {
      console.error("Menu profiles:", error);
      return {};
    }
    const map = {};
    (data || []).forEach(function (p) { map[p.user_id] = p; });
    return map;
  }

  function personName(profile, fallback) {
    if (profile && profile.full_name) return profile.full_name;
    if (profile && profile.username) return "@" + profile.username;
    return fallback || "Neaara user";
  }

  function avatarHTML(profile, name) {
    const img = profile ? safeImage(profile.avatar_url) : "";
    const initial = escape(String(name || "?").trim().charAt(0) || "?");
    if (img) {
      return `<span class="cma-menu-avatar"><img src="${img}" alt=""></span>`;
    }
    return `<span class="cma-menu-avatar cma-menu-avatar--initial">${initial}</span>`;
  }

  // ---------- icons (stroke style, app-er icon-er moto) ----------

  const Icons = {
    home: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 10 9-7 9 7"/><path d="M5 9v12h14V9"/><path d="M9 21v-7h6v7"/></svg>`,
    friends: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
    reels: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="5"/><path d="M10 8.75v6.5l5.5-3.25z" fill="currentColor" stroke="none"/></svg>`,
    creator: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="5" rx="1.5"/><rect x="13" y="10" width="8" height="11" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/></svg>`,
    notification: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg>`,
    message: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 11.5a8.5 8.5 0 0 1-12.2 7.7L3 21l1.8-5.2A8.5 8.5 0 1 1 21 11.5Z"/><path d="M8 11h8M8 15h5"/></svg>`,
    search: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg>`,
    close: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>`,
    settings: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
    theme: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`,
    language: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>`,
    points: `<svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
    logout: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`,
    invite: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>`,
    group: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
    ai: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z"/></svg>`,
    marketplace: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>`,
    pages: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>`,
    saved: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>`,
    memories: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3v5h5"/><path d="M3.05 13A9 9 0 1 0 6 5.3L3 8"/><path d="M12 7v5l4 2"/></svg>`,
    birthday: `<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="20 12 20 22 4 22 4 12"/><rect x="2" y="7" width="20" height="5"/><line x1="12" y1="22" x2="12" y2="7"/><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/></svg>`,
    events: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`,
    adcenter: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg>`,
    help: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
    addaccount: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/></svg>`,
    install: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
    datasafety: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s8-3.6 8-10V5l-8-3-8 3v7c0 6.4 8 10 8 10z"/><path d="m9 11.5 2 2 4-4.5"/></svg>`
  };

  // ---------- tiles ----------

  // kind: "page" = router page, "view" = menu sub-view,
  // "action" = menu module-e handle kora kaj.
  // Menu order: Log out shobar sheshe, Add account tar age.
  const TILES = [
    { id: "messages", label: "Messages", icon: "message", kind: "page", target: "messaging" },
    { id: "friends", label: "Friends", icon: "friends", kind: "page", target: "friends" },
    { id: "reels", label: "Reels", icon: "reels", kind: "page", target: "reels" },
    { id: "creator", label: "Creator Panel", icon: "creator", kind: "page", target: "creator" },
    { id: "notifications", label: "Notifications", icon: "notification", kind: "page", target: "notifications" },
    { id: "settings", label: "Settings", icon: "settings", kind: "page", target: "profile" },
    { id: "theme", label: "Theme", icon: "theme", kind: "action", target: "theme" },
    { id: "language", label: "Language", icon: "language", kind: "action", target: "language" },
    { id: "points", label: "Points", icon: "points", kind: "action", target: "points" },
    { id: "invite", label: "Invite friends", icon: "invite", kind: "action", target: "invite" },
    { id: "install", label: "Install App", icon: "install", kind: "action", target: "install" },
    { id: "groups", label: "Group", icon: "group", kind: "view", target: "groups" },
    { id: "neaara-ai", label: "Neaara AI", icon: "ai", kind: "action", target: "ai" },
    { id: "marketplace", label: "Marketplace", icon: "marketplace", kind: "view", target: "marketplace" },
    { id: "pages", label: "Pages", icon: "pages", kind: "view", target: "pages" },
    { id: "saved", label: "Saved", icon: "saved", kind: "view", target: "saved" },
    { id: "memories", label: "Memories", icon: "memories", kind: "view", target: "memories" },
    { id: "birthdays", label: "Birthday", icon: "birthday", kind: "view", target: "birthdays" },
    { id: "events", label: "Events", icon: "events", kind: "view", target: "events" },
    { id: "adcenter", label: "Ad center", icon: "adcenter", kind: "view", target: "adcenter" },
    { id: "help", label: "Help & support", icon: "help", kind: "view", target: "help" },
    { id: "datasafety", label: "Data & Safety", icon: "datasafety", kind: "action", target: "datasafety" },
    { id: "addaccount", label: "Add account", icon: "addaccount", kind: "action", target: "addaccount" },
    { id: "logout", label: "Log out", icon: "logout", kind: "action", target: "logout" }
  ];

  // ---------- shared shell ----------

  function headerHTML(title) {
    const titleAttr = title === "Menu" ? ' data-i18n="menu.title"' : "";
    return `
      <header class="cma-header">
        <div class="cma-header-title">
          <span class="cma-green"${titleAttr}>${escape(title)}</span>
        </div>

        <div style="display:flex;align-items:center;gap:10px;">
          <button class="cma-icon-button"
            type="button" data-menu-action="search"
            aria-label="Search">
            ${Icons.search}
          </button>

          <button class="cma-icon-button"
            type="button" data-menu-action="home"
            aria-label="Close menu">
            ${Icons.close}
          </button>
        </div>
      </header>
    `;
  }

  function navHTML(activePage) {
    const items = [
      ["home", "Home", Icons.home],
      ["friends", "Friends", Icons.friends],
      ["reels", "Reels", Icons.reels],
      ["notifications", "Notification", Icons.notification],
      ["messaging", "Message", Icons.message]
    ];

    return `
      <nav class="cma-navigation" aria-label="Community navigation">
        ${items.map(function (item) {
          const i18nKey = item[0] === "messaging" ? "nav.message" : "nav." + item[0];
          return `
            <button class="cma-nav-item${item[0] === activePage ? " active" : ""}"
              type="button" data-cma-page="${item[0]}"
              aria-label="${item[1]}">
              <span class="cma-nav-icon">${item[2]}</span>
              <span data-i18n="${i18nKey}">${item[1]}</span>
            </button>
          `;
        }).join("")}
      </nav>
    `;
  }

  function emptyHTML(text) {
    return `
      <div class="cma-menu-empty">
        <p>${escape(text)}</p>
      </div>
    `;
  }

  function sectionHTML(title, inner) {
    return `
      <h2 class="cma-menu-section">${escape(title)}</h2>
      ${inner}
    `;
  }

  // Theme / Language tile-er label-e bortoman obostha dekhay.
  function dynamicTileLabel(id) {
    var L = window.neaaraLang;
    var tr = function (key) {
      return L ? L.t(key) : key;
    };
    if (id === "theme") {
      var dark = window.neaaraTheme && window.neaaraTheme.get
        ? window.neaaraTheme.get() === "dark"
        : document.documentElement.getAttribute("data-theme") === "dark";
      return tr("menu.theme") + " · " + (dark ? tr("theme.night") : tr("theme.day"));
    }
    if (id === "language") {
      var lang = L ? L.get() : "bn";
      return tr("menu.language") + " · " + (lang === "bn" ? "বাংলা" : "English");
    }
    if (id === "points") {
      var label = tr("menu.points");
      if (pointsBalance !== null && pointsBalance !== undefined) {
        var fmt = null;
        try {
          var CP = window.CMAPoints;
          if (CP && typeof CP.fmt === "function") fmt = CP.fmt(pointsBalance);
        } catch (error) {}
        label += " · " + (fmt !== null ? fmt : String(pointsBalance));
      }
      return label;
    }
    if (id === "install") {
      var upd = window.neaaraInstall &&
        typeof window.neaaraInstall.isUpdateAvailable === "function" &&
        window.neaaraInstall.isUpdateAvailable();
      return upd ? tr("menu.updateApp") : tr("menu.install");
    }
    return "";
  }

  function updateDynamicTileLabels(root) {
    var scope = root || document;
    ["theme", "language", "points", "install"].forEach(function (id) {
      var el = scope.querySelector('[data-menu-dynamic-label="' + id + '"]');
      if (el) el.textContent = dynamicTileLabel(id);
    });
    refreshPointsBalance(scope);
  }

  // Points tile-er label-e balance dekhay — profile-er Account
  // section-er motoi, CMAPoints.getBalance() diye. Balance na
  // pele tile shudhu "Points" dekhabe.
  async function refreshPointsBalance(root) {
    if (pointsBalanceLoading) return;
    pointsBalanceLoading = true;
    try {
      var CP = window.CMAPoints || null;
      if (!CP && window.CMAPointsReady) {
        var timeout = new Promise(function (resolve) {
          setTimeout(function () { resolve(null); }, 3000);
        });
        CP = await Promise.race([window.CMAPointsReady, timeout]);
      }
      if (!CP || typeof CP.getBalance !== "function") return;
      var balance = await CP.getBalance();
      if (balance === null || balance === undefined) return;
      pointsBalance = balance;
      var scope = root || document;
      var el = scope.querySelector('[data-menu-dynamic-label="points"]');
      if (el) el.textContent = dynamicTileLabel("points");
    } catch (error) {
      // Balance na pele tile shudhu "Points" dekhabe.
    } finally {
      pointsBalanceLoading = false;
    }
  }

  // ---------- menu home ----------

  async function renderMenuHome(content) {
    const me = getUser();
    let profile = null;

    if (me && db) {
      try {
        const { data } = await db
          .from("cma_community_profiles")
          .select("user_id,full_name,username,avatar_url")
          .eq("user_id", me.id)
          .maybeSingle();
        profile = data || null;
      } catch (error) {
        console.error("Menu profile:", error);
      }
    }

    const name = personName(profile, (me && me.email) || "Neaara user");
    const username = profile && profile.username
      ? "@" + profile.username
      : (me && me.email ? me.email : "");

    // Installed PWA-te Install tile dekhabe na — kintu
    // installed app-e notun version thakle "Update" tile
    // dekhabe (neaara-install.js check kore).
    const tiles = TILES.filter(function (tile) {
      if (tile.id === "install" &&
          window.neaaraInstall &&
          typeof window.neaaraInstall.isInstalled === "function" &&
          window.neaaraInstall.isInstalled() &&
          !(typeof window.neaaraInstall.isUpdateAvailable === "function" &&
            window.neaaraInstall.isUpdateAvailable())) {
        return false;
      }
      return true;
    }).map(function (tile) {
      const attr = tile.kind === "page"
        ? `data-cma-page="${tile.target}"`
        : tile.kind === "view"
          ? `data-menu-view="${tile.target}"`
          : `data-menu-action="${tile.target}"`;
      if (tile.id === "theme" || tile.id === "language" || tile.id === "points" || tile.id === "install") {
        const idAttr = tile.id === "theme" ? ` id="themeBtn"` : "";
        return `
          <button class="cma-menu-tile" type="button"${idAttr} ${attr}>
            <span class="cma-menu-tile-icon">${Icons[tile.icon]}</span>
            <span class="cma-menu-tile-label" data-menu-dynamic-label="${tile.id}">${escape(dynamicTileLabel(tile.id))}</span>
          </button>
        `;
      }
      const i18nKey = "menu." + tile.id.replace(/-([a-z])/g, function (m, c) {
        return c.toUpperCase();
      });
      return `
        <button class="cma-menu-tile" type="button" ${attr}>
          <span class="cma-menu-tile-icon">${Icons[tile.icon]}</span>
          <span class="cma-menu-tile-label" data-i18n="${i18nKey}">${escape(tile.label)}</span>
        </button>
      `;
    }).join("");

    content.innerHTML = `
      <div class="cma-menu-profile">
        ${avatarHTML(profile, name)}
        <div class="cma-menu-profile-info">
          <div class="cma-menu-profile-name">${escape(name)}</div>
          ${username ? `<div class="cma-menu-profile-sub">${escape(username)}</div>` : ""}
          <button class="cma-menu-profile-link" type="button"
            data-cma-page="profile"
            data-i18n="menu.viewProfile">
            View your profile
          </button>
        </div>
      </div>

      <div class="cma-menu-grid">${tiles}</div>
    `;
  }

  // ---------- render entry ----------

  function bindEvents(root) {
    if (!root || root.dataset.cmaMenuBound === "true") return;
    root.dataset.cmaMenuBound = "true";

    root.addEventListener("click", async function (event) {
      const viewButton = event.target.closest("[data-menu-view]");
      if (viewButton) {
        event.preventDefault();
        openView(viewButton.dataset.menuView || null);
        return;
      }

      const actionButton = event.target.closest("[data-menu-action]");
      if (actionButton) {
        event.preventDefault();
        await handleMenuAction(actionButton.dataset.menuAction);
        return;
      }

      const profileButton = event.target.closest("[data-menu-open-profile]");
      if (profileButton) {
        event.preventDefault();
        go("profile", profileButton.dataset.menuOpenProfile || null);
        return;
      }

      const photoButton = event.target.closest("[data-menu-photo]");
      if (photoButton) {
        event.preventDefault();
        const url = safeImage(photoButton.dataset.menuPhoto);
        if (url && Core && Core.openPhotoViewer) {
          Core.openPhotoViewer(url, "Photo");
        }
        return;
      }
    });

    root.addEventListener("submit", async function (event) {
      const form = event.target.closest("[data-menu-form]");
      if (!form) return;
      event.preventDefault();
      await handleMenuForm(form);
    });

    // Theme/Language bodle gele tile-er label-e obostha update hobe.
    if (!themeLangListenersBound) {
      themeLangListenersBound = true;
      window.addEventListener("neaara-theme-change", function () {
        updateDynamicTileLabels(lastRoot);
      });
      window.addEventListener("neaara-lang-change", function () {
        updateDynamicTileLabels(lastRoot);
      });
    }
  }

  function ensureFeedEvents(root) {
    // Feed-er delegated handler ([data-cma-page] / [data-cma-action])
    // menu page-eo dorkar — Home theke na eshe shorashori
    // ?page=community-menu khulleo jeno nav kaj kore.
    try {
      const feed = window.CMACommunityFeed;
      if (feed && typeof feed.bindEvents === "function") {
        feed.bindEvents(root);
      }
    } catch (error) {
      console.warn("Menu feed events:", error);
    }
  }

  async function handleMenuAction(action) {
    if (action === "search") {
      window.dispatchEvent(new CustomEvent("cma:open-search"));
    } else if (action === "home") {
      go("home");
    } else if (action === "ai") {
      openAiThread();
    } else if (action === "theme") {
      // Toggle theme.js kore (#themeBtn click handler);
      // neaara-theme-change event-e label update hobe.
      updateDynamicTileLabels(lastRoot);
    } else if (action === "language") {
      if (window.neaaraLang && typeof window.neaaraLang.openChooser === "function") {
        window.neaaraLang.openChooser();
      }
    } else if (action === "points") {
      // Menu Points tile: profile-er Redeem button-er motoi
      // account.js-er redeem page khole (notun system na).
      if (typeof window.renderRedeemPage === "function") {
        window.renderRedeemPage(getUser());
      }
    } else if (action === "invite") {
      await doInvite();
    } else if (action === "install") {
      // PWA Install: native prompt (thakle) naile
      // manual steps-er sheet (neaara-install.js).
      if (window.neaaraInstall &&
          typeof window.neaaraInstall.prompt === "function") {
        window.neaaraInstall.prompt();
      } else {
        showNotice("Install option-ta load hoy nai — page-ta reload koro.", "error");
      }
    } else if (action === "datasafety") {
      // Data Saver / Safety / Interest settings panel
      // (neaara-top5.js) — floating button-er bodle menu tile.
      if (window.NeaaraTop5 &&
          typeof window.NeaaraTop5.openSettings === "function") {
        window.NeaaraTop5.openSettings();
      } else {
        showNotice("Settings load hoy nai — page-ta reload koro.", "error");
      }
    } else if (action === "logout") {
      await doLogout();
    } else if (action === "addaccount") {
      await doAddAccount();
    }
  }

  async function render(root, view) {
    root = root || (Core && Core.getRoot
      ? Core.getRoot()
      : document.getElementById("pageContent"));
    if (!root) return;

    lastRoot = root;
    currentView = VIEWS.indexOf(view) !== -1 ? view : null;

    bindEvents(root);
    ensureFeedEvents(root);

    const title = currentView ? VIEW_TITLES[currentView] : "Menu";

    root.innerHTML = `
      <main class="cma-community">
        ${headerHTML(title)}
        ${navHTML(currentView ? null : "home")}
        <div class="cma-menu">
          ${currentView ? `<button class="cma-menu-crumb" type="button" data-menu-view="">‹ Menu</button>` : ""}
          <div id="cmaMenuContent">
            <div class="cma-menu-empty"><p>Loading...</p></div>
          </div>
        </div>
      </main>
    `;

    const content = root.querySelector("#cmaMenuContent");
    if (!content) return;

    try {
      if (!currentView) {
        await renderMenuHome(content);
      } else {
        await renderView(content, currentView);
      }
    } catch (error) {
      console.error("Menu render error:", error);
      content.innerHTML = emptyHTML(
        "Something went wrong. Please try again."
      );
    }

    if (!currentView) {
      // Points tile-er label-e balance dekhabe.
      refreshPointsBalance(content);
    }
  }

  // ---------- shared post rows ----------

  const REACTION_EMOJI = {
    like: "👍",
    love: "❤️",
    haha: "😄",
    wow: "😮",
    sad: "😢",
    angry: "😠"
  };

  function postRowHTML(post, author, badge) {
    const authorName = personName(author, "Neaara user");
    const image = safeImage(post.image_url);
    return `
      <article class="cma-menu-post">
        <div class="cma-menu-post-head">
          <button class="cma-menu-person" type="button"
            data-menu-open-profile="${escape(post.user_id)}">
            ${avatarHTML(author, authorName)}
            <span class="cma-menu-person-name">${escape(authorName)}</span>
          </button>
          <span class="cma-menu-date">${escape(formatTime(post.created_at))}</span>
        </div>
        ${badge ? `<div class="cma-menu-badge">${escape(badge)}</div>` : ""}
        ${post.content ? `<p class="cma-menu-post-text">${escape(post.content)}</p>` : ""}
        ${image ? `
          <button class="cma-menu-thumb" type="button"
            data-menu-photo="${image}" aria-label="View photo">
            <img src="${image}" alt="" loading="lazy">
          </button>
        ` : ""}
      </article>
    `;
  }

  // ---------- Saved (je post-e tumi react korecho) ----------

  async function renderSaved(content) {
    const me = getUser();
    if (!me || !db) {
      content.innerHTML = emptyHTML("Please login first.");
      return;
    }

    const { data: reacts, error: reactsError } = await db
      .from("cma_community_reactions")
      .select("post_id,reaction_type,created_at")
      .eq("user_id", me.id)
      .order("created_at", { ascending: false })
      .limit(50);

    if (reactsError) throw reactsError;

    const ids = [...new Set((reacts || []).map(function (r) { return r.post_id; }))];
    if (!ids.length) {
      content.innerHTML = emptyHTML(
        "You have no saved posts yet. React to a post and it will show here."
      );
      return;
    }

    const reactionByPost = {};
    (reacts || []).forEach(function (r) {
      if (!reactionByPost[r.post_id]) reactionByPost[r.post_id] = r.reaction_type;
    });

    const { data: posts, error: postsError } = await db
      .from("cma_community_posts")
      .select("id,user_id,content,image_url,media_type,created_at")
      .in("id", ids);

    if (postsError) throw postsError;

    const byId = {};
    (posts || []).forEach(function (p) { byId[p.id] = p; });
    const ordered = ids
      .map(function (id) { return byId[id]; })
      .filter(Boolean);

    const authors = await loadProfiles(ordered.map(function (p) { return p.user_id; }));

    content.innerHTML = sectionHTML(
      "Saved posts (" + ordered.length + ")",
      ordered.map(function (p) {
        const type = reactionByPost[p.id];
        const badge = type
          ? "You reacted " + (REACTION_EMOJI[type] || type)
          : "";
        return postRowHTML(p, authors[p.user_id], badge);
      }).join("") ||
      emptyHTML("No saved posts found.")
    );
  }

  // ---------- Memories (nijer purano post) ----------

  async function renderMemories(content) {
    const me = getUser();
    if (!me || !db) {
      content.innerHTML = emptyHTML("Please login first.");
      return;
    }

    const { data: posts, error } = await db
      .from("cma_community_posts")
      .select("id,user_id,content,image_url,media_type,created_at")
      .eq("user_id", me.id)
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) throw error;

    const list = posts || [];
    if (!list.length) {
      content.innerHTML = emptyHTML(
        "You have no posts yet. Your older posts will show here as memories."
      );
      return;
    }

    const now = new Date();
    const onThisDay = list.filter(function (p) {
      const d = new Date(p.created_at);
      return d.getMonth() === now.getMonth() &&
        d.getDate() === now.getDate() &&
        d.getFullYear() !== now.getFullYear();
    });

    const author = { full_name: "You" };

    let html = "";
    if (onThisDay.length) {
      html += sectionHTML(
        "On this day",
        onThisDay.map(function (p) {
          const years = now.getFullYear() - new Date(p.created_at).getFullYear();
          return postRowHTML(p, author, years + (years === 1 ? " year" : " years") + " ago");
        }).join("")
      );
    }

    html += sectionHTML(
      "All my posts (" + list.length + ")",
      list.map(function (p) {
        return postRowHTML(p, author, "");
      }).join("")
    );

    content.innerHTML = html;
  }

  // ---------- Birthdays (porer 31 din) ----------

  async function renderBirthdays(content) {
    if (!db) {
      content.innerHTML = emptyHTML("Please login first.");
      return;
    }

    const { data: profiles, error } = await db
      .from("cma_community_profiles")
      .select("user_id,full_name,username,avatar_url,date_of_birth")
      .not("date_of_birth", "is", null)
      .limit(200);

    if (error) throw error;

    const now = new Date();
    now.setHours(0, 0, 0, 0);

    const upcoming = (profiles || []).map(function (p) {
      const dob = new Date(p.date_of_birth + "T00:00:00");
      if (isNaN(dob.getTime())) return null;
      let next = new Date(now.getFullYear(), dob.getMonth(), dob.getDate());
      if (next < now) next = new Date(now.getFullYear() + 1, dob.getMonth(), dob.getDate());
      const days = Math.round((next - now) / 86400000);
      return { profile: p, dob: dob, next: next, days: days };
    }).filter(function (x) {
      return x && x.days <= 31;
    }).sort(function (a, b) {
      return a.days - b.days;
    });

    if (!upcoming.length) {
      content.innerHTML = emptyHTML(
        "No birthdays in the next 30 days."
      );
      return;
    }

    content.innerHTML = sectionHTML(
      "Upcoming birthdays (" + upcoming.length + ")",
      upcoming.map(function (x) {
        const p = x.profile;
        const name = personName(p, "Neaara user");
        const age = x.next.getFullYear() - x.dob.getFullYear();
        const when = x.days === 0
          ? "Today"
          : x.days === 1
            ? "Tomorrow"
            : "in " + x.days + " days";
        return `
          <button class="cma-menu-row" type="button"
            data-menu-open-profile="${escape(p.user_id)}">
            ${avatarHTML(p, name)}
            <span class="cma-menu-row-main">
              <span class="cma-menu-row-title">${escape(name)}</span>
              <span class="cma-menu-row-sub">
                ${escape(formatDate(x.next.toISOString().slice(0, 10)))} — turns ${age}
              </span>
            </span>
            <span class="cma-menu-row-side">${escape(when)}</span>
          </button>
        `;
      }).join("")
    );
  }

  // ---------- Help & support (ashol help page) ----------

  async function renderHelp(content) {
    content.innerHTML = `
      <div class="cma-menu-help">
        <h2 class="cma-menu-section">How Neaara works</h2>

        <h3>Home feed</h3>
        <p>Post, photo ba video share koro. Composer theke "What's on your mind?" likhe post koro — photo/video add kora jay.</p>

        <h3>Reels</h3>
        <p>Choto video dekho ar nijer video post koro. Video post korle seta Reels-e dekhabe.</p>

        <h3>Messages</h3>
        <p>Friends-der sathe chat koro. <strong>Neaara AI</strong> chat-e ache — jekono proshno korte parbe.</p>

        <h3>Points</h3>
        <p>Post, comment ar exam theke point pabe. Profile theke redeem korte parbe.</p>

        <h3>Account</h3>
        <p>Profile theke nijer photo, naam ar settings bodlate parbe. Log out korte Menu theke "Log out" dao.</p>

        <h2 class="cma-menu-section">Need more help?</h2>
        <p>Neaara AI ke jiggasha koro — o tomar proshner uttor dite parbe.</p>
        <button class="cma-menu-button" type="button"
          data-menu-action="ai">
          Ask Neaara AI
        </button>
      </div>
    `;
  }

  // ---------- Groups / Pages (list + create) ----------

  async function renderSimpleList(content, view) {
    const me = getUser();
    if (!me || !db) {
      content.innerHTML = emptyHTML("Please login first.");
      return;
    }

    const table = view === "groups" ? "cma_groups" : "cma_pages";
    const label = view === "groups" ? "group" : "page";
    const labelPlural = view === "groups" ? "Groups" : "Pages";

    const { data, error } = await db
      .from(table)
      .select("id,name,description,created_by,created_at")
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) throw error;

    const items = data || [];
    const creators = await loadProfiles(items.map(function (x) { return x.created_by; }));

    content.innerHTML = `
      <form class="cma-menu-form" data-menu-form="${view}">
        <h2 class="cma-menu-section">Create a ${label}</h2>
        <input class="cma-menu-input" type="text" name="name"
          maxlength="60" required
          placeholder="${labelPlural === "Groups" ? "Group" : "Page"} name">
        <textarea class="cma-menu-input" name="description"
          maxlength="200" rows="2"
          placeholder="About this ${label} (optional)"></textarea>
        <button class="cma-menu-button" type="submit">
          Create ${label}
        </button>
      </form>
      ${sectionHTML(
        labelPlural + " (" + items.length + ")",
        items.length
          ? items.map(function (x) {
              const creator = personName(creators[x.created_by], "Neaara user");
              return `
                <div class="cma-menu-card">
                  <div class="cma-menu-card-title">${escape(x.name)}</div>
                  ${x.description ? `<div class="cma-menu-card-text">${escape(x.description)}</div>` : ""}
                  <div class="cma-menu-card-meta">
                    Created by ${escape(creator)} • ${escape(formatTime(x.created_at))}
                  </div>
                </div>
              `;
            }).join("")
          : emptyHTML(
              "No " + labelPlural.toLowerCase() + " yet. Create the first one above."
            )
      )}
    `;
  }

  // ---------- Marketplace (list + create, photo soho) ----------

  async function uploadMarketplacePhoto(file, userId) {
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (!allowed.includes(file.type)) {
      throw new Error("Shudhu JPG, PNG ba WEBP photo deya jabe.");
    }
    if (file.size > 5 * 1024 * 1024) {
      throw new Error("Photo 5 MB-er beshi hote parbe na.");
    }
    const ext = (file.name.split(".").pop() || "jpg")
      .toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
    const path = userId + "/marketplace/" + Date.now() + "." + ext;
    const bucket = Core.BUCKET || "community-media";
    const { error: upErr } = await db.storage
      .from(bucket)
      .upload(path, file, { upsert: false, contentType: file.type });
    if (upErr) throw upErr;
    const { data: pub } = db.storage.from(bucket).getPublicUrl(path);
    const url = pub && pub.publicUrl ? pub.publicUrl : "";
    if (!url) throw new Error("Photo URL hoy nai.");
    return url;
  }

  function priceText(price) {
    const value = Number(price) || 0;
    if (value <= 0) return "Free";
    return "৳" + value.toLocaleString("en-US");
  }

  async function renderMarketplace(content) {
    const me = getUser();
    if (!me || !db) {
      content.innerHTML = emptyHTML("Please login first.");
      return;
    }

    const { data, error } = await db
      .from("cma_marketplace_items")
      .select("id,title,price,description,image_url,created_by,created_at")
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) throw error;

    const items = data || [];
    const creators = await loadProfiles(items.map(function (x) { return x.created_by; }));

    content.innerHTML = `
      <form class="cma-menu-form" data-menu-form="marketplace">
        <h2 class="cma-menu-section">Sell an item</h2>
        <input class="cma-menu-input" type="text" name="title"
          maxlength="80" required placeholder="Item title">
        <input class="cma-menu-input" type="number" name="price"
          min="0" step="1" placeholder="Price (৳) — 0 mane Free">
        <textarea class="cma-menu-input" name="description"
          maxlength="300" rows="2"
          placeholder="Description (optional)"></textarea>
        <label class="cma-menu-file-label">
          Photo (optional, JPG/PNG/WEBP, max 5 MB)
          <input type="file" name="photo"
            accept="image/jpeg,image/png,image/webp">
        </label>
        <button class="cma-menu-button" type="submit">
          Post item
        </button>
      </form>
      ${sectionHTML(
        "For sale (" + items.length + ")",
        items.length
          ? items.map(function (x) {
              const creator = personName(creators[x.created_by], "Neaara user");
              const image = safeImage(x.image_url);
              return `
                <div class="cma-menu-card cma-menu-card--item">
                  ${image ? `
                    <button class="cma-menu-thumb" type="button"
                      data-menu-photo="${image}" aria-label="View photo">
                      <img src="${image}" alt="" loading="lazy">
                    </button>
                  ` : ""}
                  <div class="cma-menu-card-title">${escape(x.title)}</div>
                  <div class="cma-menu-price">${escape(priceText(x.price))}</div>
                  ${x.description ? `<div class="cma-menu-card-text">${escape(x.description)}</div>` : ""}
                  <div class="cma-menu-card-meta">
                    Seller: ${escape(creator)} • ${escape(formatTime(x.created_at))}
                  </div>
                </div>
              `;
            }).join("")
          : emptyHTML(
              "Nothing for sale yet. Post the first item above."
            )
      )}
    `;
  }

  // ---------- Events (upcoming + create) ----------

  async function renderEvents(content) {
    const me = getUser();
    if (!me || !db) {
      content.innerHTML = emptyHTML("Please login first.");
      return;
    }

    const today = new Date().toISOString().slice(0, 10);

    const { data, error } = await db
      .from("cma_events")
      .select("id,title,event_date,description,created_by,created_at")
      .gte("event_date", today)
      .order("event_date", { ascending: true })
      .limit(50);

    if (error) throw error;

    const items = data || [];
    const creators = await loadProfiles(items.map(function (x) { return x.created_by; }));

    content.innerHTML = `
      <form class="cma-menu-form" data-menu-form="events">
        <h2 class="cma-menu-section">Create an event</h2>
        <input class="cma-menu-input" type="text" name="title"
          maxlength="80" required placeholder="Event title">
        <input class="cma-menu-input" type="date" name="event_date"
          required>
        <textarea class="cma-menu-input" name="description"
          maxlength="300" rows="2"
          placeholder="About this event (optional)"></textarea>
        <button class="cma-menu-button" type="submit">
          Create event
        </button>
      </form>
      ${sectionHTML(
        "Upcoming events (" + items.length + ")",
        items.length
          ? items.map(function (x) {
              const creator = personName(creators[x.created_by], "Neaara user");
              return `
                <div class="cma-menu-card">
                  <div class="cma-menu-card-title">${escape(x.title)}</div>
                  <div class="cma-menu-price">${escape(formatDate(x.event_date))}</div>
                  ${x.description ? `<div class="cma-menu-card-text">${escape(x.description)}</div>` : ""}
                  <div class="cma-menu-card-meta">
                    Created by ${escape(creator)} • ${escape(formatTime(x.created_at))}
                  </div>
                </div>
              `;
            }).join("")
          : emptyHTML(
              "No upcoming events. Create the first one above."
            )
      )}
    `;
  }

  // ---------- Ad center (promotion request — admin review) ----------

  async function renderAdCenter(content) {
    const me = getUser();
    if (!me || !db) {
      content.innerHTML = emptyHTML("Please login first.");
      return;
    }

    const { data, error } = await db
      .from("cma_ad_requests")
      .select("id,title,ad_text,budget,status,created_at")
      .eq("created_by", me.id)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) throw error;

    const items = data || [];

    content.innerHTML = `
      <form class="cma-menu-form" data-menu-form="adcenter">
        <h2 class="cma-menu-section">Create a promotion request</h2>
        <p class="cma-menu-note">
          Requests go to the Neaara admin for review. Eta ekhono
          chalu ad system na — admin approve korle pore jogajog korbe.
        </p>
        <input class="cma-menu-input" type="text" name="title"
          maxlength="80" required placeholder="Promotion title">
        <textarea class="cma-menu-input" name="ad_text"
          maxlength="300" rows="3" required
          placeholder="What do you want to promote?"></textarea>
        <input class="cma-menu-input" type="number" name="budget"
          min="0" step="1" placeholder="Budget (৳)">
        <button class="cma-menu-button" type="submit">
          Send request
        </button>
      </form>
      ${sectionHTML(
        "My requests (" + items.length + ")",
        items.length
          ? items.map(function (x) {
              return `
                <div class="cma-menu-card">
                  <div class="cma-menu-card-title">${escape(x.title)}</div>
                  <span class="cma-menu-status cma-menu-status--${escape(x.status || "pending")}">${escape(x.status || "pending")}</span>
                  ${x.ad_text ? `<div class="cma-menu-card-text">${escape(x.ad_text)}</div>` : ""}
                  <div class="cma-menu-card-meta">
                    Budget: ${escape(priceText(x.budget))} • ${escape(formatTime(x.created_at))}
                  </div>
                </div>
              `;
            }).join("")
          : emptyHTML(
              "No requests yet. Send your first promotion request above."
            )
      )}
    `;
  }

  // ---------- view dispatcher + forms ----------

  async function renderView(content, view) {
    if (view === "saved") return renderSaved(content);
    if (view === "memories") return renderMemories(content);
    if (view === "birthdays") return renderBirthdays(content);
    if (view === "help") return renderHelp(content);
    if (view === "groups" || view === "pages") return renderSimpleList(content, view);
    if (view === "marketplace") return renderMarketplace(content);
    if (view === "events") return renderEvents(content);
    if (view === "adcenter") return renderAdCenter(content);
    content.innerHTML = emptyHTML("Page not found.");
  }

  async function handleMenuForm(form) {
    const kind = form.dataset.menuForm;
    const me = getUser();
    if (!me || !db) {
      showNotice("Please login first.", "error");
      return;
    }

    const fd = new FormData(form);
    const text = function (name) {
      return String(fd.get(name) || "").trim();
    };
    const submitButton = form.querySelector("[type=submit]");
    if (submitButton) submitButton.disabled = true;

    try {
      if (kind === "groups" || kind === "pages") {
        const name = text("name");
        if (!name) throw new Error("Name deya lagbe.");
        const table = kind === "groups" ? "cma_groups" : "cma_pages";
        const { error } = await db.from(table).insert({
          name: name,
          description: text("description") || null,
          created_by: me.id
        });
        if (error) throw error;
        showNotice("Created.", "info");
      } else if (kind === "marketplace") {
        const title = text("title");
        if (!title) throw new Error("Title deya lagbe.");
        let imageUrl = null;
        const file = fd.get("photo");
        if (file && file.size > 0) {
          imageUrl = await uploadMarketplacePhoto(file, me.id);
        }
        const price = Number(text("price")) || 0;
        if (price < 0) throw new Error("Price 0 ba tar beshi hote hobe.");
        const { error } = await db.from("cma_marketplace_items").insert({
          title: title,
          price: price,
          description: text("description") || null,
          image_url: imageUrl,
          created_by: me.id
        });
        if (error) throw error;
        showNotice("Item posted.", "info");
      } else if (kind === "events") {
        const title = text("title");
        const eventDate = text("event_date");
        if (!title || !eventDate) throw new Error("Title ar date — duitai lagbe.");
        const { error } = await db.from("cma_events").insert({
          title: title,
          event_date: eventDate,
          description: text("description") || null,
          created_by: me.id
        });
        if (error) throw error;
        showNotice("Event created.", "info");
      } else if (kind === "adcenter") {
        const title = text("title");
        const adText = text("ad_text");
        if (!title || !adText) throw new Error("Title ar text — duitai lagbe.");
        const budget = Number(text("budget")) || 0;
        if (budget < 0) throw new Error("Budget 0 ba tar beshi hote hobe.");
        const { error } = await db.from("cma_ad_requests").insert({
          title: title,
          ad_text: adText,
          budget: budget,
          created_by: me.id
        });
        if (error) throw error;
        showNotice("Request sent for admin review.", "info");
      } else {
        throw new Error("Unknown form.");
      }

      form.reset();
      if (lastRoot && currentView) {
        const content = lastRoot.querySelector("#cmaMenuContent");
        if (content) await renderView(content, currentView);
      }
    } catch (error) {
      console.error("Menu form error:", error);
      showNotice(error && error.message ? error.message : "Could not save.", "error");
    } finally {
      if (submitButton) submitButton.disabled = false;
    }
  }

  // ---------- export ----------

  window.CMACommunityMenu = {
    render: render
  };
})();
