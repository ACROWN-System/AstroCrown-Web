(function () {
  "use strict";

  var dialog = document.getElementById("account-dialog");
  var content = document.getElementById("account-content");
  var feedback = document.getElementById("account-feedback");
  var openButton = document.getElementById("open-account-dialog");
  var walletConnectButton = document.getElementById("wallet-connect-trigger");
  var accountMenu = document.getElementById("account-menu");
  var closeButton = document.getElementById("account-dialog-close");
  var dialogContextLabel = document.getElementById("account-dialog-context");
  var dashboard = document.getElementById("account-dashboard");
  var dashboardContent = document.getElementById("account-dashboard-content");
  var personalProfilePage = document.getElementById("account-personal-profile-page");
  var personalProfileContent = document.getElementById("account-personal-profile-content");
  var settingsPage = document.getElementById("account-settings-page");
  var settingsContent = document.getElementById("account-settings-content");
  var adminDashboard = document.getElementById("admin-dashboard");
  var adminDashboardContent = document.getElementById("admin-dashboard-content");
  var mainContent = document.getElementById("main-content");
  var communicationsButton = document.getElementById("open-communications");
  var communicationsBadge = document.getElementById("communications-unread-count");
  var communicationsPage = document.getElementById("communications-page");
  var tokenStudioDevelopmentPage = document.getElementById("token-studio-development-page");
  var communicationsContent = document.getElementById("communications-content");
  var communicationsState = { items: [], unreadCounts: { alerts: 0, messages: 0 }, nextCursor: null };
  var activeCommunicationsSection = "alerts";
  var mode = "signin";
  // Remove obsolete Wallet-button state formats. The current tab-scoped record
  // stores only the public identity selected after the user completed Connect.
  try {
    window.sessionStorage.removeItem("astrocrown.wallet-session.v1");
    window.sessionStorage.removeItem("astrocrown.wallet-session.active");
  } catch (_error) {
    // Storage may be unavailable; the Wallet flow still works for this page.
  }
  var walletSessionRecordStorageKey = "astrocrown.wallet-session.v3";
  var walletSessionRecords = [];
  var walletOnlyConnections = [];
  var activeWalletOnlyConnectionId = "";
  var walletSessionStatusRefreshId = 0;
  var walletSessionStatusChecking = false;
  var walletSessionStatusListenerSources = new WeakSet();
  var accountState = { authenticated: false };
  var sessionWarningInterval = null;
  var sessionWarningServerTime = "";
  var sessionWarningClockOffsetMs = 0;
  var sessionWarningExpiredRefreshPending = false;
  var sessionWarningRenewing = false;
  var sessionWarningExpired = false;
  var focusBeforeOpen = null;
  var busy = false;
  var pendingAdminWalletMessage = null;
  var accountResultDialog = null;
  var walletInstallationDialog = null;
  var linkedWalletCandidate = null;
  var accountTermsVersion = "account-terms-draft-0.6-2026-12-03";
  var walletTermsVersion = "wallet-connection-terms-draft-0.1-2026-12-02";
  var privacyPolicyVersion = "privacy-policy-draft-0.6-2026-12-03";
  var walletLossNoticeVersion = "wallet-loss-warning-2026-11-28-v2";
  var accountTermsLastUpdated = "03/12/26";
  var walletTermsLastUpdated = "02/12/26";
  var privacyPolicyLastUpdated = "03/12/26";
  var discoveredWalletProviders = [];
  var discoveredSolanaWalletProviders = [];
  var discoveredBitcoinWalletProviders = [];
  var discoveredTronWalletProviders = [];
  var announcedTronWalletProviders = new Map();
  var tronTip6963ListenerInstalled = false;
  var discoveredPrimaryWalletProviders = [];
  var preferredWalletProviderHint = "";
  var announcedEip6963Providers = new Map();
  var eip6963ListenerInstalled = false;
  var walletStandardListenerInstalled = false;
  var walletStandardWallets = new Map();
  var walletStandardSequence = 0;
  var selectedWalletProvider = null;
  var selectedSolanaWallet = null;
  var selectedWalletProviderId = "";
  var selectedWalletAddress = "";
  var queryParams = new URLSearchParams(window.location.search);
  var workspaceStorageKey = "astrocrown.account.workspace.v1";
  var workspaceIdPattern = /^[A-Za-z0-9_-]{22}$/;

  function generateAccountWorkspaceId() {
    var random = new Uint8Array(16);
    if (!window.crypto || typeof window.crypto.getRandomValues !== "function") {
      throw new Error("This browser does not provide secure random values required for an independent account workspace.");
    }
    window.crypto.getRandomValues(random);
    var binary = "";
    for (var i = 0; i < random.length; i++) binary += String.fromCharCode(random[i]);
    return window.btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
  }

  function initializeAccountWorkspace() {
    var url = new URL(window.location.href);
    var forceNew = url.searchParams.get("astrocrown_new_workspace") === "1";
    var workspaceId = "";
    var storageAvailable = true;

    if (!forceNew) {
      try {
        workspaceId = window.sessionStorage.getItem(workspaceStorageKey) || "";
      } catch (_error) {
        storageAvailable = false;
      }
    }

    if (!workspaceIdPattern.test(workspaceId) && !forceNew && !storageAvailable) {
      var urlWorkspace = url.searchParams.get("acrown_workspace") || "";
      if (workspaceIdPattern.test(urlWorkspace)) workspaceId = urlWorkspace;
    }

    if (forceNew || !workspaceIdPattern.test(workspaceId)) {
      workspaceId = generateAccountWorkspaceId();
    }

    if (storageAvailable) {
      try {
        window.sessionStorage.setItem(workspaceStorageKey, workspaceId);
      } catch (_error) {
        storageAvailable = false;
      }
    }

    url.searchParams.delete("astrocrown_new_workspace");
    if (storageAvailable) {
      url.searchParams.delete("acrown_workspace");
    } else {
      url.searchParams.set("acrown_workspace", workspaceId);
    }
    if (forceNew || url.search !== window.location.search) {
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    }
    return workspaceId;
  }

  var accountWorkspaceId = initializeAccountWorkspace();
  // Share one read-only, non-secret API path builder with sibling first-party UI
  // modules. The workspace ID remains routing metadata, never auth evidence.
  Object.defineProperty(window, "AstroCrownAccountWorkspaceAPI", {
    value: Object.freeze({
      apiPath: function (path) {
        if (typeof path !== "string" || path.indexOf("/api/") !== 0) return path;
        return "/w/" + accountWorkspaceId + path;
      }
    }),
    enumerable: false,
    configurable: false,
    writable: false
  });
  var forceBrowserDemo = queryParams.get("account-preview-demo") === "1";
  var runtimeMarker = document.querySelector('meta[name="astro-account-runtime"]');
  var workerStagingMode = Boolean(
    runtimeMarker && runtimeMarker.content === "worker-staging" &&
    window.location.protocol === "https:"
  );
  // Only the explicitly marked Cloudflare staging Worker may authenticate.
  // Local files, localhost pages and generic previews remain read-only demos.
  var browserPreviewMode = forceBrowserDemo || !workerStagingMode;
  // Built-in glyphs only: no user-uploaded image, remote URL or third-party asset.
  // The server independently validates the selected identifier.
  var avatarOptions = {
    person: {
      label: "Classic",
      glyph: '<circle cx="12" cy="8" r="3.4"/><path d="M5.5 20c.6-3.6 2.8-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/>'
    },
    crown: {
      label: "Crown",
      glyph: '<path d="m4 8 4 4 4-7 4 7 4-4-2 11H6L4 8Z"/><path d="M6 16h12"/>'
    },
    star: {
      label: "Star",
      glyph: '<path d="m12 3 2.6 5.4 6 .9-4.3 4.2 1 6-5.3-2.8-5.3 2.8 1-6-4.3-4.2 6-.9L12 3Z"/>'
    },
    moon: {
      label: "Moon",
      glyph: '<path d="M20.4 15.2A8.3 8.3 0 0 1 8.8 3.6 8.6 8.6 0 1 0 20.4 15.2Z"/>'
    },
    orbit: {
      label: "Orbit",
      glyph: '<circle cx="12" cy="12" r="2.4"/><ellipse cx="12" cy="12" rx="9" ry="4.8" transform="rotate(-32 12 12)"/><circle cx="19.4" cy="7.7" r="1.2"/>'
    },
    shield: {
      label: "Shield",
      glyph: '<path d="M12 3 19 5.7v5.1c0 4.6-2.9 7.6-7 9.2-4.1-1.6-7-4.6-7-9.2V5.7L12 3Z"/><path d="m8.5 12 2.2 2.2 4.8-4.8"/>'
    }
  };

  function normalizeAvatarId(value) {
    return Object.prototype.hasOwnProperty.call(avatarOptions, value) ? value : "person";
  }

  function avatarSvg(value, className) {
    var avatarId = normalizeAvatarId(value);
    return '<svg class="' + escapeHtml(className || "account-avatar-svg") +
      ' avatar-glyph-' + avatarId + '" data-avatar-id="' + avatarId +
      '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      avatarOptions[avatarId].glyph + '</svg>';
  }

  function renderAvatarChoices(selectedAvatarId) {
    var selected = normalizeAvatarId(selectedAvatarId);
    return Object.keys(avatarOptions).map(function (avatarId) {
      var option = avatarOptions[avatarId];
      var isSelected = avatarId === selected;
      return '<button class="account-avatar-choice" type="button" data-avatar-id="' + avatarId +
        '" aria-pressed="' + (isSelected ? "true" : "false") +
        '" aria-label="Use ' + escapeHtml(option.label) + ' avatar" title="' + escapeHtml(option.label) + '">' +
        avatarSvg(avatarId, "account-avatar-choice-svg") +
        '<span>' + escapeHtml(option.label) + '</span></button>';
    }).join("");
  }

  function escapeHtml(value) {
    return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function showFeedback(message, kind) {
    feedback.textContent = message || "";
    feedback.dataset.kind = kind || "info";
    feedback.classList.toggle("is-visible", Boolean(message));
  }

  function showAccountResultDialog(kind, heading, message, buttonLabel, onConfirm) {
    var technicalDetails = arguments.length > 5 ? arguments[5] : null;
    var isWalletSuccess = kind === "wallet-success";
    var isSuccess = kind === "success" || isWalletSuccess;
    if (!accountResultDialog) {
      accountResultDialog = document.createElement("dialog");
      accountResultDialog.className = "account-result-dialog";
      accountResultDialog.setAttribute("aria-labelledby", "account-result-dialog-title");
      accountResultDialog.setAttribute("aria-describedby", "account-result-dialog-message");
      var shell = document.createElement("div");
      shell.className = "account-result-dialog-shell";
      var confetti = document.createElement("span");
      confetti.className = "account-result-confetti";
      confetti.setAttribute("aria-hidden", "true");
      for (var pieceIndex = 0; pieceIndex < 12; pieceIndex++) {
        var piece = document.createElement("span");
        piece.className = "account-result-confetti-piece";
        confetti.appendChild(piece);
      }
      var mark = document.createElement("span");
      mark.className = "account-result-dialog-mark";
      mark.setAttribute("aria-hidden", "true");
      var title = document.createElement("h2");
      title.id = "account-result-dialog-title";
      var copy = document.createElement("p");
      copy.id = "account-result-dialog-message";
      copy.className = "account-result-dialog-message";
      var technical = document.createElement("details");
      technical.className = "account-result-technical";
      technical.hidden = true;
      var technicalSummary = document.createElement("summary");
      technicalSummary.textContent = "Technical details";
      var technicalCopy = document.createElement("pre");
      technicalCopy.className = "account-result-technical-copy";
      technical.appendChild(technicalSummary);
      technical.appendChild(technicalCopy);
      var close = document.createElement("button");
      close.type = "button";
      close.className = "account-primary";
      close.addEventListener("click", function () {
        var action = accountResultDialog && accountResultDialog.onConfirm;
        if (typeof accountResultDialog.close === "function") accountResultDialog.close();
        else accountResultDialog.removeAttribute("open");
        accountResultDialog.onConfirm = null;
        if (typeof action === "function") action();
      });
      shell.appendChild(confetti);
      shell.appendChild(mark);
      shell.appendChild(title);
      shell.appendChild(copy);
      shell.appendChild(technical);
      shell.appendChild(close);
      accountResultDialog.appendChild(shell);
      accountResultDialog.addEventListener("click", function (event) {
        if (event.target === accountResultDialog && accountResultDialog.dataset.kind === "error") {
          if (typeof accountResultDialog.close === "function") accountResultDialog.close();
          else accountResultDialog.removeAttribute("open");
        }
      });
      accountResultDialog.addEventListener("cancel", function (event) {
        if (accountResultDialog.dataset.kind !== "error") event.preventDefault();
      });
      document.body.appendChild(accountResultDialog);
    }
    accountResultDialog.dataset.kind = isWalletSuccess ? "wallet-success" : isSuccess ? "success" : "error";
    accountResultDialog.onConfirm = typeof onConfirm === "function" ? onConfirm : null;
    var resultMark = accountResultDialog.querySelector(".account-result-dialog-mark");
    var resultTitle = document.getElementById("account-result-dialog-title");
    var resultMessage = document.getElementById("account-result-dialog-message");
    var actionButton = accountResultDialog.querySelector("button");
    var technicalPanel = accountResultDialog.querySelector(".account-result-technical");
    var technicalCopy = accountResultDialog.querySelector(".account-result-technical-copy");
    var confettiLayer = accountResultDialog.querySelector(".account-result-confetti");
    if (resultMark) resultMark.textContent = isSuccess ? "✓" : "!";
    if (resultTitle) resultTitle.textContent = heading || (isSuccess ? "Completed successfully" : "The operation could not be completed");
    if (resultMessage) resultMessage.textContent = message || "";
    if (actionButton) actionButton.textContent = buttonLabel || (isSuccess ? "OK" : "Close");
    if (technicalCopy) technicalCopy.textContent = typeof technicalDetails === "string" ? technicalDetails : "";
    if (technicalPanel) {
      technicalPanel.hidden = !(typeof technicalDetails === "string" && technicalDetails.trim());
      technicalPanel.open = false;
    }
    if (confettiLayer) {
      confettiLayer.classList.remove("is-active");
      if (isWalletSuccess) {
        void confettiLayer.offsetWidth;
        confettiLayer.classList.add("is-active");
      }
    }
    if (typeof accountResultDialog.showModal === "function" && !accountResultDialog.open) accountResultDialog.showModal();
    else accountResultDialog.setAttribute("open", "open");
    if (actionButton) actionButton.focus();
  }

  function walletConnectionNetworkLabel(wallet) {
    if (wallet.chainNamespace === "eip155") {
      return wallet.chainReference === "1" ? "Ethereum Mainnet" : "EVM network · Chain ID " + wallet.chainReference;
    }
    if (wallet.chainNamespace === "solana") return "Solana Mainnet";
    if (wallet.chainNamespace === "bip122") return "Bitcoin Mainnet";
    if (wallet.chainNamespace === "tron") return "TRON Mainnet";
    return wallet.familyLabel || "Selected wallet network";
  }

  function showWalletConnectionSuccessDialog(wallet) {
    var providerName = wallet && wallet.providerName || "Your wallet";
    var address = wallet && typeof wallet.address === "string" ? wallet.address : "";
    var shortAddress = address.length > 18 ? address.slice(0, 10) + "…" + address.slice(-6) : address;
    var network = walletConnectionNetworkLabel(wallet || {});
    var message = providerName + " is now connected to AstroCrown for this browser session. " +
      "Network: " + network + ". Address: " + (shortAddress || "verified public address") + ". " +
      "This is a wallet-only connection: no AstroCrown account was created or linked, and no transaction or spending permission was authorized.";
    showAccountResultDialog("wallet-success", "Wallet connected successfully", message, "Done");
  }

  function walletConnectionDiagnosticValue(value, maxLength) {
    if (typeof value !== "string" && typeof value !== "number") return "";
    return String(value).replace(/[\r\n\t]+/g, " ")
      .replace(/\s+/g, " ").trim().slice(0, maxLength || 500);
  }

  function walletConnectionFailurePresentation(error) {
    var failure = error && typeof error === "object" ? error : {};
    var name = walletConnectionDiagnosticValue(failure.name, 100);
    var code = walletConnectionDiagnosticValue(failure.code, 80);
    var message = walletConnectionDiagnosticValue(failure.message, 700);
    var codeKey = code.toLowerCase();
    var nameKey = name.toLowerCase();
    var messageKey = message.toLowerCase();
    var httpStatus = Number.isInteger(failure.httpStatus) ? failure.httpStatus : null;
    var heading = "Wallet connection not completed";
    var explanation = "AstroCrown could not complete and confirm this wallet connection. The website has not marked the wallet as connected for this browser session.";
    var nextStep = "What to do: Make sure your wallet extension is open and unlocked, then try again. If the problem repeats, open Technical details below and share that information with AstroCrown support. Never share your recovery phrase or private key.";

    if (codeKey === "4001" || nameKey.indexOf("userrejected") !== -1 ||
        /user rejected|user denied|request was rejected|declined by (the )?user/.test(messageKey)) {
      explanation = "The connection request was cancelled or declined in your wallet. AstroCrown has not added the wallet to this browser session.";
      nextStep = "What to do: Nothing is wrong with your wallet. When you are ready, choose the wallet again and approve only its ordinary connection request. You can cancel at any time.";
    } else if (codeKey === "-32002" || /already pending|request pending|pending request/.test(messageKey)) {
      explanation = "Your wallet already has a request waiting for a response, so AstroCrown could not start another connection.";
      nextStep = "What to do: Open the wallet extension, find the waiting AstroCrown request and approve or cancel it. Then return to AstroCrown and try again.";
    } else if (codeKey === "4100" || /unauthorized|not authorized|permission denied/.test(messageKey)) {
      explanation = "Your wallet did not give AstroCrown access to the public wallet address. No AstroCrown wallet session was confirmed.";
      nextStep = "What to do: Open the wallet extension and review its connection request for this site. Approve only access to view/connect the wallet; do not approve a transaction or token-spending request.";
    } else if (codeKey === "4900" || /provider disconnected|wallet is disconnected|wallet disconnected/.test(messageKey)) {
      explanation = "Your wallet extension is disconnected from AstroCrown or is not responding, so the website could not read the wallet address.";
      nextStep = "What to do: Open and unlock the wallet extension, check that it is enabled in this Edge profile, then reconnect from AstroCrown.";
    } else if (codeKey === "4901" || /chain disconnected|network disconnected/.test(messageKey)) {
      explanation = "Your wallet is not currently available on the network selected for this connection.";
      nextStep = "What to do: Check the network selected inside your wallet, then reconnect. AstroCrown will not change networks or request a transaction for you.";
    } else if (/unisat must be switched to bitcoin mainnet/.test(messageKey)) {
      explanation = "UniSat has responded to AstroCrown, but AstroCrown could not verify that it is set to Bitcoin Mainnet. UniSat may still show AstroCrown as a connected site; that confirms site access, not a completed AstroCrown wallet connection.";
      nextStep = "What to do: Open UniSat's network selector and confirm that Bitcoin Mainnet is selected, not Testnet, Testnet4, Signet or Fractal Bitcoin Mainnet. Then return to AstroCrown and connect again. AstroCrown will not switch networks for you.";
    } else if (codeKey === "wallet_consent_unconfirmed" || nameKey === "walletconsentrecordunconfirmed" ||
        /wallet connection agreement record could not be confirmed/.test(messageKey)) {
      explanation = "Your wallet returned its public address, but AstroCrown could not confirm the required wallet-only agreement record. The wallet extension may still list AstroCrown as a connected site, but AstroCrown has not confirmed this browser-session connection.";
      nextStep = "What to do: Check your internet connection and try the wallet connection again. Do not sign a message or approve a transaction to fix this recording problem.";
    } else if (httpStatus === 429) {
      explanation = "AstroCrown received too many requests in a short period and could not finish recording the connection.";
      nextStep = "What to do: Wait briefly, then try again. Your wallet's public address and assets are not affected by this website response.";
    } else if (httpStatus !== null && httpStatus >= 500) {
      explanation = "AstroCrown's account service encountered a problem while confirming the connection. This is a website-side failure, not evidence that your wallet or its funds are damaged.";
      nextStep = "What to do: Try again later. Your wallet extension may still show AstroCrown in its connected-sites list, but the website has not confirmed the browser-session connection.";
    } else if (nameKey === "accountserviceunavailable" || /account service is not responding|failed to fetch|networkerror|load failed/.test(messageKey)) {
      explanation = "AstroCrown could not reach its account service, so it could not finish confirming the connection.";
      nextStep = "What to do: Check that the internet connection is working, refresh AstroCrown and try again. If other websites work but this keeps happening, the problem may be temporary on AstroCrown's side.";
    } else if (/not currently detected|could not find this wallet|choose a detected wallet/.test(messageKey)) {
      explanation = "AstroCrown could not find the selected wallet extension in this Edge browser profile.";
      nextStep = "What to do: Check that the extension is installed and enabled in this Edge profile. Refresh AstroCrown's wallet list and select the wallet again.";
    } else if (/valid evm account|valid wallet address|valid bitcoin address|valid solana address/.test(messageKey)) {
      explanation = "The wallet did not provide a public address in a format AstroCrown can use.";
      nextStep = "What to do: Reopen the wallet, select the intended account/address and try again. Do not enter or send a recovery phrase or private key.";
    } else if (/valid network identifier|network identifier|chain id|network information/.test(messageKey)) {
      explanation = "AstroCrown could not confirm which network your wallet is currently using.";
      nextStep = "What to do: Check the network shown in your wallet, then reconnect. Do not switch to an unfamiliar network just to make the connection succeed.";
    } else if (/changed during|network changed|address changed|selected wallet.*changed/.test(messageKey)) {
      explanation = "The selected wallet address or network changed while AstroCrown was checking the connection. To protect against connecting the wrong wallet, AstroCrown stopped.";
      nextStep = "What to do: Select the intended wallet address and network, then start the connection again.";
    } else if (/locked|unlock/.test(messageKey)) {
      explanation = "Your wallet appears to be locked, so AstroCrown could not read the selected public address.";
      nextStep = "What to do: Unlock your wallet in its extension and retry. AstroCrown never needs your wallet password or recovery phrase.";
    }

    var technical = [];
    if (name) technical.push("Error type: " + name);
    if (code) technical.push("Provider/server code: " + code);
    if (httpStatus !== null) technical.push("HTTP status: " + httpStatus);
    if (message) technical.push("Original message: " + message);
    if (failure.cause && typeof failure.cause === "object") {
      var causeName = walletConnectionDiagnosticValue(failure.cause.name, 100);
      var causeMessage = walletConnectionDiagnosticValue(failure.cause.message, 400);
      if (causeName && causeName !== name) technical.push("Underlying error type: " + causeName);
      if (causeMessage && causeMessage !== message) technical.push("Underlying message: " + causeMessage);
    }
    if (!technical.length) technical.push("No additional diagnostic details were supplied by the wallet or service.");

    return { heading: heading, message: explanation + "\n\n" + nextStep, technicalDetails: technical.join("\n") };
  }

  function showWalletConnectionFailureDialog(error) {
    var presentation = walletConnectionFailurePresentation(error);
    showAccountResultDialog(
      "error",
      presentation.heading,
      presentation.message,
      "Close",
      null,
      presentation.technicalDetails
    );
  }

  async function requestJson(path, payload) {
    if (browserPreviewMode) return browserPreviewRequest(path, payload || {});
    var requestPath = window.AstroCrownAccountWorkspaceAPI.apiPath(path);
    var response;
    try {
      response = await fetch(requestPath, {
        method: payload === undefined ? "GET" : "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: payload === undefined ? { "Accept": "application/json" } : {
          "Accept": "application/json",
          "Content-Type": "application/json"
        },
        body: payload === undefined ? undefined : JSON.stringify(payload)
      });
    } catch (_error) {
      var unavailableError = new Error(workerStagingMode ? "The AstroCrown staging account service is not responding. No wallet account action was completed." : "The local AstroCrown account service is not running. No wallet account action was completed.");
      unavailableError.name = "AccountServiceUnavailable";
      unavailableError.cause = _error;
      throw unavailableError;
    }
    var data;
    try { data = await response.json(); }
    catch (_error) {
      var invalidResponseError = new Error("The account service returned a response that AstroCrown could not read.");
      invalidResponseError.name = "InvalidAccountServiceResponse";
      invalidResponseError.cause = _error;
      throw invalidResponseError;
    }
    if (!response.ok) {
      var serviceError = new Error(data.error || "The request could not be completed.");
      serviceError.name = "AccountServiceHttpError";
      serviceError.httpStatus = response.status;
      if (typeof data.code === "string" || typeof data.code === "number") serviceError.code = data.code;
      throw serviceError;
    }
    return data;
  }

  function applyPreviewFormPrivacy() {
    if (!browserPreviewMode) return;
    Array.prototype.forEach.call(content.querySelectorAll("form"), function (form) {
      form.setAttribute("autocomplete", "off");
    });
    Array.prototype.forEach.call(content.querySelectorAll("input"), function (input) {
      input.setAttribute("autocomplete", "off");
    });
  }

  async function browserPreviewRequest(path, payload) {
    if (path === "/api/account/status") {
      return {
        authenticated: false,
        avatarId: "person",
        role: "user",
        adminRoleAssigned: false,
        adminDashboardEntryAllowed: false,
        adminWalletAuthenticated: false,
        adminSessionAuthorized: false,
        admin: false,
        activeSessionCount: 0,
        scope: "hosted-preview-no-authentication"
      };
    }
    if (path === "/api/account/logout") {
      return { authenticated: false, message: "No account session exists in this hosted preview." };
    }
    throw new Error(
      "The hosted HTML preview is read-only. Wallet authentication requires the official AstroCrown staging Worker."
    );
  }

  function setBusy(value) {
    busy = value;
    [content, dashboardContent, settingsContent, adminDashboardContent, communicationsContent].filter(Boolean).forEach(function (container) {
      Array.prototype.forEach.call(container.querySelectorAll("button, input, select"), function (element) {
        if (element.dataset.keepEnabled === "true") return;
        element.disabled = value ||
          element.dataset.originalDisabled === "true" ||
          element.dataset.walletAlreadyConnected === "true";
      });
    });
  }

  // This is a navigation-only staging exception for the designated HSIAN Account.
  // It does not grant a server role, permission, or administrator-wallet session.
  var STAGING_ENVIRONMENT_MENU_ACCOUNT_IDENTIFIER = "AC-7FAEA9C549";

  function isStagingEnvironmentMenuAccount(state) {
    return Boolean(
      state &&
      state.authenticated === true &&
      state.scope === "staging-test-account-only" &&
      state.accountIdentifier === STAGING_ENVIRONMENT_MENU_ACCOUNT_IDENTIFIER
    );
  }

  function syncAccountMenuEnvironment() {
    var options = document.getElementById("account-menu-environment-options");
    if (!options) return;
    var allowed = isStagingEnvironmentMenuAccount(accountState);
    options.hidden = !allowed;
    if (!allowed) return;
    var administrationSelected = window.location.hash === "#admin";
    var standardOption = options.querySelector('[data-account-menu-action="environment-standard"]');
    var administrationOption = options.querySelector('[data-account-menu-action="environment-administration"]');
    if (standardOption) standardOption.setAttribute("aria-current", administrationSelected ? "false" : "page");
    if (administrationOption) administrationOption.setAttribute("aria-current", administrationSelected ? "page" : "false");
  }

  function syncAccountButton() {
    syncAccountMenuEnvironment();
    if (!openButton) return;
    var authenticated = Boolean(accountState && accountState.authenticated === true);
    openButton.dataset.accountAuthenticated = authenticated ? "true" : "false";
    var counts = accountState && accountState.communicationsUnreadCounts || {};
    var unread = Math.max(0, Number(counts.alerts || 0)) + Math.max(0, Number(counts.messages || 0));
    if (communicationsBadge) {
      communicationsBadge.textContent = unread > 9 ? "9+" : String(unread);
      communicationsBadge.hidden = unread === 0;
    }
    if (communicationsButton) {
      communicationsButton.setAttribute(
        "aria-label",
        unread ? "Open Alerts and Messages, " + unread + " unread or unacknowledged" : "Open Alerts and Messages"
      );
      communicationsButton.setAttribute("title", unread ? unread + " pending communication(s)" : "Alerts and Messages");
    }
    if (accountMenu && !authenticated) {
      accountMenu.hidden = true;
      openButton.setAttribute("aria-expanded", "false");
    }
    if (authenticated) {
      var avatarId = normalizeAvatarId(accountState.avatarId);
      openButton.classList.add("is-authenticated");
      openButton.dataset.avatarId = avatarId;
      openButton.innerHTML =
        '<span class="account-avatar-trigger-mark">' + avatarSvg(avatarId, "account-avatar-trigger-svg") + '</span>' +
        '<svg class="account-avatar-trigger-menu-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';
      openButton.setAttribute("aria-label", "Open your AstroCrown account menu");
      openButton.setAttribute("title", "Account menu");
      openButton.setAttribute("aria-haspopup", "menu");
      openButton.setAttribute("aria-expanded", "false");
      openButton.setAttribute("aria-controls", "account-menu");
      syncSessionWarning();
      return;
    }
    openButton.classList.remove("is-authenticated");
    openButton.removeAttribute("data-avatar-id");
    openButton.setAttribute("aria-label", "Open your AstroCrown account");
    openButton.setAttribute("title", "Account");
    openButton.setAttribute("aria-haspopup", "dialog");
    openButton.setAttribute("aria-expanded", "false");
    openButton.setAttribute("aria-controls", "account-dialog");
    openButton.innerHTML = '<span>Account</span>';
    syncSessionWarning();
  }

  function syncSessionWarning() {
    var warning = document.getElementById("account-session-warning");
    var overlay = document.getElementById("account-session-warning-overlay");
    var label = document.getElementById("account-session-warning-label");
    var countdown = document.getElementById("account-session-countdown");
    var continueButton = document.getElementById("account-session-continue");
    var feedback = document.getElementById("account-session-warning-feedback");
    if (!warning || !overlay || !countdown || !continueButton) return;

    if (!accountState || accountState.authenticated !== true) {
      overlay.classList.remove("is-active");
      overlay.style.removeProperty("--session-warning-alpha");
      if (sessionWarningInterval !== null) {
        window.clearInterval(sessionWarningInterval);
        sessionWarningInterval = null;
      }
      sessionWarningServerTime = "";
      sessionWarningClockOffsetMs = 0;
      if (sessionWarningExpired) {
        warning.hidden = false;
        warning.dataset.state = "critical";
        countdown.dataset.state = "critical";
        continueButton.dataset.state = "critical";
        warning.style.setProperty("--session-warning-panel-alpha", "0.055");
        document.documentElement.style.setProperty("--session-warning-viewport-border-alpha", "0.72");
        if (label) label.textContent = "Session ended";
        countdown.textContent = "00:00";
        continueButton.hidden = false;
        continueButton.disabled = false;
        continueButton.textContent = "Sign in again";
        if (feedback) feedback.textContent = "Sign in to restore your account session.";
        return;
      }
      warning.hidden = true;
      warning.dataset.state = "normal";
      countdown.dataset.state = "normal";
      continueButton.dataset.state = "normal";
      document.documentElement.style.removeProperty("--session-warning-viewport-border-alpha");
      warning.style.removeProperty("--session-warning-panel-alpha");
      if (feedback) feedback.textContent = "";
      continueButton.hidden = true;
      continueButton.disabled = false;
      continueButton.textContent = "Continue session";
      return;
    }

    sessionWarningExpired = false;
    sessionWarningExpiredRefreshPending = false;
    if (feedback && feedback.textContent === "Sign in to restore your account session.") {
      feedback.textContent = "";
    }
    continueButton.textContent = "Continue session";
    if (sessionWarningInterval === null) {
      sessionWarningInterval = window.setInterval(syncSessionWarning, 1000);
    }

    var serverTime = typeof accountState.serverTime === "string" ? accountState.serverTime : "";
    if (serverTime && serverTime !== sessionWarningServerTime) {
      var serverTimeMs = Date.parse(serverTime);
      if (Number.isFinite(serverTimeMs)) {
        sessionWarningClockOffsetMs = serverTimeMs - Date.now();
        sessionWarningServerTime = serverTime;
      }
    }

    var expiresAtMs = Date.parse(accountState.sessionExpiresAt || "");
    if (!Number.isFinite(expiresAtMs)) {
      warning.hidden = true;
      overlay.classList.remove("is-active");
      overlay.style.removeProperty("--session-warning-alpha");
      document.documentElement.style.removeProperty("--session-warning-viewport-border-alpha");
      return;
    }

    var remainingMs = expiresAtMs - (Date.now() + sessionWarningClockOffsetMs);
    if (remainingMs <= 0) {
      sessionWarningExpired = true;
      warning.hidden = false;
      warning.dataset.state = "critical";
      countdown.dataset.state = "critical";
      continueButton.dataset.state = "critical";
      warning.style.setProperty("--session-warning-panel-alpha", "0.055");
      document.documentElement.style.setProperty("--session-warning-viewport-border-alpha", "0.72");
      if (label) label.textContent = "Session ended";
      countdown.textContent = "00:00";
      continueButton.hidden = false;
      continueButton.disabled = false;
      continueButton.textContent = "Sign in again";
      if (feedback) feedback.textContent = "Sign in to restore your account session.";
      overlay.classList.remove("is-active");
      overlay.style.removeProperty("--session-warning-alpha");
      if (!sessionWarningExpiredRefreshPending) {
        sessionWarningExpiredRefreshPending = true;
        refreshStatus().finally(function () {
          sessionWarningExpiredRefreshPending = false;
        });
      }
      return;
    }

    var warningWindowMs = 15 * 60 * 1000;
    var criticalWindowMs = 5 * 60 * 1000;
    var isInWarningWindow = remainingMs <= warningWindowMs;
    var isCritical = remainingMs <= criticalWindowMs;
    warning.hidden = false;
    warning.dataset.state = isCritical ? "critical" : isInWarningWindow ? "warning" : "normal";
    countdown.dataset.state = warning.dataset.state;
    continueButton.dataset.state = isCritical ? "critical" : "warning";
    continueButton.hidden = !isInWarningWindow;
    continueButton.disabled = sessionWarningRenewing;
    if (label) {
      label.textContent = isInWarningWindow ? "Session ends in" : "Session expires in";
    }
    var remainingSeconds = Math.ceil(remainingMs / 1000);
    var minutes = Math.floor(remainingSeconds / 60);
    var seconds = remainingSeconds % 60;
    countdown.textContent = String(minutes).padStart(2, "0") + ":" + String(seconds).padStart(2, "0");

    if (!isInWarningWindow) {
      overlay.classList.remove("is-active");
      overlay.style.removeProperty("--session-warning-alpha");
      document.documentElement.style.removeProperty("--session-warning-viewport-border-alpha");
      warning.style.removeProperty("--session-warning-panel-alpha");
      return;
    }

    // Begin with a barely visible red outline at 15:00. Both the outline and
    // red wash strengthen continuously, with a clearer escalation at 05:00.
    var warningProgress = Math.max(0, Math.min(1,
      (warningWindowMs - remainingMs) / (warningWindowMs - criticalWindowMs)
    ));
    var criticalProgress = Math.max(0, Math.min(1,
      (criticalWindowMs - remainingMs) / criticalWindowMs
    ));
    var borderAlpha = isCritical
      ? 0.34 + (0.38 * Math.pow(criticalProgress, 1.25))
      : 0.14 + (0.20 * Math.pow(warningProgress, 1.25));
    var panelAlpha = isCritical
      ? 0.020 + (0.035 * Math.pow(criticalProgress, 1.25))
      : 0.005 + (0.015 * Math.pow(warningProgress, 1.25));
    var overlayAlpha = isCritical
      ? 0.035 + (0.075 * Math.pow(criticalProgress, 1.25))
      : 0.008 + (0.027 * Math.pow(warningProgress, 1.25));
    warning.style.setProperty("--session-warning-panel-alpha", panelAlpha.toFixed(3));
    document.documentElement.style.setProperty("--session-warning-viewport-border-alpha", borderAlpha.toFixed(3));
    overlay.style.setProperty("--session-warning-alpha", overlayAlpha.toFixed(3));
    overlay.classList.add("is-active");
  }

  document.addEventListener("visibilitychange", syncSessionWarning);

  document.addEventListener("click", async function (event) {
    var target = event.target;
    var button = target && typeof target.closest === "function"
      ? target.closest("#account-session-continue")
      : null;
    if (!button || sessionWarningRenewing || button.disabled) return;
    if (sessionWarningExpired || !accountState || accountState.authenticated !== true) {
      openAccountDialog();
      return;
    }

    sessionWarningRenewing = true;
    button.disabled = true;
    var feedback = document.getElementById("account-session-warning-feedback");
    if (feedback) feedback.textContent = "Continuing session…";

    try {
      accountState = await requestJson("/api/account/session/continue", {});
      sessionWarningExpiredRefreshPending = false;
      if (feedback) feedback.textContent = "";
      syncAccountButton();
    } catch (error) {
      if (error && error.httpStatus === 401) {
        sessionWarningExpired = true;
        var currentStatus = await refreshStatus();
        if (!currentStatus.authenticated) openAccountDialog();
      } else if (feedback) {
        feedback.textContent = error && error.httpStatus === 429
          ? "Please wait a moment before trying again."
          : "Could not continue the session. Check your connection and retry.";
      }
    } finally {
      sessionWarningRenewing = false;
      if (accountState && accountState.authenticated === true) syncSessionWarning();
    }
  });

  function walletProviderLabel(entry) {
    var name = entry && entry.info && typeof entry.info.name === "string" ? entry.info.name.trim() : "Browser wallet";
    var rdns = entry && entry.info && typeof entry.info.rdns === "string" ? entry.info.rdns : "";
    return { name: name || "Browser wallet", rdns: rdns };
  }

  function canonicalWalletProviderName(value) {
    var normalized = String(value || "").toLowerCase()
      .replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim();
    if (!normalized || /^(browser wallet(?: \d+)?|injected evm wallet)$/.test(normalized)) return "";
    if (normalized.indexOf("metamask") !== -1) return "metamask";
    if (normalized.indexOf("trust wallet") !== -1 || normalized.indexOf("trustwallet") !== -1) return "trust wallet";
    if (normalized.indexOf("coinbase") !== -1) return "coinbase wallet";
    if (normalized.indexOf("phantom") !== -1) return "phantom";
    if (normalized.indexOf("rabby") !== -1) return "rabby";
    if (normalized.indexOf("tronlink") !== -1) return "tronlink";
    if (normalized.indexOf("okx") !== -1 || normalized.indexOf("okex") !== -1) return "okx wallet";
    if (normalized.indexOf("bitget") !== -1 || normalized.indexOf("bitkeep") !== -1) return "bitget wallet";
    if (normalized.indexOf("tokenpocket") !== -1 || normalized.indexOf("token pocket") !== -1) return "tokenpocket";
    if (normalized.indexOf("coin98") !== -1 || normalized.indexOf("coin 98") !== -1) return "coin98";
    if (normalized.indexOf("core") !== -1 && (normalized.indexOf("ava labs") !== -1 || normalized.indexOf("extension") !== -1)) return "core extension";
    return normalized;
  }

  function walletProviderIdentityKey(entry, fallbackFamily) {
    var label = walletProviderLabel(entry);
    var family = entry && entry.family || fallbackFamily || "evm";
    var brand = canonicalWalletProviderName(label.name);
    if (brand) return family + ":" + brand;
    if (label.rdns) return family + ":rdns:" + label.rdns.toLowerCase();
    return family + ":id:" + String(entry && entry.id || "");
  }

  function walletProviderAlreadyListed(entries, candidate, fallbackFamily) {
    var candidateReference = candidate && (candidate.provider || candidate.wallet);
    var candidateKey = walletProviderIdentityKey(candidate, fallbackFamily);
    return entries.some(function (entry) {
      var existingReference = entry && (entry.provider || entry.wallet);
      return Boolean(candidateReference && existingReference && candidateReference === existingReference) ||
        walletProviderIdentityKey(entry, fallbackFamily) === candidateKey;
    });
  }

  function deduplicateWalletProviders(entries, fallbackFamily) {
    var unique = [];
    entries.forEach(function (entry) {
      if (entry && !walletProviderAlreadyListed(unique, entry, fallbackFamily)) unique.push(entry);
    });
    return unique;
  }

  function walletProviderPreferenceHint(entry) {
    return walletProviderLabel(entry).name.slice(0, 64);
  }

  function isPreviouslyUsedWallet(entry) {
    if (mode === "wallet" || !preferredWalletProviderHint) return false;
    var label = walletProviderLabel(entry);
    return label.name.toLowerCase() === preferredWalletProviderHint.toLowerCase() ||
      Boolean(label.rdns && label.rdns.toLowerCase() === preferredWalletProviderHint.toLowerCase());
  }


  function ensureEip6963WalletDiscoveryListener() {
    if (eip6963ListenerInstalled || typeof window.addEventListener !== "function") return;
    window.addEventListener("eip6963:announceProvider", function (event) {
      var detail = event && event.detail;
      if (!detail || !detail.provider || typeof detail.provider.request !== "function" ||
          !detail.info || typeof detail.info.uuid !== "string") return;
      announcedEip6963Providers.set(detail.info.uuid, {
        id: detail.info.uuid,
        provider: detail.provider,
        info: detail.info
      });
    });
    eip6963ListenerInstalled = true;
  }

  function addDirectEvmProvider(target, id, name, rdns, provider) {
    if (!provider || typeof provider.request !== "function") return;
    var candidate = {
      id: id,
      provider: provider,
      info: { name: name, rdns: rdns || "" }
    };
    if (walletProviderAlreadyListed(target, candidate, "evm")) return;
    target.push(candidate);
  }

  function discoverNamedEvmProviders(target) {
    addDirectEvmProvider(
      target, "phantom-ethereum", "Phantom", "app.phantom",
      window.phantom && window.phantom.ethereum
    );
    addDirectEvmProvider(
      target, "core-wallet", "Core Extension (Ava Labs)", "app.core.extension",
      window.avalanche
    );
    addDirectEvmProvider(
      target, "okx-wallet", "OKX Wallet", "com.okx.wallet",
      window.okxwallet && (window.okxwallet.ethereum ||
        (typeof window.okxwallet.request === "function" ? window.okxwallet : null))
    );
    addDirectEvmProvider(
      target, "bitget-wallet", "Bitget Wallet", "com.bitget.web3",
      window.bitkeep && window.bitkeep.ethereum
    );
    addDirectEvmProvider(
      target, "tokenpocket", "TokenPocket", "io.tokenpocket",
      window.tokenpocket && window.tokenpocket.ethereum
    );
    addDirectEvmProvider(
      target, "coin98", "Coin98", "com.coin98",
      window.coin98 && window.coin98.provider
    );
  }

  function walletHasSolanaMessageSigning(wallet) {
    var features = wallet && wallet.features || {};
    var offchain = features["solana:signOffchainMessage"];
    var raw = features["solana:signMessage"];
    return Boolean(
      (offchain && typeof offchain.signOffchainMessage === "function") ||
      (raw && typeof raw.signMessage === "function")
    );
  }

  function registerSolanaWalletStandardWallets() {
    var incoming = Array.prototype.slice.call(arguments);
    incoming.forEach(function (wallet) {
      if (!wallet || typeof wallet.name !== "string" ||
          !wallet.features || !wallet.features["standard:connect"] ||
          typeof wallet.features["standard:connect"].connect !== "function" ||
          !walletHasSolanaMessageSigning(wallet)) return;
      var existing = Array.from(walletStandardWallets.values()).find(function (entry) {
        return entry.wallet === wallet;
      });
      if (existing) return;
      var id = "solana-standard-" + (++walletStandardSequence);
      walletStandardWallets.set(id, {
        id: id,
        family: "solana",
        wallet: wallet,
        provider: null,
        info: {
          name: wallet.name.slice(0, 64),
          rdns: "",
          icon: typeof wallet.icon === "string" ? wallet.icon : ""
        }
      });
    });
  }

  function ensureWalletStandardDiscoveryListener() {
    if (walletStandardListenerInstalled || typeof window.addEventListener !== "function") return;
    var api = Object.freeze({ register: registerSolanaWalletStandardWallets });
    window.addEventListener("wallet-standard:register-wallet", function (event) {
      if (event && typeof event.detail === "function") event.detail(api);
    });
    var readyEvent = new Event("wallet-standard:app-ready");
    Object.defineProperty(readyEvent, "detail", { value: api, enumerable: true });
    window.dispatchEvent(readyEvent);
    walletStandardListenerInstalled = true;
  }

  function solanaAccountIsMainnet(account) {
    return Boolean(account && Array.isArray(account.chains) &&
      account.chains.some(function (chain) {
        return chain === "solana:mainnet" || chain === "solana:mainnet-beta";
      }));
  }

  function walletStandardBase64url(bytes) {
    if (!(bytes instanceof Uint8Array)) throw new Error("The Solana wallet returned an invalid byte array.");
    var binary = "";
    bytes.forEach(function (byte) { binary += String.fromCharCode(byte); });
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }

  async function refreshSolanaWalletStandardChoices() {
    ensureWalletStandardDiscoveryListener();
    // Wallet Standard's app-ready handshake registers wallets already present in
    // this page; a short yield also permits asynchronous browser-extension events.
    await new Promise(function (resolve) { window.setTimeout(resolve, 100); });
    discoveredSolanaWalletProviders = Array.from(walletStandardWallets.values());
  }


  function ensureTronLinkTip6963DiscoveryListener() {
    if (tronTip6963ListenerInstalled || typeof window.addEventListener !== "function") return;
    window.addEventListener("TIP6963:announceProvider", function (event) {
      var detail = event && event.detail;
      var info = detail && detail.info;
      var provider = detail && detail.provider;
      if (!info || info.name !== "TronLink" || info.rdns !== "org.tronlink.www" ||
          typeof info.uuid !== "string" || !info.uuid ||
          !provider || typeof provider.request !== "function" ||
          typeof provider.on !== "function" ||
          typeof provider.removeListener !== "function") return;
      announcedTronWalletProviders.set(info.uuid, {
        id: "tronlink-" + info.uuid,
        family: "tron",
        kind: "tronlink",
        provider: provider,
        info: {
          name: "TronLink",
          rdns: "org.tronlink.www",
          icon: typeof info.icon === "string" && info.icon.length <= 100000 ? info.icon : ""
        }
      });
    });
    tronTip6963ListenerInstalled = true;
  }

  async function refreshTronLinkProviderChoices() {
    ensureTronLinkTip6963DiscoveryListener();
    try {
      // Keep the page-lifetime listener and cache intact. Late announcements
      // remain available for the next chooser refresh.
      window.dispatchEvent(new Event("TIP6963:requestProvider"));
      await new Promise(function (resolve) { window.setTimeout(resolve, 250); });
    } catch (_error) {
      // The identified direct provider fallback below remains available.
    }
    discoveredTronWalletProviders = Array.from(announcedTronWalletProviders.values());
    var direct = window.tron;
    if (direct && direct.isTronLink === true &&
        typeof direct.request === "function" &&
        typeof direct.on === "function" &&
        typeof direct.removeListener === "function") {
      var directEntry = {
        id: "tronlink-global",
        family: "tron",
        kind: "tronlink",
        provider: direct,
        info: { name: "TronLink", rdns: "org.tronlink.www", icon: "" }
      };
      if (!walletProviderAlreadyListed(discoveredTronWalletProviders, directEntry, "tron")) {
        discoveredTronWalletProviders.push(directEntry);
      }
    }
    discoveredTronWalletProviders = deduplicateWalletProviders(discoveredTronWalletProviders, "tron");
  }

  function addDirectBitcoinProvider(target, id, name, provider, kind, brandId) {
    if (!provider) return;
    if (kind === "unisat") {
      if (typeof provider.requestAccounts !== "function" ||
          typeof provider.getAccounts !== "function" ||
          typeof provider.getChain !== "function" ||
          typeof provider.signMessage !== "function") return;
    } else if (!provider || typeof provider.request !== "function") {
      return;
    }
    if (target.some(function (entry) { return entry.provider === provider; })) return;
    var icon = typeof provider.icon === "string" ? provider.icon
      : provider.info && typeof provider.info.icon === "string" ? provider.info.icon : "";
    target.push({
      id: id,
      family: "bitcoin",
      provider: provider,
      kind: kind,
      brandId: brandId,
      bitcoinAccounts: null,
      info: { name: name, rdns: "", icon: icon }
    });
  }

  function discoverNamedBitcoinProviders(target) {
    addDirectBitcoinProvider(
      target, "bitcoin-unisat", "UniSat", window.unisat, "unisat", "unisat"
    );
    var xverseProvider = window.XverseProviders && window.XverseProviders.BitcoinProvider;
    addDirectBitcoinProvider(
      target, "bitcoin-xverse", "Xverse", xverseProvider, "sats-connect", "xverse"
    );
    addDirectBitcoinProvider(
      target, "bitcoin-leather", "Leather", window.LeatherProvider, "leather", "leather"
    );
  }

  // The expanded list is grouped by connection method, with one visible entry
  // per wallet brand. Group labels remain available to assistive technology but
  // are intentionally not printed as headings in the visual catalogue.
  var WALLET_CATALOG_GROUPS = [
    {
      type: "browser",
      accessibleLabel: "Browser wallet options",
      wallets: [
        { id: "xverse", name: "Xverse", family: "bitcoin" },
        { id: "unisat", name: "UniSat", family: "bitcoin" },
        { id: "leather", name: "Leather", family: "bitcoin" },
        { id: "tronlink", name: "TronLink", family: "tron" },
        { id: "metamask", name: "MetaMask", family: "evm", match: ["metamask", "io.metamask"] },
        { id: "phantom", name: "Phantom", family: "evm", match: ["phantom", "app.phantom"] },
        { id: "rabby", name: "Rabby", family: "evm", match: ["rabby", "io.rabby"] },
        { id: "core-wallet", name: "Core Extension (Ava Labs)", family: "evm", match: ["core extension", "core wallet", "ava labs", "app.core.extension"] },
        { id: "solflare", name: "Solflare", family: "solana" },
        { id: "backpack", name: "Backpack", family: "solana" }
      ]
    },
    {
      type: "mobile",
      accessibleLabel: "Mobile wallet application options",
      wallets: [
        { id: "trust-wallet", name: "Trust Wallet", family: "evm", match: ["trust wallet", "trustwallet", "com.trustwallet"] },
        { id: "coinbase-wallet", name: "Coinbase Wallet", family: "evm", match: ["coinbase wallet", "coinbasewallet", "com.coinbase"] },
        { id: "okx-wallet", name: "OKX Wallet", family: "evm", match: ["okx", "okex", "com.okex"] },
        { id: "bitget-wallet", name: "Bitget Wallet", family: "evm", match: ["bitget", "com.bitget"] },
        { id: "tokenpocket", name: "TokenPocket", family: "evm", match: ["tokenpocket", "token pocket"] },
        { id: "coin98", name: "Coin98", family: "evm", match: ["coin98", "coin 98"] }
      ]
    },
    {
      type: "desktop",
      accessibleLabel: "Desktop wallet and full-node options",
      wallets: [
        { id: "bitcoin-core", name: "Bitcoin Core", family: "bitcoin-desktop" },
        { id: "electrum", name: "Electrum", family: "bitcoin-desktop" },
        { id: "sparrow", name: "Sparrow Wallet", family: "bitcoin-desktop" },
        { id: "exodus", name: "Exodus", family: "desktop" }
      ]
    },
    {
      type: "hardware",
      accessibleLabel: "Hardware wallet options",
      wallets: [
        { id: "ledger", name: "Ledger", family: "hardware" },
        { id: "trezor", name: "Trezor", family: "hardware" },
        { id: "keystone", name: "Keystone", family: "hardware" },
        { id: "bitbox", name: "BitBox02", family: "hardware" },
        { id: "coldcard", name: "Coldcard", family: "hardware" },
        { id: "passport", name: "Passport", family: "hardware" },
        { id: "safepal", name: "SafePal", family: "hardware" }
      ]
    },
    {
      type: "airgapped",
      accessibleLabel: "Air-gapped wallet options",
      wallets: [
        { id: "seedsigner", name: "SeedSigner", family: "airgapped" }
      ]
    }
  ];

  var WALLET_LOGO_ASSETS = {
    "Backpack": "backpack.svg",
    "BitBox02": "bitbox.svg",
    "Bitget Wallet": "bitget.svg",
    "Coin98": "coin98.svg",
    "Coinbase Wallet": "coinbase.svg",
    "Exodus": "exodus.svg",
    "Electrum": "electrum.svg",
    "Keystone": "keystone-device.svg",
    "Coldcard": "coldcard.svg",
    "Passport": "passport.svg",
    "SeedSigner": "seedsigner.svg",
    "Ledger": "ledger.svg",
    "Leather": "leather.png",
    "MetaMask": "metamask.svg",
    "OKX Wallet": "okx.svg",
    "Phantom": "phantom.svg",
    "Rabby": "rabby.svg",
    "Solflare": "solflare.svg",
    "TokenPocket": "token-pocket.svg",
    "Trezor": "trezor.svg",
    "Trust Wallet": "trust.svg",
    "UniSat": "unisat.svg",
    "Xverse": "xverse.svg"
  };

  // Official vendor installation pages for wallet providers already displayed
  // as supported choices in the catalogue. These links never initiate a connection.
  var WALLET_INSTALLATION_URLS = Object.freeze({
    "xverse": "https://www.xverse.app/download",
    "unisat": "https://unisat.io/download.html",
    "leather": "https://leather.io/wallet/extension",
    "tronlink": "https://www.tronlink.org/dlDetails/",
    "metamask": "https://metamask.io/download",
    "phantom": "https://phantom.com/download/",
    "rabby": "https://rabby.io/",
    "core-wallet": "https://support.core.app/en/articles/6066879-core-extension-how-do-i-add-the-core-extension",
    "solflare": "https://www.solflare.com/download/",
    "backpack": "https://backpack.app/download",
    "trust-wallet": "https://trustwallet.com/browser-extension",
    "coinbase-wallet": "https://help.coinbase.com/en-in/wallet/browser-extension/coinbase-wallet-extension",
    "okx-wallet": "https://web3.okx.com/extension",
    "bitget-wallet": "https://web3.bitget.com/wallet-download",
    "tokenpocket": "https://www.tokenpocket.pro/en/download/extension",
    "coin98": "https://coin98.com/"
  });

  // A compact, familiar first choice when this browser has no injected EVM wallet.
  // These same brands are removed from More wallets while this fallback is visible.
  var WALLET_FALLBACK_FEATURED = [
    "metamask",
    "trust-wallet",
    "coinbase-wallet",
    "phantom",
    "okx-wallet",
    "rabby"
  ];

  // Only wallet families with a complete connection + signature-verification
  // path may be displayed as selectable account sign-in choices.
  // Other catalogue families remain defined for future adapters but are not rendered.
  var WALLET_AUTH_ADAPTERS_READY = Object.freeze({
    evm: true,
    solana: true,
    bitcoin: true,
    tron: true
  });

  function walletCatalogCardMarkup(wallet, groupLabel) {
    var initial = wallet.name.slice(0, 1).toUpperCase();
    var logoFile = WALLET_LOGO_ASSETS[wallet.name] || "";
    var logoSource = "/account-continuity/prototype/wallet-logos/" + logoFile;
    var logoMarkup = logoFile
      ? '<img src="' + escapeHtml(logoSource) + '" alt="" loading="lazy" decoding="async">'
      : initial;
    var logoClass = (wallet.name === "UniSat" ? " account-wallet-logo-dark" : "") + (wallet.name === "MetaMask" ? " account-wallet-logo-follow" : "");
    return '<button class="account-wallet-card account-wallet-catalog-card" type="button"' +
      ' data-wallet-catalog-id="' + wallet.id + '"' +
      ' data-wallet-family="' + wallet.family + '"' +
      ' aria-pressed="false">' +
      '<span class="account-wallet-sr-only">' + escapeHtml(groupLabel || "Wallet option") + '</span>' +
      '<span class="account-wallet-logo account-wallet-logo-fallback' + logoClass + '" aria-hidden="true">' + logoMarkup + '</span>' +
      '<span class="account-wallet-card-copy">' +
        '<strong>' + wallet.name + '</strong>' +
        '<small data-wallet-catalog-state>Checking availability…</small>' +
      '</span>' +
      '<span class="account-wallet-catalog-status" data-wallet-catalog-badge>Checking</span>' +
    '</button>';
  }

  function walletCatalogGroupMarkup(group) {
    var availableWallets = group.wallets.filter(function (wallet) {
      return WALLET_AUTH_ADAPTERS_READY[wallet.family] === true;
    });
    if (!availableWallets.length) return "";
    return availableWallets.map(function (wallet) {
      return walletCatalogCardMarkup(wallet, group.accessibleLabel);
    }).join("");
  }

  function renderFeaturedWalletFallback(container, previewOnly, append) {
    if (!container) return;
    if (append !== true) container.innerHTML = "";
    WALLET_FALLBACK_FEATURED.forEach(function (walletId) {
      var wallet = null;
      WALLET_CATALOG_GROUPS.some(function (group) {
        return group.wallets.some(function (candidate) {
          if (candidate.id === walletId) { wallet = candidate; return true; }
          return false;
        });
      });
      if (!wallet) return;
      var temporary = document.createElement("div");
      temporary.innerHTML = walletCatalogCardMarkup(wallet);
      var card = temporary.firstElementChild;
      if (!card) return;
      card.classList.add("account-wallet-featured-fallback-card", "is-not-ready");
      var state = card.querySelector("[data-wallet-catalog-state]");
      var badge = card.querySelector("[data-wallet-catalog-badge]");
      if (state) state.textContent = previewOnly ? "Connect on official staging" : "Not detected in this browser";
      if (badge) badge.textContent = previewOnly ? "Preview only" : "Not detected";
      container.appendChild(card);
    });
    container.hidden = false;
  }

  function showWalletInstallationDialog(walletId, walletName) {
    if (walletId === "bitcoin-core") {
      showAccountResultDialog(
        "error",
        "Bitcoin Core is a desktop application",
        "Bitcoin Core is a desktop/full-node application, not a browser-injected wallet. Direct website connection is not supported. AstroCrown will not expose Bitcoin Core RPC credentials or use an unauthenticated RPC endpoint; any future connector requires a separately reviewed, locally controlled integration.",
        "Close"
      );
      return;
    }

    var officialUrl = WALLET_INSTALLATION_URLS[walletId];
    if (!officialUrl) {
      showAccountResultDialog(
        "error",
        "Installation link unavailable",
        "AstroCrown does not yet have a verified official installation page for " +
          (walletName || "this wallet") + ". No connection or permission was requested.",
        "Close"
      );
      return;
    }

    if (!walletInstallationDialog) {
      var dialog = document.createElement("dialog");
      dialog.className = "account-result-dialog account-wallet-install-dialog";
      dialog.setAttribute("aria-labelledby", "account-wallet-install-title");
      dialog.setAttribute("aria-describedby", "account-wallet-install-message");

      var shell = document.createElement("div");
      shell.className = "account-result-dialog-shell";

      var mark = document.createElement("span");
      mark.className = "account-result-dialog-mark";
      mark.setAttribute("aria-hidden", "true");
      mark.textContent = "i";

      var title = document.createElement("h2");
      title.id = "account-wallet-install-title";

      var message = document.createElement("p");
      message.id = "account-wallet-install-message";
      message.className = "account-result-dialog-message";

      var link = document.createElement("a");
      link.className = "account-primary";
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.style.display = "block";
      link.style.width = "100%";
      link.style.textAlign = "center";
      link.style.textDecoration = "none";

      var dismiss = document.createElement("button");
      dismiss.type = "button";
      dismiss.className = "account-dialog-close account-wallet-install-close";
      dismiss.textContent = "×";
      dismiss.setAttribute("aria-label", "Close wallet installation dialog");
      dismiss.style.position = "absolute";
      dismiss.style.top = "10px";
      dismiss.style.right = "10px";
      dismiss.style.zIndex = "2";
      dismiss.style.width = "36px";
      dismiss.style.height = "36px";
      dismiss.style.minWidth = "36px";
      dismiss.style.minHeight = "36px";
      dismiss.style.margin = "0";
      dismiss.addEventListener("click", function () {
        if (typeof dialog.close === "function" && dialog.open) dialog.close();
        else dialog.removeAttribute("open");
      });

      var refresh = document.createElement("button");
      refresh.type = "button";
      refresh.className = "account-secondary";
      refresh.textContent = "Refresh";
      refresh.addEventListener("click", function () {
        window.location.reload();
      });

      shell.appendChild(dismiss);
      shell.appendChild(mark);
      shell.appendChild(title);
      shell.appendChild(message);
      shell.appendChild(link);
      shell.appendChild(refresh);
      dialog.appendChild(shell);

      dialog.addEventListener("click", function (event) {
        if (event.target === dialog) {
          if (typeof dialog.close === "function") dialog.close();
          else dialog.removeAttribute("open");
        }
      });
      dialog.addEventListener("close", function () {
        var restoreFocus = dialog.restoreFocusElement;
        dialog.restoreFocusElement = null;
        if (restoreFocus && document.contains(restoreFocus) && typeof restoreFocus.focus === "function") {
          restoreFocus.focus();
        }
      });

      document.body.appendChild(dialog);
      walletInstallationDialog = dialog;
    }

    var dialogTitle = walletInstallationDialog.querySelector("#account-wallet-install-title");
    var dialogMessage = walletInstallationDialog.querySelector("#account-wallet-install-message");
    var installLink = walletInstallationDialog.querySelector("a.account-primary");
    var selectedName = walletName || "This wallet";
    if (dialogTitle) dialogTitle.textContent = "Add " + selectedName + " to this browser";
    if (dialogMessage) {
      dialogMessage.textContent = "Install the " + selectedName +
        " extension using the official link below. When you return to AstroCrown, click Refresh to detect the wallet.";
    }
    if (installLink) {
      installLink.href = officialUrl;
      installLink.textContent = walletId === "core-wallet"
        ? "Open Core's official installation instructions"
        : "Get " + selectedName + " extension";
      installLink.setAttribute("aria-label", "Open the official " + selectedName + " installation page in a new tab");
    }

    walletInstallationDialog.restoreFocusElement = document.activeElement;
    if (typeof walletInstallationDialog.showModal === "function" && !walletInstallationDialog.open) {
      walletInstallationDialog.showModal();
    } else {
      walletInstallationDialog.setAttribute("open", "open");
    }
    if (installLink) installLink.focus();
  }

  function walletProviderFamilyLabel(entry) {
    var family = entry && entry.family || "unknown";
    return family === "evm" ? "EVM" :
      family === "solana" ? "Solana" :
      family === "bitcoin" ? "Bitcoin" :
      family === "tron" ? "TRON" : "Other";
  }

  function walletProviderBrandGroups(entries) {
    var groups = new Map();
    entries.forEach(function (entry) {
      if (!entry) return;
      var label = walletProviderLabel(entry);
      var brand = canonicalWalletProviderName(label.name);
      var key = brand
        ? "brand:" + brand
        : walletProviderIdentityKey(entry, entry.family || "evm");
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(entry);
    });
    return Array.from(groups.values());
  }

  function detectedWalletCardContentMarkup(entry, helperText) {
    var label = walletProviderLabel(entry);
    var icon = entry.info && typeof entry.info.icon === "string" ? entry.info.icon : "";
    var logoFile = WALLET_LOGO_ASSETS[label.name] || "";
    var providerAnimationIcon = /^data:image\/(?:gif|apng|webp|avif|svg\+xml)(?:;base64)?,/i.test(icon);
    var providerStaticIcon = /^data:image\/(?:png|jpeg)(?:;base64)?,/i.test(icon);
    var logoMarkup = providerAnimationIcon
      ? '<img src="' + escapeHtml(icon) + '" alt="" referrerpolicy="no-referrer">'
      : logoFile
        ? '<img src="' + escapeHtml(/^https:\/\//i.test(logoFile) ? logoFile : "/account-continuity/prototype/wallet-logos/" + logoFile) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">'
        : (providerStaticIcon
          ? '<img src="' + escapeHtml(icon) + '" alt="" referrerpolicy="no-referrer">'
          : escapeHtml(label.name.slice(0, 1).toUpperCase()));
    var followClass = /metamask/i.test(label.name + " " + (label.rdns || "")) ? " account-wallet-logo-follow" : "";
    return '<span class="account-wallet-logo' + (logoMarkup.indexOf("<img") === 0 ? "" : " account-wallet-logo-fallback") + (/^unisat$/i.test(label.name) ? " account-wallet-logo-dark" : "") + followClass +
        '" aria-hidden="true">' + logoMarkup + '</span>' +
      '<span class="account-wallet-card-copy"><strong>' + escapeHtml(label.name) +
        '</strong><small>' + escapeHtml(helperText || (isPreviouslyUsedWallet(entry) ? "Previously used on this browser" : "Detected in this browser")) + '</small></span>';
  }

  function walletProviderAlreadyConnected(entry) {
    if (mode !== "wallet" || !entry) return false;
    var candidateIdentity = walletProviderIdentityKey(entry, entry.family || "evm");
    return walletOnlyConnections.some(function (wallet) {
      if (!wallet || wallet.family !== entry.family) return false;
      return wallet.providerKey === candidateIdentity;
    });
  }

  function createWalletSessionConnection(entry, address, chainNamespace, chainReference) {
    var providerKey = walletProviderIdentityKey(entry, entry.family || "evm");
    var addressKey = chainNamespace === "eip155" ? address.toLowerCase() : address;
    return {
      connectionId: [providerKey, chainNamespace, chainReference, addressKey].join(":"),
      providerId: entry.id,
      providerKey: providerKey,
      providerName: walletProviderLabel(entry).name,
      family: entry.family,
      familyLabel: walletFamilyLabel(entry.family) +
        (entry.family === "evm" ? " · Chain " + chainReference : " · Mainnet"),
      address: address,
      chainNamespace: chainNamespace,
      chainReference: chainReference
    };
  }

  function loadWalletSessionRecords() {
    try {
      var storedValue = window.localStorage.getItem(walletSessionRecordStorageKey);
      if (!storedValue) {
        // Migrate the previous tab-scoped public identity once.
        try {
          storedValue = window.sessionStorage.getItem("astrocrown.wallet-session.v2") || "";
          if (storedValue) window.localStorage.setItem(walletSessionRecordStorageKey, storedValue);
          window.sessionStorage.removeItem("astrocrown.wallet-session.v2");
        } catch (_migrationError) {
          // Continue with the available persistent store only.
        }
      }
      var stored = JSON.parse(storedValue || "[]");
      if (!Array.isArray(stored)) return [];
      return stored.filter(function (wallet) {
        return wallet && typeof wallet === "object" &&
          ["evm", "tron", "solana", "bitcoin"].indexOf(wallet.family) !== -1 &&
          typeof wallet.providerId === "string" && wallet.providerId.length <= 256 &&
          typeof wallet.providerKey === "string" && wallet.providerKey.length > 0 && wallet.providerKey.length <= 512 &&
          typeof wallet.providerName === "string" && wallet.providerName.length > 0 && wallet.providerName.length <= 100 &&
          typeof wallet.address === "string" && wallet.address.length > 0 && wallet.address.length <= 128 &&
          typeof wallet.chainNamespace === "string" && wallet.chainNamespace.length <= 32 &&
          typeof wallet.chainReference === "string" && wallet.chainReference.length > 0 && wallet.chainReference.length <= 128;
      }).slice(0, 20).map(function (wallet) {
        var addressKey = wallet.chainNamespace === "eip155" ? wallet.address.toLowerCase() : wallet.address;
        return {
          connectionId: [wallet.providerKey, wallet.chainNamespace, wallet.chainReference, addressKey].join(":"),
          providerId: wallet.providerId,
          providerKey: wallet.providerKey,
          providerName: wallet.providerName,
          family: wallet.family,
          familyLabel: typeof wallet.familyLabel === "string" ? wallet.familyLabel.slice(0, 128) : walletFamilyLabel(wallet.family),
          address: wallet.address,
          chainNamespace: wallet.chainNamespace,
          chainReference: wallet.chainReference
        };
      });
    } catch (_error) {
      return [];
    }
  }

  function persistWalletSessionRecords() {
    try {
      window.localStorage.setItem(walletSessionRecordStorageKey, JSON.stringify(
        walletSessionRecords.map(function (wallet) {
          return {
            providerId: wallet.providerId,
            providerKey: wallet.providerKey,
            providerName: wallet.providerName,
            family: wallet.family,
            familyLabel: wallet.familyLabel,
            address: wallet.address,
            chainNamespace: wallet.chainNamespace,
            chainReference: wallet.chainReference
          };
        })
      ));
    } catch (_error) {
      // A blocked localStorage must not prevent a live wallet connection.
    }
  }

  function rememberWalletSessionConnection(wallet) {
    // Another tab may have added wallets since this tab loaded. Re-read the
    // latest persisted set, then overlay this explicit connection before writing.
    var latestRecords = loadWalletSessionRecords();
    var mergedRecords = latestRecords.slice();
    walletSessionRecords.forEach(function (existing) {
      var alreadyPresent = mergedRecords.some(function (candidate) {
        return candidate.family === existing.family && candidate.providerKey === existing.providerKey;
      });
      if (!alreadyPresent) mergedRecords.push(existing);
    });
    walletSessionRecords = mergedRecords.filter(function (existing) {
      return existing.family !== wallet.family || existing.providerKey !== wallet.providerKey;
    });
    walletSessionRecords.unshift(wallet);
    walletSessionRecords = walletSessionRecords.slice(0, 20);
    persistWalletSessionRecords();
  }

  walletSessionRecords = loadWalletSessionRecords();

  function walletProviderForSessionWallet(wallet) {
    if (!wallet) return null;
    return discoveredPrimaryWalletProviders.find(function (entry) {
      return entry && entry.family === wallet.family && entry.id === wallet.providerId;
    }) || discoveredPrimaryWalletProviders.find(function (entry) {
      if (!entry || entry.family !== wallet.family) return false;
      return walletProviderIdentityKey(entry, wallet.family) === wallet.providerKey;
    }) || null;
  }

  async function passiveWalletSessionConnectionStatus(wallet) {
    var entry = walletProviderForSessionWallet(wallet);
    if (!entry) return "unavailable";
    try {
      if (entry.family === "evm") {
        if (!entry.provider || typeof entry.provider.request !== "function") return "unavailable";
        var evmState = await Promise.all([
          entry.provider.request({ method: "eth_accounts" }),
          entry.provider.request({ method: "eth_chainId" })
        ]);
        var evmAccounts = evmState[0];
        var evmChain = evmState[1];
        var evmChainId = typeof evmChain === "string" && /^0x[0-9a-f]+$/i.test(evmChain)
          ? Number.parseInt(evmChain, 16) : NaN;
        if (!Array.isArray(evmAccounts) || !Number.isSafeInteger(evmChainId) || evmChainId <= 0) return "unknown";
        return evmAccounts.some(function (address) {
          return typeof address === "string" && address.toLowerCase() === wallet.address.toLowerCase();
        }) && String(evmChainId) === wallet.chainReference ? "connected" : "disconnected";
      }
      if (entry.family === "tron") {
        var tronWeb = entry.provider && entry.provider.tronWeb;
        if (!entry.provider || typeof entry.provider.request !== "function" ||
            !tronWeb || typeof tronWeb.ready !== "boolean") return "unknown";
        if (tronWeb.ready !== true || !tronWeb.defaultAddress ||
            tronWeb.defaultAddress.base58 !== wallet.address) return "disconnected";
        var tronChain = await entry.provider.request({ method: "eth_chainId" });
        return isTronMainnetChainId(tronChain) && wallet.chainReference === TRON_MAINNET_CHAIN_ID
          ? "connected" : "disconnected";
      }
      if (entry.family === "solana") {
        var standardAccounts = entry.wallet && entry.wallet.accounts;
        if (!Array.isArray(standardAccounts)) return "unknown";
        return standardAccounts.some(function (account) {
          return account && account.address === wallet.address && solanaAccountIsMainnet(account);
        }) ? "connected" : "disconnected";
      }
      if (entry.family === "bitcoin" && entry.kind === "sats-connect") {
        if (!entry.provider || typeof entry.provider.request !== "function") return "unknown";
        // Xverse documents wallet_getAccount as a read-only retrieval method.
        var xverseResponse = await entry.provider.request("wallet_getAccount", null);
        var xverseAccount = unwrapBitcoinProviderResult(xverseResponse, "Xverse");
        var xverseRows = xverseAccount && Array.isArray(xverseAccount.addressses)
          ? xverseAccount.addressses
          : xverseAccount && Array.isArray(xverseAccount.addresses) ? xverseAccount.addresses : [];
        return xverseRows.some(function (item) {
          return item && item.address === wallet.address &&
            bitcoinNetworkIsMainnet(item.network || xverseAccount.network);
        }) ? "connected" : "disconnected";
      }
      if (entry.family === "bitcoin" && entry.kind === "unisat") {
        if (!entry.provider || typeof entry.provider.getAccounts !== "function" ||
            typeof entry.provider.getChain !== "function") return "unknown";
        var bitcoinState = await Promise.all([
          entry.provider.getAccounts(),
          entry.provider.getChain()
        ]);
        var bitcoinAccounts = bitcoinState[0];
        var bitcoinChain = bitcoinState[1];
        if (!Array.isArray(bitcoinAccounts) || !bitcoinChain) return "unknown";
        return bitcoinChain.enum === "BITCOIN_MAINNET" &&
          bitcoinAccounts.indexOf(wallet.address) !== -1 ? "connected" : "disconnected";
      }
      return "unknown";
    } catch (_error) {
      return "unknown";
    }
  }

  function refreshWalletSessionStatusFromProviderEvent() {
    if (mode !== "wallet" && !walletOnlyConnections.length && !activeWalletOnlyConnectionId) return;
    refreshWalletSessionConnectionStatuses();
  }

  function attachWalletSessionStatusListeners() {
    discoveredPrimaryWalletProviders.forEach(function (entry) {
      var source = entry && (entry.provider || entry.wallet);
      if (!source || (typeof source !== "object" && typeof source !== "function") ||
          walletSessionStatusListenerSources.has(source)) return;
      walletSessionStatusListenerSources.add(source);
      var notify = function () { refreshWalletSessionStatusFromProviderEvent(); };
      if (entry.family === "solana") {
        var standardEvents = entry.wallet && entry.wallet.features && entry.wallet.features["standard:events"];
        if (standardEvents && typeof standardEvents.on === "function") {
          try { standardEvents.on("change", notify); } catch (_error) { /* optional event API */ }
        }
        return;
      }
      if (typeof source.on === "function") {
        ["accountsChanged", "chainChanged", "disconnect", "connect", "networkChanged"].forEach(function (eventName) {
          try { source.on(eventName, notify); } catch (_error) { /* optional provider event */ }
        });
      } else if (typeof source.addListener === "function") {
        ["accountsChanged", "chainChanged", "disconnect", "connect", "networkChanged"].forEach(function (eventName) {
          try { source.addListener(eventName, notify); } catch (_error) { /* optional provider event */ }
        });
      }
    });
  }

  async function refreshWalletSessionConnectionStatuses() {
    var refreshId = ++walletSessionStatusRefreshId;
    var snapshots = walletSessionRecords.slice();
    walletSessionStatusChecking = true;
    refreshWalletSessionList();
    var statuses = await Promise.all(snapshots.map(function (wallet) {
      return passiveWalletSessionConnectionStatus(wallet);
    }));
    if (refreshId !== walletSessionStatusRefreshId) return;

    // Keep the browser-persistent identity record when a wallet is locked, disconnected
    // or temporarily unverifiable. Only currently readable exact matches appear
    // in Connected wallets; a later provider event or popup refresh can restore them.
    walletOnlyConnections = snapshots.filter(function (_wallet, index) {
      return statuses[index] === "connected";
    });
    walletSessionStatusChecking = false;

    if (activeWalletOnlyConnectionId && !walletOnlyConnections.some(function (wallet) {
      return wallet.connectionId === activeWalletOnlyConnectionId;
    })) {
      dispatchWalletSessionSelection(null);
    }
    if (!activeWalletOnlyConnectionId && walletOnlyConnections.length === 1) {
      dispatchWalletSessionSelection(walletOnlyConnections[0]);
    } else {
      refreshWalletSessionList();
      refreshWalletDuplicateChoiceStates();
    }
  }

  function detectedWalletCardMarkup(entry) {
    var alreadyConnected = walletProviderAlreadyConnected(entry);
    var selected = selectedWalletProviderId === entry.id;
    var alreadyConnectedMessage = "This wallet provider already has an active connection in this browser session.";
    return '<button class="account-wallet-card account-wallet-detected-card' +
      (alreadyConnected ? ' is-already-connected' : '') + '" type="button"' +
      ' data-wallet-provider-id="' + escapeHtml(entry.id) + '"' +
      (alreadyConnected
        ? ' data-wallet-already-connected="true" disabled aria-disabled="true" title="' + escapeHtml(alreadyConnectedMessage) + '"'
        : '') +
      ' aria-pressed="' + (selected ? "true" : "false") + '">' +
      detectedWalletCardContentMarkup(entry, alreadyConnected ? alreadyConnectedMessage : undefined) +
      '<span class="account-wallet-catalog-status account-wallet-detected-status' +
        (alreadyConnected ? ' is-already-connected' : '') + '">' +
        (alreadyConnected ? "Already connected" : isPreviouslyUsedWallet(entry) ? "Previous wallet" : "Detected") + '</span>' +
    '</button>';
  }

  function detectedWalletBrandCardMarkup(entries) {
    if (!Array.isArray(entries) || !entries.length) return "";
    if (entries.length === 1) return detectedWalletCardMarkup(entries[0]);

    var entry = entries[0];
    var label = walletProviderLabel(entry);
    var familyCounts = {};
    var alreadyConnectedCount = 0;
    var adapters = entries.map(function (adapter) {
      var familyLabel = walletProviderFamilyLabel(adapter);
      familyCounts[familyLabel] = (familyCounts[familyLabel] || 0) + 1;
      var displayLabel = familyLabel + (familyCounts[familyLabel] > 1 ? " " + familyCounts[familyLabel] : "");
      var alreadyConnected = walletProviderAlreadyConnected(adapter);
      var selected = selectedWalletProviderId === adapter.id;
      if (alreadyConnected) alreadyConnectedCount += 1;
      var alreadyConnectedMessage = "This wallet's " + displayLabel + " connection is currently active in this browser session.";
      return '<button class="account-wallet-adapter-button' +
        (alreadyConnected ? ' is-already-connected' : '') + '" type="button" data-wallet-provider-id="' +
        escapeHtml(adapter.id) + '"' +
        (alreadyConnected
          ? ' data-wallet-already-connected="true" disabled aria-disabled="true" title="' + escapeHtml(alreadyConnectedMessage) + '"'
          : '') +
        ' aria-pressed="' + (selected ? "true" : "false") + '" aria-label="' +
        escapeHtml(alreadyConnected
          ? label.name + " using " + displayLabel + ". Already connected in this browser session."
          : "Continue with " + label.name + " using " + displayLabel) + '">' +
        escapeHtml(displayLabel) +
      (alreadyConnected ? '<span class="account-wallet-adapter-status">Already connected</span>' : '') + '</button>';
    }).join("");
    var networkLabels = entries.map(walletProviderFamilyLabel).filter(function (value, index, all) {
      return all.indexOf(value) === index;
    });
    var usedBefore = entries.some(isPreviouslyUsedWallet);
    var allAlreadyConnected = alreadyConnectedCount === entries.length;
    var helperText = allAlreadyConnected
      ? "This wallet provider already has active connections in this browser session."
      : alreadyConnectedCount
        ? "Choose an available network connection. Active connections are marked and disabled."
        : usedBefore ? "Previously used on this browser. Choose a connection." : "Choose a network connection";
    return '<div class="account-wallet-card account-wallet-detected-card account-wallet-multichain-card" role="group" aria-label="' +
      escapeHtml(label.name + " wallet. Available connections: " + networkLabels.join(", ")) + '">' +
      detectedWalletCardContentMarkup(entry, helperText) +
      '<span class="account-wallet-catalog-status account-wallet-detected-status' +
        (allAlreadyConnected ? ' is-already-connected' : '') + '">' +
        (allAlreadyConnected ? "Already connected" : usedBefore ? "Previous wallet" : "Detected") + '</span>' +
      '<div class="account-wallet-adapter-options" aria-label="Network connection options">' + adapters + '</div>' +
    '</div>';
  }

  function walletCatalogProviderFor(wallet, providers) {
    if (wallet.family === "solana") {
      return providers.find(function (entry) {
        return entry.family === "solana" &&
          walletProviderLabel(entry).name.toLowerCase() === wallet.name.toLowerCase();
      }) || null;
    }
    if (wallet.family === "bitcoin") {
      return providers.find(function (entry) {
        return entry.family === "bitcoin" && entry.brandId === wallet.id;
      }) || null;
    }
    if (wallet.family === "tron") {
      return providers.find(function (entry) {
        return entry.family === "tron" && entry.info &&
          entry.info.rdns === "org.tronlink.www";
      }) || null;
    }
    if (wallet.family !== "evm" || !Array.isArray(wallet.match)) return null;
    return providers.find(function (entry) {
      if (entry.family === "solana") return false;
      var label = walletProviderLabel(entry);
      var identity = (label.name + " " + label.rdns).toLowerCase();
      return wallet.match.some(function (alias) {
        return identity.indexOf(alias.toLowerCase()) !== -1;
      });
    }) || null;
  }


  async function refreshWalletProviderChoices() {
    var select = document.getElementById("account-wallet-provider");
    var detectedContainer = document.getElementById("account-wallet-detected-grid");
    var catalog = document.getElementById("account-wallet-provider-grid");
    var discoveryState = document.getElementById("account-wallet-discovery-state");
    if (!select || !detectedContainer || !catalog) return;
    if (browserPreviewMode) {
      renderFeaturedWalletFallback(detectedContainer, true);
      Array.prototype.forEach.call(catalog.querySelectorAll("[data-wallet-catalog-id]"), function (card) {
        if (WALLET_FALLBACK_FEATURED.indexOf(card.dataset.walletCatalogId) !== -1) card.hidden = true;
      });
      if (discoveryState) {
        discoveryState.textContent = "Wallet detection is disabled in this read-only preview. Common wallet options are shown below.";
      }
      return;
    }

    discoveredWalletProviders = [];
    discoveredSolanaWalletProviders = [];
    discoveredBitcoinWalletProviders = [];
    discoveredTronWalletProviders = [];
    discoveredPrimaryWalletProviders = [];
    selectedWalletProvider = null;
    selectedSolanaWallet = null;
    selectedWalletProviderId = "";
    ensureEip6963WalletDiscoveryListener();
    announcedEip6963Providers.clear();
    try {
      window.dispatchEvent(new Event("eip6963:requestProvider"));
      await new Promise(function (resolve) { window.setTimeout(resolve, 900); });
    } catch (_error) {
      // Direct named-provider discovery below remains available when a browser
      // does not implement CustomEvent-based EIP-6963 discovery.
    }

    var discoveryFailures = [];
    discoveredWalletProviders = Array.from(announcedEip6963Providers.values());

    // Discover each wallet family independently. A faulty optional adapter must
    // never prevent already-announced EVM wallets (or another family) from
    // appearing in the chooser.
    try {
      var injectedProviders = window.ethereum && Array.isArray(window.ethereum.providers)
        ? window.ethereum.providers.filter(function (provider) {
            return provider && typeof provider.request === "function";
          })
        : [];
      injectedProviders.forEach(function (provider, index) {
        var name = provider.isMetaMask ? "MetaMask" :
          provider.isRabby ? "Rabby" :
          provider.isCoinbaseWallet ? "Coinbase Wallet" :
          provider.isTrust || provider.isTrustWallet ? "Trust Wallet" :
          provider.isOKXWallet || provider.isOkxWallet ? "OKX Wallet" :
          provider.isBitKeep || provider.isBitgetWallet ? "Bitget Wallet" :
          "Browser wallet " + (index + 1);
        addDirectEvmProvider(discoveredWalletProviders, "injected-" + index, name, "", provider);
      });
      // window.ethereum is often an aggregate wrapper around providers[]. Do not
      // add that wrapper as a second wallet when individual providers are exposed.
      if (!injectedProviders.length && window.ethereum && typeof window.ethereum.request === "function") {
        var fallbackName = window.ethereum.isMetaMask ? "MetaMask" :
          window.ethereum.isCoinbaseWallet ? "Coinbase Wallet" :
          window.ethereum.isRabby ? "Rabby" :
          window.ethereum.isTrust || window.ethereum.isTrustWallet ? "Trust Wallet" :
          window.ethereum.isOKXWallet || window.ethereum.isOkxWallet ? "OKX Wallet" :
          "Injected EVM wallet";
        addDirectEvmProvider(discoveredWalletProviders, "injected-default", fallbackName, "", window.ethereum);
      }
      discoverNamedEvmProviders(discoveredWalletProviders);
      discoveredWalletProviders = deduplicateWalletProviders(discoveredWalletProviders, "evm");
    } catch (_evmDiscoveryError) {
      discoveryFailures.push("EVM");
    }

    try {
      await refreshSolanaWalletStandardChoices();
    } catch (_solanaDiscoveryError) {
      discoveredSolanaWalletProviders = Array.from(walletStandardWallets.values());
      discoveryFailures.push("Solana");
    }

    try {
      discoverNamedBitcoinProviders(discoveredBitcoinWalletProviders);
    } catch (_bitcoinDiscoveryError) {
      discoveryFailures.push("Bitcoin");
    }

    try {
      await refreshTronLinkProviderChoices();
    } catch (_tronDiscoveryError) {
      discoveredTronWalletProviders = Array.from(announcedTronWalletProviders.values());
      if (window.tron && window.tron.isTronLink === true &&
          typeof window.tron.request === "function" &&
          typeof window.tron.on === "function" &&
          typeof window.tron.removeListener === "function") {
        discoveredTronWalletProviders.push({
          id: "tronlink-global",
          family: "tron",
          kind: "tronlink",
          provider: window.tron,
          info: { name: "TronLink", rdns: "org.tronlink.www", icon: "" }
        });
      }
      discoveredTronWalletProviders = deduplicateWalletProviders(discoveredTronWalletProviders, "tron");
      discoveryFailures.push("TRON");
    }

    discoveredPrimaryWalletProviders = deduplicateWalletProviders(
      discoveredWalletProviders.map(function (entry) {
        return Object.assign({ family: "evm" }, entry);
      }).concat(discoveredSolanaWalletProviders, discoveredBitcoinWalletProviders, discoveredTronWalletProviders),
      "evm"
    );
    if (preferredWalletProviderHint && mode !== "wallet") {
      discoveredPrimaryWalletProviders.sort(function (left, right) {
        return Number(isPreviouslyUsedWallet(right)) - Number(isPreviouslyUsedWallet(left));
      });
    }

    // A wallet brand can expose more than one chain-specific adapter. Keep every
    // adapter available, but present one brand card and let the user choose the
    // exact network interface before requesting address access or a signature.
    var walletBrandGroups = walletProviderBrandGroups(discoveredPrimaryWalletProviders);
    var walletBrandGroupSizes = new Map();
    walletBrandGroups.forEach(function (group) {
      group.forEach(function (entry) { walletBrandGroupSizes.set(entry.id, group.length); });
    });

    detectedContainer.innerHTML = "";
    walletBrandGroups.forEach(function (group) {
      var temporary = document.createElement("div");
      temporary.innerHTML = detectedWalletBrandCardMarkup(group);
      var card = temporary.firstElementChild;
      if (card) detectedContainer.appendChild(card);
    });
    if (!discoveredPrimaryWalletProviders.length) {
      renderFeaturedWalletFallback(detectedContainer, false);
    }
    detectedContainer.hidden = false;

    var options = ['<option value="">Choose a detected wallet…</option>'];
    discoveredPrimaryWalletProviders.forEach(function (entry) {
      var label = walletProviderLabel(entry);
      var optionLabel = label.name;
      if ((walletBrandGroupSizes.get(entry.id) || 1) > 1) {
        optionLabel += " · " + walletProviderFamilyLabel(entry);
      }
      var alreadyConnected = walletProviderAlreadyConnected(entry);
      if (alreadyConnected) optionLabel += " · Already connected";
      options.push('<option value="' + escapeHtml(entry.id) + '"' +
        (alreadyConnected ? ' disabled' : '') + '>' + escapeHtml(optionLabel) + '</option>');
    });

    var catalogCards = Array.prototype.slice.call(catalog.querySelectorAll("[data-wallet-catalog-id]"));
    catalogCards.forEach(function (card) {
      var id = card.dataset.walletCatalogId;
      var wallet = null;
      WALLET_CATALOG_GROUPS.some(function (group) {
        return group.wallets.some(function (candidate) {
          if (candidate.id === id) { wallet = candidate; return true; }
          return false;
        });
      });
      if (!wallet) return;

      var providerEntry = walletCatalogProviderFor(wallet, discoveredPrimaryWalletProviders);
      var fallbackFeatured = discoveredPrimaryWalletProviders.length === 0 && WALLET_FALLBACK_FEATURED.indexOf(id) !== -1;
      card.hidden = fallbackFeatured || ((wallet.family === "evm" || wallet.family === "solana" || wallet.family === "bitcoin" || wallet.family === "tron") && Boolean(providerEntry));
      card.classList.remove("is-detected", "is-not-ready");
      card.setAttribute("aria-pressed", "false");
      var state = card.querySelector("[data-wallet-catalog-state]");
      var badge = card.querySelector("[data-wallet-catalog-badge]");
      if (wallet.family === "evm") {
        if (state) state.textContent = "Not detected in this browser";
        if (badge) badge.textContent = "Not detected";
        card.classList.add("is-not-ready");
      } else if (wallet.family === "solana") {
        if (state) state.textContent = "Solana wallet not detected";
        if (badge) badge.textContent = "Not detected";
        card.classList.add("is-not-ready");
      } else if (wallet.family === "bitcoin") {
        if (state) state.textContent = "Bitcoin wallet not detected";
        if (badge) badge.textContent = "Not detected";
        card.classList.add("is-not-ready");
      } else if (wallet.family === "tron") {
        if (state) state.textContent = "TronLink not detected in this browser";
        if (badge) badge.textContent = "Not detected";
        card.classList.add("is-not-ready");
      } else {
        if (state) state.textContent = "Not available for AstroCrown sign-in yet";
        if (badge) badge.textContent = "Not enabled";
        card.classList.add("is-not-ready");
      }
    });

    select.innerHTML = options.join("");
    var previous = select.dataset.lastSelectedProvider || "";
    var previousEntry = discoveredPrimaryWalletProviders.find(function (entry) { return entry.id === previous; });
    if (previousEntry) {
      select.value = previous;
      selectedWalletProvider = previousEntry.provider || null;
      selectedSolanaWallet = previousEntry.wallet || null;
    } else {
      select.value = "";
      selectedWalletProvider = null;
      selectedSolanaWallet = null;
    }

    if (discoveryState) {
      var hasMultipleNetworkAdapters = walletBrandGroups.some(function (group) { return group.length > 1; });
      discoveryState.textContent = walletBrandGroups.length
        ? walletBrandGroups.length + " compatible wallet app" +
          (walletBrandGroups.length === 1 ? "" : "s") + " detected." +
          (hasMultipleNetworkAdapters ? " Choose the network connection shown on each card." : " Select one below.") +
          (discoveryFailures.length ? " Some optional wallet families could not be checked: " + discoveryFailures.join(", ") + "." : "")
        : "No compatible browser wallet detected. Choose a common wallet below, or open More wallets." +
          (discoveryFailures.length ? " Wallet checks were incomplete for: " + discoveryFailures.join(", ") + "." : "");
    }
    var help = document.getElementById("account-wallet-selection-help");
    if (help) {
      help.textContent = "AstroCrown never asks for your seed phrase or private key. Keep your wallet recovery information private and use only the wallet provider’s own security and backup mechanisms.";
    }
    if (mode === "wallet") {
      attachWalletSessionStatusListeners();
      await refreshWalletSessionConnectionStatuses();
    }
  }


  async function discoverAdditionalWalletProviders() {
    var select = document.getElementById("account-linked-wallet-provider");
    if (!select || browserPreviewMode) return;
    ensureEip6963WalletDiscoveryListener();
    announcedEip6963Providers.clear();
    try {
      window.dispatchEvent(new Event("eip6963:requestProvider"));
      await new Promise(function (resolve) { window.setTimeout(resolve, 900); });
    } catch (_error) {
      // Continue with directly injected wallet providers when EIP-6963 is absent.
    }
    discoveredWalletProviders = Array.from(announcedEip6963Providers.values());
    var injectedProviders = window.ethereum && Array.isArray(window.ethereum.providers)
      ? window.ethereum.providers.filter(function (provider) {
          return provider && typeof provider.request === "function";
        })
      : [];
    injectedProviders.forEach(function (provider, index) {
      var name = provider.isMetaMask ? "MetaMask" :
        provider.isRabby ? "Rabby" :
        provider.isCoinbaseWallet ? "Coinbase Wallet" :
        provider.isTrust || provider.isTrustWallet ? "Trust Wallet" :
        provider.isOKXWallet || provider.isOkxWallet ? "OKX Wallet" :
        provider.isBitKeep || provider.isBitgetWallet ? "Bitget Wallet" :
        "Browser wallet " + (index + 1);
      addDirectEvmProvider(discoveredWalletProviders, "injected-" + index, name, "", provider);
    });
    if (!injectedProviders.length && window.ethereum && typeof window.ethereum.request === "function") {
      var fallbackName = window.ethereum.isMetaMask ? "MetaMask" :
        window.ethereum.isRabby ? "Rabby" :
        window.ethereum.isCoinbaseWallet ? "Coinbase Wallet" :
        window.ethereum.isTrust || window.ethereum.isTrustWallet ? "Trust Wallet" :
        window.ethereum.isOKXWallet || window.ethereum.isOkxWallet ? "OKX Wallet" :
        "Injected EVM wallet";
      addDirectEvmProvider(discoveredWalletProviders, "injected-default", fallbackName, "", window.ethereum);
    }
    discoverNamedEvmProviders(discoveredWalletProviders);
    discoveredWalletProviders = deduplicateWalletProviders(discoveredWalletProviders, "evm");
    select.innerHTML = "";
    var placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Choose a detected EVM wallet…";
    select.appendChild(placeholder);
    discoveredWalletProviders.forEach(function (entry) {
      var option = document.createElement("option");
      option.value = entry.id;
      option.textContent = walletProviderLabel(entry).name;
      select.appendChild(option);
    });
    select.value = "";
    linkedWalletCandidate = null;
    var feedbackNode = document.getElementById("account-linked-wallet-feedback");
    if (feedbackNode) {
      feedbackNode.textContent = discoveredWalletProviders.length
        ? "Wallets detected. Choose one, then explicitly connect it to inspect its available addresses."
        : "No EVM browser wallet was detected. Other connection types are not enabled in this staging build.";
      feedbackNode.dataset.kind = "info";
    }
  }

  function selectedAdditionalWalletProvider() {
    var select = document.getElementById("account-linked-wallet-provider");
    var id = select ? select.value : "";
    var entry = id ? discoveredWalletProviders.find(function (candidate) { return candidate.id === id; }) : null;
    if (!entry || !entry.provider || typeof entry.provider.request !== "function") {
      throw new Error("Choose a detected EVM browser wallet before connecting it.");
    }
    return entry;
  }

  function walletMessageHex(message) {
    return "0x" + Array.prototype.map.call(
      new TextEncoder().encode(message),
      function (byte) { return byte.toString(16).padStart(2, "0"); }
    ).join("");
  }

  async function findConnectedOwnerWalletProvider() {
    var primary = accountState && accountState.primaryIdentityWallet;
    var ownerAddress = primary && typeof primary.address === "string" ? primary.address : "";
    if (!/^0x[0-9a-f]{40}$/i.test(ownerAddress)) {
      throw new Error("The permanent owner wallet is not available in the current account session.");
    }
    for (var index = 0; index < discoveredWalletProviders.length; index += 1) {
      var entry = discoveredWalletProviders[index];
      try {
        var accounts = await entry.provider.request({ method: "eth_accounts" });
        if (Array.isArray(accounts) && accounts.some(function (address) {
          return typeof address === "string" && address.toLowerCase() === ownerAddress.toLowerCase();
        })) return { entry: entry, address: ownerAddress };
      } catch (_error) {
        // An inaccessible provider is skipped; no permission prompt is triggered here.
      }
    }
    // Linking is an explicit user action. If the original owner provider is known
    // from this session but its read permission was revoked, ask only that provider
    // for a fresh connection instead of prompting every detected wallet.
    if (selectedWalletProvider && typeof selectedWalletProvider.request === "function") {
      try {
        var ownerAccounts = await selectedWalletProvider.request({ method: "eth_requestAccounts" });
        if (Array.isArray(ownerAccounts) && ownerAccounts.some(function (address) {
          return typeof address === "string" && address.toLowerCase() === ownerAddress.toLowerCase();
        })) {
          var ownerEntry = discoveredWalletProviders.find(function (candidate) {
            return candidate.provider === selectedWalletProvider;
          }) || {
            id: "owner-session-provider",
            provider: selectedWalletProvider,
            info: { name: "Original owner wallet" }
          };
          return { entry: ownerEntry, address: ownerAddress };
        }
      } catch (_error) {
        // The owner provider declined or could not grant the requested connection.
      }
    }
    throw new Error("AstroCrown could not find your designated owner wallet. Reconnect the same owner wallet when prompted; an additional wallet cannot replace it.");
  }

  async function signWalletLinkMessage(provider, address, message) {
    var signature = await provider.request({
      method: "personal_sign",
      params: [walletMessageHex(message), address]
    });
    if (typeof signature !== "string" || !/^0x[0-9a-f]{130}$/i.test(signature)) {
      throw new Error("The wallet did not return a valid EIP-191 authorization signature.");
    }
    return signature;
  }

  function showLinkedWalletFeedback(message, kind) {
    var target = document.getElementById("account-linked-wallet-feedback");
    if (target) {
      target.textContent = message || "";
      target.dataset.kind = kind || "info";
    }
  }

  async function connectAdditionalWalletForSelection() {
    var entry = selectedAdditionalWalletProvider();
    var accounts = await entry.provider.request({ method: "eth_requestAccounts" });
    if (!Array.isArray(accounts) || !accounts.length ||
        accounts.some(function (address) { return typeof address !== "string" || !/^0x[0-9a-f]{40}$/i.test(address); })) {
      throw new Error("The selected wallet did not return a valid EVM address.");
    }
    var chainHex = await entry.provider.request({ method: "eth_chainId" });
    var chainId = typeof chainHex === "string" && /^0x[0-9a-f]+$/i.test(chainHex)
      ? Number.parseInt(chainHex, 16) : NaN;
    if (!Number.isSafeInteger(chainId) || chainId <= 0) {
      throw new Error("The selected wallet did not report a valid EVM network.");
    }
    var field = document.getElementById("account-linked-wallet-address-field");
    var addressSelect = document.getElementById("account-linked-wallet-address");
    if (!addressSelect || !field) throw new Error("The additional-wallet address selector is unavailable. Refresh the account page.");
    addressSelect.innerHTML = "";
    var placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Choose the exact address to link…";
    addressSelect.appendChild(placeholder);
    accounts.forEach(function (address) {
      var option = document.createElement("option");
      option.value = address;
      option.textContent = address.slice(0, 8) + "…" + address.slice(-6);
      addressSelect.appendChild(option);
    });
    addressSelect.value = "";
    field.hidden = false;
    linkedWalletCandidate = { id: entry.id, provider: entry.provider, chainId: chainId };
    showLinkedWalletFeedback(
      accounts.length + " address(es) detected on EVM chain " + chainId + ". Choose the exact address; no wallet is selected automatically.",
      "info"
    );
  }

  async function linkAdditionalWallet() {
    var entry = selectedAdditionalWalletProvider();
    var candidate = linkedWalletCandidate;
    var addressSelect = document.getElementById("account-linked-wallet-address");
    var consent = document.getElementById("account-linked-wallet-permission");
    var address = addressSelect ? addressSelect.value : "";
    if (!candidate || candidate.id !== entry.id || !address || !consent || !consent.checked) {
      throw new Error("Connect the selected wallet, choose its exact address and authorize wallet-capabilities-only access before continuing.");
    }
    var primary = accountState && accountState.primaryIdentityWallet;
    if (!primary || address.toLowerCase() === String(primary.address || "").toLowerCase()) {
      throw new Error("The permanent owner wallet cannot be linked again as an additional wallet.");
    }
    var owner = await findConnectedOwnerWalletProvider();
    var currentAccounts = await entry.provider.request({ method: "eth_accounts" });
    var currentChainHex = await entry.provider.request({ method: "eth_chainId" });
    var currentChainId = typeof currentChainHex === "string" && /^0x[0-9a-f]+$/i.test(currentChainHex)
      ? Number.parseInt(currentChainHex, 16) : NaN;
    if (!Array.isArray(currentAccounts) || !currentAccounts.some(function (item) {
      return typeof item === "string" && item.toLowerCase() === address.toLowerCase();
    }) || currentChainId !== candidate.chainId) {
      throw new Error("The selected additional wallet, address or network changed. Connect it again and restart the linking process.");
    }
    var challenge = await requestJson("/api/account/wallet-links/options", {
      action: "link",
      address: address,
      chainId: candidate.chainId
    });
    if (challenge.transactionAuthorized !== false || challenge.spendingAuthorized !== false ||
        challenge.additionalWalletSignatureRequired !== true ||
        challenge.ownerSignatureRequired !== true ||
        challenge.ownerAddress.toLowerCase() !== owner.address.toLowerCase() ||
        challenge.address.toLowerCase() !== address.toLowerCase()) {
      throw new Error("The server returned an invalid additional-wallet authorization challenge. Nothing was linked.");
    }
    showLinkedWalletFeedback("Review the same wallet-capability authorization message in your owner wallet and additional wallet. No transaction or spending permission is requested.", "info");
    var ownerSignature = await signWalletLinkMessage(owner.entry.provider, owner.address, challenge.message);
    var walletSignature = await signWalletLinkMessage(entry.provider, address, challenge.message);
    var ownerAccountsAfterSign = await owner.entry.provider.request({ method: "eth_accounts" });
    var targetAccountsAfterSign = await entry.provider.request({ method: "eth_accounts" });
    var targetChainAfterSign = await entry.provider.request({ method: "eth_chainId" });
    var targetChainIdAfterSign = typeof targetChainAfterSign === "string" && /^0x[0-9a-f]+$/i.test(targetChainAfterSign)
      ? Number.parseInt(targetChainAfterSign, 16) : NaN;
    if (!Array.isArray(ownerAccountsAfterSign) || !ownerAccountsAfterSign.some(function (item) {
      return typeof item === "string" && item.toLowerCase() === owner.address.toLowerCase();
    }) || !Array.isArray(targetAccountsAfterSign) || !targetAccountsAfterSign.some(function (item) {
      return typeof item === "string" && item.toLowerCase() === address.toLowerCase();
    }) || targetChainIdAfterSign !== candidate.chainId) {
      throw new Error("A wallet account or network changed during signing. The authorization was not submitted; restart the linking process.");
    }
    var verified = await requestJson("/api/account/wallet-links/verify", {
      challengeId: challenge.challengeId,
      message: challenge.message,
      ownerSignature: ownerSignature,
      walletSignature: walletSignature,
      permissionAuthorized: true
    });
    if (verified.authenticated !== true || verified.primaryIdentityWallet.address.toLowerCase() !== primary.address.toLowerCase()) {
      throw new Error("The server did not confirm the additional wallet under the same permanent owner account.");
    }
    accountState = verified;
    syncAccountButton();
    renderAccountDashboard();
    await discoverAdditionalWalletProviders();
    showLinkedWalletFeedback(verified.message || "The additional wallet was linked and its scoped permission was authorized.", "success");
  }

  async function unlinkAdditionalWallet(address, chainId) {
    if (!/^0x[0-9a-f]{40}$/i.test(address) || !Number.isSafeInteger(chainId) || chainId <= 0) {
      throw new Error("The selected additional wallet reference is invalid.");
    }
    if (!window.confirm(
      "Unlink this additional wallet from your AstroCrown account? Its AstroCrown permissions will be revoked immediately. " +
      "You may link it again later with fresh owner-wallet and additional-wallet signatures and new authorization. " +
      "This does not automatically revoke any separate on-chain token or contract approvals."
    )) return;
    var owner = await findConnectedOwnerWalletProvider();
    var challenge = await requestJson("/api/account/wallet-links/options", {
      action: "unlink",
      address: address,
      chainId: chainId
    });
    if (challenge.transactionAuthorized !== false || challenge.spendingAuthorized !== false ||
        challenge.additionalWalletSignatureRequired !== false ||
        challenge.ownerSignatureRequired !== true ||
        challenge.ownerAddress.toLowerCase() !== owner.address.toLowerCase()) {
      throw new Error("The server returned an invalid wallet-unlink authorization challenge. Nothing was unlinked.");
    }
    showLinkedWalletFeedback("Confirm the unlinking request with your permanent owner wallet. This revokes AstroCrown permissions only; it is not a blockchain transaction.", "info");
    var ownerSignature = await signWalletLinkMessage(owner.entry.provider, owner.address, challenge.message);
    var ownerAccountsAfterSign = await owner.entry.provider.request({ method: "eth_accounts" });
    if (!Array.isArray(ownerAccountsAfterSign) || !ownerAccountsAfterSign.some(function (item) {
      return typeof item === "string" && item.toLowerCase() === owner.address.toLowerCase();
    })) {
      throw new Error("The permanent owner wallet changed during signing. The unlink authorization was not submitted.");
    }
    var verified = await requestJson("/api/account/wallet-links/verify", {
      challengeId: challenge.challengeId,
      message: challenge.message,
      ownerSignature: ownerSignature
    });
    if (verified.authenticated !== true || verified.primaryIdentityWallet.address.toLowerCase() !== accountState.primaryIdentityWallet.address.toLowerCase()) {
      throw new Error("The server did not confirm this unlink operation under the same owner account.");
    }
    accountState = verified;
    syncAccountButton();
    renderAccountDashboard();
    await discoverAdditionalWalletProviders();
    showLinkedWalletFeedback(verified.message || "The additional wallet was unlinked and its AstroCrown permission revoked.", "success");
  }

  function selectedPrimaryWalletEntryFromForm() {
    var select = document.getElementById("account-wallet-provider");
    var id = select ? select.value : "";
    var entry = id ? discoveredPrimaryWalletProviders.find(function (candidate) { return candidate.id === id; }) : null;
    if (!entry) {
      selectedWalletProvider = null;
      selectedSolanaWallet = null;
      selectedWalletProviderId = "";
      throw new Error("Select a detected wallet card before continuing. AstroCrown will not choose a provider for you.");
    }
    selectedWalletProviderId = id;
    if (entry.family === "solana") {
      if (!entry.wallet || !walletHasSolanaMessageSigning(entry.wallet)) {
        throw new Error("The selected Solana wallet does not expose a compatible off-chain message-signing feature.");
      }
      selectedWalletProvider = null;
      selectedSolanaWallet = entry.wallet;
      return entry;
    }
    if (entry.family === "bitcoin") {
      if (!entry.provider || !entry.kind) {
        throw new Error("The selected Bitcoin wallet no longer exposes its direct browser signing interface.");
      }
      selectedWalletProvider = null;
      selectedSolanaWallet = null;
      return entry;
    }
    if (entry.family === "tron") {
      if (entry.kind !== "tronlink" || !entry.provider ||
          typeof entry.provider.request !== "function" ||
          typeof entry.provider.on !== "function" ||
          typeof entry.provider.removeListener !== "function") {
        throw new Error("The selected TronLink provider no longer exposes the required direct TIP-1193 interface.");
      }
      selectedWalletProvider = null;
      selectedSolanaWallet = null;
      return entry;
    }
    selectedWalletProvider = entry.provider;
    selectedSolanaWallet = null;
    return entry;
  }

  function selectedWalletProviderFromForm() {
    var select = document.getElementById("account-wallet-provider");
    var id = select ? select.value : "";
    var entry = id ? discoveredWalletProviders.find(function (candidate) { return candidate.id === id; }) : null;
    if (!entry || !entry.provider || typeof entry.provider.request !== "function") {
      selectedWalletProvider = null;
      selectedWalletProviderId = "";
      throw new Error("Select a detected wallet card before continuing. Click it to connect; AstroCrown will not choose a provider for you.");
    }
    selectedWalletProvider = entry.provider;
    selectedWalletProviderId = id;
    return selectedWalletProvider;
  }

  async function authenticateWithSolanaWallet(entry, createAccount, referralId, consent, connectOnly) {
    var wallet = entry && entry.wallet;
    var connectFeature = wallet && wallet.features && wallet.features["standard:connect"];
    if (!connectFeature || typeof connectFeature.connect !== "function") {
      throw new Error("The selected Solana wallet no longer exposes the Wallet Standard connection feature.");
    }
    var accountSelect = document.getElementById("account-wallet-account");
    var accountField = accountSelect ? accountSelect.closest("label") : null;
    if (!accountSelect) throw new Error("The wallet address selector is unavailable. Reopen the wallet chooser and try again.");

    var requestedAddress = accountSelect.value || selectedWalletAddress;
    var connected = await connectFeature.connect({ silent: Boolean(requestedAddress) });
    var accounts = connected && Array.isArray(connected.accounts) ? connected.accounts : [];
    accounts = accounts.filter(function (account) {
      return typeof account.address === "string" &&
        solanaAccountIsMainnet(account) &&
        account.publicKey instanceof Uint8Array &&
        account.publicKey.length === 32;
    });
    if (!accounts.length) {
      throw new Error("The selected Solana wallet did not expose a mainnet account with a canonical public key and supported message-signing feature.");
    }

    accountSelect.innerHTML = '<option value="">Choose an address…</option>';
    accounts.forEach(function (account) {
      var option = document.createElement("option");
      option.value = account.address;
      option.textContent = account.address.slice(0, 8) + "…" + account.address.slice(-6);
      accountSelect.appendChild(option);
    });
    var preserved = requestedAddress && accounts.find(function (account) {
      return account.address === requestedAddress;
    });
    if (preserved) accountSelect.value = preserved.address;
    else if (!requestedAddress && accounts.length === 1) accountSelect.value = accounts[0].address;
    if (accountField) accountField.hidden = false;

    if (!accountSelect.value || !accounts.some(function (account) {
      return account.address === accountSelect.value;
    })) {
      selectedWalletAddress = "";
      showFeedback(
        requestedAddress
          ? "Your previously selected Solana address is no longer available. Review the current addresses and explicitly choose one again. AstroCrown will not silently replace your selected owner identity."
          : connectOnly === true
            ? "Solana wallet connected. Choose the exact mainnet address you want to connect for supported operations."
            : "This Solana wallet exposes more than one mainnet address. Choose the exact address to continue sign-in.",
        "info"
      );
      return null;
    }

    var address = accountSelect.value;
    var account = accounts.find(function (candidate) { return candidate.address === address; });
    selectedWalletAddress = address;
    if (connectOnly === true) {
      showFeedback(
        "Solana wallet connected for this session. This does not create an AstroCrown account or authorize a transaction.",
        "success"
      );
      return { connected: true, address: address };
    }

    var offchainFeature = wallet.features["solana:signOffchainMessage"];
    var rawFeature = wallet.features["solana:signMessage"];
    var accountFeatures = Array.isArray(account.features) ? account.features : [];
    var supportsOffchainV1 = Boolean(
      offchainFeature &&
      typeof offchainFeature.signOffchainMessage === "function" &&
      Array.isArray(offchainFeature.supportedMessageVersions) &&
      offchainFeature.supportedMessageVersions.indexOf(1) !== -1 &&
      accountFeatures.indexOf("solana:signOffchainMessage") !== -1
    );
    var supportsRawMessage = Boolean(
      rawFeature &&
      typeof rawFeature.signMessage === "function" &&
      accountFeatures.indexOf("solana:signMessage") !== -1
    );
    var proofMethod = supportsOffchainV1
      ? "solana-offchain-message-v1"
      : supportsRawMessage
        ? "solana-ed25519-message"
        : "";
    if (!proofMethod) {
      throw new Error("This Solana wallet does not expose a supported off-chain message-signing method for the selected account. No transaction or permission was requested.");
    }

    var challenge = await requestJson("/api/account/primary-wallet/solana/options", Object.assign({
      address: address,
      chainReference: "mainnet",
      proofMethod: proofMethod
    }, accountAgreementRequestPayload(consent)));
    if (challenge.signatureOnly !== true ||
        challenge.transactionAuthorized !== false ||
        challenge.walletFamily !== "solana-wallet-standard" ||
        challenge.chainNamespace !== "solana" ||
        challenge.chainReference !== "mainnet" ||
        challenge.proofMethod !== proofMethod ||
        challenge.address !== address ||
        typeof challenge.message !== "string") {
      throw new Error("The server returned an invalid Solana wallet sign-in challenge. No account action was performed.");
    }

    showFeedback(
      "Review the message in your Solana wallet. This is an off-chain signature only; it cannot move assets, approve a contract or authorize a payment.",
      "info"
    );
    var messageBytes = new TextEncoder().encode(challenge.message);
    var signatureBytes;
    var signedOffchainMessage;
    if (supportsOffchainV1) {
      var signedResult = await offchainFeature.signOffchainMessage({
        messageVersion: 1,
        account: account,
        message: challenge.message,
        requiredSigners: [account.publicKey]
      });
      var signedItem = Array.isArray(signedResult) ? signedResult[0] : null;
      if (!signedItem || !(signedItem.signature instanceof Uint8Array) ||
          !(signedItem.signedOffchainMessage instanceof Uint8Array)) {
        throw new Error("The Solana wallet did not return a valid version-1 off-chain message envelope.");
      }
      signatureBytes = signedItem.signature;
      signedOffchainMessage = walletStandardBase64url(signedItem.signedOffchainMessage);
    } else {
      var rawResult = await rawFeature.signMessage({
        account: account,
        message: messageBytes
      });
      var rawItem = Array.isArray(rawResult) ? rawResult[0] : null;
      if (!rawItem || !(rawItem.signature instanceof Uint8Array)) {
        throw new Error("The Solana wallet did not return a valid Ed25519 message signature.");
      }
      signatureBytes = rawItem.signature;
    }
    if (signatureBytes.length !== 64) {
      throw new Error("The Solana wallet returned a signature with an invalid length.");
    }

    var afterSign = await connectFeature.connect({ silent: true });
    var accountsAfterSign = afterSign && Array.isArray(afterSign.accounts) ? afterSign.accounts : [];
    var addressStillSelected = accountsAfterSign.some(function (candidate) {
      return candidate.address === address && solanaAccountIsMainnet(candidate) &&
        candidate.publicKey instanceof Uint8Array && candidate.publicKey.length === 32;
    });
    if (!addressStillSelected) {
      throw new Error("The Solana wallet account or network changed during signing. The authorization was not submitted; restart the sign-in process.");
    }

    var requestPayload = {
      challengeId: challenge.challengeId,
      message: challenge.message,
      signature: walletStandardBase64url(signatureBytes),
      createAccount: createAccount === true
    };
    if (signedOffchainMessage) requestPayload.signedOffchainMessage = signedOffchainMessage;
    if (createAccount === true) {
      requestPayload.accountTermsAccepted = consent && consent.accountTermsAccepted === true;
      requestPayload.accountTermsVersion = accountTermsVersion;
      requestPayload.walletTermsVersion = walletTermsVersion;
      requestPayload.privacyAcknowledged = consent && consent.privacyAcknowledged === true;
      requestPayload.privacyPolicyVersion = privacyPolicyVersion;
      requestPayload.walletProviderId = selectedWalletProviderId || "unspecified";
      requestPayload.walletLossAcknowledged = consent && consent.walletLossAcknowledged === true;
      requestPayload.walletLossNoticeVersion = walletLossNoticeVersion;
      requestPayload.referralId = referralId || "";
    }
    return requestJson("/api/account/primary-wallet/solana/verify", requestPayload);
  }

  function bitcoinAddressFormat(address) {
    if (typeof address !== "string" || address !== address.trim() || address !== address.toLowerCase()) return "";
    if (address.startsWith("bc1q") && address.length === 42) return "bitcoin-p2wpkh";
    if (address.startsWith("bc1p") && address.length === 62) return "bitcoin-p2tr-single-key";
    return "";
  }

  function unwrapBitcoinProviderResult(response, label) {
    if (!response || typeof response !== "object") {
      throw new Error(label + " returned an invalid response.");
    }
    if (response.status === "error" || response.error) {
      var message = response.error && response.error.message;
      throw new Error(typeof message === "string" ? message : label + " rejected the request.");
    }
    return Object.prototype.hasOwnProperty.call(response, "result") ? response.result : response;
  }

  function bitcoinNetworkIsMainnet(value) {
    if (typeof value === "string") return value.toLowerCase() === "mainnet";
    if (!value || typeof value !== "object") return false;
    var network = value.bitcoin || value;
    var name = network && (network.name || network.network || network.enum);
    return typeof name === "string" && name.toLowerCase() === "mainnet";
  }

  function canonicalBitcoinAccount(address, metadata) {
    var format = bitcoinAddressFormat(address);
    if (!format) return null;
    var declaredType = metadata && metadata.addressType;
    if (typeof declaredType !== "string" && metadata && typeof metadata.type === "string") {
      var genericType = metadata.type.toLowerCase();
      if (["p2pkh", "p2sh", "p2wsh", "p2wpkh", "p2tr"].indexOf(genericType) !== -1) declaredType = genericType;
    }
    if (declaredType !== undefined && declaredType !== null) {
      if (typeof declaredType !== "string") return null;
      var type = declaredType.toLowerCase();
      if (type !== "p2wpkh" && type !== "p2tr") return null;
      if ((type === "p2wpkh") !== (format === "bitcoin-p2wpkh")) return null;
    }
    return {
      address: address,
      addressFormat: format,
      accountIndex: Number.isInteger(metadata && metadata.accountIndex) ? metadata.accountIndex : null,
      purpose: metadata && metadata.purpose || ""
    };
  }

  async function connectBitcoinWallet(entry, forceRefresh) {
    if (forceRefresh !== true && entry.bitcoinNetwork === "mainnet" &&
        Array.isArray(entry.bitcoinAccounts)) return entry.bitcoinAccounts;
    // Clear previous address and network evidence before reading the provider
    // again. A failed refresh must never leave stale data available for selection.
    entry.bitcoinAccounts = null;
    entry.bitcoinNetwork = "";
    var provider = entry.provider;
    var accounts = [];

    if (entry.kind === "unisat") {
      await provider.requestAccounts();
      var chain = await provider.getChain();
      if (!chain || chain.enum !== "BITCOIN_MAINNET") {
        throw new Error("UniSat must be switched to Bitcoin Mainnet. AstroCrown will not accept Testnet, Signet or another Bitcoin network.");
      }
      var addresses = await provider.getAccounts();
      if (!Array.isArray(addresses)) throw new Error("UniSat did not return a Bitcoin account address list.");
      accounts = addresses.map(function (address) {
        return canonicalBitcoinAccount(address, null);
      }).filter(Boolean);
    } else if (entry.kind === "sats-connect") {
      var connectedResponse = await provider.request("wallet_connect", {
        addresses: ["payment", "ordinals"],
        message: "Connect to AstroCrown to select your permanent Bitcoin mainnet account identity.",
        network: "Mainnet"
      });
      var connected = unwrapBitcoinProviderResult(connectedResponse, "Xverse");
      var addressRows = Array.isArray(connected.addresses) ? connected.addresses
        : Array.isArray(connected.addressses) ? connected.addressses : [];
      var networkIsMainnet = bitcoinNetworkIsMainnet(connected.network);
      if (!networkIsMainnet) {
        throw new Error("Xverse must be connected to Bitcoin Mainnet. AstroCrown will not accept Testnet, Signet or another Bitcoin network.");
      }
      accounts = addressRows.map(function (item) {
        if (!item || (item.network && !bitcoinNetworkIsMainnet(item.network))) return null;
        return canonicalBitcoinAccount(item.address, item);
      }).filter(Boolean);
    } else if (entry.kind === "leather") {
      var leatherResponse = await provider.request("getAddresses", {
        chains: ["bitcoin"],
        network: "mainnet",
        allowPolicyAccounts: false
      });
      var leather = unwrapBitcoinProviderResult(leatherResponse, "Leather");
      var leatherRows = leather && Array.isArray(leather.addresses) ? leather.addresses : [];
      var leatherNetwork = leather && (leather.network || leather.bitcoinNetwork || leather.currentNetwork);
      if (leatherNetwork && !bitcoinNetworkIsMainnet(leatherNetwork)) {
        throw new Error("Leather must be connected to Bitcoin Mainnet. AstroCrown will not accept Testnet, Signet or another Bitcoin network.");
      }
      if (leatherRows.some(function (item) {
        return item && item.network && !bitcoinNetworkIsMainnet(item.network);
      })) {
        throw new Error("Leather returned an address on a non-mainnet Bitcoin network.");
      }
      accounts = leatherRows.map(function (item) {
        if (!item || typeof item.derivationPath !== "string") return null;
        var match = item.derivationPath.match(/^m\/(84|86)['h]\/0['h]\/([0-9]+)['h]\//);
        if (!match) return null;
        var accountIndex = Number(match[2]);
        if (!Number.isSafeInteger(accountIndex) || accountIndex < 0) return null;
        var normalized = canonicalBitcoinAccount(item.address, item);
        if (!normalized) return null;
        if ((match[1] === "84") !== (normalized.addressFormat === "bitcoin-p2wpkh")) return null;
        normalized.accountIndex = accountIndex;
        return normalized;
      }).filter(Boolean);
    } else {
      throw new Error("This Bitcoin wallet provider has not completed direct connection qualification.");
    }

    var unique = [];
    accounts.forEach(function (account) {
      if (!unique.some(function (existing) { return existing.address === account.address; })) unique.push(account);
    });
    if (!unique.length) {
      throw new Error("The selected wallet did not expose a supported Bitcoin mainnet P2WPKH or P2TR single-key address. Legacy and script-spend addresses are not enabled for AstroCrown sign-in.");
    }
    entry.bitcoinAccounts = unique;
    // UniSat and Xverse provide explicit live network metadata. Leather's
    // address response is accepted only when it yields canonical bc1 mainnet
    // addresses (and any network metadata it supplies also says mainnet).
    entry.bitcoinNetwork = "mainnet";
    return unique;
  }

  async function signBitcoinWalletMessage(entry, account, message) {
    var provider = entry.provider;
    if (entry.kind === "unisat") {
      var signature = await provider.signMessage(message, "bip322-simple");
      var chain = await provider.getChain();
      var active = await provider.getAccounts();
      if (!chain || chain.enum !== "BITCOIN_MAINNET" ||
          !Array.isArray(active) || active.length !== 1 || active[0] !== account.address) {
        throw new Error("UniSat changed the active Bitcoin account or network during signing. Start again with the intended mainnet address.");
      }
      if (typeof signature !== "string") throw new Error("UniSat did not return a BIP-322 Simple signature.");
      return signature;
    }
    if (entry.kind === "sats-connect") {
      var response = await provider.request("signMessage", {
        address: account.address,
        message: message,
        protocol: "BIP322"
      });
      var result = unwrapBitcoinProviderResult(response, "Xverse");
      if (!result || result.address !== account.address || typeof result.signature !== "string" ||
          (typeof result.message === "string" && result.message !== message)) {
        throw new Error("Xverse did not return a BIP-322 signature for the exact selected address and challenge.");
      }
      return result.signature;
    }
    if (entry.kind === "leather") {
      if (!Number.isSafeInteger(account.accountIndex) || account.accountIndex < 0) {
        throw new Error("Leather did not return a supported BIP-32 account derivation path for this address.");
      }
      var responseLeather = await provider.request("signMessage", {
        message: message,
        paymentType: account.addressFormat === "bitcoin-p2tr-single-key" ? "p2tr" : "p2wpkh",
        type: "bip322",
        network: "mainnet",
        account: account.accountIndex
      });
      var leatherResult = unwrapBitcoinProviderResult(responseLeather, "Leather");
      if (!leatherResult || leatherResult.address !== account.address ||
          typeof leatherResult.signature !== "string" ||
          (typeof leatherResult.message === "string" && leatherResult.message !== message)) {
        throw new Error("Leather did not return a BIP-322 signature for the exact selected address and challenge.");
      }
      return leatherResult.signature;
    }
    throw new Error("The selected Bitcoin wallet has no qualified BIP-322 message-signing operation.");
  }

  async function authenticateWithBitcoinWallet(entry, createAccount, referralId, consent, connectOnly) {
    var accountSelect = document.getElementById("account-wallet-account");
    var accountField = accountSelect ? accountSelect.closest("label") : null;
    if (!accountSelect) throw new Error("The wallet address selector is unavailable. Reopen the wallet chooser and try again.");

    var requestedAddress = accountSelect.value || selectedWalletAddress;
    var accounts = await connectBitcoinWallet(entry, true);
    accountSelect.innerHTML = '<option value="">Choose a Bitcoin mainnet address…</option>';
    accounts.forEach(function (account) {
      var option = document.createElement("option");
      option.value = account.address;
      option.textContent = account.address.slice(0, 9) + "…" + account.address.slice(-7) +
        (account.addressFormat === "bitcoin-p2tr-single-key" ? " · Taproot" : " · Native SegWit");
      accountSelect.appendChild(option);
    });
    var preserved = requestedAddress && accounts.find(function (account) {
      return account.address === requestedAddress;
    });
    if (preserved) accountSelect.value = preserved.address;
    else if (!requestedAddress && accounts.length === 1) accountSelect.value = accounts[0].address;
    if (accountField) accountField.hidden = false;

    if (!accountSelect.value || !accounts.some(function (account) {
      return account.address === accountSelect.value;
    })) {
      selectedWalletAddress = "";
      showFeedback(
        requestedAddress
          ? "Your previously selected Bitcoin address is no longer available. Choose the exact mainnet address again. AstroCrown will not silently replace your permanent owner identity."
          : "Bitcoin browser wallet connected. Choose the exact mainnet address you want to use for supported operations.",
        "info"
      );
      return null;
    }

    var account = accounts.find(function (candidate) { return candidate.address === accountSelect.value; });
    selectedWalletAddress = account.address;
    if (connectOnly === true) {
      showFeedback(
        "Bitcoin browser wallet connected for this session. This does not create an AstroCrown account or authorize a transaction.",
        "success"
      );
      return { connected: true, address: account.address };
    }

    var challenge = await requestJson("/api/account/primary-wallet/bitcoin/options", Object.assign({
      address: account.address
    }, accountAgreementRequestPayload(consent)));
    if (challenge.signatureOnly !== true ||
        challenge.transactionAuthorized !== false ||
        challenge.walletFamily !== "bitcoin-browser-wallet" ||
        challenge.proofMethod !== "bitcoin-bip322-simple" ||
        challenge.chainNamespace !== "bip122" ||
        challenge.chainReference !== "000000000019d6689c085ae165831e93" ||
        challenge.address !== account.address ||
        challenge.addressFormat !== account.addressFormat ||
        typeof challenge.message !== "string") {
      throw new Error("The server returned an invalid Bitcoin mainnet sign-in challenge. No account action was performed.");
    }

    showFeedback(
      "Review the Bitcoin BIP-322 message request in your wallet. This proves control of the selected mainnet address only; it cannot authorize a transaction, PSBT or payment.",
      "info"
    );
    var signature = await signBitcoinWalletMessage(entry, account, challenge.message);
    var requestPayload = {
      challengeId: challenge.challengeId,
      message: challenge.message,
      signature: signature,
      createAccount: createAccount === true
    };
    if (createAccount === true) {
      requestPayload.accountTermsAccepted = consent && consent.accountTermsAccepted === true;
      requestPayload.accountTermsVersion = accountTermsVersion;
      requestPayload.walletTermsVersion = walletTermsVersion;
      requestPayload.privacyAcknowledged = consent && consent.privacyAcknowledged === true;
      requestPayload.privacyPolicyVersion = privacyPolicyVersion;
      requestPayload.walletProviderId = selectedWalletProviderId || "unspecified";
      requestPayload.walletLossAcknowledged = consent && consent.walletLossAcknowledged === true;
      requestPayload.walletLossNoticeVersion = walletLossNoticeVersion;
      requestPayload.referralId = referralId || "";
    }
    return requestJson("/api/account/primary-wallet/bitcoin/verify", requestPayload);
  }


  var TRON_MAINNET_CHAIN_ID = "0x2b6653dc";

  function isTronMainnetChainId(value) {
    return typeof value === "string" && value === TRON_MAINNET_CHAIN_ID;
  }

  async function authenticateWithTronWallet(entry, createAccount, referralId, consent, connectOnly) {
    var provider = entry && entry.provider;
    if (!provider || typeof provider.request !== "function" ||
        typeof provider.on !== "function" || typeof provider.removeListener !== "function") {
      throw new Error("The selected TronLink provider is unavailable. Reopen the wallet selector and try again.");
    }
    var networkState = { chainId: null, accounts: null };
    var chainListenerAttached = false;
    var accountsListenerAttached = false;
    var onChainChanged = function (value) {
      if (typeof value === "string") networkState.chainId = value;
      else if (value && typeof value.chainId === "string") networkState.chainId = value.chainId;
    };
    var onAccountsChanged = function (accounts) {
      networkState.accounts = Array.isArray(accounts) ? accounts.slice() : [];
    };

    try {
      provider.on("chainChanged", onChainChanged);
      chainListenerAttached = true;
      provider.on("accountsChanged", onAccountsChanged);
      accountsListenerAttached = true;

      var accounts = await provider.request({ method: "eth_requestAccounts" });
      if (!Array.isArray(accounts) || accounts.length !== 1 ||
          typeof accounts[0] !== "string" || !/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(accounts[0])) {
        throw new Error("TronLink did not return exactly one TRON account. AstroCrown will validate its complete Base58Check address.");
      }
      var address = accounts[0];

      // TIP-3326 only selects the intended network; no transaction is built.
      await provider.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: TRON_MAINNET_CHAIN_ID }]
      });
      var confirmedChainId = await provider.request({ method: "eth_chainId" });
      if (!isTronMainnetChainId(confirmedChainId) ||
          (networkState.chainId !== null && !isTronMainnetChainId(networkState.chainId))) {
        throw new Error("TronLink did not confirm TRON mainnet. Switch to Mainnet and start again.");
      }

      var tronWeb = provider.tronWeb;
      if (!tronWeb || tronWeb.ready !== true || !tronWeb.trx ||
          typeof tronWeb.trx.signMessageV2 !== "function" ||
          !tronWeb.defaultAddress || tronWeb.defaultAddress.base58 !== address) {
        throw new Error("TronLink has not exposed the connected TRON account and TIP-191 message-signing method.");
      }

      var accountSelect = document.getElementById("account-wallet-account");
      var accountField = accountSelect ? accountSelect.closest("label") : null;
      if (!accountSelect) throw new Error("The wallet address selector is unavailable. Reopen the wallet chooser and try again.");
      var requestedAddress = accountSelect.value || selectedWalletAddress;
      accountSelect.innerHTML = '<option value="">Choose your TRON mainnet address…</option>';
      var option = document.createElement("option");
      option.value = address;
      option.textContent = address.slice(0, 8) + "…" + address.slice(-6) + " · TRON mainnet";
      accountSelect.appendChild(option);
      if (!requestedAddress || requestedAddress === address) accountSelect.value = address;
      if (accountField) accountField.hidden = false;

      if (accountSelect.value !== address) {
        selectedWalletAddress = "";
        showFeedback(
          "TronLink returned a different address from the one previously selected. Review the exact mainnet address before continuing; AstroCrown will not silently replace your permanent owner wallet.",
          "info"
        );
        return null;
      }
      selectedWalletAddress = address;
      if (connectOnly === true) {
        showFeedback(
          "TronLink connected for this session. This does not create an AstroCrown account or authorize a transaction.",
          "success"
        );
        return { connected: true, address: address };
      }

      var challenge = await requestJson("/api/account/primary-wallet/tron/options", Object.assign(
        { address: address },
        accountAgreementRequestPayload(consent)
      ));
      if (challenge.signatureOnly !== true ||
          challenge.transactionAuthorized !== false ||
          challenge.walletFamily !== "tronlink-browser-wallet" ||
          challenge.proofMethod !== "tip191-message" ||
          challenge.chainNamespace !== "tron" ||
          challenge.chainReference !== TRON_MAINNET_CHAIN_ID ||
          challenge.addressFormat !== "tron-base58check-41" ||
          challenge.address !== address ||
          typeof challenge.message !== "string" || !challenge.message) {
        throw new Error("The server returned an invalid TRON mainnet sign-in challenge. No account action was performed.");
      }

      showFeedback(
        "Review the exact TIP-191 message in TronLink. This is an off-chain signature only; it cannot authorize a transaction, contract call, token approval or payment.",
        "info"
      );
      // TIP-191 signs the original UTF-8 challenge. Never transform it.
      var signature = await tronWeb.trx.signMessageV2(challenge.message);
      if (typeof signature !== "string" || !/^0x[0-9a-fA-F]{130}$/.test(signature)) {
        throw new Error("TronLink did not return a valid 65-byte TIP-191 message signature.");
      }

      var confirmedChainAfterSigning = await provider.request({ method: "eth_chainId" });
      if (!isTronMainnetChainId(confirmedChainAfterSigning) ||
          (networkState.chainId !== null && !isTronMainnetChainId(networkState.chainId))) {
        throw new Error("The TronLink network changed during signing. The signature was not submitted; restart on TRON mainnet.");
      }
      var activeAccountsAfterSigning = await provider.request({ method: "eth_accounts" });
      if (!Array.isArray(activeAccountsAfterSigning) ||
          activeAccountsAfterSigning.length !== 1 || activeAccountsAfterSigning[0] !== address ||
          (Array.isArray(networkState.accounts) &&
            (networkState.accounts.length !== 1 || networkState.accounts[0] !== address))) {
        throw new Error("The TronLink account changed during signing. The signature was not submitted; restart with the intended owner address.");
      }
      var afterSigningTronWeb = provider.tronWeb;
      if (!afterSigningTronWeb || afterSigningTronWeb.ready !== true ||
          !afterSigningTronWeb.defaultAddress ||
          afterSigningTronWeb.defaultAddress.base58 !== address) {
        throw new Error("The TronLink owner address or wallet connection changed during signing. The signature was not submitted.");
      }

      var requestPayload = {
        challengeId: challenge.challengeId,
        message: challenge.message,
        signature: signature,
        createAccount: createAccount === true
      };
      if (createAccount === true) {
        requestPayload.accountTermsAccepted = consent && consent.accountTermsAccepted === true;
        requestPayload.accountTermsVersion = accountTermsVersion;
        requestPayload.walletTermsVersion = walletTermsVersion;
        requestPayload.privacyAcknowledged = consent && consent.privacyAcknowledged === true;
        requestPayload.privacyPolicyVersion = privacyPolicyVersion;
        requestPayload.walletProviderId = selectedWalletProviderId || "unspecified";
        requestPayload.walletLossAcknowledged = consent && consent.walletLossAcknowledged === true;
        requestPayload.walletLossNoticeVersion = walletLossNoticeVersion;
        requestPayload.referralId = referralId || "";
      }
      return requestJson("/api/account/primary-wallet/tron/verify", requestPayload);
    } finally {
      if (chainListenerAttached) provider.removeListener("chainChanged", onChainChanged);
      if (accountsListenerAttached) provider.removeListener("accountsChanged", onAccountsChanged);
    }
  }

  async function authenticateWithPrimaryWallet(createAccount, referralId, consent, connectOnly) {
    if (browserPreviewMode) {
      throw new Error("Wallet authentication is not available in the read-only hosted preview.");
    }
    var primaryEntry = selectedPrimaryWalletEntryFromForm();
    if (primaryEntry.family === "solana") {
      return authenticateWithSolanaWallet(primaryEntry, createAccount, referralId, consent, connectOnly);
    }
    if (primaryEntry.family === "bitcoin") {
      return authenticateWithBitcoinWallet(primaryEntry, createAccount, referralId, consent, connectOnly);
    }
    if (primaryEntry.family === "tron") {
      return authenticateWithTronWallet(primaryEntry, createAccount, referralId, consent, connectOnly);
    }
    var provider = selectedWalletProviderFromForm();
    // First read the addresses this origin is already authorized to access.
    // eth_accounts is non-interactive, so a returning user can reuse an existing
    // wallet connection without another permission prompt. Only request access
    // when the provider exposes no account to this origin.
    var accounts = await provider.request({ method: "eth_accounts" });
    if (!Array.isArray(accounts) || !accounts.length) {
      accounts = await provider.request({ method: "eth_requestAccounts" });
    }
    if (!Array.isArray(accounts) || !accounts.length ||
        accounts.some(function (item) { return typeof item !== "string" || !/^0x[0-9a-f]{40}$/i.test(item); })) {
      throw new Error("The selected wallet did not return a valid EVM account.");
    }

    var accountSelect = document.getElementById("account-wallet-account");
    var accountField = accountSelect ? accountSelect.closest("label") : null;
    if (!accountSelect) throw new Error("The wallet address selector is unavailable. Reopen the wallet chooser and try again.");
    var requestedAddress = accountSelect.value;
    var previouslySelectedAddress = requestedAddress || selectedWalletAddress;
    accountSelect.innerHTML = '<option value="">Choose an address…</option>';
    accounts.forEach(function (address) {
      var option = document.createElement("option");
      option.value = address;
      option.textContent = address.slice(0, 8) + "…" + address.slice(-6);
      accountSelect.appendChild(option);
    });
    var preservedAddress = previouslySelectedAddress && accounts.find(function (address) {
      return address.toLowerCase() === previouslySelectedAddress.toLowerCase();
    });
    if (preservedAddress) accountSelect.value = preservedAddress;
    else if (!previouslySelectedAddress && accounts.length === 1) accountSelect.value = accounts[0];
    if (accountField) accountField.hidden = false;

    if (!accountSelect.value || !accounts.some(function (address) {
      return address.toLowerCase() === accountSelect.value.toLowerCase();
    })) {
      selectedWalletAddress = "";
      showFeedback(
        previouslySelectedAddress
          ? "Your previously selected wallet address is no longer available. Review the current addresses and explicitly choose one again. AstroCrown will not silently replace your selected owner identity."
          : connectOnly === true
            ? "This wallet exposes more than one address. Choose the exact address you want to connect for supported AstroCrown operations."
            : "This wallet exposes more than one address. Choose the exact address you want as your permanent AstroCrown owner identity; selecting it will continue account authentication.",
        "info"
      );
      return null;
    }

    var address = accountSelect.value;
    selectedWalletAddress = address;
    if (connectOnly === true) {
      showFeedback(
        "Wallet connected for this browser session. This does not create or access an AstroCrown account, and no transaction was authorized.",
        "success"
      );
      return { connected: true, address: address };
    }

    var chainHex = await provider.request({ method: "eth_chainId" });
    var chainId = typeof chainHex === "string" && /^0x[0-9a-f]+$/i.test(chainHex)
      ? Number.parseInt(chainHex, 16) : NaN;
    if (!Number.isSafeInteger(chainId) || chainId <= 0) {
      throw new Error("The wallet did not return a valid EVM network identifier.");
    }
    var challenge = await requestJson("/api/account/primary-wallet/options", Object.assign({
      address: address,
      chainId: chainId
    }, accountAgreementRequestPayload(consent)));
    if (challenge.transactionAuthorized !== false || challenge.signatureOnly !== true ||
        challenge.walletFamily !== "evm-eoa" || typeof challenge.message !== "string" ||
        challenge.address.toLowerCase() !== address.toLowerCase() || challenge.chainId !== chainId) {
      throw new Error("The server returned an invalid wallet sign-in challenge. No account action was performed.");
    }

    var currentAccounts = await provider.request({ method: "eth_accounts" });
    var currentChainHex = await provider.request({ method: "eth_chainId" });
    var currentChainId = typeof currentChainHex === "string" && /^0x[0-9a-f]+$/i.test(currentChainHex)
      ? Number.parseInt(currentChainHex, 16) : NaN;
    if (!Array.isArray(currentAccounts) || !currentAccounts.some(function (item) {
      return typeof item === "string" && item.toLowerCase() === address.toLowerCase();
    }) || currentChainId !== chainId) {
      throw new Error("The selected wallet or network changed during sign-in. Start again with the intended primary wallet.");
    }

    showFeedback("Review the message in your wallet. This is an off-chain signature only; it cannot move assets, approve a contract or authorize a payment.", "info");
    var messageHex = "0x" + Array.prototype.map.call(
      new TextEncoder().encode(challenge.message),
      function (byte) { return byte.toString(16).padStart(2, "0"); }
    ).join("");
    var signature = await provider.request({
      method: "personal_sign",
      params: [messageHex, address]
    });
    if (typeof signature !== "string" || !/^0x[0-9a-f]{130}$/i.test(signature)) {
      throw new Error("The wallet did not return a valid EIP-191 signature.");
    }
    var requestPayload = {
      challengeId: challenge.challengeId,
      message: challenge.message,
      signature: signature,
      createAccount: createAccount === true
    };
    if (createAccount === true) {
      requestPayload.accountTermsAccepted = consent && consent.accountTermsAccepted === true;
      requestPayload.accountTermsVersion = accountTermsVersion;
      requestPayload.walletTermsVersion = walletTermsVersion;
      requestPayload.privacyAcknowledged = consent && consent.privacyAcknowledged === true;
      requestPayload.privacyPolicyVersion = privacyPolicyVersion;
      requestPayload.walletProviderId = selectedWalletProviderId || "unspecified";
      requestPayload.walletLossAcknowledged = consent && consent.walletLossAcknowledged === true;
      requestPayload.walletLossNoticeVersion = walletLossNoticeVersion;
      requestPayload.referralId = referralId || "";
    }
    return requestJson("/api/account/primary-wallet/verify", requestPayload);
  }

  function resetAgreementGate(context) {
    var walletOnly = context === "wallet";
    var checkbox = document.getElementById(walletOnly ? "wallet-connection-agreement-accepted" : "account-agreement-accepted");
    var notice = document.getElementById(walletOnly ? "wallet-agreement-error" : "account-agreement-error");
    if (checkbox) checkbox.checked = false;
    if (notice) notice.hidden = true;
  }

  function showAgreementGate(context) {
    var walletOnly = context === "wallet";
    var checkbox = document.getElementById(walletOnly ? "wallet-connection-agreement-accepted" : "account-agreement-accepted");
    var notice = document.getElementById(walletOnly ? "wallet-agreement-error" : "account-agreement-error");
    if (!checkbox || !checkbox.checked) {
      if (notice) notice.hidden = false;
      if (checkbox) checkbox.focus();
      return false;
    }
    if (notice) notice.hidden = true;
    return true;
  }

  function accountAgreementRequestPayload(consent) {
    if (!consent || consent.accountTermsAccepted !== true ||
        consent.accountTermsVersion !== accountTermsVersion ||
        consent.walletTermsVersion !== walletTermsVersion ||
        consent.privacyAcknowledged !== true ||
        consent.privacyPolicyVersion !== privacyPolicyVersion) {
      throw new Error("Please agree to the current Terms & Conditions and acknowledge the Privacy Policy before connecting your account wallet.");
    }
    return {
      accountTermsAccepted: true,
      accountTermsVersion: accountTermsVersion,
      walletTermsVersion: walletTermsVersion,
      privacyAcknowledged: true,
      privacyPolicyVersion: privacyPolicyVersion
    };
  }

  function currentAccountConsent(walletLossAcknowledged, referralId) {
    return {
      accountTermsAccepted: true,
      accountTermsVersion: accountTermsVersion,
      walletTermsVersion: walletTermsVersion,
      privacyAcknowledged: true,
      privacyPolicyVersion: privacyPolicyVersion,
      walletLossAcknowledged: walletLossAcknowledged === true,
      walletLossNoticeVersion: walletLossNoticeVersion,
      referralId: referralId || "",
    };
  }

  async function beginPrimaryWalletSignIn() {
    if (busy || mode !== "signin") return;
    if (!showAgreementGate("account")) {
      showFeedback("Please agree to the Terms & Conditions before connecting your wallet.", "error");
      return;
    }
    setBusy(true);
    try {
      var result = await authenticateWithPrimaryWallet(true, "", currentAccountConsent(false, ""));
      if (result) await finishPrimaryWalletAuthentication(result, result.walletAccountCreated === true);
    } catch (error) {
      var message = error && error.message ? error.message : "Wallet account access could not be completed.";
      if (message.indexOf("ACCOUNT_CREATION_REQUIRES_OWNER_ACKNOWLEDGEMENT") !== -1) {
        var ownerPanel = document.getElementById("account-new-owner-panel");
        var ownerCheckbox = document.getElementById("account-wallet-loss-accepted");
        if (ownerPanel) ownerPanel.hidden = false;
        showFeedback("This wallet does not yet own an AstroCrown account. Review and acknowledge the permanent owner-wallet warning, then choose Create account.", "info");
        if (ownerCheckbox) ownerCheckbox.focus();
      } else {
        resetAgreementGate("account");
        showFeedback(message, "error");
      }
    } finally {
      setBusy(false);
    }
  }

  async function createAccountAfterOwnerAcknowledgement() {
    if (busy || mode !== "signin") return;
    if (!showAgreementGate("account")) {
      showFeedback("Please agree to the Terms & Conditions before connecting your wallet.", "error");
      return;
    }
    var ownerCheckbox = document.getElementById("account-wallet-loss-accepted");
    if (!ownerCheckbox || !ownerCheckbox.checked) {
      showFeedback("Please read and acknowledge the permanent owner-wallet warning before creating your account.", "error");
      if (ownerCheckbox) ownerCheckbox.focus();
      return;
    }
    if (!selectedWalletProviderId || !selectedWalletAddress) {
      showFeedback("Reconnect your selected owner wallet and choose its exact address before creating the account.", "error");
      return;
    }
    var referral = document.getElementById("account-wallet-referral-id");
    setBusy(true);
    try {
      var result = await authenticateWithPrimaryWallet(
        true,
        referral ? referral.value.trim() : "",
        currentAccountConsent(true, referral ? referral.value.trim() : "")
      );
      if (result) await finishPrimaryWalletAuthentication(result, result.walletAccountCreated === true);
    } catch (error) {
      showFeedback(error.message || "Account creation could not be completed.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function finishPrimaryWalletAuthentication(result, created) {
    if (!result || result.authenticated !== true) {
      throw new Error("The server did not confirm an authenticated AstroCrown account session.");
    }
    accountState = result;
    mode = "signin";
    syncAccountButton();
    if (dialog.open) closeDialog();
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    showHomepage();
    if (created) {
      showAccountResultDialog(
        "success",
        "Account created successfully",
        "Your AstroCrown account is ready. Your selected owner wallet is its permanent identity and recovery authority.",
        "OK",
        function () { navigateToAccount(); }
      );
    } else {
      var displayName = typeof accountState.displayName === "string" && accountState.displayName.trim()
        ? accountState.displayName.trim()
        : typeof accountState.userName === "string" && accountState.userName.trim()
          ? accountState.userName.trim()
          : "";
      showAccountResultDialog(
        "success",
        displayName ? "Welcome back, " + displayName : "Welcome back!",
        "You are signed in to your AstroCrown account.",
        "OK",
        function () { showHomepage(); }
      );
    }
  }

  function renderDevelopmentNotice() {
    if (browserPreviewMode) return "";
    var noticeMode = workerStagingMode ? "worker-staging-account" : "local-wallet-account";
    var noticeText = workerStagingMode
      ? "STAGING · ACCOUNT — Registration is free. Account access uses a separate off-chain wallet signature; it never submits a blockchain transaction or authorizes spending. Your primary owner wallet cannot be replaced or recovered by AstroCrown."
      : "LOCAL ACCOUNT PREVIEW — Registration is free. Account access uses a separate off-chain wallet signature; it never submits a blockchain transaction or authorizes spending. Your primary owner wallet cannot be replaced or recovered by AstroCrown.";
    return '<p class="account-demo-notice" id="account-demo-notice" data-mode="' + noticeMode + '">' +
      noticeText + '</p>';
  }

  function agreementMarkup(context) {
    var walletOnly = context === "wallet";
    var termsHref = walletOnly
      ? "/account-continuity/prototype/wallet-connection-terms.html"
      : "/account-continuity/prototype/terms-of-use.html";
    var checkboxId = walletOnly ? "wallet-connection-agreement-accepted" : "account-agreement-accepted";
    var termsDate = walletOnly ? walletTermsLastUpdated : accountTermsLastUpdated;
    return '<section class="account-agreement" aria-label="Terms and Privacy Policy agreement">' +
      '<label class="account-consent account-required-consent" for="' + checkboxId + '">' +
        '<input id="' + checkboxId + '" name="agreementAccepted" type="checkbox">' +
        '<span>I agree to the <a href="' + termsHref + '" target="_blank" rel="noopener noreferrer">Terms &amp; Conditions</a> and acknowledge the <a href="/account-continuity/prototype/privacy-policy.html" target="_blank" rel="noopener noreferrer">Privacy Policy</a>.</span>' +
      '</label>' +
      '<div class="account-agreement-dates">' +
        '<span>Terms &amp; Conditions · Last updated: ' + termsDate + '</span>' +
        '<span>Privacy Policy · Last updated: ' + privacyPolicyLastUpdated + '</span>' +
      '</div>' +
      '<p class="account-agreement-error" id="' + (walletOnly ? "wallet-agreement-error" : "account-agreement-error") + '" role="alert" hidden>Please agree to the Terms &amp; Conditions before connecting your wallet.</p>' +
    '</section>';
  }

  function walletProviderMarkup(context) {
    var walletOnly = context === "wallet";
    var heading = walletOnly ? "Add a wallet" : "Choose your owner wallet";
    var help = walletOnly
      ? "Select a detected compatible wallet, then choose Connect. This creates only a browser-session connection and does not create or access an AstroCrown account."
      : "Select a detected wallet. If it offers multiple addresses, choose the exact address you intend to make the permanent owner wallet for your AstroCrown account.";
    return '<section class="account-wallet-picker" aria-label="' + (walletOnly ? "Add a compatible wallet" : "Choose your AstroCrown owner wallet") + '">' +
      '<div class="account-wallet-picker-header">' +
        '<h3 class="account-wallet-picker-heading" tabindex="-1">' + heading + '</h3>' +
      '</div>' +
      '<p class="account-wallet-picker-help">' + help + '</p>' +
      '<div class="account-wallet-detected-grid" id="account-wallet-detected-grid" hidden></div>' +
      '<p class="account-wallet-discovery-state" id="account-wallet-discovery-state" role="status" aria-live="polite">Checking for compatible wallets…</p>' +
      '<details class="account-wallet-more">' +
        '<summary><span>More wallets</span></summary>' +
        '<div class="account-wallet-more-content">' +
          '<div class="account-wallet-catalog" id="account-wallet-provider-grid">' +
            WALLET_CATALOG_GROUPS.map(walletCatalogGroupMarkup).join("") +
          '</div>' +
        '</div>' +
      '</details>' +
      '<select id="account-wallet-provider" name="walletProvider" required aria-label="Selected wallet provider" class="account-wallet-provider-native">' +
        '<option value="">Choose a detected wallet…</option>' +
      '</select>' +
      '</section>' +
      (walletOnly ? '<button class="account-primary wallet-only-connect-action" id="wallet-only-connect-action" type="button" disabled>Connect</button>' : '') +
      '<label class="account-field account-wallet-account-field" for="account-wallet-account" hidden>' +
        (walletOnly ? "Choose the wallet address to connect" : "Choose the permanent owner wallet address") +
        '<select id="account-wallet-account" name="walletAccount"><option value="">Connect your wallet first</option></select>' +
      '</label>' +
      '<p class="account-provider-note" id="account-wallet-selection-help">AstroCrown never asks for your seed phrase or private key. Keep your wallet recovery information private and use only the wallet provider’s own security and backup mechanisms.</p>';
  }

  function walletSecurityNoticeMarkup(context) {
    if (context === "wallet") {
      return '<section class="account-wallet-security-note" aria-label="Wallet connection safety">' +
        '<p>Connecting or selecting a wallet exposes public address and network information only. It does not create an AstroCrown account, link the wallet to an account or authorize a transaction.</p>' +
        '<p>AstroCrown never asks for your seed phrase, private key or recovery phrase. Every transaction or signature required for a later operation must be reviewed and authorized separately.</p>' +
      '</section>';
    }
    return '<section class="account-wallet-security-note" aria-label="Wallet connection and signature safety">' +
      '<p>Connecting a wallet exposes its public address. Account access requires a separate off-chain message signature to prove control of the permanent owner wallet. That proof does not submit an on-chain transaction, authorize a token approval or charge a network fee.</p>' +
      '<p>AstroCrown never asks for your seed phrase, private key or recovery phrase. Keep your wallet recovery information private.</p>' +
      '<a href="/account-continuity/prototype/security-assurance.html" target="_blank" rel="noopener noreferrer">Why wallet sign-in?</a>' +
    '</section>';
  }

  function ownerWalletWarningMarkup() {
    return '<section class="account-new-owner-panel" id="account-new-owner-panel" hidden>' +
      '<section class="account-owner-wallet-warning" aria-labelledby="account-owner-wallet-warning-heading">' +
        '<h3 id="account-owner-wallet-warning-heading">Permanent owner-wallet requirement</h3>' +
        '<p><strong>Your designated owner wallet is the permanent owner and identity authority for this account.</strong> AstroCrown provides no account recovery, owner-wallet replacement or ownership transfer. If you permanently lose access to this exact wallet, you permanently lose access to your AstroCrown account. Additional wallets, administrators and support staff cannot restore or replace it. Preserve access using only the wallet provider’s own security and backup mechanisms.</p>' +
        '<p><strong>Never enter or send your seed phrase or private key to AstroCrown, support staff, NOVA or anyone else.</strong> We will never ask you for it.</p>' +
      '</section>' +
      '<label class="account-consent account-required-consent" for="account-wallet-loss-accepted">' +
        '<input id="account-wallet-loss-accepted" name="walletLossAcknowledged" type="checkbox">' +
        '<span>I understand that this owner wallet cannot be replaced, that AstroCrown has no alternative account recovery, and that losing access to it means permanently losing access to my AstroCrown account.</span>' +
      '</label>' +
      '<label class="account-field account-referral-field" for="account-wallet-referral-id">Referral ID (Optional)' +
        '<input id="account-wallet-referral-id" name="referralId" type="text" autocomplete="off" maxlength="64" autocapitalize="characters" spellcheck="false" placeholder="Enter referral ID...">' +
      '</label>' +
      '<button class="account-primary" type="button" id="account-create-confirmed">Create account</button>' +
    '</section>';
  }

  function renderSignIn() {
    content.innerHTML =
      '<p class="account-dialog-description">Create or access your AstroCrown account using your permanent owner wallet. Account registration is free.</p>' +
      agreementMarkup("account") +
      renderDevelopmentNotice() +
      '<div class="account-form">' +
        walletProviderMarkup("account") +
        walletSecurityNoticeMarkup("account") +
        ownerWalletWarningMarkup() +
        '<p class="account-browser-recognition" id="account-browser-recognition" role="status" aria-live="polite" hidden></p>' +
      '</div>' +
      '<details class="account-wallet-recovery-explainer">' +
        '<summary>No alternative account recovery</summary>' +
        '<p>Your designated owner wallet is the immutable owner and identity authority for this AstroCrown account. AstroCrown provides no account recovery, owner-wallet replacement or ownership transfer. No administrator, support worker or additional linked wallet can restore or replace the owner wallet.</p>' +
        '<p>If you permanently lose access to the exact owner wallet, you permanently lose access to the associated AstroCrown account. Only the wallet provider’s own backup and restoration mechanisms may help you regain access to that same wallet; this is not an AstroCrown account-recovery path.</p>' +
      '</details>';
    refreshBrowserRecognition();
    refreshWalletProviderChoices();
  }

  function walletFamilyLabel(family) {
    return family === "evm" ? "EVM"
      : family === "solana" ? "Solana"
        : family === "bitcoin" ? "Bitcoin"
          : family === "tron" ? "TRON" : "Wallet";
  }

  async function walletNetworkForEntry(entry) {
    if (!entry) throw new Error("Choose a detected wallet before connecting.");
    if (entry.family === "bitcoin") {
      var accountSelect = document.getElementById("account-wallet-account");
      var selectedAddress = accountSelect && accountSelect.value || selectedWalletAddress;
      var liveAccounts = Array.isArray(entry.bitcoinAccounts) ? entry.bitcoinAccounts : [];
      if (entry.bitcoinNetwork !== "mainnet" || !selectedAddress ||
          !liveAccounts.some(function (account) { return account.address === selectedAddress; })) {
        throw new Error("The Bitcoin provider's current mainnet and selected address could not be verified. Reconnect the wallet and select the exact address again.");
      }
      return { chainNamespace: "bip122", chainReference: "000000000019d6689c085ae165831e93" };
    }
    if (entry.family === "evm") {
      var chainHex = await entry.provider.request({ method: "eth_chainId" });
      var chainId = typeof chainHex === "string" && /^0x[0-9a-f]+$/i.test(chainHex)
        ? Number.parseInt(chainHex, 16) : NaN;
      if (!Number.isSafeInteger(chainId) || chainId <= 0) throw new Error("The selected wallet did not return a valid network identifier.");
      return { chainNamespace: "eip155", chainReference: String(chainId) };
    }
    if (entry.family === "solana") return { chainNamespace: "solana", chainReference: "mainnet" };
    if (entry.family === "tron") return { chainNamespace: "tron", chainReference: TRON_MAINNET_CHAIN_ID };
    throw new Error("This wallet family does not yet have a supported connection record.");
  }

  async function recordWalletOnlyAgreement(wallet) {
    var result = await requestJson("/api/wallet/connection/consent", {
      walletTermsAccepted: true,
      walletTermsVersion: walletTermsVersion,
      privacyAcknowledged: true,
      privacyPolicyVersion: privacyPolicyVersion,
      address: wallet.address,
      chainNamespace: wallet.chainNamespace,
      chainReference: wallet.chainReference,
      walletProviderId: wallet.providerId
    });
    if (result.accepted !== true || result.transactionAuthorized !== false ||
        result.accountCreated !== false || result.accountLinked !== false) {
      var consentError = new Error("The wallet connection agreement record could not be confirmed. The wallet has not been added to the AstroCrown session.");
      consentError.name = "WalletConsentRecordUnconfirmed";
      consentError.code = "WALLET_CONSENT_UNCONFIRMED";
      throw consentError;
    }
    return result;
  }

  function dispatchWalletSessionSelection(wallet) {
    activeWalletOnlyConnectionId = wallet ? wallet.connectionId : "";
    if (!wallet && mode === "wallet") {
      selectedWalletAddress = "";
      selectedWalletProviderId = "";
      selectedWalletProvider = null;
      selectedSolanaWallet = null;
      var providerSelect = document.getElementById("account-wallet-provider");
      if (providerSelect) {
        providerSelect.value = "";
        providerSelect.dataset.lastSelectedProvider = "";
      }
      var accountSelect = document.getElementById("account-wallet-account");
      var accountLabel = accountSelect ? accountSelect.closest("label") : null;
      if (accountSelect) accountSelect.innerHTML = '<option value="">Connect your wallet first</option>';
      if (accountLabel) accountLabel.hidden = true;
    }
    document.dispatchEvent(new CustomEvent("astrocrown:wallet-browser-connection-changed", {
      detail: {
        connectionScope: "browser-session",
        durableAuthorizationsChanged: false,
        wallet: wallet ? {
          providerId: wallet.providerId,
          providerName: wallet.providerName,
          family: wallet.family,
          address: wallet.address,
          chainNamespace: wallet.chainNamespace,
          chainReference: wallet.chainReference
        } : null,
        accountCreated: false,
        accountLinked: false,
        transactionAuthorized: false
      }
    }));
    refreshWalletSessionList();
    refreshWalletDuplicateChoiceStates();
  }

  function refreshWalletDuplicateChoiceStates() {
    if (mode !== "wallet") return;
    var detectedContainer = document.getElementById("account-wallet-detected-grid");
    var groups = walletProviderBrandGroups(discoveredPrimaryWalletProviders);
    var groupSizes = new Map();
    groups.forEach(function (group) {
      group.forEach(function (entry) { groupSizes.set(entry.id, group.length); });
    });

    // Re-render from the already-qualified provider objects. Do not rediscover
    // providers or reset the selected wallet while updating duplicate status.
    if (detectedContainer) {
      detectedContainer.innerHTML = "";
      groups.forEach(function (group) {
        var temporary = document.createElement("div");
        temporary.innerHTML = detectedWalletBrandCardMarkup(group);
        var card = temporary.firstElementChild;
        if (card) detectedContainer.appendChild(card);
      });
    }

    var providerSelect = document.getElementById("account-wallet-provider");
    if (!providerSelect) return;
    Array.prototype.forEach.call(providerSelect.options, function (option) {
      if (!option.value) return;
      var entry = discoveredPrimaryWalletProviders.find(function (candidate) {
        return candidate.id === option.value;
      });
      if (!entry) return;
      var label = walletProviderLabel(entry);
      var alreadyConnected = walletProviderAlreadyConnected(entry);
      option.disabled = alreadyConnected;
      option.textContent = label.name +
        (groupSizes.get(entry.id) > 1 ? " · " + walletProviderFamilyLabel(entry) : "") +
        (alreadyConnected ? " · Already connected" : "");
    });
    refreshWalletOnlyConnectAction();
  }

  function refreshWalletOnlyConnectAction() {
    var button = document.getElementById("wallet-only-connect-action");
    if (!button || mode !== "wallet") return;
    var select = document.getElementById("account-wallet-provider");
    var entry = select && select.value
      ? discoveredPrimaryWalletProviders.find(function (candidate) { return candidate.id === select.value; })
      : null;
    button.disabled = !entry || walletProviderAlreadyConnected(entry);
  }

  async function connectWalletOnlyFromCurrentSelection() {
    if (busy || mode !== "wallet") return;
    if (!showAgreementGate("wallet")) {
      showFeedback("Please agree to the Terms & Conditions before connecting your wallet.", "error");
      return;
    }
    var selectedEntry = selectedPrimaryWalletEntryFromForm();
    if (walletProviderAlreadyConnected(selectedEntry)) {
      showFeedback("This wallet provider already has an active connection in this browser session.", "info");
      return;
    }
    setBusy(true);
    try {
      var connected = await authenticateWithPrimaryWallet(false, "", null, true);
      if (!connected || connected.connected !== true) return;
      var entry = selectedPrimaryWalletEntryFromForm();
      var network = await walletNetworkForEntry(entry);
      var wallet = createWalletSessionConnection(
        entry, connected.address, network.chainNamespace, network.chainReference
      );
      await recordWalletOnlyAgreement(wallet);
      if (await passiveWalletSessionConnectionStatus(wallet) !== "connected") {
        var changedConnectionError = new Error(
          "The wallet address or network changed before AstroCrown completed the connection. Please connect again using the wallet's current address and network."
        );
        changedConnectionError.name = "WalletConnectionChangedDuringConfirmation";
        changedConnectionError.code = "WALLET_CONNECTION_CHANGED";
        throw changedConnectionError;
      }
      resetAgreementGate("wallet");
      rememberWalletSessionConnection(wallet);
      walletSessionStatusRefreshId += 1;
      walletSessionStatusChecking = false;
      var existingIndex = walletOnlyConnections.findIndex(function (candidate) {
        return candidate.connectionId === wallet.connectionId;
      });
      if (existingIndex >= 0) walletOnlyConnections[existingIndex] = wallet;
      else walletOnlyConnections.unshift(wallet);
      dispatchWalletSessionSelection(wallet);
      showWalletConnectionSuccessDialog(wallet);
      showFeedback("Wallet connected for this browser session. No AstroCrown account was created or linked, and no transaction was authorized.", "success");
    } catch (error) {
      showFeedback(error.message || "The wallet could not be connected for this session.", "error");
      showWalletConnectionFailureDialog(error);
    } finally {
      setBusy(false);
    }
  }

  function walletSessionCountLabel() {
    if (walletSessionStatusChecking) return "Checking current wallet connections…";
    return walletOnlyConnections.length
      ? walletOnlyConnections.length + " wallet" + (walletOnlyConnections.length === 1 ? "" : "s") + " connected."
      : "No wallets currently connected.";
  }

  function walletSessionItemMarkup(wallet) {
    var selected = wallet.connectionId === activeWalletOnlyConnectionId;
    var networkLabel = walletConnectionNetworkLabel(wallet);
    var address = wallet.address || "";
    var shortAddress = address.length > 22 ? address.slice(0, 10) + "…" + address.slice(-7) : address;
    var status = selected ? "Connected · Active" : "Connected";
    return '<li><div class="wallet-session-item' + (selected ? " is-active" : "") +
      '" data-wallet-status="connected">' +
      '<span class="wallet-session-item-main"><strong>' + escapeHtml(wallet.providerName) + '</strong><small>' +
      escapeHtml(networkLabel + " · " + shortAddress) + '</small></span><span class="wallet-session-item-status' +
      (selected ? " is-active" : "") + '">' + escapeHtml(status) + '</span></div></li>';
  }

  function walletSessionListMarkup() {
    if (walletSessionStatusChecking) {
      return '<p class="wallet-session-empty">Checking current wallet connections…</p>';
    }
    return walletOnlyConnections.length
      ? '<ul class="wallet-session-list">' + walletOnlyConnections.map(walletSessionItemMarkup).join("") + '</ul>'
      : '<p class="wallet-session-empty">No wallets currently connected.</p>';
  }

  function refreshWalletSessionList() {
    var list = document.getElementById("wallet-session-list");
    var count = document.getElementById("wallet-session-count");
    if (count) count.textContent = walletSessionCountLabel();
    if (list) list.innerHTML = walletSessionListMarkup();
  }

  function renderWalletOnly() {
    walletSessionStatusRefreshId += 1;
    walletSessionStatusChecking = true;
    content.innerHTML =
      '<p class="account-dialog-description">Connect and select wallets independently of an AstroCrown account.</p>' +
      agreementMarkup("wallet") +
      '<section class="wallet-session-section" aria-labelledby="wallet-session-heading">' +
        '<div class="wallet-session-heading-row"><h3 id="wallet-session-heading">Connected wallets</h3>' +
        '<span class="wallet-session-live-indicator"><span aria-hidden="true"></span> Live</span></div>' +
        '<p class="wallet-session-count" id="wallet-session-count" aria-live="polite">' + escapeHtml(walletSessionCountLabel()) + '</p>' +
        '<div id="wallet-session-list">' + walletSessionListMarkup() + '</div>' +
      '</section>' +
      '<details class="wallet-add-section">' +
        '<summary><span>Add wallet</span></summary>' +
        '<div class="wallet-add-section-content">' +
          walletProviderMarkup("wallet") +
        '</div>' +
      '</details>' +
      walletSecurityNoticeMarkup("wallet");
    refreshWalletSessionList();
    refreshWalletProviderChoices();
  }

  async function refreshBrowserRecognition() {
    var notice = document.getElementById("account-browser-recognition");
    if (!notice) return;
    try {
      var recognition = await requestJson("/api/account/browser-recognition");
      if (recognition.recognized === true) {
        preferredWalletProviderHint = typeof recognition.walletProviderHint === "string" ? recognition.walletProviderHint : "";
        notice.textContent = "Welcome back. This browser has been used with AstroCrown before." +
          (preferredWalletProviderHint ? " Your previously used wallet was " + preferredWalletProviderHint + "." : "") +
          " Connect your permanent owner wallet to continue; browser recognition never signs you in.";
        notice.hidden = false;
      } else {
        preferredWalletProviderHint = "";
        notice.hidden = true;
        notice.textContent = "";
      }
    } catch (_error) {
      preferredWalletProviderHint = "";
      notice.hidden = true;
      notice.textContent = "";
    }
  }

  function additionalWalletManagerMarkup(linkedWallets, primaryWallet) {
    if (!primaryWallet || primaryWallet.chainNamespace !== "eip155") {
      var ownerNetworkLabel = primaryWallet && primaryWallet.chainNamespace === "bip122" ? "Bitcoin mainnet"
        : primaryWallet && primaryWallet.chainNamespace === "solana" ? "Solana mainnet"
          : primaryWallet && primaryWallet.chainNamespace === "tron" ? "TRON mainnet"
          : "the selected wallet network";
      return '<section class="account-dashboard-card account-linked-wallets-card">' +
        '<h2>Additional wallets</h2>' +
        '<span class="account-dashboard-status">Not enabled for this primary wallet family</span>' +
        '<p>Additional-wallet linking is currently qualified only for accounts whose permanent owner is an EVM wallet. This account is owned by its selected ' + escapeHtml(ownerNetworkLabel) + ' address. That owner wallet remains immutable and is the only wallet that can sign in. Additional wallets cannot replace, recover or take over this account.</p>' +
      '</section>';
    }
    var rows = linkedWallets.map(function (wallet) {
      var address = typeof wallet.address === "string" ? wallet.address : "";
      var chainId = Number(wallet.chainId);
      return '<li class="account-linked-wallet-row">' +
        '<div class="account-linked-wallet-identity"><strong>' + escapeHtml(address) + '</strong>' +
          '<small>Ethereum / EVM · Chain ID ' + escapeHtml(String(chainId)) + ' · Wallet capability permission ' +
          (wallet.permissionAuthorized === true ? "authorized" : "not authorized") + '</small></div>' +
        '<button class="account-secondary" type="button" data-linked-wallet-unlink="true" data-wallet-address="' +
          escapeHtml(address) + '" data-wallet-chain-id="' + escapeHtml(String(chainId)) + '">Unlink</button>' +
      '</li>';
    }).join("");
    return '<section class="account-dashboard-card account-linked-wallets-card">' +
      '<h2>Additional wallets</h2>' +
      '<span class="account-dashboard-status">Optional · Never account owners</span>' +
      '<p>Additional wallets can provide network-specific capabilities for this same AstroCrown account. They cannot sign in as, replace or recover your permanent owner wallet. Unlinking revokes AstroCrown permissions; the same wallet may be linked again later with fresh signatures and new authorization.</p>' +
      (rows
        ? '<ul class="account-linked-wallet-list">' + rows + '</ul>'
        : '<p class="account-linked-wallet-empty">No additional wallets are currently linked.</p>') +
      '<div class="account-linked-wallet-connect">' +
        '<h3>Browser extensions</h3><p class="account-linked-wallet-network">Ethereum / EVM</p>' +
        '<label class="account-admin-role-field" for="account-linked-wallet-provider">Detected EVM browser wallet' +
          '<select id="account-linked-wallet-provider"><option value="">Detecting wallets…</option></select></label>' +
        '<div class="account-linked-wallet-actions">' +
          '<button class="account-secondary" type="button" id="account-linked-wallet-refresh">Refresh wallet list</button>' +
          '<button class="account-secondary" type="button" id="account-linked-wallet-connect">Connect selected wallet</button>' +
        '</div>' +
        '<label class="account-admin-role-field" id="account-linked-wallet-address-field" for="account-linked-wallet-address" hidden>Exact address to link' +
          '<select id="account-linked-wallet-address"><option value="">Connect a wallet first</option></select></label>' +
        '<label class="account-linked-wallet-consent" for="account-linked-wallet-permission">' +
          '<input id="account-linked-wallet-permission" type="checkbox">' +
          '<span>I authorize this wallet for compatible AstroCrown account operations only. This does not authorize transactions, token approvals, transfers or spending. Each transaction requires its own authorization.</span>' +
        '</label>' +
        '<button class="account-primary" type="button" id="account-linked-wallet-link">Link and authorize additional wallet</button>' +
        '<p id="account-linked-wallet-feedback" class="account-avatar-feedback" role="status" aria-live="polite"></p>' +
      '</div>' +
      '<p class="account-linked-wallet-limits">This release currently supports detected EVM browser-extension providers for additional-wallet linking. Bitcoin Core, Solana, mobile, desktop/full-node, hardware and QR/air-gapped connection adapters must be qualified separately before they can be offered here as operational options.</p>' +
    '</section>';
  }
  function renderAccountDashboard() {
    if (!accountState || !accountState.authenticated) return;
    var identifier = escapeHtml(accountState.accountIdentifier || "AstroCrown account");
    var referral = accountState.referralId
      ? escapeHtml(accountState.referralId) + ' <span class="account-muted-inline">(unverified; no reward is applied)</span>'
      : "Not supplied";
    var primaryWallet = accountState.primaryIdentityWallet || {};
    var primaryAddress = typeof primaryWallet.address === "string" ? primaryWallet.address : "";
    var chainId = Number(primaryWallet.chainId || 0);
    var linkedWallets = Array.isArray(accountState.linkedWallets) ? accountState.linkedWallets : [];
    var communicationCounts = accountState.communicationsUnreadCounts || {};
    var unreadCommunicationCount = Math.max(0, Number(communicationCounts.alerts || 0)) +
      Math.max(0, Number(communicationCounts.messages || 0));
    var administratorRevocationNotice = "";
    var revocationNotice = accountState.administratorRevocationNotice;
    if (revocationNotice && typeof revocationNotice.noticeId === "string") {
      administratorRevocationNotice =
        '<section class="account-dashboard-notice account-admin-revocation-notice" role="status" aria-labelledby="admin-revocation-notice-title">' +
          '<strong id="admin-revocation-notice-title">Administrator privileges removed</strong>' +
          '<p>' + escapeHtml(revocationNotice.message || "Your administrator role and registered administrator wallets were revoked. Your ordinary account remains active.") + '</p>' +
          '<p><strong>Recorded reason:</strong> ' + escapeHtml(revocationNotice.reason || "No additional reason was recorded.") + '</p>' +
          '<p class="account-admin-revocation-date">Recorded: ' + escapeHtml(revocationNotice.createdAt || "Date unavailable") + '</p>' +
          '<p id="admin-revocation-notice-feedback" class="account-avatar-feedback" role="status" aria-live="polite"></p>' +
          '<button class="account-secondary" type="button" id="acknowledge-admin-revocation" data-notice-id="' + escapeHtml(revocationNotice.noticeId) + '">Acknowledge notice</button>' +
        '</section>';
    }
    dashboardContent.innerHTML =
      '<div class="account-dashboard-notice"><strong>Wallet-first AstroCrown account.</strong> Your primary wallet is your identity and recovery authority. This is a public staging environment.</div>' +
      '<div class="account-dashboard-welcome">' +
        '<div class="account-dashboard-avatar account-avatar-' + normalizeAvatarId(accountState.avatarId) + '" aria-hidden="true">' +
          avatarSvg(accountState.avatarId, "account-dashboard-avatar-svg") +
        '</div>' +
        '<div class="account-dashboard-welcome-copy"><strong>' + identifier + '</strong><span>Signed in with your primary wallet · AstroCrown staging</span></div>' +
      '</div>' +
      '<div class="account-dashboard-grid">' +
        '<section class="account-dashboard-card account-communications-card"><h2>Alerts &amp; Messages</h2><p class="account-dashboard-status">Not enabled in this staging release</p><p>Private account communications are not part of this qualification. No email or SMS delivery is configured and no messages are sent.</p></section>' +
        '<section class="account-dashboard-card account-user-services-card"><h2>AstroCrown services</h2><p class="account-dashboard-value">Shared member workspace</p><p>Regular users and administrators use the same user-facing AstroCrown services here. Personal activity is associated with this account.</p><p>Payments and other asset-moving workflows are not enabled in this staging environment.</p></section>' +
        (browserPreviewMode || accountState.developmentWorkspaceAccess !== true ? "" : '<section class="account-dashboard-card account-development-workspace-card" data-account-feature="development-workspace"><h2>Development Workspace</h2><span class="account-dashboard-status">Private · staging only</span><p>Open the real AstroCrown product interfaces under development and use the private development tools. This entry is available only to the server-authorized development account.</p><a href="/w/' + escapeHtml(accountWorkspaceId) + '/development-workspace/">Open Development Workspace</a></section>') +
        '<section class="account-dashboard-card account-profile-card"><h2>Profile &amp; identity</h2><p class="account-dashboard-value">' + escapeHtml(accountState.displayName || accountState.publicHandle && ("@" + accountState.publicHandle) || "Profile not configured") + '</p><p>Manage your display name, optional public handle, biography and avatar in private Settings. Saving these details does not publish a public profile.</p><button class="account-secondary" type="button" id="open-account-settings">Manage Profile &amp; identity</button></section>' +
        '<section class="account-dashboard-card account-primary-wallet-card"><h2>Primary identity wallet</h2><span class="account-dashboard-status">Immutable · Sole account owner</span>' +
          '<p class="account-dashboard-value">' + (primaryAddress ? escapeHtml(primaryAddress) : "Wallet address unavailable") + '</p>' +
          '<p>Network: ' + (primaryWallet.chainNamespace === "eip155" && chainId > 0
            ? "EVM chain ID " + String(chainId)
            : primaryWallet.chainNamespace === "solana" ? "Solana mainnet"
              : primaryWallet.chainNamespace === "bip122" ? "Bitcoin mainnet"
                : primaryWallet.chainNamespace === "tron" ? "TRON mainnet" : "Not reported") + '</p>' +
          '<p>AstroCrown has no account recovery or owner-wallet replacement process. If you permanently lose access to this exact owner wallet, you permanently lose access to this AstroCrown account. Additional wallets, administrators and support staff cannot restore or replace it. Use only the wallet provider’s own backup tools to preserve this same wallet.</p>' +
          '<p><strong>Never share your seed phrase or private key with AstroCrown, support staff, NOVA or anyone else.</strong></p>' +
          '<a href="/account-continuity/prototype/security-assurance.html" target="_blank" rel="noopener noreferrer">Read security assurance</a></section>' +
        additionalWalletManagerMarkup(linkedWallets, primaryWallet) +
        '<section class="account-dashboard-card account-browser-security-card"><h2>Recognised browser</h2>' +
          (accountState.browserRecognizedForAccount === true
            ? '<p class="account-dashboard-status">This browser is remembered</p><p>AstroCrown can recognise this browser on your next visit. You must still connect and sign a fresh message with your permanent owner wallet every time you log in.</p><button class="account-secondary" type="button" id="account-browser-recognition-revoke">Stop remembering this browser</button>'
            : '<p>Remember this browser to make returning visits easier. This is optional and does not grant account access. Your wallet signature will still be required for every login.</p><button class="account-secondary" type="button" id="account-browser-recognition-enable">Remember this browser</button>') +
          '<p class="account-browser-recognition-feedback" id="account-browser-recognition-feedback" role="status" aria-live="polite"></p></section>' +
        '<section class="account-dashboard-card account-payment-safety-card"><h2>Payment and transaction safety</h2>' +
          '<span class="account-dashboard-status">Payments disabled in staging</span>' +
          '<p>Signing in proves control of your primary wallet only. It cannot move assets, approve tokens, submit transactions or authorize spending.</p>' +
          '<p>When payments are introduced, each payment must show the asset, amount, network and recipient and require a separate confirmation in your wallet. No unlimited token approval or standing spending permission is enabled by account sign-in.</p>' +
          '<p>Any future automated trading or payment tool must use a separate, explicit, narrowly limited, expiring and revocable authorization. No automated spending authorization is active.</p></section>' +
        '<section class="account-dashboard-card"><h2>Terms &amp; consent</h2><p>Most recently accepted Account Terms version: ' + escapeHtml(accountState.termsVersion || "Not reported") + '</p><p>Latest recorded acceptance: ' + escapeHtml(accountState.termsAcceptedAt || "Not reported") + '</p><p>Each successful account connection records the applicable Account Terms, incorporated Wallet Connection Terms and Privacy Policy versions. The primary-wallet warning is separately acknowledged during account creation.</p><a href="/account-continuity/prototype/terms-of-use.html" target="_blank" rel="noopener noreferrer">Terms &amp; Conditions</a> · <a href="/account-continuity/prototype/privacy-policy.html" target="_blank" rel="noopener noreferrer">Privacy Policy</a></section>' +
        '<section class="account-dashboard-card"><h2>Referral ID</h2><p class="account-dashboard-value">' + referral + '</p><p>Referral values are not verified and do not trigger rewards or benefits in this prototype.</p></section>' +
        '<section class="account-dashboard-card"><h2>Account data</h2><p>The primary wallet address is public and may be associated with public blockchain activity. AstroCrown does not collect an email address, phone number or password for wallet authentication.</p></section>' +
        '<section class="account-dashboard-card"><h2>Feedback &amp; case access</h2><p class="account-dashboard-status">Not enabled in this staging release</p><p>The feedback and case portal will be introduced as a separate, qualified service. It is not available from this test account.</p></section>' +
      '</div>' +
      '<div class="account-dashboard-actions"><p>Your standard Account dashboard remains separate from any administrative assignment or verification.</p><button class="account-secondary" type="button" id="account-signout">Disconnect owner wallet &amp; log out</button></div>';
    if (pendingAdminWalletMessage) {
      var walletNotice = document.createElement("p");
      walletNotice.className = "account-dashboard-notice";
      walletNotice.setAttribute("role", "status");
      walletNotice.textContent = pendingAdminWalletMessage;
      dashboardContent.prepend(walletNotice);
      pendingAdminWalletMessage = null;
    }
  }

  function renderPersonalProfile() {
    if (!personalProfileContent || !accountState || accountState.authenticated !== true) return;
    var representationLabels = {
      unspecified: "Not specified",
      person: "Person",
      organization: "Organization",
      bot: "Bot",
      ai_agent: "AI agent"
    };
    var representation = representationLabels[accountState.profileRepresentation] || "Not specified";
    var displayName = typeof accountState.displayName === "string" && accountState.displayName.trim()
      ? accountState.displayName.trim() : "Not added yet";
    var publicHandle = typeof accountState.publicHandle === "string" && accountState.publicHandle
      ? "@" + accountState.publicHandle : "Not added";
    var biography = typeof accountState.biography === "string" && accountState.biography.trim()
      ? escapeHtml(accountState.biography).replaceAll(String.fromCharCode(10), "<br>")
      : "No biography has been added.";
    personalProfileContent.innerHTML =
      '<div class="account-personal-profile-layout">' +
        '<section class="account-dashboard-card account-personal-profile-card">' +
          '<div class="account-personal-profile-identity">' +
            '<div class="account-settings-avatar-preview">' + avatarSvg(accountState.avatarId, "account-settings-avatar-svg") + '</div>' +
            '<div><p class="account-dashboard-kicker">PERSONAL PROFILE</p><h2>' + escapeHtml(displayName) + '</h2><p class="account-personal-profile-handle">' + escapeHtml(publicHandle) + '</p></div>' +
          '</div>' +
          '<dl class="account-personal-profile-details">' +
            '<div><dt>Display name</dt><dd>' + escapeHtml(displayName) + '</dd></div>' +
            '<div><dt>Public handle</dt><dd>' + escapeHtml(publicHandle) + '</dd></div>' +
            '<div><dt>Representation</dt><dd>' + escapeHtml(representation) + '</dd></div>' +
            '<div><dt>Biography</dt><dd>' + biography + '</dd></div>' +
          '</dl>' +
        '</section>' +
        '<aside class="account-dashboard-card account-personal-profile-privacy">' +
          '<h2>Profile visibility</h2>' +
          '<span class="account-dashboard-status">Private · Not published</span>' +
          '<p>These details belong to your Account. Viewing or editing them does not publish a public profile.</p>' +
          '<p>Publication will require a separate, explicit choice. Your owner wallet, linked wallets, account identifier and session details are not profile fields.</p>' +
          '<a class="account-secondary account-personal-profile-edit" href="#settings">Edit Profile &amp; identity</a>' +
        '</aside>' +
      '</div>';
  }

  function renderAccountSettings() {
    if (!settingsContent || !accountState || accountState.authenticated !== true) return;
    var representation = typeof accountState.profileRepresentation === "string"
      ? accountState.profileRepresentation : "unspecified";
    var options = [
      ["unspecified", "Not specified"],
      ["person", "Person"],
      ["organization", "Organization"],
      ["bot", "Bot"],
      ["ai_agent", "AI agent"]
    ];
    var representationOptions = options.map(function (option) {
      return '<option value="' + option[0] + '"' + (representation === option[0] ? " selected" : "") + '>' +
        escapeHtml(option[1]) + '</option>';
    }).join("");

    settingsContent.innerHTML =
      '<div class="account-settings-layout">' +
        '<section class="account-dashboard-card account-settings-card">' +
          '<div class="account-settings-heading"><div><h2>Profile &amp; identity</h2><p>One private set of profile details for your AstroCrown account.</p></div><span class="account-settings-private-label">PRIVATE SETTINGS</span></div>' +
          '<div class="account-settings-avatar-row">' +
            '<div class="account-settings-avatar-preview">' + avatarSvg(accountState.avatarId, "account-settings-avatar-svg") + '</div>' +
            '<div><strong>Profile avatar</strong><p>Choose a built-in avatar. Image uploads are not enabled in this release.</p></div>' +
          '</div>' +
          '<div id="account-settings-avatar-picker" class="account-avatar-picker account-settings-avatar-picker" role="group" aria-label="Choose account avatar">' +
            renderAvatarChoices(accountState.avatarId) +
          '</div>' +
          '<p id="account-settings-avatar-feedback" class="account-avatar-feedback" role="status" aria-live="polite"></p>' +
          '<form id="account-profile-settings-form" class="account-settings-form">' +
            '<div class="account-settings-field">' +
              '<label for="profile-public-handle">Public handle <span>(optional)</span></label>' +
              '<div class="account-settings-handle-wrap"><span aria-hidden="true">@</span><input id="profile-public-handle" name="publicHandle" type="text" maxlength="25" autocomplete="nickname" autocapitalize="none" spellcheck="false" placeholder="yourhandle" value="' + escapeHtml(accountState.publicHandle || "") + '"></div>' +
              '<p class="account-settings-help">3–24 letters, numbers or underscores. It is reserved for your identity, but saving it does not publish your profile.</p>' +
            '</div>' +
            '<div class="account-settings-field">' +
              '<label for="profile-display-name">Display name</label>' +
              '<input id="profile-display-name" name="displayName" type="text" maxlength="50" autocomplete="name" value="' + escapeHtml(accountState.displayName || "") + '">' +
              '<p class="account-settings-help">You may use a pseudonym. This is a presentation name, not an account authenticator.</p>' +
            '</div>' +
            '<div class="account-settings-field">' +
              '<label for="profile-biography">Short biography <span>(optional)</span></label>' +
              '<textarea id="profile-biography" name="biography" rows="4" maxlength="280" placeholder="A short introduction…">' + escapeHtml(accountState.biography || "") + '</textarea>' +
              '<p class="account-settings-help">Up to 280 characters. This information remains private until you separately choose to publish it.</p>' +
            '</div>' +
            '<div class="account-settings-field">' +
              '<label for="profile-representation">Profile representation <span>(self-described)</span></label>' +
              '<select id="profile-representation" name="profileRepresentation">' + representationOptions + '</select>' +
              '<p class="account-settings-help">This is your own description, not independent verification of a person, organization, bot or AI agent.</p>' +
            '</div>' +
            '<div class="account-settings-save-row"><button class="account-primary" type="submit" id="save-account-profile-settings">Save Profile &amp; identity</button><span id="account-profile-settings-feedback" class="account-avatar-feedback" role="status" aria-live="polite"></span></div>' +
          '</form>' +
        '</section>' +
        '<aside class="account-dashboard-card account-settings-privacy-card">' +
          '<h2>Your profile stays private</h2>' +
          '<p>Saving these details does not create or publish a public profile.</p>' +
          '<p>AstroCrown will require a separate, explicit publication choice before these fields can appear publicly. You can edit them here without publishing them.</p>' +
          '<p>Your primary owner wallet, wallet list, account identifier, sessions and balances are not profile fields and will not be exposed through this settings form.</p>' +
          '<span class="account-dashboard-status">Public profile · Not published</span>' +
        '</aside>' +
      '</div>';
  }

  async function showPersonalProfilePage() {
    var status = await refreshStatus();
    if (!status.authenticated) {
      clearAccountRoute();
      mode = "signin";
      render();
      if (typeof dialog.showModal === "function" && !dialog.open) dialog.showModal();
      else dialog.setAttribute("open", "open");
      var first = content.querySelector("input, button");
      if (first) first.focus();
      return;
    }
    mainContent.hidden = true;
    dashboard.hidden = true;
    if (settingsPage) settingsPage.hidden = true;
    if (adminDashboard) adminDashboard.hidden = true;
    if (communicationsPage) communicationsPage.hidden = true;
    if (tokenStudioDevelopmentPage) tokenStudioDevelopmentPage.hidden = true;
    if (personalProfilePage) personalProfilePage.hidden = false;
    renderPersonalProfile();
    var profileTitle = document.getElementById("account-personal-profile-title");
    if (profileTitle) profileTitle.focus();
  }

  async function showAccountSettingsPage() {
    var status = await refreshStatus();
    if (!status.authenticated) {
      clearAccountRoute();
      mode = "signin";
      render();
      if (typeof dialog.showModal === "function" && !dialog.open) dialog.showModal();
      else dialog.setAttribute("open", "open");
      var first = content.querySelector("input, button");
      if (first) first.focus();
      return;
    }
    mainContent.hidden = true;
    dashboard.hidden = true;
    if (personalProfilePage) personalProfilePage.hidden = true;
    if (adminDashboard) adminDashboard.hidden = true;
    if (communicationsPage) communicationsPage.hidden = true;
    if (tokenStudioDevelopmentPage) tokenStudioDevelopmentPage.hidden = true;
    if (settingsPage) settingsPage.hidden = false;
    renderAccountSettings();
    var settingsTitle = document.getElementById("account-settings-title");
    if (settingsTitle) settingsTitle.focus();
  }

  function showHomepage() {
    dashboard.hidden = true;
    if (personalProfilePage) personalProfilePage.hidden = true;
    if (tokenStudioDevelopmentPage) tokenStudioDevelopmentPage.hidden = true;
    if (settingsPage) settingsPage.hidden = true;
    if (adminDashboard) adminDashboard.hidden = true;
    if (communicationsPage) communicationsPage.hidden = true;
    mainContent.hidden = false;
  }

  function clearAccountRoute() {
    var cleanUrl = window.location.pathname + window.location.search;
    window.history.replaceState(null, "", cleanUrl);
    showHomepage();
  }

  async function showAccountDashboard() {
    var status = await refreshStatus();
    if (!status.authenticated) {
      clearAccountRoute();
      mode = "signin";
      render();
      if (typeof dialog.showModal === "function" && !dialog.open) dialog.showModal();
      else dialog.setAttribute("open", "open");
      var first = content.querySelector("input, button");
      if (first) first.focus();
      return;
    }
    try {
      var browserRecognition = await requestJson("/api/account/browser-recognition");
      accountState.browserRecognizedForAccount = browserRecognition.recognizedForAccount === true;
    } catch (_error) {
      accountState.browserRecognizedForAccount = false;
    }
    mainContent.hidden = true;
    if (personalProfilePage) personalProfilePage.hidden = true;
    if (settingsPage) settingsPage.hidden = true;
    if (adminDashboard) adminDashboard.hidden = true;
    if (communicationsPage) communicationsPage.hidden = true;
    if (tokenStudioDevelopmentPage) tokenStudioDevelopmentPage.hidden = true;
    dashboard.hidden = false;
    renderAccountDashboard();
    discoverAdditionalWalletProviders().catch(function () {
      showLinkedWalletFeedback("Additional-wallet discovery could not be completed. The owner account remains available; refresh the wallet list before linking another wallet.", "error");
    });
    var dashboardTitle = document.getElementById("account-dashboard-title");
    if (dashboardTitle) dashboardTitle.focus();
  }

  async function showTokenStudioDevelopmentPage() {
    if (!tokenStudioDevelopmentPage) {
      window.location.assign("/#token-studio-development");
      return;
    }
    var status = await refreshStatus();
    if (!status.authenticated) {
      clearAccountRoute();
      mode = "signin";
      render();
      if (typeof dialog.showModal === "function" && !dialog.open) dialog.showModal();
      else dialog.setAttribute("open", "open");
      var first = content.querySelector("input, button");
      if (first) first.focus();
      return;
    }
    mainContent.hidden = true;
    dashboard.hidden = true;
    if (personalProfilePage) personalProfilePage.hidden = true;
    if (settingsPage) settingsPage.hidden = true;
    if (adminDashboard) adminDashboard.hidden = true;
    if (communicationsPage) communicationsPage.hidden = true;
    if (tokenStudioDevelopmentPage) tokenStudioDevelopmentPage.hidden = false;
    var title = document.getElementById("token-studio-development-title");
    if (title) title.focus();
  }

  function navigateToAccount() {
    if (window.location.hash === "#account") {
      showAccountDashboard();
    } else {
      window.location.hash = "account";
    }
  }


  function renderCommunicationsPage() {
    if (!communicationsContent) return;
    var items = Array.isArray(communicationsState.items) ? communicationsState.items : [];
    var counts = communicationsState.unreadCounts || {};
    var sectionItems = items.filter(function (item) {
      return item.section === activeCommunicationsSection;
    });
    var isAlerts = activeCommunicationsSection === "alerts";
    var tabHtml =
      '<div class="communications-tabs" role="tablist" aria-label="Communication destination">' +
        '<button class="communications-tab" type="button" role="tab" data-communication-section="alerts" aria-selected="' + (isAlerts ? "true" : "false") + '">Alerts <span>' + String(Number(counts.alerts || 0)) + '</span></button>' +
        '<button class="communications-tab" type="button" role="tab" data-communication-section="messages" aria-selected="' + (!isAlerts ? "true" : "false") + '">Messages <span>' + String(Number(counts.messages || 0)) + '</span></button>' +
      '</div>';
    var itemsHtml = sectionItems.length ? sectionItems.map(function (item) {
      var body = escapeHtml(item.body || "").replace(/\n/g, "<br>");
      var status = isAlerts
        ? (item.acknowledgedAt ? "Acknowledged" : "Acknowledgement required")
        : (item.readAt ? "Read" : "Unread");
      var action = isAlerts
        ? (item.acknowledgedAt ? '<span class="communication-state is-complete">Acknowledged</span>' :
          '<button class="account-primary" type="button" data-communication-action="acknowledge" data-communication-id="' + escapeHtml(item.communicationId) + '">Acknowledge alert</button>')
        : (item.readAt ? '<span class="communication-state is-complete">Read</span>' :
          '<button class="account-secondary" type="button" data-communication-action="read" data-communication-id="' + escapeHtml(item.communicationId) + '">Mark as read</button>');
      return '<article class="communication-item ' + (isAlerts ? 'is-alert' : 'is-message') + (status === "Unread" || status === "Acknowledgement required" ? ' is-unread' : '') + '">' +
        '<div class="communication-item-header"><div><span class="communication-type">' + (isAlerts ? 'Alert' : 'Message') + '</span><h2>' + escapeHtml(item.subject || "Untitled communication") + '</h2></div><span class="communication-state-label">' + status + '</span></div>' +
        '<div class="communication-body">' + body + '</div>' +
        '<div class="communication-meta"><span>From: ' + escapeHtml(item.senderAccountIdentifier || "AstroCrown") + '</span><time>' + escapeHtml(item.createdAt || "") + '</time></div>' +
        '<div class="communication-actions">' + action + '</div>' +
      '</article>';
    }).join("") : '<div class="communication-empty"><strong>No ' + (isAlerts ? 'alerts' : 'messages') + ' yet.</strong><p>' + (isAlerts ? 'Important account and service notices will appear here.' : 'Private in-app messages sent to this account will appear here.') + '</p></div>';
    communicationsContent.innerHTML =
      tabHtml +
      '<div class="communications-list" aria-live="polite">' + itemsHtml + '</div>' +
      (communicationsState.nextCursor
        ? '<div class="communications-load-older"><button class="account-secondary" type="button" data-communications-load-older="true">Load older ' + (isAlerts ? 'Alerts' : 'Messages') + '</button></div>'
        : '') +
      '<p id="communications-feedback" class="account-avatar-feedback" role="status" aria-live="polite"></p>';
  }

  async function loadCommunicationsPage(section, cursor, append) {
    var previousItems = Array.isArray(communicationsState.items) ? communicationsState.items : [];
    var page = await requestJson("/api/account/communications/page", {
      section: section,
      cursor: cursor || null
    });
    if (append) page.items = previousItems.concat(page.items || []);
    communicationsState = page;
    accountState.communicationsUnreadCounts = page.unreadCounts || { alerts: 0, messages: 0 };
    syncAccountButton();
    renderCommunicationsPage();
  }

  async function showCommunicationsPage() {
    var status = await refreshStatus();
    if (!status.authenticated) {
      clearAccountRoute();
      mode = "signin";
      render();
      if (typeof dialog.showModal === "function" && !dialog.open) dialog.showModal();
      else dialog.setAttribute("open", "open");
      var first = content.querySelector("input, button");
      if (first) first.focus();
      return;
    }
    mainContent.hidden = true;
    dashboard.hidden = true;
    if (personalProfilePage) personalProfilePage.hidden = true;
    if (settingsPage) settingsPage.hidden = true;
    if (adminDashboard) adminDashboard.hidden = true;
    if (tokenStudioDevelopmentPage) tokenStudioDevelopmentPage.hidden = true;
    if (communicationsPage) communicationsPage.hidden = false;
    activeCommunicationsSection = "alerts";
    try {
      await loadCommunicationsPage("alerts", null, false);
    } catch (error) {
      communicationsContent.innerHTML =
        '<div class="communication-empty"><strong>Communications could not be loaded.</strong><p>' +
        escapeHtml(error.message || "Refresh the page and try again.") + '</p></div>';
    }
    var communicationsTitle = document.getElementById("communications-title");
    if (communicationsTitle) communicationsTitle.focus();
  }

  function replaceRouteHash(route) {
    var suffix = route ? "#" + route : "";
    window.history.replaceState(null, "", window.location.pathname + window.location.search + suffix);
  }

  function renderAdminDashboard(status, walletOptions) {
    var wallet = escapeHtml(status.adminWalletAddress || "");
    var expires = escapeHtml(status.adminSessionExpiresAt || "");
    var registeredWallets = Array.isArray(walletOptions && walletOptions.wallets)
      ? walletOptions.wallets : [];
    var adminPermissions = Array.isArray(status.adminPermissions) ? status.adminPermissions : [];
    var delegablePermissions = Array.isArray(status.adminDelegablePermissions)
      ? status.adminDelegablePermissions : [];
    var roleManagementCard = "";
    var communicationComposer = "";
    if (adminPermissions.indexOf("admin.roles.grant") >= 0) {
      var permissionLabels = {
        "admin.roles.grant": "May appoint other administrators",
        "admin.roles.revoke": "May revoke administrator roles",
        "admin.dashboard.access": "May open the Admin dashboard",
        "admin.messages.send": "May send private Messages and Alerts"
      };
      var permissionChoices = delegablePermissions.filter(function (permission) {
        return Object.prototype.hasOwnProperty.call(permissionLabels, permission);
      }).map(function (permission) {
        return '<label class="account-admin-permission-option"><input type="checkbox" name="admin-role-permission" value="' +
          permission + '"><span>' + permissionLabels[permission] + '</span></label>';
      }).join("");
      roleManagementCard +=
        '<section class="account-dashboard-card account-admin-role-management">' +
          '<h2>Appoint an administrator</h2>' +
          '<p>Grant the role to an existing AstroCrown user account. The target keeps the same User dashboard and must enrol a wallet they personally control. Use the account identifier shown in that member\'s User dashboard; it is a reference only, not an authenticator. No email address, password or private key is requested.</p>' +
          '<label class="account-admin-role-field" for="admin-role-grant-account-identifier">Existing member account identifier<input id="admin-role-grant-account-identifier" type="text" maxlength="13" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="AC-…" required></label>' +
          '<label class="account-admin-role-field" for="admin-role-grant-reason">Reason for appointment<input id="admin-role-grant-reason" type="text" maxlength="500" minlength="12" required></label>' +
          (permissionChoices
            ? '<div class="account-admin-permission-list"><p>Optional permissions you are explicitly allowed to delegate:</p>' + permissionChoices + '</div>'
            : '<p class="account-admin-role-hint">You may grant the Administrator role, but no additional permissions are marked as delegable to you.</p>') +
          '<button class="account-primary" type="button" id="admin-role-grant">Grant administrator role</button>' +
          '<p id="admin-role-grant-feedback" class="account-avatar-feedback" role="status" aria-live="polite"></p>' +
        '</section>';
    }
    if (adminPermissions.indexOf("admin.roles.revoke") >= 0) {
      roleManagementCard +=
        '<section class="account-dashboard-card account-admin-role-management">' +
          '<h2>Revoke administrator access</h2>' +
          '<p>Revocation removes the administrator role, delegated permissions and enrolled administrator wallets. The person keeps their ordinary AstroCrown account and User dashboard. Enter the account identifier shown in that member\'s User dashboard.</p>' +
          '<label class="account-admin-role-field" for="admin-role-revoke-account-identifier">Administrator account identifier<input id="admin-role-revoke-account-identifier" type="text" maxlength="13" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="AC-…" required></label>' +
          '<label class="account-admin-role-field" for="admin-role-revoke-reason">Reason for revocation<input id="admin-role-revoke-reason" type="text" maxlength="500" minlength="12" required></label>' +
          '<button class="account-secondary" type="button" id="admin-role-revoke">Revoke administrator role</button>' +
          '<p id="admin-role-revoke-feedback" class="account-avatar-feedback" role="status" aria-live="polite"></p>' +
        '</section>';
    }
    if (adminPermissions.indexOf("admin.messages.send") >= 0) {
      communicationComposer =
        '<section class="account-dashboard-card admin-communication-composer">' +
          '<h2>Send a private communication</h2>' +
          '<p>Choose the destination yourself. Alerts are important notices that require acknowledgement; Messages are ordinary private correspondence marked as read. Each send has one recipient and stays inside AstroCrown.</p>' +
          '<label class="account-admin-role-field" for="admin-communication-recipient">Recipient Account Identifier<input id="admin-communication-recipient" type="text" maxlength="13" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="AC-…" required></label>' +
          '<label class="account-admin-role-field" for="admin-communication-section">Destination<select id="admin-communication-section"><option value="messages">Messages</option><option value="alerts">Alerts</option></select></label>' +
          '<label class="account-admin-role-field" for="admin-communication-subject">Subject<input id="admin-communication-subject" type="text" maxlength="120" required></label>' +
          '<label class="account-admin-role-field" for="admin-communication-body">Message<textarea id="admin-communication-body" rows="5" maxlength="4000" required></textarea></label>' +
          '<button class="account-primary" type="button" id="admin-communication-send">Send communication</button>' +
          '<p id="admin-communication-feedback" class="account-avatar-feedback" role="status" aria-live="polite"></p>' +
        '</section>';
    }
    var walletRows = registeredWallets.map(function (item) {
      var revokeButton = registeredWallets.length > 1
        ? '<button class="account-secondary" type="button" data-admin-wallet-revoke="true" data-wallet-address="' +
          escapeHtml(item.address || "") + '" data-wallet-chain-id="' +
          escapeHtml(String(item.chainId)) + '" aria-label="Revoke administrator wallet ' +
          escapeHtml(item.address || "") + '">Revoke wallet</button>'
        : '<span class="account-admin-wallet-limit">Keep at least one active administrator wallet.</span>';
      return '<li class="account-admin-wallet-row"><span class="account-wallet-address">' +
        escapeHtml(item.address || "") + '</span><span class="account-admin-wallet-chain">Chain ID ' +
        escapeHtml(String(item.chainId)) + '</span>' + revokeButton + '</li>';
    }).join("");
    var enrollmentControl = registeredWallets.length < 3
      ? '<button class="account-primary" type="button" id="admin-add-wallet">Add another wallet</button>'
      : '<p class="account-admin-wallet-limit">Three active wallets are registered. The prototype does not permit a fourth wallet.</p>';
    adminDashboardContent.innerHTML =
      '<div class="account-dashboard-notice"><strong>Restricted Administrator dashboard.</strong> This workspace is separate from the shared User dashboard. The backend verified the assigned role and an enrolled-wallet signature for a short-lived session. Only explicitly granted operations are available; publishing, payments and all-wallet-loss recovery remain disabled.</div>' +
      '<div class="account-dashboard-welcome">' +
        '<div class="account-dashboard-avatar account-avatar-shield" aria-hidden="true">' + avatarSvg("shield", "account-dashboard-avatar-svg") + '</div>' +
        '<div class="account-dashboard-welcome-copy"><strong>Administrator access verified</strong><span>Backend-authorized · development prototype · no production privileges</span></div>' +
      '</div>' +
      '<div class="account-dashboard-grid">' +
        '<section class="account-dashboard-card"><h2>Authority</h2><p class="account-dashboard-value">Role: Administrator</p><p>Role assignment is stored by the server and is separate from the wallet signature. A connected wallet alone cannot create this role.</p></section>' +
        '<section class="account-dashboard-card"><h2>Verified wallet</h2><p class="account-dashboard-value account-wallet-address">' + wallet + '</p><p>Only the public address is shown. No private key, seed phrase or transaction is requested by this prototype.</p></section>' +
        '<section class="account-dashboard-card"><h2>Session expiration</h2><p class="account-dashboard-value">' + expires + '</p><p>Administrator step-up expires after ten minutes or when the underlying account session expires, whichever happens first.</p></section>' +
        '<section class="account-dashboard-card account-admin-wallets-card"><h2>Registered administrator wallets</h2><p>This account may register up to three distinct EVM wallet addresses. A wallet is not added until it signs a separate server-issued enrollment message. Revoke a lost or no-longer-authorized wallet below.</p>' +
          '<ul class="account-admin-wallet-list">' + walletRows + '</ul>' +
          enrollmentControl +
          '<p class="account-admin-wallet-warning">Enrollment ends the current administrator step-up. You must verify a registered wallet again before reopening this dashboard. Revoked wallet addresses cannot be enrolled again. Losing every enrolled wallet requires a separately authorized recovery process that is not yet implemented.</p>' +
          '<p id="admin-wallet-enrollment-feedback" class="account-avatar-feedback" role="status" aria-live="polite"></p></section>' +
        '<section class="account-dashboard-card"><h2>Other operations</h2><p class="account-dashboard-value">Not enabled</p><p>Banner publishing, account-wide management, payments and all-wallet-loss recovery are not available in this console. Administrator appointment and revocation are shown separately only when the server confirms their corresponding permissions.</p><a href="/account-continuity/prototype/security-assurance.html" target="_blank" rel="noopener noreferrer">Read security assurance</a></section>' +
        roleManagementCard +
        communicationComposer +
      '</div>' +
      '<div class="account-dashboard-actions"><p>End administrator access to clear wallet step-up while keeping your ordinary account session active.</p><button class="account-secondary" type="button" id="admin-end-access">End administrator access</button></div>';
  }

  async function showAdminDashboard() {
    var accountStatus = await refreshStatus();
    if (!accountStatus.authenticated) {
      replaceRouteHash("account");
      await showAccountDashboard();
      return;
    }
    if (!isStagingEnvironmentMenuAccount(accountStatus)) {
      replaceRouteHash("account");
      await showAccountDashboard();
      var identityNotice = document.createElement("p");
      identityNotice.className = "account-dashboard-notice";
      identityNotice.setAttribute("role", "status");
      identityNotice.textContent = "The Administration environment is not available to this Account.";
      dashboardContent.prepend(identityNotice);
      return;
    }
    if (accountStatus.adminRoleAssigned !== true || accountStatus.adminDashboardEntryAllowed !== true) {
      mainContent.hidden = true;
      dashboard.hidden = true;
      if (personalProfilePage) personalProfilePage.hidden = true;
      if (settingsPage) settingsPage.hidden = true;
      if (communicationsPage) communicationsPage.hidden = true;
      if (tokenStudioDevelopmentPage) tokenStudioDevelopmentPage.hidden = true;
      adminDashboard.hidden = false;
      adminDashboardContent.innerHTML =
        '<div class="account-dashboard-notice" role="status"><strong>Administration is not yet enabled.</strong>' +
        '<p>This destination is reserved for the designated staging Account. Environment menu visibility is navigation only: it does not grant administrator authority. The server must first confirm an administrator role and the explicit dashboard-entry permission. A fresh signature from an enrolled administrator wallet is also required before any administrative dashboard or operation can open. Your Standard Account remains available.</p></div>';
      var restrictedAdminTitle = document.getElementById("admin-dashboard-title");
      if (restrictedAdminTitle) restrictedAdminTitle.focus();
      return;
    }
    if (accountStatus.adminSessionAuthorized !== true) {
      replaceRouteHash("account");
      await showAccountDashboard();
      var notice = document.createElement("p");
      notice.className = "account-dashboard-notice";
      notice.setAttribute("role", "status");
      notice.textContent = "The Administration environment is closed because this session has no active administrator-wallet verification. Choose Environment → Administration and complete the wallet check to continue. Your standard Account remains available.";
      dashboardContent.prepend(notice);
      return;
    }
    try {
      var verified = await requestJson("/api/admin/status");
      if (verified.adminSessionAuthorized !== true || verified.admin !== true) {
        throw new Error("The backend did not confirm administrator access.");
      }
      var walletOptions = await requestJson("/api/admin/wallet-options");
      if (!Array.isArray(walletOptions.wallets) || walletOptions.wallets.length > 3) {
        throw new Error("The backend returned an invalid administrator wallet registry.");
      }
      accountState = verified;
      syncAccountButton();
      mainContent.hidden = true;
      dashboard.hidden = true;
      if (personalProfilePage) personalProfilePage.hidden = true;
      if (settingsPage) settingsPage.hidden = true;
      if (communicationsPage) communicationsPage.hidden = true;
      if (tokenStudioDevelopmentPage) tokenStudioDevelopmentPage.hidden = true;
      adminDashboard.hidden = false;
      renderAdminDashboard(verified, walletOptions);
      var adminTitle = document.getElementById("admin-dashboard-title");
      if (adminTitle) adminTitle.focus();
    } catch (_error) {
      replaceRouteHash("account");
      await showAccountDashboard();
      var notice = document.createElement("p");
      notice.className = "account-dashboard-notice";
      notice.setAttribute("role", "status");
      notice.textContent = "Administrator access could not be verified. The Administration environment remains closed; your standard Account remains available.";
      dashboardContent.prepend(notice);
    }
  }

  async function handleRouteChange() {
    if (window.location.hash === "#account") {
      await showAccountDashboard();
    } else if (window.location.hash === "#personal-profile") {
      await showPersonalProfilePage();
    } else if (window.location.hash === "#settings") {
      await showAccountSettingsPage();
    } else if (window.location.hash === "#communications") {
      await showCommunicationsPage();
    } else if (window.location.hash === "#token-studio-development") {
      await showTokenStudioDevelopmentPage();
    } else if (window.location.hash === "#admin") {
      await showAdminDashboard();
    } else {
      showHomepage();
    }
  }

  function render() {
    showFeedback("", "");
    if (mode === "signin") renderSignIn();
    else if (mode === "wallet") renderWalletOnly();
    else renderSignIn();
    applyPreviewFormPrivacy();
  }

  async function refreshStatus() {
    try {
      accountState = await requestJson("/api/account/status");
      syncAccountButton();
      return accountState;
    } catch (_error) {
      accountState = { authenticated: false };
      syncAccountButton();
      return accountState;
    }
  }

  function setDialogContext(label) {
    if (dialogContextLabel) dialogContextLabel.textContent = label;
  }

  function openAccountMenu(focusFirst) {
    if (!accountMenu || !accountState || accountState.authenticated !== true) return;
    syncAccountMenuEnvironment();
    accountMenu.hidden = false;
    if (openButton) openButton.setAttribute("aria-expanded", "true");
    if (focusFirst !== false) {
      var first = accountMenu.querySelector('[data-account-menu-action="personal-profile"]');
      if (first) first.focus();
    }
  }

  function closeAccountMenu(restoreFocus) {
    if (!accountMenu) return;
    accountMenu.hidden = true;
    if (openButton) openButton.setAttribute("aria-expanded", "false");
    if (restoreFocus && openButton) openButton.focus();
  }

  async function openAccountDialog() {
    if (dialog.open) return;
    closeAccountMenu(false);
    focusBeforeOpen = document.activeElement;
    mode = "signin";
    setDialogContext("Wallet account");
    render();

    // Open immediately; do not wait for the account status request.
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "open");
    if (openButton) openButton.setAttribute("aria-expanded", "true");
    if (walletConnectButton) walletConnectButton.setAttribute("aria-expanded", "false");

    var first = content.querySelector("input, button");
    if (first) first.focus();
    if (openButton) openButton.setAttribute("aria-busy", "true");

    try {
      var status = await refreshStatus();
      if (!dialog.open) return;
      if (status.authenticated) {
        closeDialog();
        openAccountMenu();
      }
    } finally {
      if (openButton) openButton.removeAttribute("aria-busy");
    }
  }

  function openWalletDialog() {
    if (dialog.open) return;
    closeAccountMenu(false);
    focusBeforeOpen = document.activeElement;
    mode = "wallet";
    setDialogContext("Connect your wallet");
    render();
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "open");
    if (openButton) openButton.setAttribute("aria-expanded", "false");
    if (walletConnectButton) walletConnectButton.setAttribute("aria-expanded", "true");
    var first = content.querySelector("input, button, summary");
    if (first) first.focus();
  }

  async function signOutAccount() {
    if (busy) return;
    setBusy(true);
    try {
      await requestJson("/api/account/logout", {});
      accountState = { authenticated: false };
      syncAccountButton();
      closeAccountMenu(false);
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      showHomepage();
    } catch (error) {
      showFeedback(error.message || "Sign out could not be completed.", "error");
    } finally {
      setBusy(false);
    }
  }

  function closeDialog() {
    if (typeof dialog.close === "function" && dialog.open) dialog.close();
    else dialog.removeAttribute("open");
    if (openButton) openButton.setAttribute("aria-expanded", "false");
    if (walletConnectButton) walletConnectButton.setAttribute("aria-expanded", "false");
    if (focusBeforeOpen && typeof focusBeforeOpen.focus === "function") focusBeforeOpen.focus();
  }

  window.addEventListener("focus", function () {
    if ((mode === "wallet" && dialog.open) || walletOnlyConnections.length || activeWalletOnlyConnectionId) {
      refreshWalletSessionConnectionStatuses();
    }
  });
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible" &&
        ((mode === "wallet" && dialog.open) || walletOnlyConnections.length || activeWalletOnlyConnectionId)) {
      refreshWalletSessionConnectionStatuses();
    }
  });

  content.addEventListener("change", function (event) {
    if (event.target && event.target.id === "account-wallet-provider") {
      selectedWalletAddress = "";
      var selectedId = event.target.value;
      event.target.dataset.lastSelectedProvider = selectedId;
      selectedWalletProviderId = selectedId;
      var selectedEntry = discoveredPrimaryWalletProviders.find(function (entry) { return entry.id === selectedId; });
      selectedWalletProvider = selectedEntry && selectedEntry.family === "evm" ? selectedEntry.provider : null;
      selectedSolanaWallet = selectedEntry && selectedEntry.family === "solana" ? selectedEntry.wallet : null;
      var accountField = document.getElementById("account-wallet-account");
      var accountLabel = accountField ? accountField.closest("label") : null;
      if (accountField) accountField.innerHTML = '<option value="">Connect your wallet first</option>';
      if (accountLabel) accountLabel.hidden = true;
      var walletChoiceGrids = [
        document.getElementById("account-wallet-detected-grid"),
        document.getElementById("account-wallet-provider-grid")
      ];
      walletChoiceGrids.forEach(function (grid) {
        if (!grid) return;
        Array.prototype.forEach.call(grid.querySelectorAll("[data-wallet-provider-id]"), function (card) {
          card.setAttribute("aria-pressed", card.dataset.walletProviderId === selectedId ? "true" : "false");
        });
      });
      refreshWalletOnlyConnectAction();
    }
    if (event.target && event.target.id === "account-wallet-account") {
      selectedWalletAddress = event.target.value || "";
      if (mode === "signin" && selectedWalletAddress) {
        beginPrimaryWalletSignIn();
      } else if (mode === "wallet" && selectedWalletAddress) {
        refreshWalletOnlyConnectAction();
        showFeedback("Address selected. Choose Connect to continue.", "info");
      }
    }
  });

  content.addEventListener("click", async function (event) {
    var button = event.target.closest("button");
    if (!button || busy) return;
    if (button.disabled || button.dataset.walletAlreadyConnected === "true") return;
    if (button.id === "account-create-confirmed") {
      await createAccountAfterOwnerAcknowledgement();
      return;
    }
    if (button.id === "wallet-only-connect-action") {
      await connectWalletOnlyFromCurrentSelection();
      return;
    }
    if (button.dataset.walletCatalogId && !button.dataset.walletProviderId) {
      var walletName = button.querySelector(".account-wallet-card-copy strong");
      var selectedName = walletName ? walletName.textContent : "This wallet";
      showWalletInstallationDialog(button.dataset.walletCatalogId, selectedName);
      return;
    }
    if (button.dataset.walletProviderId) {
      if (mode === "signin" && !showAgreementGate("account")) {
        showFeedback("Please agree to the Terms & Conditions before connecting your wallet.", "error");
        return;
      }
       var providerSelect = document.getElementById("account-wallet-provider");
      if (!providerSelect) return;
      providerSelect.value = button.dataset.walletProviderId;
      providerSelect.dispatchEvent(new Event("change", { bubbles: true }));
      if (mode === "signin") {
        await beginPrimaryWalletSignIn();
      } else if (mode === "wallet") {
        showFeedback("Wallet selected. Review the selection, then choose Connect to continue.", "info");
      }
      return;
    }
    if (button.id === "open-account-hub") {
      closeDialog();
      navigateToAccount();
    }
  });

  dashboardContent.addEventListener("change", function (event) {
    if (event.target && event.target.id === "account-linked-wallet-provider") {
      linkedWalletCandidate = null;
      var addressField = document.getElementById("account-linked-wallet-address-field");
      var addressSelect = document.getElementById("account-linked-wallet-address");
      if (addressField) addressField.hidden = true;
      if (addressSelect) addressSelect.innerHTML = '<option value="">Connect the selected wallet first</option>';
      var consent = document.getElementById("account-linked-wallet-permission");
      if (consent) consent.checked = false;
      showLinkedWalletFeedback("Provider selection changed. Connect the selected wallet again before choosing an address.", "info");
    }
  });

  dashboardContent.addEventListener("click", async function (event) {
    var button = event.target.closest("button");
    if (!button || busy) return;
    if (button.id === "open-account-settings") {
      window.location.hash = "settings";
      return;
    }
    if (button.id === "account-browser-recognition-enable" || button.id === "account-browser-recognition-revoke") {
      var enablingBrowserRecognition = button.id === "account-browser-recognition-enable";
      setBusy(true);
      try {
        await requestJson(
          enablingBrowserRecognition ? "/api/account/browser-recognition/enable" : "/api/account/browser-recognition/revoke",
          enablingBrowserRecognition ? { remember: true, walletProviderHint: (discoveredPrimaryWalletProviders.find(function (entry) { return entry.id === selectedWalletProviderId; }) ? walletProviderPreferenceHint(discoveredPrimaryWalletProviders.find(function (entry) { return entry.id === selectedWalletProviderId; })) : "") } : {}
        );
        var updatedRecognition = await requestJson("/api/account/browser-recognition");
        accountState.browserRecognizedForAccount = updatedRecognition.recognizedForAccount === true;
        renderAccountDashboard();
        var recognitionFeedback = document.getElementById("account-browser-recognition-feedback");
        if (recognitionFeedback) recognitionFeedback.textContent = enablingBrowserRecognition
          ? "This browser is now remembered. Your permanent owner wallet is still required for every login."
          : "This browser is no longer remembered for this account. Your owner wallet remains unchanged.";
      } catch (error) {
        var recognitionError = document.getElementById("account-browser-recognition-feedback");
        if (recognitionError) recognitionError.textContent = error.message || "Browser recognition could not be updated.";
      } finally {
        setBusy(false);
      }
      return;
    }
    if (button.id === "open-account-communications") {
      window.location.hash = "communications";
      return;
    }
    if (button.id === "account-linked-wallet-refresh") {
      setBusy(true);
      try {
        await discoverAdditionalWalletProviders();
      } catch (error) {
        showLinkedWalletFeedback(error.message || "Wallet discovery could not be completed.", "error");
      } finally {
        setBusy(false);
      }
      return;
    }
    if (button.id === "account-linked-wallet-connect") {
      setBusy(true);
      try {
        await connectAdditionalWalletForSelection();
      } catch (error) {
        showLinkedWalletFeedback(error.message || "The additional wallet could not be connected.", "error");
      } finally {
        setBusy(false);
      }
      return;
    }
    if (button.id === "account-linked-wallet-link") {
      setBusy(true);
      try {
        await linkAdditionalWallet();
      } catch (error) {
        showLinkedWalletFeedback(error.message || "The additional wallet could not be linked.", "error");
      } finally {
        setBusy(false);
      }
      return;
    }
    if (button.dataset.linkedWalletUnlink === "true") {
      var linkedAddress = button.dataset.walletAddress || "";
      var linkedChainId = Number(button.dataset.walletChainId);
      setBusy(true);
      try {
        await unlinkAdditionalWallet(linkedAddress, linkedChainId);
      } catch (error) {
        showLinkedWalletFeedback(error.message || "The additional wallet could not be unlinked.", "error");
      } finally {
        setBusy(false);
      }
      return;
    }
    if (button.id === "acknowledge-admin-revocation") {
      var noticeId = button.getAttribute("data-notice-id");
      setBusy(true);
      try {
        accountState = await requestJson("/api/account/administrator-notice/acknowledge", { noticeId: noticeId });
        syncAccountButton();
        renderAccountDashboard();
      } catch (error) {
        var noticeFeedback = document.getElementById("admin-revocation-notice-feedback");
        if (noticeFeedback) noticeFeedback.textContent = error.message || "The administrator notice could not be acknowledged.";
      } finally {
        setBusy(false);
      }
      return;
    }
    if (button.hasAttribute("data-avatar-id")) {
      var requestedAvatar = button.getAttribute("data-avatar-id");
      if (!Object.prototype.hasOwnProperty.call(avatarOptions, requestedAvatar)) return;
      setBusy(true);
      try {
        accountState = await requestJson("/api/account/avatar", { avatarId: requestedAvatar });
        syncAccountButton();
        renderAccountDashboard();
        var avatarFeedback = document.getElementById("account-avatar-feedback");
        if (avatarFeedback) avatarFeedback.textContent = "Avatar updated for this AstroCrown account.";
        var selectedAvatar = dashboardContent.querySelector('#account-avatar-picker [data-avatar-id="' + requestedAvatar + '"]');
        if (selectedAvatar) selectedAvatar.focus();
      } catch (error) {
        var avatarFeedbackOnError = document.getElementById("account-avatar-feedback");
        if (avatarFeedbackOnError) avatarFeedbackOnError.textContent = error.message || "The avatar could not be updated.";
      } finally {
        setBusy(false);
      }
      return;
    }
    if (button.id !== "account-signout") return;
    if (!window.confirm(
      "Disconnect your permanent owner wallet from this AstroCrown session and log out? " +
      "Your account will remain bound to this exact owner wallet. To sign in again, you must reconnect and authenticate with the same owner wallet. " +
      "Additional linked wallets cannot replace it or restore account access. This only ends your AstroCrown session; it does not delete your account or change the browser wallet’s permissions for other websites."
    )) return;
    setBusy(true);
    try {
      await requestJson("/api/account/logout", {});
      accountState = { authenticated: false };
      await refreshStatus();
      mode = "signin";
      if (dialog.open) closeDialog();
      clearAccountRoute();
    } catch (error) {
      var message = document.getElementById("account-dashboard-content");
      if (message) {
        var notice = document.createElement("p");
        notice.className = "account-dashboard-notice";
        notice.setAttribute("role", "status");
        notice.textContent = error.message || "Sign-out could not be completed.";
        message.prepend(notice);
      }
    } finally {
      setBusy(false);
    }
  });


  if (settingsContent) {
    settingsContent.addEventListener("click", async function (event) {
      var button = event.target.closest("button[data-avatar-id]");
      if (!button || busy) return;
      var requestedAvatar = button.getAttribute("data-avatar-id");
      if (!Object.prototype.hasOwnProperty.call(avatarOptions, requestedAvatar)) return;
      setBusy(true);
      try {
        accountState = await requestJson("/api/account/avatar", { avatarId: requestedAvatar });
        syncAccountButton();
        renderAccountSettings();
        var avatarFeedback = document.getElementById("account-settings-avatar-feedback");
        if (avatarFeedback) avatarFeedback.textContent = "Avatar updated for this AstroCrown account.";
        var selectedAvatar = settingsContent.querySelector('#account-settings-avatar-picker [data-avatar-id="' + requestedAvatar + '"]');
        if (selectedAvatar) selectedAvatar.focus();
      } catch (error) {
        var avatarFeedbackOnError = document.getElementById("account-settings-avatar-feedback");
        if (avatarFeedbackOnError) avatarFeedbackOnError.textContent = error.message || "The avatar could not be updated.";
      } finally {
        setBusy(false);
      }
    });

    settingsContent.addEventListener("submit", async function (event) {
      var form = event.target.closest("#account-profile-settings-form");
      if (!form || busy) return;
      event.preventDefault();
      var handle = document.getElementById("profile-public-handle");
      var displayName = document.getElementById("profile-display-name");
      var biography = document.getElementById("profile-biography");
      var representation = document.getElementById("profile-representation");
      var feedback = document.getElementById("account-profile-settings-feedback");
      var payload = {
        publicHandle: handle ? handle.value : "",
        displayName: displayName ? displayName.value : "",
        biography: biography ? biography.value : "",
        profileRepresentation: representation ? representation.value : "unspecified"
      };
      setBusy(true);
      if (feedback) feedback.textContent = "Saving your private Profile & identity settings…";
      try {
        accountState = await requestJson("/api/account/profile-settings", payload);
        syncAccountButton();
        renderAccountSettings();
        var savedFeedback = document.getElementById("account-profile-settings-feedback");
        if (savedFeedback) savedFeedback.textContent = "Saved. Your profile has not been published.";
      } catch (error) {
        if (feedback) feedback.textContent = error.message || "Your profile settings could not be saved.";
      } finally {
        setBusy(false);
      }
    });
  }

  adminDashboardContent.addEventListener("click", async function (event) {
    var button = event.target.closest("button");
    if (!button || busy) return;
    if (button.dataset.adminWalletRevoke === "true") {
      var walletAddress = button.dataset.walletAddress || "";
      var walletChainId = Number(button.dataset.walletChainId);
      if (!/^0x[0-9a-f]{40}$/i.test(walletAddress) ||
          !Number.isSafeInteger(walletChainId) || walletChainId <= 0) {
        return;
      }
      if (!window.confirm(
        "Revoke this administrator wallet? It will no longer authorize Administrator access. " +
        "The ordinary account remains active. You must keep at least one other enrolled wallet."
      )) return;
      setBusy(true);
      try {
        var walletRevocation = await requestJson("/api/admin/wallet-revoke", {
          address: walletAddress,
          chainId: walletChainId
        });
        accountState = walletRevocation;
        syncAccountButton();
        if (walletRevocation.adminSessionAuthorized === true) {
          var remainingWallets = await requestJson("/api/admin/wallet-options");
          renderAdminDashboard(walletRevocation, remainingWallets);
        } else {
          window.location.hash = "account";
        }
      } catch (error) {
        var walletFeedback = document.getElementById("admin-wallet-enrollment-feedback");
        if (walletFeedback) walletFeedback.textContent =
          error.message || "The administrator wallet could not be revoked.";
      } finally {
        setBusy(false);
      }
      return;
    }
    if (button.id === "admin-communication-send") {
      var recipientInput = document.getElementById("admin-communication-recipient");
      var sectionInput = document.getElementById("admin-communication-section");
      var subjectInput = document.getElementById("admin-communication-subject");
      var bodyInput = document.getElementById("admin-communication-body");
      var communicationFeedback = document.getElementById("admin-communication-feedback");
      var recipientIdentifier = recipientInput ? recipientInput.value.trim().toUpperCase() : "";
      var section = sectionInput ? sectionInput.value : "";
      var subject = subjectInput ? subjectInput.value.trim() : "";
      var messageBody = bodyInput ? bodyInput.value.trim() : "";
      if (!/^AC-[A-F0-9]{10}$/.test(recipientIdentifier) || !["alerts", "messages"].includes(section) ||
          !subject || subject.length > 120 || !messageBody || messageBody.length > 4000) {
        if (communicationFeedback) communicationFeedback.textContent =
          "Enter a valid AC- recipient identifier, choose Alerts or Messages, and provide a subject and message within the stated limits.";
        return;
      }
      setBusy(true);
      try {
        var sent = await requestJson("/api/admin/communications/send", {
          accountIdentifier: recipientIdentifier,
          section: section,
          subject: subject,
          body: messageBody
        });
        if (recipientInput) recipientInput.value = "";
        if (subjectInput) subjectInput.value = "";
        if (bodyInput) bodyInput.value = "";
        if (communicationFeedback) communicationFeedback.textContent =
          "Delivered to " + sent.recipientAccountIdentifier + " in " + (section === "alerts" ? "Alerts" : "Messages") + ".";
      } catch (error) {
        if (communicationFeedback) communicationFeedback.textContent =
          error.message || "The communication could not be sent.";
      } finally {
        setBusy(false);
      }
      return;
    }
    if (button.id === "admin-role-grant") {
      var grantIdentifierInput = document.getElementById("admin-role-grant-account-identifier");
      var grantReasonInput = document.getElementById("admin-role-grant-reason");
      var grantFeedback = document.getElementById("admin-role-grant-feedback");
      var grantAccountIdentifier = grantIdentifierInput ? grantIdentifierInput.value.trim().toUpperCase() : "";
      var grantReason = grantReasonInput ? grantReasonInput.value.trim() : "";
      var delegatedPermissions = Array.prototype.map.call(
        adminDashboardContent.querySelectorAll('input[name="admin-role-permission"]:checked'),
        function (input) { return input.value; }
      );
      if (!/^AC-[A-F0-9]{10}$/.test(grantAccountIdentifier) || !grantReason || grantReason.length < 12) {
        if (grantFeedback) grantFeedback.textContent = "Enter the member's AC- account identifier and a clear reason of at least 12 characters.";
        return;
      }
      setBusy(true);
      try {
        var grantResult = await requestJson("/api/admin/roles/grant", {
          accountIdentifier: grantAccountIdentifier,
          reason: grantReason,
          permissions: delegatedPermissions
        });
        if (grantIdentifierInput) grantIdentifierInput.value = "";
        if (grantReasonInput) grantReasonInput.value = "";
        adminDashboardContent.querySelectorAll('input[name="admin-role-permission"]').forEach(function (input) {
          input.checked = false;
        });
        if (grantFeedback) grantFeedback.textContent = grantResult.message || "The existing account was granted the administrator role.";
      } catch (error) {
        if (grantFeedback) grantFeedback.textContent = error.message || "The administrator role could not be granted.";
      } finally {
        setBusy(false);
      }
      return;
    }
    if (button.id === "admin-role-revoke") {
      var revokeIdentifierInput = document.getElementById("admin-role-revoke-account-identifier");
      var revokeReasonInput = document.getElementById("admin-role-revoke-reason");
      var revokeFeedback = document.getElementById("admin-role-revoke-feedback");
      var revokeAccountIdentifier = revokeIdentifierInput ? revokeIdentifierInput.value.trim().toUpperCase() : "";
      var revokeReason = revokeReasonInput ? revokeReasonInput.value.trim() : "";
      if (!/^AC-[A-F0-9]{10}$/.test(revokeAccountIdentifier) || !revokeReason || revokeReason.length < 12) {
        if (revokeFeedback) revokeFeedback.textContent = "Enter the administrator's AC- account identifier and a clear reason of at least 12 characters.";
        return;
      }
      setBusy(true);
      try {
        var revokeResult = await requestJson("/api/admin/roles/revoke", {
          accountIdentifier: revokeAccountIdentifier,
          reason: revokeReason
        });
        if (revokeIdentifierInput) revokeIdentifierInput.value = "";
        if (revokeReasonInput) revokeReasonInput.value = "";
        if (revokeFeedback) revokeFeedback.textContent = revokeResult.message || "Administrator access was revoked.";
      } catch (error) {
        if (revokeFeedback) revokeFeedback.textContent = error.message || "Administrator access could not be revoked.";
      } finally {
        setBusy(false);
      }
      return;
    }
    if (button.id === "admin-return-account") {
      window.location.hash = "account";
      return;
    }
    if (button.id === "admin-add-wallet") {
      document.dispatchEvent(new CustomEvent("astrocrown:request-admin-wallet-enrollment"));
      return;
    }
    if (button.id !== "admin-end-access") return;
    setBusy(true);
    try {
      accountState = await requestJson("/api/admin/wallet-logout", {});
      syncAccountButton();
      window.location.hash = "account";
    } catch (_error) {
      var notice = document.createElement("p");
      notice.className = "account-dashboard-notice";
      notice.setAttribute("role", "status");
      notice.textContent = "Administrator access could not be ended by the server. Leave this console and sign out if the issue persists.";
      adminDashboardContent.prepend(notice);
    } finally {
      setBusy(false);
    }
  });

  document.addEventListener("astrocrown:admin-wallet-enrolled", function () {
    pendingAdminWalletMessage = "The additional administrator wallet was enrolled successfully. For safety, the previous administrator step-up was ended; verify one of the registered wallets again when you next open the administrator console.";
  });

  // The MetaMask fox gently follows pointer movement. Only its logo wrapper moves.
  // Touch and reduced-motion users retain a stable, enlarged logo.
  var reducedWalletMotion = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!reducedWalletMotion) {
    document.addEventListener("pointermove", function (event) {
      if (event.pointerType === "touch") return;
      var element = event.target && event.target.nodeType === 1 ? event.target : event.target && event.target.parentElement;
      var card = element && typeof element.closest === "function" ? element.closest(".account-wallet-card") : null;
      if (!card) return;
      var logo = card.querySelector(".account-wallet-logo-follow");
      if (!logo) return;
      var rect = card.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      var x = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width - 0.5) * 2));
      var y = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height - 0.5) * 2));
      logo.style.setProperty("--wallet-follow-x", (x * 5).toFixed(1) + "px");
      logo.style.setProperty("--wallet-follow-y", (y * 4).toFixed(1) + "px");
      logo.style.setProperty("--wallet-follow-rotate", (x * 1.8).toFixed(1) + "deg");
    }, { passive: true });
    document.addEventListener("pointerout", function (event) {
      var element = event.target && event.target.nodeType === 1 ? event.target : event.target && event.target.parentElement;
      var card = element && typeof element.closest === "function" ? element.closest(".account-wallet-card") : null;
      if (!card || (event.relatedTarget && card.contains(event.relatedTarget))) return;
      var logo = card.querySelector(".account-wallet-logo-follow");
      if (!logo) return;
      logo.style.setProperty("--wallet-follow-x", "0px");
      logo.style.setProperty("--wallet-follow-y", "0px");
      logo.style.setProperty("--wallet-follow-rotate", "0deg");
    }, true);
  }

  // Delegate the avatar action from the document so it remains functional
  // even if the header button's child markup is rebuilt during authentication.
  document.addEventListener("click", function (event) {
    var target = event.target && event.target.nodeType === 1 ? event.target : event.target && event.target.parentElement;
    var trigger = target && typeof target.closest === "function" ? target.closest("#open-account-dialog") : null;
    if (!trigger) return;
    if (accountState && accountState.authenticated === true) {
      if (accountMenu && !accountMenu.hidden) closeAccountMenu(false);
      else openAccountMenu();
    } else {
      openAccountDialog();
    }
  });
  document.addEventListener("astrocrown:open-wallet-dialog", openWalletDialog);
  if (accountMenu) {
    // Keep this menu click/keyboard driven. A hover-open handler can fire
    // before the avatar click handler and make that same click close the menu.
    accountMenu.addEventListener("focusout", function (event) {
      if (!accountMenu.contains(event.relatedTarget) &&
          !(openButton && openButton.contains(event.relatedTarget))) closeAccountMenu(false);
    });
    accountMenu.addEventListener("click", async function (event) {
      var action = event.target.closest("[data-account-menu-action]");
      if (!action) return;
      if (action.dataset.accountMenuAction === "personal-profile") {
        closeAccountMenu(false);
        window.location.hash = "personal-profile";
      } else if (action.dataset.accountMenuAction === "environment-standard") {
        closeAccountMenu(false);
        if (!isStagingEnvironmentMenuAccount(accountState)) return;
        if (accountState.adminSessionAuthorized === true) {
          setBusy(true);
          try {
            accountState = await requestJson("/api/admin/wallet-logout", {});
            syncAccountButton();
          } catch (_error) {
            pendingAdminWalletMessage =
              "The Standard environment opened, but the server could not confirm that the temporary administrator wallet session ended. It remains time-limited; verify its status before performing further administrator work.";
          } finally {
            setBusy(false);
          }
        }
        if (window.location.hash === "#account") await showAccountDashboard();
        else window.location.hash = "account";
      } else if (action.dataset.accountMenuAction === "environment-administration") {
        closeAccountMenu(false);
        if (!isStagingEnvironmentMenuAccount(accountState)) return;
        if (accountState.adminRoleAssigned === true && accountState.adminDashboardEntryAllowed === true) {
          document.dispatchEvent(new CustomEvent("astrocrown:request-admin-wallet-access"));
        } else {
          // Route to the restricted Administration landing page without requesting a wallet.
          window.location.hash = "admin";
        }
      } else if (action.dataset.accountMenuAction === "profile") {
        closeAccountMenu(false);
        navigateToAccount();
      } else if (action.dataset.accountMenuAction === "settings") {
        closeAccountMenu(false);
        window.location.hash = "settings";
      } else if (action.dataset.accountMenuAction === "new-workspace") {
        var newWorkspaceUrl = new URL(window.location.href);
        newWorkspaceUrl.hash = "";
        newWorkspaceUrl.searchParams.set("astrocrown_new_workspace", "1");
        action.href = newWorkspaceUrl.toString();
        closeAccountMenu(false);
      } else if (action.dataset.accountMenuAction === "signout") {
        signOutAccount();
      }
    });
    accountMenu.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeAccountMenu(true);
        return;
      }
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      var items = Array.prototype.slice.call(accountMenu.querySelectorAll('[role="menuitem"]:not([disabled])'))
        .filter(function (item) { return !item.closest("[hidden]"); });
      if (!items.length) return;
      event.preventDefault();
      var current = items.indexOf(document.activeElement);
      var offset = event.key === "ArrowDown" ? 1 : -1;
      items[(current + offset + items.length) % items.length].focus();
    });
  }
  document.addEventListener("click", function (event) {
    if (accountMenu && !accountMenu.hidden &&
        !event.target.closest(".account-menu-slot")) closeAccountMenu(false);
  });
  if (communicationsButton) {
    communicationsButton.addEventListener("click", function () {
      window.location.hash = "communications";
    });
  }
  closeButton.addEventListener("click", closeDialog);
  dialog.addEventListener("close", function () {
    showFeedback("", "");
    if (focusBeforeOpen && typeof focusBeforeOpen.focus === "function") focusBeforeOpen.focus();
  });
  dialog.addEventListener("click", function (event) {
    if (event.target === dialog) closeDialog();
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && dialog.open) closeDialog();
  });
  window.addEventListener("hashchange", handleRouteChange);

  refreshStatus().then(function (status) {
    if (window.location.hash === "#account") {
      if (status.authenticated) showAccountDashboard();
      else clearAccountRoute();
    } else if (window.location.hash === "#settings") {
      if (status.authenticated) showAccountSettingsPage();
      else clearAccountRoute();
    } else if (window.location.hash === "#communications") {
      if (status.authenticated) showCommunicationsPage();
      else clearAccountRoute();
    } else if (window.location.hash === "#token-studio-development") {
      showTokenStudioDevelopmentPage();
    } else {
      // An authenticated visitor returns to Market Discovery. Account Profile
      // is opened deliberately from the Account avatar menu.
      showHomepage();
    }
  });
}());

