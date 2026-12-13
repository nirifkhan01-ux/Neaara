/* =========================================
   NEAARA — PHONE PUSH NOTIFICATIONS
   -----------------------------------------
   Only runs inside the Capacitor Android app.
   Registers the device with Firebase (FCM),
   saves the token to cma_push_tokens, and
   opens the right page when a notification
   is tapped. Sender: /api/send-push.
========================================= */

(function () {
  "use strict";

  var cap = window.Capacitor;
  if (!cap || typeof cap.isNativePlatform !== "function") return;
  if (!cap.isNativePlatform()) return;

  var Push = cap.Plugins && cap.Plugins.PushNotifications;
  if (!Push) return;

  var registeredToken = null;
  var listenersBound = false;

  function db() {
    return window.cmaSupabase || null;
  }

  async function saveToken(token) {
    var client = db();
    if (!client || !token) return;
    try {
      var sessionResult = await client.auth.getSession();
      var user =
        sessionResult &&
        sessionResult.data &&
        sessionResult.data.session &&
        sessionResult.data.session.user;
      if (!user) return;
      await client.from("cma_push_tokens").upsert(
        {
          user_id: user.id,
          token: token,
          platform: "android",
          updated_at: new Date().toISOString()
        },
        { onConflict: "token" }
      );
    } catch (e) {
      console.warn("Push token save failed:", e);
    }
  }

  function openMessagingWith(senderId) {
    if (typeof window.openPage === "function") {
      window.openPage("community-messaging");
    }
    if (!senderId) return;
    var tries = 0;
    var timer = setInterval(function () {
      tries += 1;
      var mod = window.CMACommunityMessaging;
      if (mod && typeof mod.openDirect === "function") {
        clearInterval(timer);
        mod.openDirect(senderId);
      } else if (tries > 25) {
        clearInterval(timer);
      }
    }, 300);
  }

  function handleTap(data) {
    data = data || {};
    if (data.kind === "message") {
      openMessagingWith(data.sender_id || "");
    } else if (data.kind === "ai_reply") {
      openMessagingWith("");
    } else if (data.kind === "notification") {
      var type = data.notification_type || "";
      if (type === "friend_request" || type === "friend_accept") {
        if (typeof window.openPage === "function") {
          window.openPage("community-friends");
        }
      } else if (typeof window.openPage === "function") {
        window.openPage("community-notifications");
      }
    } else if (typeof window.openPage === "function") {
      window.openPage("community-home");
    }
  }

  async function init() {
    if (listenersBound) return;
    listenersBound = true;

    try {
      if (typeof Push.createChannel === "function") {
        await Push.createChannel({
          id: "neaara_default",
          name: "Neaara notifications",
          description: "Messages, reactions, comments and reminders",
          importance: 5,
          visibility: 1,
          sound: "default",
          vibration: true
        });
      }
    } catch (e) {
      console.warn("Push channel failed:", e);
    }

    Push.addListener("registration", function (token) {
      registeredToken = token && token.value;
      saveToken(registeredToken);
    });

    Push.addListener("registrationError", function (err) {
      console.warn("Push registration error:", err);
    });

    Push.addListener(
      "pushNotificationActionPerformed",
      function (action) {
        var data =
          action &&
          action.notification &&
          action.notification.data;
        handleTap(data);
      }
    );

    try {
      var perm = await Push.requestPermissions();
      if (perm && perm.receive === "granted") {
        await Push.register();
      }
    } catch (e) {
      console.warn("Push permission failed:", e);
    }
  }

  function waitForDbAndInit() {
    var tries = 0;
    var timer = setInterval(function () {
      tries += 1;
      if (db()) {
        clearInterval(timer);
        init();
        // Login pore hole token abar save koro.
        try {
          db().auth.onAuthStateChange(function (_event, session) {
            if (session && registeredToken) {
              saveToken(registeredToken);
            }
          });
        } catch (e) {}
      } else if (tries > 40) {
        clearInterval(timer);
      }
    }, 300);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", waitForDbAndInit);
  } else {
    waitForDbAndInit();
  }
})();
