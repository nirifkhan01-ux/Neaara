/* =========================================
   NEAARA — PWA INSTALL
   Nijer Install banner + Menu tile: prottek
   visit-e dekhabe (Chrome-er address-bar
   Install icon Chrome-er iccha moto ashe,
   jor kore anano jay na — tai nijer UI).
   - beforeinstallprompt save koro, kintu
     preventDefault DIO NA: Chrome-er nijer
     Install button/mini-infobar-o cholbe.
   - Install tap: prompt thakle native prompt,
     na thakle manual steps-er sheet.
   - Installed (standalone) hole banner/tile
     konotai dekhabe na.
   - Banner-er X sudhu oi load-er jonno lukay:
     kono localStorage-e mone rakha hoy na,
     porer load-e banner abar ashbe.
========================================= */
(function () {
  "use strict";

  var deferredPrompt = null;
  var escapeBound = false;

  // ---------- installed check ----------

  function isStandalone() {
    try {
      if (window.matchMedia &&
          window.matchMedia("(display-mode: standalone)").matches) {
        return true;
      }
    } catch (e) {}
    try {
      if (window.navigator && window.navigator.standalone) return true;
    } catch (e) {}
    return false;
  }

  function isInstalled() {
    return isStandalone();
  }

  function shouldShow() {
    return !isStandalone();
  }

  // ---------- prompt event ----------

  // preventDefault DIO NA — Chrome-er nijer Install
  // UI-o cholte thakbe, ar event-ta pore prompt()
  // korar jonno save thakbe.
  window.addEventListener("beforeinstallprompt", function (e) {
    deferredPrompt = e;
  });

  window.addEventListener("appinstalled", function () {
    deferredPrompt = null;
    hideInstallUI();
    try {
      window.dispatchEvent(new CustomEvent("neaara-install-change", {
        detail: { installed: true }
      }));
    } catch (e) {}
  });

  // ---------- hide everywhere ----------

  function hideInstallUI() {
    try {
      var banners = document.querySelectorAll(".neaara-install-banner");
      for (var i = 0; i < banners.length; i++) banners[i].remove();
      var tiles = document.querySelectorAll('[data-menu-action="install"]');
      for (var j = 0; j < tiles.length; j++) tiles[j].remove();
    } catch (e) {}
    closeManualSheet();
  }

  // ---------- banner ----------

  function bannerHTML() {
    if (!shouldShow()) return "";
    return "" +
      '<section class="neaara-install-banner" role="region" aria-label="Install Neaara app">' +
        '<img class="neaara-install-icon" src="android-app/assets/icon.png" alt="Neaara">' +
        '<div class="neaara-install-text">' +
          '<div class="neaara-install-title">Neaara app install koro</div>' +
          '<div class="neaara-install-sub">Home Screen-e add hobe — khulte ek tap-i enough</div>' +
        '</div>' +
        '<button type="button" class="neaara-install-btn" data-cma-action="install-app">Install</button>' +
        '<button type="button" class="neaara-install-close" data-cma-action="install-dismiss" aria-label="Hide for now">\u2715</button>' +
      '</section>';
  }

  // ---------- manual steps sheet ----------

  function openManualSheet() {
    if (isInstalled()) return;
    closeManualSheet();

    var overlay = document.createElement("div");
    overlay.className = "neaara-install-sheet";
    overlay.id = "neaaraInstallSheet";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-label", "Install Neaara app");
    overlay.innerHTML = "" +
      '<div class="neaara-install-sheet-card">' +
        '<button type="button" class="neaara-install-sheet-x" data-neaara-install-sheet-close aria-label="Close">\u2715</button>' +
        '<img class="neaara-install-sheet-icon" src="android-app/assets/icon.png" alt="Neaara">' +
        '<div class="neaara-install-sheet-title">Neaara app install koro</div>' +
        '<p class="neaara-install-sheet-sub">Chrome theke manually install koro:</p>' +
        '<ol class="neaara-install-steps">' +
          '<li>Chrome-er upore dan dike <b>\u22EE</b> (3 dot) menu khulo</li>' +
          '<li><b>\u201CInstall app\u201D</b> ba <b>\u201CAdd to Home screen\u201D</b> tap koro</li>' +
          '<li><b>Install</b> / <b>Add</b> tap kore confirm koro</li>' +
        '</ol>' +
        '<button type="button" class="neaara-install-sheet-ok" data-neaara-install-sheet-close>Bujhsi</button>' +
      '</div>';

    overlay.addEventListener("click", function (e) {
      if (e.target === overlay ||
          (e.target.closest &&
           e.target.closest("[data-neaara-install-sheet-close]"))) {
        closeManualSheet();
      }
    });

    document.body.appendChild(overlay);

    if (!escapeBound) {
      escapeBound = true;
      document.addEventListener("keydown", function (e) {
        if (e.key === "Escape") closeManualSheet();
      });
    }
  }

  function closeManualSheet() {
    var el = document.getElementById("neaaraInstallSheet");
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }

  // ---------- install tap ----------

  function promptInstall() {
    if (isInstalled()) return;

    if (deferredPrompt) {
      var ev = deferredPrompt;
      deferredPrompt = null;
      try {
        ev.prompt();
        if (ev.userChoice && typeof ev.userChoice.then === "function") {
          ev.userChoice.then(function () {
            // Accepted hole appinstalled event-e banner
            // nijei lukabe; dismissed hole banner thakbe.
          }).catch(function () {});
        }
        return;
      } catch (e) {
        // prompt fail korle niche manual sheet.
      }
    }

    openManualSheet();
  }

  window.neaaraInstall = {
    isInstalled: isInstalled,
    shouldShow: shouldShow,
    bannerHTML: bannerHTML,
    prompt: promptInstall,
    openManualSheet: openManualSheet,
    closeManualSheet: closeManualSheet,
    hideInstallUI: hideInstallUI
  };
})();
