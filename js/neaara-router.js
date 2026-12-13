// ==================================================
// NEAARA
// COMMUNITY MODULE LOADER + MAIN ROUTER
// Community-only: the app opens straight to the
// Community feed. No Home / Exam / Ranking /
// Guide / Video pages exist in this app.
// ==================================================

const CMA_COMMUNITY_ROUTES = {
  "community": "home",
  "community-home": "home",
  "community-profile": "profile",
  "community-friends": "friends",
  "community-creator": "creator",
  "community-notifications": "notifications",
  "community-search": "search",
  "community-messaging": "messaging",
  "community-menu": "menu",
  "community-sound": "sound"
};

const CMA_COMMUNITY_URLS = {
  home: "community",
  profile: "community-profile",
  friends: "community-friends",
  creator: "community-creator",
  notifications: "community-notifications",
  search: "community-search",
  messaging: "community-messaging",
  menu: "community-menu",
  sound: "community-sound"
};

const CMA_COMMUNITY_FILES = [
  "js/cma-community/cma-community-core.js",
  "js/cma-community/cma-community-feed.js",
  "js/cma-community/cma-community-profile.js",
  "js/cma-community/cma-community-friends.js",
  "js/cma-community/cma-community-search.js",
  "js/cma-community/cma-community-notifications.js",
  "js/cma-community/cma-community-creator.js",
  "js/cma-community/cma-community-sounds.js",
  "js/cma-community/cma-community-video.js",
  "js/cma-community/cma-community-main.js",
  "js/cma-community/cma-community-menu.js"
];

let cmaCommunityLoadPromise = null;
const cmaCommunityScriptPromises = {};

// prottek navigation-er alada revision
let cmaNavigationRevision = 0;

// Page transition direction: "fwd" (dan theke slide-in) / "back" (bam theke)
let cmaNavDirection = "fwd";
let cmaNavIndex = 0;
let cmaHasNavigated = false;
try { cmaNavIndex = (history.state && history.state.cmaIdx) || 0; } catch (e) {}

function getCommunityModuleName(src) {
  const names = {
    "cma-community-core.js": "CMACommunityCore",
    "cma-community-feed.js": "CMACommunityFeed",
    "cma-community-profile.js": "CMACommunityProfile",
    "cma-community-friends.js": "CMACommunityFriends",
    "cma-community-search.js": "CMACommunitySearch",
    "cma-community-notifications.js": "CMACommunityNotifications",
    "cma-community-creator.js": "CMACommunityCreator",
    "cma-community-sounds.js": "CMACommunitySounds",
    "cma-community-video.js": "CMACommunityVideo",
    "cma-community-messaging.js": "CMACommunityMessaging",
    "cma-community-menu.js": "CMACommunityMenu",
    "cma-community-main.js": "CMACommunityMain"
  };

  return names[src.split("/").pop()] || null;
}

function validateCommunityModule(src) {
  const moduleName = getCommunityModuleName(src);

  if (!moduleName) {
    throw new Error("Unknown Community module: " + src);
  }

  if (!window[moduleName] || typeof window[moduleName] !== "object") {
    throw new Error(
      "Community module did not initialize correctly: " + moduleName
    );
  }

  return true;
}

function loadCommunityModules() {
  if (cmaCommunityLoadPromise) {
    return cmaCommunityLoadPromise;
  }

  // Shob file eksathe download hoy (parallel), kintu async=false
  // bole execute hobe list-er order-ei — load onek fast.
  cmaCommunityLoadPromise = Promise.all(
    CMA_COMMUNITY_FILES.map(src => loadCommunityFile(src))
  ).catch(error => {
    cmaCommunityLoadPromise = null;
    throw error;
  });

  return cmaCommunityLoadPromise;
}

function loadCommunityFile(src) {
  const moduleName = getCommunityModuleName(src);

  if (!moduleName) {
    return Promise.reject(
      new Error("Unknown Community module: " + src)
    );
  }

  // age thekei module toiri thakle seti jachai kore bebohar
  if (window[moduleName] && typeof window[moduleName] === "object") {
    return Promise.resolve(true);
  }

  if (cmaCommunityScriptPromises[src]) {
    return cmaCommunityScriptPromises[src];
  }

  const existing = Array.from(document.scripts).find(script => {
    if (!script.src) return false;

    try {
      return new URL(
        script.src,
        window.location.href
      ).pathname.endsWith(src);
    } catch (error) {
      return script.src.endsWith(src);
    }
  });

  // Module toiri na hole purono script soriye notun kore load
  let script = existing;

  if (script) {
    script.remove();
    script = null;
  }

  const promise = new Promise((resolve, reject) => {
    if (!script) {
      script = document.createElement("script");
      script.src = src + "?v=20261213-ai3";
      script.async = false;
      script.dataset.cmaCommunityModule = "true";
    }

    let finished = false;

    const cleanup = () => {
      script.removeEventListener("load", onLoad);
      script.removeEventListener("error", onError);
    };

    const onLoad = () => {
      if (finished) return;
      finished = true;

      cleanup();

      try {
        validateCommunityModule(src);
        script.dataset.cmaLoaded = "true";
        resolve(true);
      } catch (error) {
        delete cmaCommunityScriptPromises[src];
        reject(error);
      }
    };

    const onError = () => {
      if (finished) return;
      finished = true;

      cleanup();
      delete cmaCommunityScriptPromises[src];

      reject(
        new Error("Failed to load Community module: " + src)
      );
    };

    script.addEventListener("load", onLoad);
    script.addEventListener("error", onError);

    if (!script.isConnected) {
      document.head.appendChild(script);
    }
  });

  cmaCommunityScriptPromises[src] = promise;
  return promise;
}

// Neaara AI core (js/neaara-ai-core.js) — headless chat logic used by
// the pinned Neaara AI conversation in Messages. Loaded lazily with
// the messaging module; Messages still works without it (the AI row
// simply does not appear).
let neaaraAiCorePromise = null;
function loadNeaaraAiCore() {
  if (window.NeaaraAI) return Promise.resolve(true);
  if (neaaraAiCorePromise) return neaaraAiCorePromise;

  neaaraAiCorePromise = new Promise(function (resolve, reject) {
    const script = document.createElement("script");
    script.src = "js/neaara-ai-core.js?v=20261213-ai3";
    script.async = false;

    script.addEventListener("load", function () {
      if (window.NeaaraAI) {
        resolve(true);
      } else {
        neaaraAiCorePromise = null;
        reject(new Error("Neaara AI core did not initialize."));
      }
    });

    script.addEventListener("error", function () {
      neaaraAiCorePromise = null;
      reject(new Error("Failed to load Neaara AI core."));
    });

    document.head.appendChild(script);
  });

  return neaaraAiCorePromise;
}


// ==================================================
// FACEBOOK-STYLE PAGE TRANSITION + SKELETON
// ==================================================

let cmaSkeletonEl = null;
let cmaSkeletonTimer = null;
let cmaSkeletonHideTimer = null;

function cmaEnsureSkeleton() {
  if (cmaSkeletonEl) return cmaSkeletonEl;
  const inner = document.getElementById("innerPage");
  if (!inner) return null;
  const sk = document.createElement("div");
  sk.id = "cmaPageSkeleton";
  sk.setAttribute("aria-hidden", "true");
  sk.innerHTML =
    '<div class="cma-sk-wrap">' +
      '<div class="cma-sk cma-sk-banner"></div>' +
      '<div class="cma-sk cma-sk-line" style="width:56%"></div>' +
      '<div class="cma-sk cma-sk-line" style="width:82%"></div>' +
      '<div class="cma-sk-card"><div class="cma-sk cma-sk-img"></div>' +
        '<div class="cma-sk cma-sk-line" style="width:72%"></div>' +
        '<div class="cma-sk cma-sk-line" style="width:48%"></div></div>' +
      '<div class="cma-sk-card"><div class="cma-sk cma-sk-img"></div>' +
        '<div class="cma-sk cma-sk-line" style="width:64%"></div>' +
        '<div class="cma-sk cma-sk-line" style="width:40%"></div></div>' +
    '</div>';
  inner.appendChild(sk);
  cmaSkeletonEl = sk;
  return sk;
}

function cmaShowSkeleton() {
  const sk = cmaEnsureSkeleton();
  if (!sk) return;
  if (cmaSkeletonHideTimer) { clearTimeout(cmaSkeletonHideTimer); cmaSkeletonHideTimer = null; }
  sk.classList.remove("cma-sk-hide");
  sk.style.display = "block";
  if (cmaSkeletonTimer) clearTimeout(cmaSkeletonTimer);
  // Safety: kono renderer content na dileo 6s-er beshi skeleton thakbe na
  cmaSkeletonTimer = setTimeout(cmaHideSkeleton, 6000);
}

function cmaHideSkeleton() {
  if (cmaSkeletonTimer) { clearTimeout(cmaSkeletonTimer); cmaSkeletonTimer = null; }
  const sk = cmaSkeletonEl;
  if (!sk || sk.style.display === "none") return;
  sk.classList.add("cma-sk-hide");
  if (cmaSkeletonHideTimer) clearTimeout(cmaSkeletonHideTimer);
  cmaSkeletonHideTimer = setTimeout(function () {
    sk.style.display = "none";
    sk.classList.remove("cma-sk-hide");
  }, 180);
}

// Ashol content elei skeleton sorbe — prottek renderer-e
// alada kore code na boshiye ekbar observer diyei hobe.
(function cmaWatchPageContent() {
  const pc = document.getElementById("pageContent");
  if (!pc || typeof MutationObserver === "undefined") return;
  new MutationObserver(function () {
    if (pc.childElementCount > 0) cmaHideSkeleton();
  }).observe(pc, { childList: true });
})();

// Slide-in animation: class khule abar lagale prottek bar cholbe.
function cmaAnimatePage(el, dir) {
  if (!el) return;
  el.classList.remove("cma-anim-fwd", "cma-anim-back");
  void el.offsetWidth;
  el.classList.add(dir === "back" ? "cma-anim-back" : "cma-anim-fwd");
  const done = function () {
    el.classList.remove("cma-anim-fwd", "cma-anim-back");
    el.removeEventListener("animationend", done);
  };
  el.addEventListener("animationend", done);
  setTimeout(done, 450);
}

// openPage theke daka hoy: skeleton + slide ekshathe.
function cmaStartPageTransition() {
  const dir = cmaNavDirection;
  cmaNavDirection = "fwd";
  const inner = document.getElementById("innerPage");
  cmaAnimatePage(inner, dir);
  cmaShowSkeleton();
}


// ==================================================
// COMMUNITY PAGE RENDERING
// ==================================================

function clearContent() {
  const pc = document.getElementById("pageContent");
  if (pc) pc.innerHTML = "";
}

function showNotFound() {
  const root = document.getElementById("pageContent");
  if (!root) return;
  root.innerHTML = `
    <div class="cma-community">
      <div style="padding:30px 16px;text-align:center;">
        <h3>Page not found</h3>
        <p><a href="?">Back to Neaara</a></p>
      </div>
    </div>
  `;
}

function showCommunityError(root, message) {
  if (!root) return;

  root.innerHTML = `
    <div class="cma-community">
      <div style="
        padding:30px 16px;
        text-align:center;
        color:#A8C0CE;
      ">
        <h3 style="color:#FFFFFF;">Community could not load</h3>
        <p>${message}</p>
      </div>
    </div>
  `;
}

// ==================================================
// TOP BAR (header + navigation) for Friends,
// Creator Panel and Notifications pages
// ==================================================

const CMA_TOPBAR_ICONS = {
  home: `<svg viewBox="0 0 24 24"><path d="m3 10 9-7 9 7M5 9v12h14V9M9 21v-7h6v7"/></svg>`,
  profile: `<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>`,
  friends: `<svg viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  creator: `<svg viewBox="0 0 24 24"><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="5" rx="1.5"/><rect x="13" y="10" width="8" height="11" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/></svg>`,
  notifications: `<svg viewBox="0 0 24 24"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>`,
  reels: `<svg viewBox="0 0 24 24"><rect x="2.5" y="2.5" width="19" height="19" rx="5"/><path d="M10 8.75v6.5l5.5-3.25z" fill="currentColor" stroke="none"/></svg>`,
  message: `<svg viewBox="0 0 24 24"><path d="M21 11.5a8.5 8.5 0 0 1-12.2 7.7L3 21l1.8-5.2A8.5 8.5 0 1 1 21 11.5Z"/><path d="M8 11h8M8 15h5"/></svg>`,
  menu: `<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg>`,
  search: `<svg viewBox="0 0 24 24"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg>`
};

function cmaInsertTopBar(root, activePage) {
  if (!root) return;

  const old = root.querySelector("[data-cma-topbar]");
  if (old) old.remove();

  const items = [
    ["home", "Home"],
    ["friends", "Friends"],
    ["reels", "Reels"],
    ["notifications", "Notification"],
    ["messaging", "Message"]
  ];

  const navHtml = items.map(function (item) {
    const key = item[0];
    const label = item[1];
    const active = key === activePage ? " active" : "";

    return `
      <button class="cma-nav-item${active}"
        type="button" data-cma-topbar-page="${key}">
        <span class="cma-nav-icon">${CMA_TOPBAR_ICONS[key]}</span>
        <span data-i18n="${key === "messaging" ? "nav.message" : "nav." + key}">${label}</span>
      </button>
    `;
  }).join("");

  root.insertAdjacentHTML("afterbegin", `
    <div class="cma-community" data-cma-topbar
      style="min-height:0;padding-bottom:0;">

      <header class="cma-header">
        <a href="?" class="cma-header-title"
            style="color:inherit;text-decoration:none;"
            aria-label="Back to main page">
          <span class="cma-green">Neaara</span>
        </a>

        <div style="display:flex;align-items:center;gap:10px;">
          <button class="cma-icon-button" type="button"
            data-cma-topbar-search aria-label="Search">
            ${CMA_TOPBAR_ICONS.search}
          </button>

          <button class="cma-icon-button" type="button"
            data-cma-topbar-menu aria-label="Menu">
            ${CMA_TOPBAR_ICONS.menu}
          </button>
        </div>
      </header>

      <nav class="cma-navigation">${navHtml}</nav>

    </div>
  `);

  if (root.dataset.cmaTopbarBound === "true") return;
  root.dataset.cmaTopbarBound = "true";

  root.addEventListener("click", function (event) {
    const pageButton = event.target.closest("[data-cma-topbar-page]");

    if (pageButton) {
      window.dispatchEvent(new CustomEvent("cma:navigate", {
        detail: { page: pageButton.dataset.cmaTopbarPage }
      }));
      return;
    }

    if (event.target.closest("[data-cma-topbar-search]")) {
      window.dispatchEvent(new CustomEvent("cma:open-search"));
    }

    if (event.target.closest("[data-cma-topbar-menu]")) {
      window.dispatchEvent(new CustomEvent("cma:navigate", {
        detail: { page: "menu" }
      }));
    }
  });
}

async function renderCommunitySection(
  page,
  targetUserId = null,
  navigationRevision = cmaNavigationRevision
) {
  const root = document.getElementById("pageContent");
  if (!root) return;

  try {
    await loadCommunityModules();

    // opekkhar shomoy onno page khola hole purono render bondho
    if (navigationRevision !== cmaNavigationRevision) return;

    if (page === "messaging") {
      await loadCommunityFile(
        "js/cma-community/cma-community-messaging.js"
      );

      if (navigationRevision !== cmaNavigationRevision) return;

      // Neaara AI core: Messages-er pinned AI conversation-er jonno.
      // Na load holeo Messages cholbe — AI row shudhu dekhabe na.
      try { await loadNeaaraAiCore(); } catch (e) {
        console.warn("Neaara AI unavailable:", e);
      }

      if (navigationRevision !== cmaNavigationRevision) return;
    }

    if (page === "home") {
      if (typeof window.renderCommunityPage !== "function") {
        throw new Error("Community homepage renderer not found.");
      }

      await window.renderCommunityPage();

      if (navigationRevision !== cmaNavigationRevision) return;
      return;
    }

    const moduleMap = {
      profile: window.CMACommunityProfile,
      friends: window.CMACommunityFriends,
      creator: window.CMACommunityCreator,
      notifications: window.CMACommunityNotifications,
      search: window.CMACommunitySearch,
      messaging: window.CMACommunityMessaging,
      menu: window.CMACommunityMenu,
      sound: window.CMACommunitySounds
    };

    const selectedModule = moduleMap[page];

    if (!selectedModule) {
      throw new Error("Community module is missing: " + page);
    }

    // jesob module ekhono toiri hoy ni, tader jonno placeholder
    if (typeof selectedModule.render !== "function") {
      const titles = {
        profile: "Profile",
        friends: "Friends",
        creator: "Creator Panel",
        notifications: "Notifications",
        search: "Search",
        messaging: "Messages",
        menu: "Menu",
        sound: "Sound"
      };

      if (navigationRevision !== cmaNavigationRevision) return;

      root.innerHTML = `
        <div class="cma-community">
          <div style="
            padding:30px 16px;
            text-align:center;
            color:#A8C0CE;
          ">
            <h3 style="color:#FFFFFF;">
              ${titles[page] || "Community"}
            </h3>
            <p>This section is not available yet.</p>
          </div>
        </div>
      `;
      return;
    }

    if (page === "profile") {
      await selectedModule.render(root, targetUserId);
    } else if (page === "menu") {
      const view = new URLSearchParams(
        window.location.search
      ).get("view");
      await selectedModule.render(root, view);
    } else {
      await selectedModule.render(root);
    }

    // Render cholar shomoy onno page-e gele stale result upekkha
    if (navigationRevision !== cmaNavigationRevision) return;

    // Friends, Creator Panel and Notifications: show header + navigation
    if (["friends", "creator", "notifications"].includes(page)) {
      cmaInsertTopBar(root, page);
    }

  } catch (error) {
    console.error("Community section error:", error);

    if (navigationRevision !== cmaNavigationRevision) return;

    showCommunityError(
      root,
      "Please refresh the page and try again."
    );
  }
}


// ==================================================
// COMMUNITY NAVIGATION
// ==================================================

function navigateCommunity(
  page,
  updateHistory = true,
  targetUserId = null,
  view = null
) {
  const allowedPages = [
    "home",
    "profile",
    "friends",
    "creator",
    "notifications",
    "search",
    "messaging",
    "menu",
    "sound"
  ];

  if (!allowedPages.includes(page)) return;

  const urlPage = CMA_COMMUNITY_URLS[page];
  if (!urlPage) return;

  if (updateHistory) {
    const params = new URLSearchParams(
      window.location.search
    );

    params.set("page", urlPage);

    if (page === "profile" && targetUserId) {
      params.set("userId", targetUserId);
    } else {
      params.delete("userId");
    }

    // Sound page: soundId URL-e thake (profile-er userId-er moto).
    if (page === "sound" && targetUserId) {
      params.set("soundId", targetUserId);
    } else {
      params.delete("soundId");
    }

    // Menu view (jemon "marketplace"): shudhu menu-te gele ar
    // view dile URL-e boshe; onno shob navigation-e muche jay,
    // jate purono view pore vul kore abar na khole.
    if (page === "menu" && view) {
      params.set("view", view);
    } else {
      params.delete("view");
    }

    const newUrl = "?" + params.toString();

    if (window.location.search !== newUrl) {
      history.pushState({}, "", newUrl);
    }
  }

  openPage(urlPage);
}


// ==================================================
// COMMUNITY EVENT LISTENERS
// ==================================================

const cmaHandledCommunityEvents = new WeakSet();

function handleCMACommunityNavigate(event) {
  if (!event || cmaHandledCommunityEvents.has(event)) {
    return;
  }

  cmaHandledCommunityEvents.add(event);

  const detail = event.detail || {};

  const page = typeof detail === "string"
    ? detail
    : detail.page;

  const targetUserId = typeof detail === "object"
    ? (detail.userId || detail.targetUserId || null)
    : null;

  // Menu view (jemon "marketplace"): cma:navigate-er detail-e
  // view thakle seta URL-e likhte hoy — openPage menu-r view
  // shudhu URL thekei pore, event theke na.
  const targetView = typeof detail === "object"
    && typeof detail.view === "string"
    && detail.view
    ? detail.view
    : null;

  if (!page) return;

  const normalizedPage = CMA_COMMUNITY_ROUTES[page] || page;

  navigateCommunity(
    normalizedPage,
    true,
    targetUserId,
    targetView
  );
}

function handleCMACommunitySearch(event) {
  if (!event || cmaHandledCommunityEvents.has(event)) {
    return;
  }

  cmaHandledCommunityEvents.add(event);

  navigateCommunity("search");
}

// Document ebong Window — dui jaygar event grohon
if (!window.cmaRouterEventsBound) {
  window.cmaRouterEventsBound = true;

  document.addEventListener(
    "cma:navigate",
    handleCMACommunityNavigate
  );

  window.addEventListener(
    "cma:navigate",
    handleCMACommunityNavigate
  );

  document.addEventListener(
    "cma:open-search",
    handleCMACommunitySearch
  );

  window.addEventListener(
    "cma:open-search",
    handleCMACommunitySearch
  );
}

window.CMANavigateCommunity = navigateCommunity;


// ==================================================
// PAGE HEADERS (Neaara: shudhu body class + title)
// ==================================================

function updatePageHeaders(page) {
  const isCommunity = (
    page === "community" ||
    (page && page.startsWith("community-"))
  );

  document.body.classList.toggle(
    "community-active",
    !!isCommunity
  );
  document.body.classList.toggle(
    "community-messaging",
    page === "community-messaging"
  );

  document.title = "Neaara";
}


// ==================================================
// PAGE ROUTER
// ==================================================

// Student login check (session cached ba Supabase theke)
function cmaCheckStudentLogin() {
  if (window.cmaStudentSession) return Promise.resolve(true);

  const sb = window.cmaSupabase;
  if (!sb || !sb.auth) return Promise.resolve(false);

  return sb.auth.getSession().then(function (res) {
    const session = res && res.data && res.data.session;
    if (session) window.cmaStudentSession = session;
    return !!session;
  }).catch(function () {
    return false;
  });
}

function openPage(page) {
  if (!page || typeof page !== "string") {
    showNotFound();
    return;
  }

  // notun navigation shuru
  const navigationRevision = ++cmaNavigationRevision;

  // history.state-er cmaIdx sync rakho, jate popstate-e back/forward bojha jay.
  try { cmaNavIndex = (history.state && history.state.cmaIdx) || 0; } catch (e) {}
  cmaHasNavigated = true;

  const innerPageElement = document.getElementById("innerPage");

  if (!innerPageElement) {
    console.error("Router: Required page elements are missing.");
    return;
  }

  if (page !== "account" && !CMA_COMMUNITY_ROUTES[page]) window.cmaLoginNotice = null;

  // COMMUNITY LOGIN GATE: login chhara community-te dhukte dibe na.
  // Prothom bar dhukle login/signup form ekhanei (Community page-e) ashe.
  if (CMA_COMMUNITY_ROUTES[page] && !window.cmaCommunityGateOk) {
    if (!window.cmaStudentSession) {
      const gateRevision = cmaNavigationRevision;

      cmaCheckStudentLogin().then(function (loggedIn) {
        if (gateRevision !== cmaNavigationRevision) return;

        if (loggedIn) {
          window.cmaCommunityGateOk = true;
          try { openPage(page); } finally { window.cmaCommunityGateOk = false; }
        } else {
          // Box-ta ar dekhano hoy na, kintu `next` dorkar —
          // login-er pore user-ke oi page-ei pathano hoy.
          window.cmaLoginNotice = {
            next: page
          };
          try { history.replaceState({}, "", "?page=account"); } catch (e) {}
          openPage("account");
        }
      });

      // Check cholar shomoy kono community content dekhano hobe na
      clearContent();
      return;
    }
  }

  updatePageHeaders(page);

  innerPageElement.classList.add("active");

  clearContent();

  // Facebook-style: notun page slide-in + load howa porjonto
  // grey skeleton (blank sada page ar na).
  cmaStartPageTransition();

  // COMMUNITY ROUTES
  if (CMA_COMMUNITY_ROUTES[page]) {
    const params = new URLSearchParams(
      window.location.search
    );

    const targetUserId = params.get("userId");

    renderCommunitySection(
      CMA_COMMUNITY_ROUTES[page],
      targetUserId,
      navigationRevision
    );

    return;
  }

  // ACCOUNT: Neaara-te Account thake Community profile-e.
  // ?page=account shudhu login screen-er jonno — login thakle
  // profile-e pathano hoy, na thakle login form dekhano hoy.
  if (page === "account") {
    cmaCheckStudentLogin().then(function (loggedIn) {
      if (navigationRevision !== cmaNavigationRevision) return;

      if (loggedIn) {
        navigateCommunity("profile");
        return;
      }

      if (typeof window.renderAccountPage === "function") {
        window.renderAccountPage();
      } else {
        console.error(
          "Account system not found. Check account.js loading."
        );
        showNotFound();
      }
    });
    return;
  }

  // OLD AI LINKS (?page=demo-ai / ?page=nexa):
  // Neaara AI ekhon Messages-er vitore conversation akare thake.
  if (page === "demo-ai" || page === "nexa") {
    navigateCommunity("messaging");
    return;
  }

  showNotFound();
}

window.openPage = openPage;

function renderRoute() {
  const params = new URLSearchParams(
    window.location.search
  );

  const page = params.get("page");

  if (page) {
    openPage(page);
  } else {
    // Neaara main page = Community feed (kono alada home page nei).
    cmaNavigationRevision++;
    updatePageHeaders(null);
    clearContent();
    cmaHideSkeleton();
    document.title = "Neaara";
    openPage("community");
  }
}

window.renderRoute = renderRoute;


// ==================================================
// HISTORY GUARD: duplicate entry bondho + ek click-e back
// ==================================================
(function () {
  if (window.__cmaHistoryGuard) return;
  window.__cmaHistoryGuard = true;

  var origPush = history.pushState;
  var origReplace = history.replaceState;

  function curIdx() {
    return (history.state && history.state.cmaIdx) || 0;
  }

  function sameUrl(url) {
    if (url === undefined || url === null) return true;
    try {
      var a = new URL(url, location.href);
      return a.href === location.href;
    } catch (e) { return false; }
  }

  history.pushState = function (state, title, url) {
    if (sameUrl(url)) {
      return origReplace.call(history, Object.assign({}, state || {}, { cmaIdx: curIdx() }), title, url);
    }
    return origPush.call(history, Object.assign({}, state || {}, { cmaIdx: curIdx() + 1 }), title, url);
  };

  history.replaceState = function (state, title, url) {
    return origReplace.call(history, Object.assign({}, state || {}, { cmaIdx: curIdx() }), title, url);
  };

  try { origReplace.call(history, Object.assign({}, history.state || {}, { cmaIdx: curIdx() }), ""); } catch (e) {}

  // App-er bhitore ager page ache ki?
  window.cmaCanGoBackInApp = function () { return curIdx() > 0; };

  // Ek click-e back: ager page thakle history.back(), na hole fallback URL e jao
  window.cmaGoBack = function (fallback) {
    cmaNavDirection = "back";
    if (window.cmaCanGoBackInApp()) {
      history.back();
      return;
    }
    var target = fallback || "?";
    history.replaceState({}, "", target.split("#")[0] || "?");
    renderRoute();
    var h = target.indexOf("#") > -1 ? target.slice(target.indexOf("#")) : "";
    if (h.length > 1) {
      setTimeout(function () {
        var el = document.getElementById(h.slice(1));
        if (el) el.scrollIntoView();
      }, 60);
    }
  };
})();


// ==================================================
// BROWSER BACK / FORWARD
// ==================================================

window.addEventListener("popstate", function() {
  // Back gele cmaIdx kome, forward gele bare — shei hishebe slide direction.
  let idx = 0;
  try { idx = (history.state && history.state.cmaIdx) || 0; } catch (e) {}
  cmaNavDirection = idx < cmaNavIndex ? "back" : "fwd";
  cmaNavIndex = idx;
  renderRoute();
});


// ==================================================
// INTERNAL NAVIGATION (link clicks)
// ==================================================

document.addEventListener("click", event => {
  const clickedElement = event.target;

  if (!clickedElement || typeof clickedElement.closest !== "function") {
    return;
  }

  const link = clickedElement.closest("a");

  if (!link) return;

  const href = link.getAttribute("href");

  if (!href) return;

  // Home links: "?" — full reload na kore router diye Community home
  if (href === "?" || href.startsWith("?#")) {
    event.preventDefault();
    cmaNavDirection = "back";
    history.pushState({}, "", href.split("#")[0] || "?");
    renderRoute();
    window.scrollTo(0, 0);
    return;
  }

  // Internal page navigation
  if (href.startsWith("?page=")) {
    event.preventDefault();

    if (window.location.search !== href) {
      history.pushState({}, "", href);
    }

    renderRoute();
    return;
  }
});


// ==================================================
// START — Neaara opens straight to Community
// ==================================================

renderRoute();
