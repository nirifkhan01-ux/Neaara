
/* =========================================
   NEAARA
   ACCOUNT & AUTHENTICATION
========================================= */

(function () {
  "use strict";

  const supabaseClient = window.cmaSupabase;

  const LOGIN_ERROR =
    "Login Error! Please sign up for Neaara and sign in to continue.";

  window.cmaStudentSession = null;

  function getPageContent() {
    return document.getElementById("pageContent");
  }

  function showMessage(message, type) {
    const box = document.getElementById("cmaAccountMessage");
    if (!box) return;

    box.textContent = message;
    box.style.color = type === "success" ? "#16996B" : "#D63044";
  }

  function accountStyles() {
    return `
      <style>
        .cma-account-wrap {
          position: relative;
          max-width: 480px;
          margin: 20px auto;
          padding: 22px;
          background: var(--card, #FFFFFF);
          border: 1px solid var(--border, #E3D9F2);
          border-radius: 26px;
          box-shadow: 0 18px 40px -24px rgba(40,30,50,.38);
          color: var(--white, #1C2236);
        }

        .cma-account-wrap h2 {
          margin: 0 0 8px;
          font-size: 23px;
          font-weight: 800;
          color: #1C2236;
        }

        .cma-account-subtitle {
          color: var(--muted, #69728A);
          font-size: 14px;
          margin-bottom: 22px;
        }

        .cma-account-hint {
          color: var(--muted, #69728A);
          font-size: 12px;
          margin: 6px 0 2px;
          line-height: 1.5;
        }

        .cma-account-wrap label {
          display: block;
          margin: 14px 0 7px;
          font-size: 14px;
        }

        .cma-account-wrap input {
          box-sizing: border-box;
          width: 100%;
          padding: 13px;
          border: 1.5px solid var(--border, #F6DEDD);
          border-radius: 14px;
          outline: none;
          background: var(--deep, #F5F3FF);
          color: #1C2236;
          font: inherit;
        }

        .cma-account-wrap input:focus {
          border-color: #8B5CF6;
          background: #FFFFFF;
        }

        .cma-account-btn {
          width: 100%;
          padding: 13px;
          margin-top: 17px;
          border: 0;
          border-radius: 16px;
          background: linear-gradient(135deg, #8B5CF6, #7C3AED);
          box-shadow: 0 14px 30px -10px rgba(124,58,237,.45);
          color: #FFFFFF;
          font-size: 15px;
          font-weight: 700;
          cursor: pointer;
        }

        .cma-account-switch {
          margin-top: 18px;
          text-align: center;
          color: var(--muted, #69728A);
          font-size: 14px;
        }

        .cma-account-link {
          color: var(--mint, #7C3AED);
          font-weight: 700;
          cursor: pointer;
          border: 0;
          background: none;
          font: inherit;
        }

        .cma-login-notice {
          display: flex;
          flex-direction: column;
          gap: 3px;
          margin-bottom: 18px;
          padding: 13px 15px;
          border: 1.5px solid #8B5CF6;
          border-radius: 14px;
          background: #F5F3FF;
          color: #6D28D9;
          font-size: 14px;
          line-height: 1.5;
        }

        .cma-login-notice span {
          font-size: 12.5px;
          opacity: .85;
        }

        #cmaAccountMessage {
          min-height: 20px;
          margin-top: 14px;
          font-size: 13px;
          line-height: 1.5;
          overflow-wrap: anywhere;
        }

        .cma-account-info {
          padding: 15px;
          background: var(--deep, #F5F3FF);
          border: 1px solid #E3D9F2;
          border-radius: 16px;
          margin-top: 18px;
          line-height: 1.8;
          overflow-wrap: anywhere;
        }



      </style>
    `;
  }

  function loginNoticeHTML() {
    const n = window.cmaLoginNotice;
    if (!n) return "";
    return `
      <div class="cma-login-notice" role="alert">
        <strong>${escapeHTML(n.text)}</strong>
        <span>${escapeHTML(n.sub || "")}</span>
      </div>
    `;
  }

  function renderLogin() {
    const content = getPageContent();
    if (!content) return;

    content.innerHTML = accountStyles() + `
      <div class="cma-account-wrap">
        ${loginNoticeHTML()}
        <h2>Log in to Neaara</h2>
        <div class="cma-account-subtitle">
          Sign in to continue on Neaara.
        </div>

        <form id="cmaLoginForm">
          <label for="cmaLoginUsername">Username</label>
          <input
            id="cmaLoginUsername"
            type="text"
            placeholder="nirif_khan"
            autocomplete="username"
            required
          >

          <label for="cmaLoginPassword">Password</label>
          <input
            id="cmaLoginPassword"
            type="password"
            placeholder="Enter your password"
            autocomplete="current-password"
            required
          >

          <button class="cma-account-btn" type="submit">
            Login
          </button>
        </form>

        <div id="cmaAccountMessage" role="status"></div>

        <div class="cma-account-switch">
          Don't have an account?
          <button class="cma-account-link" id="cmaShowSignup">
            Sign Up
          </button>
        </div>
      </div>
    `;

    document.getElementById("cmaLoginForm").addEventListener(
      "submit",
      handleLogin
    );

    document.getElementById("cmaShowSignup").addEventListener(
      "click",
      renderSignup
    );
  }

  function renderSignup() {
    const content = getPageContent();
    if (!content) return;

    content.innerHTML = accountStyles() + `
      <div class="cma-account-wrap">
        <h2>Create your Neaara account</h2>
        <div class="cma-account-subtitle">
          Join Neaara — post, chat and connect with others.
        </div>

        <form id="cmaSignupForm">
          <label for="cmaSignupName">Full Name</label>
          <input
            id="cmaSignupName"
            type="text"
            placeholder="Enter your full name"
            autocomplete="name"
            maxlength="100"
            required
          >

          <label for="cmaSignupUsername">Username</label>
          <input
            id="cmaSignupUsername"
            type="text"
            placeholder="nirif_khan"
            autocomplete="username"
            maxlength="30"
            required
          >
          <div class="cma-account-hint">
            @username — shudhu choto hater okkhor, shonkha ar _ (3-30 okkhor).
            Ekbar nile ar keu nite parbe na.
          </div>

          <label for="cmaSignupDob">Date of Birth</label>
          <input
            id="cmaSignupDob"
            type="date"
            autocomplete="bday"
            required
          >

          <label for="cmaSignupEmail">Email Address</label>
          <input
            id="cmaSignupEmail"
            type="email"
            placeholder="Enter your email"
            autocomplete="email"
            required
          >

          <label for="cmaSignupPassword">Password</label>
          <input
            id="cmaSignupPassword"
            type="password"
            placeholder="Create a password"
            autocomplete="new-password"
            minlength="6"
            required
          >

          <label for="cmaSignupConfirmPassword">Confirm Password</label>
          <input
            id="cmaSignupConfirmPassword"
            type="password"
            placeholder="Confirm your password"
            autocomplete="new-password"
            minlength="6"
            required
          >

          <button class="cma-account-btn" type="submit">
            Create Account
          </button>
        </form>

        <div id="cmaAccountMessage" role="status"></div>

        <div class="cma-account-switch">
          Already have an account?
          <button class="cma-account-link" id="cmaShowLogin">
            Login
          </button>
        </div>
      </div>
    `;

    document.getElementById("cmaSignupForm").addEventListener(
      "submit",
      handleSignup
    );

    document.getElementById("cmaShowLogin").addEventListener(
      "click",
      renderLogin
    );
  }

  async function handleLogin(event) {
    event.preventDefault();

    if (!supabaseClient) {
      showMessage("Supabase connection is not ready.", "error");
      return;
    }

    const loginId = document.getElementById("cmaLoginUsername").value.trim();
    const password = document.getElementById("cmaLoginPassword").value;
    const button = event.submitter;

    if (!loginId) {
      showMessage("Please enter your username.", "error");
      return;
    }

    button.disabled = true;
    button.textContent = "Please wait...";

    try {
      // Login username + password diye. Supabase Auth-er bhitore
      // email lage, tai username theke email RPC diye ber kora hoy.
      // Keu email likhle (age theke jara email-e login korto) shetao
      // cholbe — @ thakle sorasori email hishebe use hobe.
      let email = loginId;
      if (!loginId.includes("@")) {
        const { data: foundEmail, error: lookupError } =
          await supabaseClient.rpc("get_email_for_username", { p_username: loginId.toLowerCase() });
        if (lookupError) throw new Error("Login kora jacche na — abar try koro.");
        if (!foundEmail) {
          showMessage("Ei username-e kono account pai nai. Username-ta check kore abar try koro.", "error");
          button.disabled = false;
          button.textContent = "Login";
          return;
        }
        email = foundEmail;
      }

      const { data, error } = await supabaseClient.auth.signInWithPassword({
        email,
        password
      });

      if (error) throw error;

      window.cmaStudentSession = data.session;
      document.body.classList.add("logged-in");

      const notice = window.cmaLoginNotice;
      window.cmaLoginNotice = null;

      if (notice && notice.next && typeof window.openPage === "function") {
        const url = notice.next === "community" ? "?page=community" : "?page=" + notice.next;
        try { history.pushState({}, "", url); } catch (e) {}
        window.openPage(notice.next);
        return;
      }

      if (typeof window.openPage === "function") {
        try { history.pushState({}, "", "?page=community"); } catch (e) {}
        window.openPage("community");
      } else {
        renderAccountPage();
      }

    } catch (error) {
      showMessage(error.message || "Login failed.", "error");
      button.disabled = false;
      button.textContent = "Login";
    }
  }

  async function handleSignup(event) {
    event.preventDefault();

    if (!supabaseClient) {
      showMessage("Supabase connection is not ready.", "error");
      return;
    }

    const fullName = document.getElementById("cmaSignupName").value.trim();
    const username = document.getElementById("cmaSignupUsername").value.trim().toLowerCase();
    const dob = document.getElementById("cmaSignupDob").value;
    const email = document.getElementById("cmaSignupEmail").value.trim();
    const password = document.getElementById("cmaSignupPassword").value;
    const confirmPassword = document.getElementById("cmaSignupConfirmPassword").value;
    const button = event.submitter;

    if (!fullName) {
      showMessage("Please enter your full name.", "error");
      return;
    }

    // Username: choto hater okkhor diye shuru, shudhu a-z, 0-9, _ ; 3-30.
    if (!/^[a-z][a-z0-9_]{2,29}$/.test(username)) {
      showMessage("Username-ta thik na — choto hater okkhor diye shuru koro, shudhu a-z, 0-9 ar _ use koro (3-30 okkhor).", "error");
      return;
    }

    // Username khali ache kina — RPC na thakle (SQL ekhono run hoy
    // nai) check skip kore egiye jao; UNIQUE constraint-i shesh
    // pahara, ar profile sync-e na mille number jora hobe.
    try {
      const { data: available, error: availError } =
        await supabaseClient.rpc("check_username_available", { p_username: username });
      if (!availError && available === false) {
        showMessage("Ei username-ta already newa hoye gese. Arekta try koro.", "error");
        return;
      }
    } catch (e) {}

    // Date of Birth: valid date hote hobe, future-e na, 1900-er age na.
    if (!dob) {
      showMessage("Please enter your date of birth.", "error");
      return;
    }
    const dobDate = new Date(dob + "T00:00:00");
    const today = new Date(); today.setHours(0, 0, 0, 0);
    if (isNaN(dobDate.getTime()) || dobDate > today || dobDate.getFullYear() < 1900) {
      showMessage("Please enter a valid date of birth.", "error");
      return;
    }

    if (password !== confirmPassword) {
      showMessage("Passwords do not match.", "error");
      return;
    }

    button.disabled = true;
    button.textContent = "Creating account...";

    try {
      const { data, error } = await supabaseClient.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName,
            username: username,
            date_of_birth: dob
          }
        }
      });

      if (error) throw error;

      if (data.session) {
        window.cmaStudentSession = data.session;
        if (typeof window.openPage === "function") {
          try { history.pushState({}, "", "?page=community"); } catch (e) {}
          window.openPage("community");
        } else {
          renderAccountPage();
        }
      } else {
        renderLogin();
        showMessage(
          "Account created! Please verify your email, then log in.",
          "success"
        );
      }

    } catch (error) {
      showMessage(error.message || "Account creation failed.", "error");
      button.disabled = false;
      button.textContent = "Create Account";
    }
  }

  async function renderAccountPage() {
    const content = getPageContent();
    if (!content) return;

    if (!supabaseClient) {
      content.innerHTML = accountStyles() + `
        <div class="cma-account-wrap">
          <h2>Account</h2>
          <p id="cmaAccountMessage">
            Supabase connection is not ready. Please check the configuration.
          </p>
        </div>
      `;
      return;
    }

    const { data, error } = await supabaseClient.auth.getUser();

    if (error || !data.user) {
      renderLogin();
      return;
    }

    window.cmaLoginNotice = null;
    const user = data.user;
    const fullName =
      user.user_metadata?.full_name || "Member";

    content.innerHTML = accountStyles() + `
      <div class="cma-account-wrap">
        <h2>My Account</h2>
        <div class="cma-account-subtitle">
          Your Neaara account information.
        </div>

        <div class="cma-account-info">
          <strong>Name:</strong> ${escapeHTML(fullName)}<br>
          <strong>Email:</strong> ${escapeHTML(user.email || "")}<br>
          <strong>Account:</strong> Member
        </div>


        <button class="cma-point-option" id="cmaPointOption" type="button">
          <span class="cma-point-option-ic"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5"/></svg></span>
          <span class="cma-point-option-tx"><b>Redeem your point</b><small id="cmaPointOptionBal">Tomar point: …</small></span>
          <span class="cma-point-option-arrow">›</span>
        </button>

        <button class="cma-account-btn" id="cmaLogoutBtn">
          Logout
        </button>

        <div id="cmaAccountMessage" role="status"></div>
      </div>
    `;

    document.getElementById("cmaLogoutBtn").addEventListener(
      "click",
      handleLogout
    );

    // Redeem option — click korle alada redeem page khulbe
    var pointOpt = document.getElementById("cmaPointOption");
    if (pointOpt) {
      pointOpt.addEventListener("click", function () { renderRedeemPage(user); });
      var optBal = document.getElementById("cmaPointOptionBal");
      if (window.CMAPoints) {
        CMAPoints.getBalance().then(function (b) {
          if (optBal) optBal.textContent = "Tomar point: " + CMAPoints.fmt(b);
        });
      } else if (window.CMAPointsReady) {
        window.CMAPointsReady.then(function (CP) {
          if (CP && optBal) CP.getBalance().then(function (b) { optBal.textContent = "Tomar point: " + CP.fmt(b); });
        });
      }
    }
  }

  // ---------- REDEEM PAGE ----------
  // Account-e "Redeem your point" option chaple alada page khulbe —
  // form + niche How to earn points.
  async function renderRedeemPage(user) {
    const content = getPageContent();
    if (!content) return;
    content.innerHTML = accountStyles() + `
      <div class="cma-account-wrap">
        <button class="cma-point-back" id="cmaRedeemBack" type="button">← Profile</button>
        <h2>Redeem your point</h2>
        <div class="cma-account-subtitle" id="cmaRedeemSubtitle">
          Point jomiye taka nao — 500 point minimum.
        </div>

        <div class="cma-point-redeem" id="cmaPointRedeem">
          <h3>Point Redeem</h3>
          <p class="cma-point-balance" id="cmaPointBalance">Tomar point: …</p>
          <p class="cma-point-note" id="cmaRedeemNote">500 point minimum • 10 point = ৳1</p>
          <label>Point likho
            <input id="cmaRedeemPoints" type="number" min="500" step="10" value="500">
          </label>
          <label>Taka pabe
            <input id="cmaRedeemTaka" type="text" readonly value="৳50">
          </label>
          <div class="cma-point-methods" id="cmaRedeemMethods">
            <button type="button" class="cma-point-method" data-method="bkash">bKash</button>
            <button type="button" class="cma-point-method" data-method="nagad">Nagad</button>
          </div>
          <label>Confirm your number
            <input id="cmaRedeemNumber" type="tel" inputmode="numeric" placeholder="01XXXXXXXXX" maxlength="11">
          </label>
          <button class="cma-account-btn" id="cmaRedeemSubmit" type="button">Redeem Request Pathao</button>
          <p class="cma-point-msg" id="cmaRedeemMsg" role="status"></p>
          <div class="cma-point-history" id="cmaRedeemHistory"></div>
        </div>

        <div class="cma-point-earn">
          <h3>How to earn points</h3>
          <ul>
            <li id="cmaEarnCommunity"><b>Community:</b> post korle 20 point, comment korle 10 point.</li>
            <li id="cmaEarnRedeem"><b>Redeem:</b> 500 point hole redeem korte parba — 10 point = ৳1.</li>
          </ul>
        </div>
      </div>
    `;
    document.getElementById("cmaRedeemBack").addEventListener("click", function () { if (typeof window.openPage === "function") { try { history.pushState({}, "", "?page=community-profile"); } catch (e) {} window.openPage("community-profile"); } else { renderAccountPage(); } });
    bindPointRedeem(user);
  }

  // ---------- POINT REDEEM ----------
  // Redeem page-e — balance, minimum, rate, bKash/Nagad beche number
  // diye request. Minimum + rate Admin > Point Management > Point Value
  // theke ashe (cma_point_settings). Request gele Admin Panel >
  // Point Management > Point Exchange-e jabe, approve/cancel hole
  // notification ashe.
  async function bindPointRedeem(user) {
    var box = document.getElementById("cmaPointRedeem");
    if (!box) return;
    var balEl = document.getElementById("cmaPointBalance");
    var ptsInput = document.getElementById("cmaRedeemPoints");
    var takaInput = document.getElementById("cmaRedeemTaka");
    var numInput = document.getElementById("cmaRedeemNumber");
    var methodsBox = document.getElementById("cmaRedeemMethods");
    var submitBtn = document.getElementById("cmaRedeemSubmit");
    var msgEl = document.getElementById("cmaRedeemMsg");
    var histEl = document.getElementById("cmaRedeemHistory");
    var method = "";
    var balance = 0;
    // Point Value (DB) theke ashe; load na howa porjonto default
    var S = { video_points: 100, post_points: 20, comment_points: 10, redeem_min_points: 500, redeem_points_per_taka: 10 };
    async function applySettings() {
      try {
        var CP = window.CMAPoints;
        if (!CP && window.CMAPointsReady) CP = await window.CMAPointsReady;
        if (CP) S = await CP.getSettings();
      } catch (e) {}
      var note = document.getElementById("cmaRedeemNote");
      if (note) note.textContent = S.redeem_min_points + " point minimum • " + S.redeem_points_per_taka + " point = ৳1";
      var sub = document.getElementById("cmaRedeemSubtitle");
      if (sub) sub.textContent = "Point jomiye taka nao — " + S.redeem_min_points + " point minimum.";
      var ec = document.getElementById("cmaEarnCommunity");
      if (ec) ec.innerHTML = "<b>Community:</b> post korle " + S.post_points + " point, comment korle " + S.comment_points + " point.";
      var er = document.getElementById("cmaEarnRedeem");
      if (er) er.innerHTML = "<b>Redeem:</b> " + S.redeem_min_points + " point hole redeem korte parba — " + S.redeem_points_per_taka + " point = ৳1.";
      if (ptsInput) {
        ptsInput.min = String(S.redeem_min_points);
        ptsInput.step = String(S.redeem_points_per_taka);
        if (!ptsInput.value || Number(ptsInput.value) < S.redeem_min_points) ptsInput.value = String(S.redeem_min_points);
      }
      refreshTaka();
    }

    function showMsg(text, ok) {
      if (!msgEl) return;
      msgEl.textContent = text;
      msgEl.style.color = ok ? "#16996B" : "#D63044";
    }
    function takaFor(pts) { return Math.floor((Number(pts) || 0) / (S.redeem_points_per_taka || 10)); }
    function refreshTaka() {
      if (takaInput) takaInput.value = "৳" + (window.CMAPoints ? CMAPoints.fmt(takaFor(ptsInput.value)) : takaFor(ptsInput.value));
    }
    function badge(status) {
      var map = { pending: ["Pending", "cma-badge pending"], approved: ["Approved", "cma-badge approved"], cancelled: ["Cancelled", "cma-badge cancelled"] };
      return map[status] || [status, "cma-badge pending"];
    }
    async function loadBalance() {
      if (!window.CMAPoints) return;
      balance = await CMAPoints.getBalance();
      if (balEl) balEl.textContent = "Tomar point: " + CMAPoints.fmt(balance);
    }
    async function loadHistory() {
      if (!window.CMAPoints || !histEl) return;
      var rows = await CMAPoints.getMyRedeems();
      histEl.innerHTML = "";
      var h = document.createElement("h4");
      h.textContent = "Amar request";
      histEl.appendChild(h);
      if (!rows.length) {
        var em = document.createElement("p");
        em.className = "cma-point-empty";
        em.textContent = "Ekhono kono redeem request nai.";
        histEl.appendChild(em);
        return;
      }
      rows.forEach(function (r) {
        var row = document.createElement("div");
        row.className = "cma-point-history-row";
        var left = document.createElement("div");
        left.textContent = CMAPoints.fmt(r.points) + " point • ৳" + CMAPoints.fmt(r.taka) + " • " + (r.method === "bkash" ? "bKash" : "Nagad") + " • " + (r.number || "");
        var sub = document.createElement("small");
        sub.textContent = r.created_at ? new Date(r.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
        left.appendChild(sub);
        var b = badge(r.status);
        var bd = document.createElement("span");
        bd.className = b[1];
        bd.textContent = b[0];
        row.append(left, bd);
        histEl.appendChild(row);
      });
    }

    if (ptsInput) ptsInput.addEventListener("input", refreshTaka);
    if (methodsBox) methodsBox.addEventListener("click", function (e) {
      var btn = e.target.closest(".cma-point-method");
      if (!btn) return;
      method = btn.dataset.method || "";
      methodsBox.querySelectorAll(".cma-point-method").forEach(function (m) {
        m.classList.toggle("selected", m === btn);
      });
    });

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.addEventListener("click", async function () {
        var CP = window.CMAPoints;
        if (!CP) { showMsg("Point system load hocche — ektu pore abar chap dao.", false); return; }
        var pts = Math.floor(Number(ptsInput.value) || 0);
        var num = (numInput.value || "").trim();
        if (pts < S.redeem_min_points) { showMsg(S.redeem_min_points + " point-er kom redeem kora jabe na.", false); return; }
        if (pts > balance) { showMsg("Tomar balance-e eto point nai.", false); return; }
        if (!method) { showMsg("bKash ba Nagad beche nao.", false); return; }
        if (!/^01[3-9]\d{8}$/.test(num)) { showMsg("Sothik 11 digit-er number dao (01 diye shuru).", false); return; }
        submitBtn.disabled = true;
        submitBtn.textContent = "Pathano hocche...";
        var res = await CP.requestRedeem(pts, takaFor(pts), method, num);
        submitBtn.disabled = false;
        submitBtn.textContent = "Redeem Request Pathao";
        if (res && res.ok) {
          showMsg("Request geche! Admin approve korle ৳" + CP.fmt(takaFor(pts)) + " tomar number-e jabe.", true);
          ptsInput.value = String(S.redeem_min_points);
          numInput.value = "";
          method = "";
          methodsBox.querySelectorAll(".cma-point-method").forEach(function (m) { m.classList.remove("selected"); });
          refreshTaka();
          await loadBalance();
          await loadHistory();
        } else {
          showMsg(CP.redeemErrorText(res && res.error), false);
        }
      });
    }

    // CMAPoints load howa porjonto submit bondho thakbe
    if (window.CMAPoints) {
      submitBtn.disabled = false;
      refreshTaka();
      loadBalance();
      loadHistory();
    } else if (window.CMAPointsReady) {
      window.CMAPointsReady.then(function (CP) {
        if (!CP) { if (balEl) balEl.textContent = "Point system load hoy nai — page reload dao."; return; }
        submitBtn.disabled = false;
        refreshTaka();
        loadBalance();
        loadHistory();
      });
    }
    // Point Value ashle note/subtitle/earn-list/input update hobe
    applySettings();
  }

  async function handleLogout() {
    if (!supabaseClient) return;

    const button = document.getElementById("cmaLogoutBtn");
    if (button) {
      button.disabled = true;
      button.textContent = "Logging out...";
    }

    const { error } = await supabaseClient.auth.signOut();

    if (error) {
      if (button) {
        button.disabled = false;
        button.textContent = "Logout";
      }
      showMessage(error.message, "error");
      return;
    }

    window.cmaStudentSession = null;
    renderLogin();
  }

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, function (character) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      }[character];
    });
  }

  window.cmaRequireStudentLogin = async function () {
    if (!supabaseClient) {
      alert("Neaara login system is not connected yet.");
      return false;
    }

    const { data, error } = await supabaseClient.auth.getSession();

    if (error || !data.session) {
      alert(LOGIN_ERROR);
      return false;
    }

    window.cmaStudentSession = data.session;
    return true;
  };

  window.renderAccountPage = renderAccountPage;
  window.renderRedeemPage = renderRedeemPage;

  if (supabaseClient) {
    supabaseClient.auth.onAuthStateChange(function (_event, session) {
      window.cmaStudentSession = session;
      document.body.classList.toggle("logged-in", !!session);
    });
  }

})();
      
