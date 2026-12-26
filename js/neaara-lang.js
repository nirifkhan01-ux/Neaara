/* =========================================
   NEAARA — Language switcher (Bangla / English)
   Minimal real switcher: choice stored in
   localStorage as neaara_lang, default Bangla.
   Only app chrome strings are translated
   (nav, menu, composer, common buttons) —
   user posts, comments and messages are
   NEVER translated.
========================================= */
(function () {
  "use strict";

  if (window.neaaraLang) return;

  var KEY = "neaara_lang";

  var STRINGS = {
    en: {
      "nav.home": "Home",
      "nav.friends": "Friends",
      "nav.reels": "Reels",
      "nav.notifications": "Notification",
      "nav.message": "Message",
      "menu.title": "Menu",
      "menu.messages": "Messages",
      "menu.friends": "Friends",
      "menu.reels": "Reels",
      "menu.creator": "Creator Panel",
      "menu.notifications": "Notifications",
      "menu.settings": "Settings",
      "menu.theme": "Theme",
      "menu.language": "Language",
      "menu.points": "Points",
      "menu.invite": "Invite friends",
      "menu.install": "Install App",
      "menu.updateApp": "Update App",
      "menu.groups": "Group",
      "menu.neaaraAi": "Neaara AI",
      "menu.marketplace": "Marketplace",
      "menu.pages": "Pages",
      "menu.saved": "Saved",
      "menu.memories": "Memories",
      "menu.birthdays": "Birthday",
      "menu.events": "Events",
      "menu.adcenter": "Ad center",
      "menu.help": "Help & support",
      "menu.datasafety": "Data & Safety",
      "menu.addaccount": "Add account",
      "menu.logout": "Log out",
      "menu.viewProfile": "View your profile",
      "theme.day": "Day",
      "theme.night": "Night",
      "composer.whatsOnMind": "What's on your mind?",
      "search.title": "Search",
      "search.placeholder": "Search members or posts...",
      "search.button": "Search",
      "search.members": "Members",
      "search.posts": "Posts",
      "profile.edit": "Edit",
      "profile.posts": "Posts",
      "profile.photos": "Photos",
      "profile.reacted": "Reacted On",
      "profile.friends": "Friends",
      "profile.redeem": "Redeem points",
      "profile.logout": "Logout",
      "profile.personalInfo": "Personal Information",
      "profile.account": "Account",
      "profile.points": "Points",
      "profile.email": "Email",
      "profile.viewers": "Profile viewers",
      "profile.viewersEmpty": "No one has viewed this profile yet.",
      "profile.viewersOnlyOwner": "Only the profile owner can see who viewed this profile.",
      "feed.photo": "Photo",
      "feed.video": "Video",
      "lang.choose": "Choose language",
      "common.close": "Close"
    },
    bn: {
      "nav.home": "হোম",
      "nav.friends": "বন্ধুরা",
      "nav.reels": "রিলস",
      "nav.notifications": "নোটিফিকেশন",
      "nav.message": "মেসেজ",
      "menu.title": "মেনু",
      "menu.messages": "মেসেজ",
      "menu.friends": "বন্ধুরা",
      "menu.reels": "রিলস",
      "menu.creator": "ক্রিয়েটর প্যানেল",
      "menu.notifications": "নোটিফিকেশন",
      "menu.settings": "সেটিংস",
      "menu.theme": "থিম",
      "menu.language": "ভাষা",
      "menu.points": "পয়েন্ট",
      "menu.invite": "বন্ধুদের আমন্ত্রণ",
      "menu.install": "অ্যাপ ইনস্টল করো",
      "menu.updateApp": "অ্যাপ আপডেট করো",
      "menu.groups": "গ্রুপ",
      "menu.neaaraAi": "Neaara AI",
      "menu.marketplace": "মার্কেটপ্লেস",
      "menu.pages": "পেজ",
      "menu.saved": "সংরক্ষিত",
      "menu.memories": "স্মৃতি",
      "menu.birthdays": "জন্মদিন",
      "menu.events": "ইভেন্ট",
      "menu.adcenter": "অ্যাড সেন্টার",
      "menu.help": "সাহায্য ও সাপোর্ট",
      "menu.datasafety": "ডেটা ও সেফটি",
      "menu.addaccount": "অ্যাকাউন্ট যোগ করুন",
      "menu.logout": "লগ আউট",
      "menu.viewProfile": "আপনার প্রোফাইল দেখুন",
      "theme.day": "দিন",
      "theme.night": "রাত",
      "composer.whatsOnMind": "মনে কী আছে?",
      "search.title": "খুঁজুন",
      "search.placeholder": "মেম্বার বা পোস্ট খুঁজুন...",
      "search.button": "খুঁজুন",
      "search.members": "মেম্বার",
      "search.posts": "পোস্ট",
      "profile.edit": "এডিট",
      "profile.posts": "পোস্ট",
      "profile.photos": "ছবি",
      "profile.reacted": "রিঅ্যাক্ট করা",
      "profile.friends": "বন্ধুরা",
      "profile.redeem": "পয়েন্ট রিডিম",
      "profile.logout": "লগ আউট",
      "profile.personalInfo": "ব্যক্তিগত তথ্য",
      "profile.account": "অ্যাকাউন্ট",
      "profile.points": "পয়েন্ট",
      "profile.email": "ইমেইল",
      "profile.viewers": "প্রোফাইল দেখেছেন",
      "profile.viewersEmpty": "এখনো কেউ এই প্রোফাইল দেখেনি।",
      "profile.viewersOnlyOwner": "কে প্রোফাইল দেখেছে তা শুধু প্রোফাইলের মালিক দেখতে পারবে।",
      "feed.photo": "ছবি",
      "feed.video": "ভিডিও",
      "lang.choose": "ভাষা বেছে নিন",
      "common.close": "বন্ধ করুন"
    }
  };

  function get() {
    try {
      var v = localStorage.getItem(KEY);
      if (v === "en" || v === "bn") return v;
    } catch (e) {}
    return "bn";
  }

  function t(key) {
    var lang = get();
    var map = STRINGS[lang] || STRINGS.bn;
    if (map[key] !== undefined) return map[key];
    if (STRINGS.en[key] !== undefined) return STRINGS.en[key];
    return key;
  }

  // Shudhu data-i18n / data-i18n-placeholder marka element
  // bodlay — user-er post/comment/message kokhono na.
  function applyTo(root) {
    if (!root || !root.querySelectorAll) return;
    var nodes = root.querySelectorAll("[data-i18n]");
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var key = el.getAttribute("data-i18n");
      if (key) el.textContent = t(key);
    }
    var holders = root.querySelectorAll("[data-i18n-placeholder]");
    for (var j = 0; j < holders.length; j++) {
      var h = holders[j];
      var hk = h.getAttribute("data-i18n-placeholder");
      if (hk) h.setAttribute("placeholder", t(hk));
    }
  }

  function apply() {
    applyTo(document);
  }

  function set(lang) {
    if (lang !== "en" && lang !== "bn") return;
    try {
      localStorage.setItem(KEY, lang);
    } catch (e) {}
    try {
      document.documentElement.setAttribute("lang", lang === "bn" ? "bn" : "en");
    } catch (e) {}
    apply();
    try {
      window.dispatchEvent(new CustomEvent("neaara-lang-change", { detail: { lang: lang } }));
    } catch (e) {}
  }

  function openChooser() {
    var old = document.getElementById("cmaLangSheet");
    if (old) old.remove();

    var current = get();
    var sheet = document.createElement("div");
    sheet.id = "cmaLangSheet";
    sheet.className = "cma-lang-sheet";
    sheet.innerHTML =
      '<div class="cma-lang-sheet-card">' +
        '<div class="cma-lang-sheet-title">' + t("lang.choose") + "</div>" +
        '<button type="button" class="cma-lang-option" data-lang-option="bn" aria-checked="' + (current === "bn" ? "true" : "false") + '">' +
          "<span>বাংলা</span><span>" + (current === "bn" ? "✓" : "") + "</span>" +
        "</button>" +
        '<button type="button" class="cma-lang-option" data-lang-option="en" aria-checked="' + (current === "en" ? "true" : "false") + '">' +
          "<span>English</span><span>" + (current === "en" ? "✓" : "") + "</span>" +
        "</button>" +
        '<button type="button" class="cma-lang-option cma-lang-close" data-lang-option="">' +
          "<span>" + t("common.close") + "</span><span></span>" +
        "</button>" +
      "</div>";

    sheet.addEventListener("click", function (event) {
      if (event.target === sheet) {
        sheet.remove();
        return;
      }
      var btn = event.target.closest
        ? event.target.closest("[data-lang-option]")
        : null;
      if (!btn) return;
      var choice = btn.getAttribute("data-lang-option");
      sheet.remove();
      if (choice === "bn" || choice === "en") set(choice);
    });

    document.body.appendChild(sheet);
  }

  // Notun page render holeo marka element-gulo translate hobe.
  if (typeof MutationObserver === "function") {
    var observer = new MutationObserver(function (mutations) {
      for (var i = 0; i < mutations.length; i++) {
        var added = mutations[i].addedNodes;
        for (var j = 0; j < added.length; j++) {
          var node = added[j];
          if (!node || node.nodeType !== 1) continue;
          if (node.hasAttribute && node.hasAttribute("data-i18n")) {
            node.textContent = t(node.getAttribute("data-i18n"));
          }
          if (node.hasAttribute && node.hasAttribute("data-i18n-placeholder")) {
            node.setAttribute("placeholder", t(node.getAttribute("data-i18n-placeholder")));
          }
          applyTo(node);
        }
      }
    });
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true
    });
  }

  try {
    document.documentElement.setAttribute("lang", get() === "bn" ? "bn" : "en");
  } catch (e) {}

  window.neaaraLang = {
    get: get,
    set: set,
    t: t,
    apply: apply,
    openChooser: openChooser
  };

  apply();
})();
