/* =========================================
   NEAARA — PWA INSTALL
   Nijer Install bar + Menu tile: prottek
   visit-e dekhabe (Chrome-er address-bar
   Install icon Chrome-er iccha moto ashe,
   jor kore anano jay na — tai nijer UI).
   - beforeinstallprompt save koro, kintu
     preventDefault DIO NA: Chrome-er nijer
     Install button/mini-infobar-o cholbe.
   - Install tap: prompt thakle native prompt,
     na thakle manual steps-er sheet.
   - Installed (standalone) hole bar/tile
     konotai dekhabe na.
   - Bar-ta TRANSIENT floating bar: viewport-er
     niche slide-up hoye ashe, 8 second pore
     nijei chole jay; X chaple tokhoni jay.
     Kono localStorage-e mone rakha hoy na —
     prottek page load-e abar ashbe.
========================================= */
(function () {
  "use strict";

  var deferredPrompt = null;
  var escapeBound = false;
  var autoHideTimer = null;
  var floatShown = false;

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
      hideFloatBar(true);
      var tiles = document.querySelectorAll('[data-menu-action="install"]');
      for (var j = 0; j < tiles.length; j++) tiles[j].remove();
    } catch (e) {}
    closeManualSheet();
  }

  // ---------- floating bar (transient, viewport bottom) ----------

  // Chrome-er mini-infobar-er moto: ashe, tarpor chole
  // jay. Parthokko ektai — prottek page load-e abar ashe.
  var FLOAT_AUTO_HIDE_MS = 8000;
  var FLOAT_SHOW_DELAY_MS = 600;

  function floatBarHTML() {
    return "" +
      '<div class="neaara-install-float" role="region" aria-label="Install Neaara app">' +
        '<img class="neaara-install-float-icon" src="android-app/assets/icon.png" alt="Neaara">' +
        '<div class="neaara-install-float-text">Neaara app install koro</div>' +
        '<button type="button" class="neaara-install-float-btn" data-neaara-install-float-install>Install</button>' +
        '<button type="button" class="neaara-install-float-close" data-neaara-install-float-close aria-label="Hide for now">\u2715</button>' +
      '</div>';
  }

  function showFloatBar() {
    if (!shouldShow()) return;
    if (floatShown) return;
    if (!document.body) return;
    floatShown = true;

    var holder = document.createElement("div");
    holder.innerHTML = floatBarHTML();
    var el = holder.firstChild;
    document.body.appendChild(el);

    el.addEventListener("click", function (e) {
      var t = e.target;
      if (t.closest && t.closest("[data-neaara-install-float-install]")) {
        hideFloatBar();
        promptInstall();
      } else if (t.closest && t.closest("[data-neaara-install-float-close]")) {
        hideFloatBar();
      }
    });

    // Slide-up: age lukano obosthay boshao, tarpor ek
    // frame pore visible class — transition cholbe.
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        el.classList.add("neaara-install-float--visible");
      });
    });

    autoHideTimer = setTimeout(function () {
      hideFloatBar();
    }, FLOAT_AUTO_HIDE_MS);
  }

  function hideFloatBar(immediate) {
    if (autoHideTimer) {
      clearTimeout(autoHideTimer);
      autoHideTimer = null;
    }
    var el = document.querySelector(".neaara-install-float");
    if (!el) return;
    if (immediate) {
      if (el.parentNode) el.parentNode.removeChild(el);
      return;
    }
    el.classList.remove("neaara-install-float--visible");
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 400);
  }

  // Puran in-feed banner ar nai — puran cached feed.js
  // jodi dake, khali string pabe (kono crash na).
  function bannerHTML() { return ""; }

  // Prottek page load-e ekbar: web khullei bar-ta ashbe.
  setTimeout(showFloatBar, FLOAT_SHOW_DELAY_MS);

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
            // Accepted hole appinstalled event-e bar
            // nijei lukabe; dismissed hole bar thakbe na —
            // ei load-er jonno emnitei chole jeto.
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
    showFloatBar: showFloatBar,
    hideFloatBar: hideFloatBar,
    prompt: promptInstall,
    openManualSheet: openManualSheet,
    closeManualSheet: closeManualSheet,
    hideInstallUI: hideInstallUI
  };
})();
