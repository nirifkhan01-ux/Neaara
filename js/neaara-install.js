/* =========================================
   NEAARA — APK INSTALL / UPDATE
   Website-er Install = APK download
   (downloads/neaara.apk — site-er latest APK).
   - Browser-e (install hoy nai): bar + Menu tile
     "Install" dekhabe ALWAYS; tap korle APK download hobe.
   - Installed app-e (native): "Install" KOKHONO dekhabe
     na — notun version thakle SHUDHU "Update" dekhabe;
     na thakle kichui dekhabe na. Tap korle notun APK
     download hobe (browser-e khule), install korlei
     app update hoye jabe.
   - Version check: /version.json (latest) vs
     AppUpdate plugin (installed version — app-er
     vitorei shudhu). PWA-te (standalone, native na)
     kono version compare hoy na — tile/bar lukano
     thakbe, ager moto.
   - Bar-ta TRANSIENT floating bar: viewport-er
     niche slide-up hoye ashe, 8 second pore
     nijei chole jay; X chaple tokhoni jay.
     Kono localStorage-e mone rakha hoy na —
     prottek page load-e abar ashbe.
   - Normal web update (design/feature/data) app-e
     nijei chole ashe — remote-URL app, kono
     reinstall lage na. Shudhu app-er nijer
     jinish (icon, version, splash, permission)
     bodle gele notun APK lage — oitar jonnoi
     Update button.
========================================= */
(function () {
  "use strict";

  var APK_PATH = "/downloads/neaara.apk";
  var VERSION_URL = "/version.json";

  var latestCode = null;
  var latestName = null;
  var installedCode = null;
  var installedName = null;
  var updateAvailable = false;
  var checkStarted = false;
  var floatShown = false;
  var autoHideTimer = null;

  // ---------- environment ----------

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

  function isNativeApp() {
    try {
      return !!(window.Capacitor && window.Capacitor.isNativePlatform &&
        window.Capacitor.isNativePlatform());
    } catch (e) {
      return false;
    }
  }

  function isInstalled() {
    // PWA (standalone) ba native app — duitai "installed".
    // Shudhu standalone check korle app-e vul kore
    // "Install" dekhaito, karon WebView display-mode:
    // standalone report kore na.
    return isStandalone() || isNativeApp();
  }

  function isUpdateAvailable() {
    return updateAvailable;
  }

  function getState() {
    return {
      installed: isInstalled(),
      nativeApp: isNativeApp(),
      updateAvailable: updateAvailable,
      latestVersionCode: latestCode,
      latestVersionName: latestName,
      installedVersionCode: installedCode,
      installedVersionName: installedName
    };
  }

  function shouldShow() {
    // App-er vitore: update thakle SHUDHU "Update",
    // na thakle kichui na — "Install" kokhono na.
    if (isNativeApp()) return updateAvailable;
    // Installed PWA: lukano thakbe, ager moto.
    if (isStandalone()) return false;
    // Browser: ALWAYS "Install".
    return true;
  }

  function apkUrl() {
    try {
      return window.location.origin + APK_PATH;
    } catch (e) {
      return APK_PATH;
    }
  }

  // ---------- version check ----------

  function emitChange() {
    try {
      window.dispatchEvent(new CustomEvent("neaara-install-change", {
        detail: getState()
      }));
    } catch (e) {}
  }

  function readInstalledVersion() {
    if (!isNativeApp()) return Promise.resolve();
    try {
      var P = window.Capacitor && window.Capacitor.Plugins &&
        window.Capacitor.Plugins.AppUpdate;
      if (!P || typeof P.getVersion !== "function") return Promise.resolve();
      return P.getVersion().then(function (v) {
        if (v && typeof v.versionCode === "number") installedCode = v.versionCode;
        if (v && v.versionName) installedName = String(v.versionName);
      }).catch(function () {});
    } catch (e) {
      return Promise.resolve();
    }
  }

  function finishCheck() {
    if (latestCode !== null && installedCode !== null &&
        latestCode > installedCode) {
      updateAvailable = true;
    }
    refreshFloatBar();
    emitChange();
  }

  function checkUpdate() {
    if (checkStarted) return;
    checkStarted = true;
    // version.json: sw.js already cache theke dey na.
    fetch(VERSION_URL, { cache: "no-store" }).then(function (r) {
      return r.json();
    }).then(function (v) {
      if (v && typeof v.versionCode === "number") latestCode = v.versionCode;
      if (v && v.versionName) latestName = String(v.versionName);
      return readInstalledVersion();
    }).catch(function () {
      // version.json na pele Install-i thakbe.
    }).then(finishCheck);
  }

  // ---------- hide everywhere ----------

  function hideInstallUI() {
    try {
      hideFloatBar(true);
      var tiles = document.querySelectorAll('[data-menu-action="install"]');
      for (var j = 0; j < tiles.length; j++) tiles[j].remove();
    } catch (e) {}
  }

  // ---------- floating bar (transient, viewport bottom) ----------

  // Chrome-er mini-infobar-er moto: ashe, tarpor chole
  // jay. Parthokko ektai — prottek page load-e abar ashe.
  var FLOAT_AUTO_HIDE_MS = 8000;
  var FLOAT_SHOW_DELAY_MS = 600;

  function floatBarHTML() {
    var update = updateAvailable;
    return "" +
      '<div class="neaara-install-float" role="region" aria-label="Install Neaara app">' +
        '<img class="neaara-install-float-icon" src="android-app/assets/icon.png" alt="Neaara">' +
        '<div class="neaara-install-float-text">' +
          (update ? "Notun version asche — update koro" : "Neaara app install koro") +
        '</div>' +
        '<button type="button" class="neaara-install-float-btn" data-neaara-install-float-install>' +
          (update ? "Update" : "Install") +
        '</button>' +
        '<button type="button" class="neaara-install-float-close" data-neaara-install-float-close aria-label="Hide for now">\u2715</button>' +
      '</div>';
  }

  function refreshFloatBar() {
    var bar = document.querySelector(".neaara-install-float");
    if (!bar) {
      // Version check-ta 600ms timer-er pore shesh hole
      // (app-e Update ashle) bar-ta ekhono toiri hoy nai —
      // ekhon dekhao, naile Update kokhono ashto na.
      if (shouldShow()) showFloatBar();
      return;
    }
    // Update ashle bar-ta ar dekhano jabe na (app up-to-date).
    if (!shouldShow()) {
      hideFloatBar(true);
      return;
    }
    var btn = bar.querySelector("[data-neaara-install-float-install]");
    var txt = bar.querySelector(".neaara-install-float-text");
    if (btn) btn.textContent = updateAvailable ? "Update" : "Install";
    if (txt) {
      txt.textContent = updateAvailable
        ? "Notun version asche — update koro"
        : "Neaara app install koro";
    }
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

  // Version check age shuru, bar-ta pore ashbe —
  // label-ta prothom thekei thik thakbe.
  checkUpdate();
  setTimeout(showFloatBar, FLOAT_SHOW_DELAY_MS);

  // ---------- install / update tap: APK download ----------

  function promptInstall() {
    var url = apkUrl();
    if (isNativeApp()) {
      // App-er WebView-e APK download hoy na — link-ta
      // browser-e khule dao (AppUpdate plugin-er openUrl).
      try {
        var P = window.Capacitor && window.Capacitor.Plugins &&
          window.Capacitor.Plugins.AppUpdate;
        if (P && typeof P.openUrl === "function") {
          P.openUrl({ url: url }).catch(function () {
            window.location.href = url;
          });
          return;
        }
      } catch (e) {}
      window.location.href = url;
      return;
    }
    // Browser: APK-ta download hobe.
    var a = document.createElement("a");
    a.href = url;
    a.setAttribute("download", "neaara.apk");
    document.body.appendChild(a);
    a.click();
    if (a.parentNode) a.parentNode.removeChild(a);
  }

  window.neaaraInstall = {
    isInstalled: isInstalled,
    isNativeApp: isNativeApp,
    isUpdateAvailable: isUpdateAvailable,
    getState: getState,
    shouldShow: shouldShow,
    bannerHTML: bannerHTML,
    showFloatBar: showFloatBar,
    hideFloatBar: hideFloatBar,
    prompt: promptInstall,
    checkUpdate: checkUpdate,
    hideInstallUI: hideInstallUI
  };
})();
