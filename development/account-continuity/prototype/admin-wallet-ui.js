/* Development-only administrator wallet step-up UI.
 * This module does not execute on ordinary sign-in. A wallet prompt is made
 * only after an authorized user confirms administrator access and clicks the
 * shared Wallet control in the homepage header. No transaction method is used.
 * No wallet/provider result creates an account role or permission.
 */
(function () {
  "use strict";

  var busy = false;
  var MAX_MESSAGE_CHARS = 8192;
  var pendingHeaderWalletConnection = null;

  function setHeaderWalletState(state) {
    var root = document.documentElement;
    if (state === "waiting") {
      root.setAttribute("data-admin-wallet-connect-pending", "true");
    } else {
      root.removeAttribute("data-admin-wallet-connect-pending");
    }
    document.dispatchEvent(new CustomEvent("astrocrown:admin-wallet-connect-state", {
      detail: { state: state }
    }));
  }

  function updateHeaderWalletNotice(message) {
    var status = document.getElementById("admin-wallet-connect-notice-status");
    if (status) status.textContent = message;
    feedback(message);
  }

  function requestHeaderWalletConnection(options) {
    if (!window.ethereum || typeof window.ethereum.request !== "function") {
      return Promise.reject(new Error("No compatible browser wallet is available. Your ordinary account remains usable without a wallet."));
    }
    if (pendingHeaderWalletConnection) {
      return Promise.reject(new Error("A wallet connection request is already active."));
    }

    return new Promise(function (resolve) {
      var notice = document.createElement("section");
      notice.id = "admin-wallet-connect-notice";
      notice.className = "admin-wallet-connect-notice";
      notice.setAttribute("aria-label", "Administrator wallet connection");
      notice.innerHTML =
        '<strong>Connect an administrator wallet</strong>' +
        '<p id="admin-wallet-connect-notice-status" role="status" aria-live="polite">' +
          (options && options.firstEnrollment
            ? "No administrator wallet is registered yet. For security, the first one must be the exact immutable primary owner EVM wallet for this account. After it is enrolled and verified, additional administrator wallets can be added through a fresh administrator session. No transaction or balance is required."
            : "Connect an EVM wallet for this administrator request. Only a wallet registered to this account can complete administrator verification. No transaction or balance is required.") +
        '</p>' +
        '<div class="admin-wallet-connect-notice-actions">' +
          '<button type="button" class="admin-wallet-connect-start" id="admin-wallet-connect-start">Connect administrator wallet</button>' +
          '<button type="button" id="admin-wallet-connect-cancel">Cancel wallet request</button>' +
        '</div>';
      document.body.appendChild(notice);

      var cancelButton = document.getElementById("admin-wallet-connect-cancel");
      var settled = false;
      function finish(result) {
        if (settled) return;
        settled = true;
        if (pendingHeaderWalletConnection &&
            pendingHeaderWalletConnection.notice === notice) {
          pendingHeaderWalletConnection = null;
        }
        notice.remove();
        setHeaderWalletState(result ? "connected" : "idle");
        resolve(result);
      }

      pendingHeaderWalletConnection = {
        notice: notice,
        connecting: false,
        finish: finish
      };
      // Capture this exact request. Without this local reference, a strict-mode
      // ReferenceError would make the visible Connect button appear inert.
      var pending = pendingHeaderWalletConnection;
      var connectButton = document.getElementById("admin-wallet-connect-start");
      connectButton.addEventListener("click", function () {
        if (pendingHeaderWalletConnection !== pending || pending.connecting) return;
        document.dispatchEvent(new CustomEvent("astrocrown:header-wallet-connect"));
      });
      cancelButton.addEventListener("click", function () {
        finish(null);
      });
      setHeaderWalletState("waiting");
      if (connectButton && typeof connectButton.focus === "function") connectButton.focus();
    });
  }

  document.addEventListener("astrocrown:header-wallet-connect", async function () {
    var pending = pendingHeaderWalletConnection;
    if (!pending || pending.connecting) return;
    var provider = window.ethereum;
    if (!provider || typeof provider.request !== "function") {
      updateHeaderWalletNotice("No compatible EVM browser wallet was detected. Install or unlock a supported wallet, then select Connect administrator wallet to retry, or cancel.");
      return;
    }

    pending.connecting = true;
    var connectButton = document.getElementById("admin-wallet-connect-start");
    if (connectButton) {
      connectButton.disabled = true;
      connectButton.textContent = "Waiting for wallet…";
    }
    updateHeaderWalletNotice("Waiting for the wallet connection approval. No transaction will be submitted.");
    try {
      var accounts = await provider.request({ method: "eth_requestAccounts" });
      if (!Array.isArray(accounts) || !accounts.length || accounts.some(function (item) {
        return typeof item !== "string" || !/^0x[0-9a-f]{40}$/i.test(item);
      })) {
        throw new Error("The wallet provider did not return a valid account list. Try again or cancel.");
      }
      if (pendingHeaderWalletConnection === pending) {
        pending.finish({ provider: provider, accounts: accounts });
      }
    } catch (error) {
      if (pendingHeaderWalletConnection === pending) {
        pending.connecting = false;
        var retryButton = document.getElementById("admin-wallet-connect-start");
        if (retryButton) {
          retryButton.disabled = false;
          retryButton.textContent = "Connect administrator wallet";
        }
        updateHeaderWalletNotice(error && typeof error.message === "string"
          ? error.message + " Select Connect administrator wallet to retry, or cancel."
          : "The wallet connection was not completed. Select Connect administrator wallet to retry, or cancel.");
      }
    }
  });

  function feedback(message) {
    var adminDashboard = document.getElementById("admin-dashboard");
    var target = adminDashboard && !adminDashboard.hidden
      ? document.getElementById("admin-wallet-enrollment-feedback")
      : document.getElementById("account-admin-access-feedback");
    if (target) target.textContent = message || "";
  }

  function workspaceApiPath(path) {
    if (typeof path !== "string" || path.indexOf("/api/") !== 0) return path;
    var workspaceApi = window.AstroCrownAccountWorkspaceAPI;
    if (!workspaceApi || typeof workspaceApi.apiPath !== "function") {
      throw new Error("The account workspace context is unavailable. Reload the account page before requesting administrator access.");
    }
    return workspaceApi.apiPath(path);
  }

  async function requestJson(path, body) {
    var options = {
      method: body === undefined ? "GET" : "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: { "Accept": "application/json" }
    };
    if (body !== undefined) {
      options.headers["Content-Type"] = "application/json";
      options.body = JSON.stringify(body);
    }
    var response = await fetch(workspaceApiPath(path), options);
    var payload = {};
    try {
      payload = await response.json();
    } catch (_error) {
      payload = {};
    }
    if (!response.ok) {
      throw new Error(typeof payload.error === "string" ? payload.error : "The server rejected this administrator access request.");
    }
    return payload;
  }

  function utf8Hex(value) {
    var bytes = new TextEncoder().encode(value);
    var result = "0x";
    for (var i = 0; i < bytes.length; i += 1) {
      result += bytes[i].toString(16).padStart(2, "0");
    }
    return result;
  }

  function closeDialog(dialog) {
    if (dialog.open && typeof dialog.close === "function") dialog.close();
    else dialog.removeAttribute("open");
  }

  var accessPromptTrigger = null;

  function administratorAccessDialog() {
    var dialog = document.getElementById("admin-access-dialog");
    if (dialog) return dialog;

    dialog = document.createElement("dialog");
    dialog.id = "admin-access-dialog";
    dialog.className = "admin-wallet-proof-dialog";
    dialog.setAttribute("aria-labelledby", "admin-access-title");
    dialog.innerHTML =
      '<div class="admin-wallet-proof-shell">' +
        '<div class="admin-wallet-proof-heading">' +
          '<div><p class="account-dashboard-kicker">ASTROCROWN · ADMIN ACCESS</p><h2 id="admin-access-title">Administrator access</h2></div>' +
          '<button class="admin-wallet-proof-close" id="admin-access-close" type="button" aria-label="Close administrator access dialog">×</button>' +
        '</div>' +
        '<p class="admin-wallet-proof-explainer">Administrator access is available only when the signed-in account already has an administrator role assigned by the server. Continuing rechecks that role and reuses any still-valid administrator step-up; otherwise, it asks you to choose a registered wallet and review a one-time signature. <strong>The signature does not authorize a blockchain transaction.</strong></p>' +
        '<p class="admin-wallet-proof-explainer">No wallet is requested until you select Continue. Never enter or share a seed phrase, private key or recovery secret.</p>' +
        '<p class="admin-wallet-proof-status" id="admin-access-status" role="status" aria-live="polite">No wallet request has been sent. Continue when you are ready, or cancel to return to your account.</p>' +
        '<div class="admin-wallet-proof-actions">' +
          '<button class="account-secondary" id="admin-access-cancel" type="button">Cancel</button>' +
          '<button class="account-primary" id="admin-access-continue" type="button">Continue to administrator access</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(dialog);

    var closeButton = document.getElementById("admin-access-close");
    var cancelButton = document.getElementById("admin-access-cancel");
    var continueButton = document.getElementById("admin-access-continue");

    function closePrompt(restoreFocus) {
      closeDialog(dialog);
      if (restoreFocus && accessPromptTrigger && typeof accessPromptTrigger.focus === "function") {
        accessPromptTrigger.focus();
      }
      accessPromptTrigger = null;
    }
    function cancelPrompt() {
      closePrompt(true);
    }
    function onNativeCancel(event) {
      event.preventDefault();
      cancelPrompt();
    }
    function onBackdrop(event) {
      if (event.target === dialog) cancelPrompt();
    }

    closeButton.addEventListener("click", cancelPrompt);
    cancelButton.addEventListener("click", cancelPrompt);
    dialog.addEventListener("cancel", onNativeCancel);
    dialog.addEventListener("click", onBackdrop);
    continueButton.addEventListener("click", function () {
      // The step-up routine rechecks the server role and active account session
      // before it can request a wallet connection or signature.
      closePrompt(true);
      requestAdminWalletAccess();
    });
    return dialog;
  }

  function openAdministratorAccessPrompt() {
    if (busy) return;
    var dialog = administratorAccessDialog();
    if (dialog.open) return;
    accessPromptTrigger = document.activeElement;
    var statusNode = document.getElementById("admin-access-status");
    if (statusNode) {
      statusNode.textContent = "No wallet request has been sent. Continue when you are ready, or cancel to return to your account.";
    }
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "open");
    var continueButton = document.getElementById("admin-access-continue");
    if (continueButton) continueButton.focus();
  }

  function signatureReviewDialog() {
    var dialog = document.getElementById("admin-wallet-proof-dialog");
    if (dialog) return dialog;

    dialog = document.createElement("dialog");
    dialog.id = "admin-wallet-proof-dialog";
    dialog.className = "admin-wallet-proof-dialog";
    dialog.setAttribute("aria-labelledby", "admin-wallet-proof-title");
    dialog.innerHTML =
      '<div class="admin-wallet-proof-shell">' +
        '<div class="admin-wallet-proof-heading">' +
          '<div><p class="account-dashboard-kicker">ASTROCROWN · ADMIN ACCESS</p><h2 id="admin-wallet-proof-title">Review wallet signature</h2></div>' +
          '<button class="admin-wallet-proof-close" id="admin-wallet-proof-close" type="button" aria-label="Close wallet verification">×</button>' +
        '</div>' +
        '<p class="admin-wallet-proof-explainer">Read the exact message below. Signing proves control of a registered wallet for this already-authorized account. <strong>It does not authorize a blockchain transaction.</strong> The server never asks for a private key or seed phrase.</p>' +
        '<pre class="admin-wallet-proof-message" id="admin-wallet-proof-message" tabindex="0"></pre>' +
        '<p class="admin-wallet-proof-status" id="admin-wallet-proof-status" role="status" aria-live="polite"></p>' +
        '<div class="admin-wallet-proof-actions">' +
          '<button class="account-secondary" id="admin-wallet-proof-cancel" type="button">Cancel</button>' +
          '<button class="account-primary" id="admin-wallet-proof-sign" type="button">Sign this message</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(dialog);
    return dialog;
  }

  function reviewAndSign(provider, address, chainId, message) {
    if (typeof message !== "string" || !message || message.length > MAX_MESSAGE_CHARS) {
      return Promise.reject(new Error("The server returned an invalid wallet message."));
    }
    var dialog = signatureReviewDialog();
    var messageNode = document.getElementById("admin-wallet-proof-message");
    var statusNode = document.getElementById("admin-wallet-proof-status");
    var signButton = document.getElementById("admin-wallet-proof-sign");
    var cancelButton = document.getElementById("admin-wallet-proof-cancel");
    var closeButton = document.getElementById("admin-wallet-proof-close");

    messageNode.textContent = message;
    statusNode.textContent = "";
    signButton.disabled = false;

    return new Promise(function (resolve) {
      var done = false;
      function finish(value) {
        if (done) return;
        done = true;
        signButton.removeEventListener("click", onSign);
        cancelButton.removeEventListener("click", onCancel);
        closeButton.removeEventListener("click", onCancel);
        dialog.removeEventListener("cancel", onNativeCancel);
        dialog.removeEventListener("click", onBackdrop);
        closeDialog(dialog);
        resolve(value);
      }
      function onCancel() { finish(null); }
      function onNativeCancel(event) {
        event.preventDefault();
        finish(null);
      }
      function onBackdrop(event) {
        if (event.target === dialog) finish(null);
      }
      async function onSign() {
        if (signButton.disabled) return;
        signButton.disabled = true;
        statusNode.textContent = "Checking that the selected wallet and chain have not changed…";
        try {
          var currentAccounts = await provider.request({ method: "eth_accounts" });
          var currentChain = await provider.request({ method: "eth_chainId" });
          var currentChainId = typeof currentChain === "string" && /^0x[0-9a-f]+$/i.test(currentChain)
            ? Number.parseInt(currentChain, 16)
            : NaN;
          if (!Array.isArray(currentAccounts) || !currentAccounts.some(function (item) {
            return typeof item === "string" && item.toLowerCase() === address.toLowerCase();
          })) {
            throw new Error("The connected wallet changed. Cancel this request and start again with the registered wallet.");
          }
          if (!Number.isSafeInteger(currentChainId) || currentChainId !== chainId) {
            throw new Error("The selected network changed. Cancel this request and start again on the registered chain.");
          }
          statusNode.textContent = "Confirm the signature in your wallet. No transaction will be submitted.";
          var signature = await provider.request({
            method: "personal_sign",
            params: [utf8Hex(message), address]
          });
          if (typeof signature !== "string" || !/^0x[0-9a-f]+$/i.test(signature)) {
            throw new Error("The wallet did not return a valid signature.");
          }
          finish(signature);
        } catch (error) {
          statusNode.textContent = error && typeof error.message === "string"
            ? error.message
            : "The wallet rejected the signature request. No administrator access was granted.";
          signButton.disabled = false;
        }
      }

      signButton.addEventListener("click", onSign);
      cancelButton.addEventListener("click", onCancel);
      closeButton.addEventListener("click", onCancel);
      dialog.addEventListener("cancel", onNativeCancel);
      dialog.addEventListener("click", onBackdrop);
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "open");
      messageNode.focus();
    });
  }

  async function requestInitialAdminWalletEnrollment(provider, accounts, chainId, primaryIdentityWallet) {
    feedback("No administrator wallet is enrolled yet. The first one must be the immutable primary owner EVM wallet; AstroCrown will verify a fresh signature before registration…");
    if (!Array.isArray(accounts) || !accounts.length || accounts.some(function (item) {
      return typeof item !== "string" || !/^0x[0-9a-f]{40}$/i.test(item);
    })) {
      throw new Error("The connected provider did not return a valid wallet account list.");
    }
    if (!Number.isSafeInteger(chainId) || chainId <= 0) {
      throw new Error("The connected wallet did not return a valid network identifier.");
    }
    if (!primaryIdentityWallet ||
        primaryIdentityWallet.chainNamespace !== "eip155" ||
        primaryIdentityWallet.family !== "evm-eoa" ||
        primaryIdentityWallet.proofMethod !== "eip191-personal-sign" ||
        typeof primaryIdentityWallet.address !== "string" ||
        !/^0x[0-9a-f]{40}$/i.test(primaryIdentityWallet.address) ||
        Number(primaryIdentityWallet.chainId) !== chainId ||
        !accounts.some(function (item) {
          return item.toLowerCase() === primaryIdentityWallet.address.toLowerCase();
        })) {
      throw new Error("The first administrator wallet must be the exact immutable primary owner EVM wallet used by this account, on its registered network. Switch to that owner address and network, then retry. A different wallet cannot initialize administrator access.");
    }
    var address = primaryIdentityWallet.address;
    var challenge = await requestJson("/api/admin/wallet-enrollment-challenge", {
      address: address,
      chainId: chainId
    });
    if (challenge.transactionAuthorized !== false ||
        challenge.purpose !== "administrator-wallet-enrollment" ||
        challenge.enrollmentType !== "initial" ||
        typeof challenge.message !== "string" ||
        typeof challenge.address !== "string") {
      throw new Error("The server did not return the expected first-wallet enrollment challenge.");
    }
    var signature = await reviewAndSign(
      provider, challenge.address, challenge.chainId, challenge.message
    );
    if (!signature) {
      feedback("First-wallet enrollment was cancelled. Your ordinary account remains signed in and no administrator access was granted.");
      return false;
    }
    feedback("Verifying that you control the proposed first administrator wallet…");
    var enrolled = await requestJson("/api/admin/wallet-enrollment-verify", {
      challengeId: challenge.challengeId,
      message: challenge.message,
      signature: signature
    });
    if (enrolled.adminRoleAssigned !== true ||
        enrolled.adminDashboardEntryAllowed !== true ||
        enrolled.adminWalletCount !== 1 ||
        enrolled.walletEnrolledAddress.toLowerCase() !== challenge.address.toLowerCase() ||
        enrolled.adminWalletAuthenticated !== false ||
        enrolled.adminSessionAuthorized !== false ||
        enrolled.admin !== false) {
      throw new Error("The server did not confirm the expected first-wallet enrollment state. Administrator access remains closed.");
    }
    feedback("Your first wallet is enrolled. A second, fresh signature will now be requested specifically to authorize this administrator session.");
    return true;
  }

  async function requestAdminWalletAccess() {
    if (busy) return;
    busy = true;
    try {
      feedback("Checking the account's server-assigned administrator role…");
      var accountStatus = await requestJson("/api/account/status");
      if (accountStatus.authenticated !== true || accountStatus.adminRoleAssigned !== true ||
          accountStatus.adminDashboardEntryAllowed !== true) {
        throw new Error("This account has no server-assigned administrator role. Connecting a wallet cannot create one.");
      }
      if (accountStatus.adminSessionAuthorized === true) {
        window.location.hash = "admin";
        return;
      }
      var walletOptions = await requestJson("/api/admin/wallet-options");
      if (!Array.isArray(walletOptions.wallets)) {
        throw new Error("The server returned an invalid administrator wallet registry.");
      }

      var firstWalletEnrollment = walletOptions.wallets.length === 0 &&
        accountStatus.adminWalletEverEnrolled !== true;
      if (walletOptions.wallets.length === 0 && accountStatus.adminWalletEverEnrolled === true) {
        throw new Error("This account has previously enrolled administrator wallets, but none are currently active. A separate owner-authorized recovery review is required; a new wallet cannot reinitialize administrator access.");
      }
      feedback(firstWalletEnrollment
        ? "No administrator wallet is registered yet. The first registration must be proved by this account's immutable primary owner wallet."
        : "Connect an administrator wallet to continue. Only an enrolled wallet can verify this administrator session.");
      var walletConnection = await requestHeaderWalletConnection({
        firstEnrollment: firstWalletEnrollment
      });
      if (!walletConnection) {
        feedback("Wallet connection was cancelled. Your ordinary account remains signed in; no administrator access was granted.");
        return;
      }
      var provider = walletConnection.provider;
      var accounts = walletConnection.accounts;
      if (!Array.isArray(accounts) || !accounts.length || accounts.some(function (item) {
        return typeof item !== "string" || !/^0x[0-9a-f]{40}$/i.test(item);
      })) {
        throw new Error("The connected provider did not return a valid wallet account list.");
      }
      var chainHex = await provider.request({ method: "eth_chainId" });
      var chainId = typeof chainHex === "string" && /^0x[0-9a-f]+$/i.test(chainHex)
        ? Number.parseInt(chainHex, 16)
        : NaN;
      if (!Number.isSafeInteger(chainId) || chainId <= 0) {
        throw new Error("The connected wallet did not return a valid network identifier.");
      }
      if (walletOptions.wallets.length === 0) {
        var initialWalletEnrolled = await requestInitialAdminWalletEnrollment(
          provider, accounts, chainId, accountStatus.primaryIdentityWallet
        );
        if (!initialWalletEnrolled) return;
        walletOptions = await requestJson("/api/admin/wallet-options");
        if (!Array.isArray(walletOptions.wallets) || walletOptions.wallets.length !== 1) {
          throw new Error("The first administrator wallet was not available for the separate access-verification step.");
        }
      }
      var matchingWallet = walletOptions.wallets.find(function (wallet) {
        return wallet && typeof wallet.address === "string" &&
          wallet.chainId === chainId &&
          accounts.some(function (connectedAddress) {
            return connectedAddress.toLowerCase() === wallet.address.toLowerCase();
          });
      });
      if (!matchingWallet) {
        throw new Error("None of the connected wallet accounts matches a registered administrator wallet on this network. Switch to one of your registered wallets and retry. No signature was requested.");
      }
      var address = matchingWallet.address;

      feedback("Requesting a short-lived proof-of-control challenge for the selected registered wallet…");
      var challenge = await requestJson("/api/admin/wallet-challenge", {
        address: address,
        chainId: chainId
      });
      if (challenge.transactionAuthorized !== false ||
          challenge.purpose !== "administrator-session-step-up" ||
          typeof challenge.message !== "string") {
        throw new Error("The server response did not match the expected signature-only administrator challenge.");
      }

      var signature = await reviewAndSign(provider, challenge.address, challenge.chainId, challenge.message);
      if (!signature) {
        feedback("Wallet verification was cancelled. Your ordinary account remains signed in; no administrator access was granted.");
        return;
      }

      feedback("Submitting the signature for server-side verification…");
      var verified = await requestJson("/api/admin/wallet-verify", {
        challengeId: challenge.challengeId,
        message: challenge.message,
        signature: signature
      });
      if (verified.adminRoleAssigned !== true || verified.adminDashboardEntryAllowed !== true ||
          verified.adminWalletAuthenticated !== true ||
          verified.adminSessionAuthorized !== true || verified.admin !== true) {
        throw new Error("The server did not authorize the administrator session. The dashboard remains closed.");
      }
      feedback("Administrator wallet verification succeeded. Opening the separate Administrator dashboard…");
      window.location.hash = "admin";
    } catch (error) {
      feedback(error && typeof error.message === "string"
        ? error.message
        : "Administrator wallet verification failed. No access was granted.");
    } finally {
      setHeaderWalletState("idle");
      busy = false;
    }
  }


  async function requestAdditionalWalletEnrollment() {
    if (busy) return;
    busy = true;
    try {
      feedback("Checking the current administrator session before wallet enrollment…");
      var accountStatus = await requestJson("/api/account/status");
      if (accountStatus.authenticated !== true ||
          accountStatus.adminRoleAssigned !== true ||
          accountStatus.adminDashboardEntryAllowed !== true ||
          accountStatus.adminSessionAuthorized !== true) {
        throw new Error("A currently wallet-verified administrator session is required before another wallet can be enrolled.");
      }
      var walletOptions = await requestJson("/api/admin/wallet-options");
      if (!Array.isArray(walletOptions.wallets) || walletOptions.wallets.length >= 3) {
        throw new Error("This account already has the maximum of three active wallets.");
      }
      feedback("Use the Wallet button in the homepage header to connect the new administrator wallet…");
      var walletConnection = await requestHeaderWalletConnection();
      if (!walletConnection) {
        feedback("Wallet connection was cancelled. No new wallet was enrolled.");
        return;
      }
      var provider = walletConnection.provider;
      var accounts = walletConnection.accounts;
      if (!Array.isArray(accounts) || !accounts.length || accounts.some(function (item) {
        return typeof item !== "string" || !/^0x[0-9a-f]{40}$/i.test(item);
      })) {
        throw new Error("The connected provider did not return a valid wallet account list.");
      }
      var chainHex = await provider.request({ method: "eth_chainId" });
      var chainId = typeof chainHex === "string" && /^0x[0-9a-f]+$/i.test(chainHex)
        ? Number.parseInt(chainHex, 16)
        : NaN;
      if (!Number.isSafeInteger(chainId) || chainId <= 0) {
        throw new Error("The connected wallet did not return a valid network identifier.");
      }
      var currentWallets = walletOptions.wallets;
      var candidate = accounts.find(function (address) {
        return !currentWallets.some(function (item) {
          return item && typeof item.address === "string" &&
            item.address.toLowerCase() === address.toLowerCase();
        });
      });
      if (!candidate) {
        throw new Error("None of the connected wallet accounts is a new address on this network. Switch to a wallet not already registered and retry. No enrollment signature was requested.");
      }

      feedback("Requesting a one-time enrollment message for the new wallet…");
      var challenge = await requestJson("/api/admin/wallet-enrollment-challenge", {
        address: candidate,
        chainId: chainId
      });
      if (challenge.transactionAuthorized !== false ||
          challenge.purpose !== "administrator-wallet-enrollment" ||
          typeof challenge.message !== "string" ||
          typeof challenge.address !== "string") {
        throw new Error("The server response did not match the expected signature-only wallet enrollment challenge.");
      }
      var signature = await reviewAndSign(provider, challenge.address, challenge.chainId, challenge.message);
      if (!signature) {
        feedback("Wallet enrollment was cancelled. No wallet was added.");
        return;
      }

      feedback("Verifying proof-of-control for the proposed wallet…");
      var enrolled = await requestJson("/api/admin/wallet-enrollment-verify", {
        challengeId: challenge.challengeId,
        message: challenge.message,
        signature: signature
      });
      if (enrolled.adminRoleAssigned !== true ||
          enrolled.adminDashboardEntryAllowed !== true ||
          enrolled.adminWalletCount < 1 ||
          enrolled.adminWalletAuthenticated !== false ||
          enrolled.adminSessionAuthorized !== false ||
          enrolled.admin !== false) {
        throw new Error("The server did not return the expected post-enrollment state. Keep the console closed and verify the account state.");
      }

      document.dispatchEvent(new CustomEvent("astrocrown:admin-wallet-enrolled"));
      window.location.hash = "account";
    } catch (error) {
      feedback(error && typeof error.message === "string"
        ? error.message
        : "The additional wallet could not be enrolled. No change was confirmed.");
    } finally {
      setHeaderWalletState("idle");
      busy = false;
    }
  }

  document.addEventListener("astrocrown:request-admin-wallet-access", openAdministratorAccessPrompt);
  document.addEventListener("astrocrown:request-admin-wallet-enrollment", requestAdditionalWalletEnrollment);
}());
