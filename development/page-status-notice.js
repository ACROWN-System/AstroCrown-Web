(function () {
  "use strict";

  var dialog = document.querySelector("[data-page-status-dialog]");
  if (!dialog) return;

  var checkbox = dialog.querySelector("[data-page-status-ack]");
  var continueButton = dialog.querySelector("[data-page-status-continue]");
  var feedback = dialog.querySelector("[data-page-status-feedback]");
  var initialContinueLabel = continueButton ? (continueButton.textContent || "Continue") : "Continue";
  var configNode = document.getElementById("astro-page-status-config");
  var pageIdMeta = document.querySelector('meta[name="astro-page-id"]');
  var pageVersionMeta = document.querySelector('meta[name="astro-page-notice-version"]');
  var environmentMeta = document.querySelector('meta[name="astro-page-environment"]');
  var stagingVersionMeta = document.querySelector('meta[name="astro-staging-ack-version"]');
  var accountRuntimeMeta = document.querySelector('meta[name="astro-account-runtime"]');
  var genesisRuntimeMeta = document.querySelector('meta[name="astro-supporter-runtime"]');

  function focusNoticeTitle() {
    var title = dialog.querySelector("#page-status-title");
    if (!title) return;
    try {
      title.focus({ preventScroll: true });
    } catch {
      title.focus();
    }
    dialog.scrollTop = 0;
  }

  function openModal() {
    if (typeof dialog.showModal === "function") {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
      dialog.setAttribute("aria-modal", "true");
    }
    focusNoticeTitle();
  }

  function failClosed(reason) {
    var title = dialog.querySelector("#page-status-title");
    var intro = dialog.querySelector("#page-status-intro");
    var ackLabel = dialog.querySelector(".page-status-ack");
    if (title) title.textContent = "Page status cannot be verified";
    if (intro) intro.textContent = "This page is blocked because its approved status notice is missing, outdated or inconsistent with the page configuration.";
    if (ackLabel) ackLabel.hidden = true;
    if (continueButton) continueButton.hidden = true;
    if (feedback) {
      feedback.hidden = false;
      feedback.textContent = reason || "The notice configuration could not be verified. Leave this page and return to a known AstroCrown page.";
    }
    var leave = dialog.querySelector(".page-status-leave");
    if (leave) leave.textContent = "Leave this page";
    var failSafe = document.querySelector(".page-status-failsafe");
    if (failSafe) failSafe.hidden = true;
    openModal();
  }

  function validDate(value) {
    return typeof value === "string" && /^20\d\d-\d\d-\d\d$/.test(value) &&
      !Number.isNaN(Date.parse(value + "T00:00:00Z"));
  }

  try {
    if (!configNode || !pageIdMeta || !pageVersionMeta || !environmentMeta || !stagingVersionMeta) {
      throw new Error("Required page-status metadata or configuration is missing.");
    }
    var config = JSON.parse(configNode.textContent || "");
    if (!config || config.schemaVersion !== 1 ||
        typeof config.pageId !== "string" ||
        config.pageId !== pageIdMeta.content ||
        config.noticeVersion !== pageVersionMeta.content ||
        config.stagingNoticeVersion !== stagingVersionMeta.content ||
        !["DEVELOPMENT", "STAGING", "PRODUCTION"].includes(config.environment) ||
        config.environment !== environmentMeta.content ||
        !["UNDER_DEVELOPMENT", "OPERATIONAL", "READ_ONLY", "TEST_ONLY", "TEMPORARILY_UNAVAILABLE"].includes(config.readinessState) ||
        !["AVAILABLE_BEFORE_LAUNCH", "PRE_LAUNCH_INFORMATION_ONLY", "LAUNCH_GATED", "POST_LAUNCH_ONLY", "NOT_APPLICABLE"].includes(config.launchRelationshipState) ||
        !validDate(config.effectiveDate) ||
        !validDate(config.lastVerified) ||
        !config.sourceOfTruth || !config.audience || !config.lastVerificationScope ||
        !Array.isArray(config.availableActions) ||
        !Array.isArray(config.restrictedActions) ||
        !Array.isArray(config.actionCapabilities) || config.actionCapabilities.length === 0 ||
        config.actionCapabilities.some(function (action) {
          return !action || typeof action.id !== "string" || !action.id ||
            typeof action.label !== "string" || !action.label ||
            typeof action.detail !== "string" || !action.detail ||
            !["ENABLED", "DISABLED", "TEST_ONLY", "READ_ONLY", "NOT_YET_AVAILABLE"].includes(action.state);
        }) ||
        !config.noticeTitle || !config.noticeIntro ||
        !config.acknowledgementText || !config.warningText) {
      throw new Error("The page-status configuration is invalid or does not match its notice version.");
    }

    var isWorkerStaging = config.environment === "STAGING";
    if (isWorkerStaging) {
      var hasStagingRuntime = Boolean(
        (accountRuntimeMeta && accountRuntimeMeta.content === "worker-staging") ||
        (genesisRuntimeMeta && genesisRuntimeMeta.content === "worker-staging")
      );
      if (!hasStagingRuntime || window.location.protocol !== "https:") {
        throw new Error("The page claims STAGING but the qualified staging runtime marker is missing.");
      }
    } else if (config.environment === "PRODUCTION") {
      var hasProductionRuntime = Boolean(
        (accountRuntimeMeta && accountRuntimeMeta.content === "worker-production") ||
        (genesisRuntimeMeta && genesisRuntimeMeta.content === "worker-production")
      );
      if (!hasProductionRuntime || window.location.protocol !== "https:") {
        throw new Error("The page claims PRODUCTION but its approved production runtime marker is missing.");
      }
    } else if (
      (accountRuntimeMeta && accountRuntimeMeta.content !== "development") ||
      (genesisRuntimeMeta && genesisRuntimeMeta.content !== "development")
    ) {
      throw new Error("The page status says DEVELOPMENT while a runtime marker identifies another environment.");
    }

    var query = new URLSearchParams(window.location.search);
    var requestedRoute = query.get("route") || window.location.pathname;
    var destination = query.get("destination") || "";
    function normalizeRoute(value) {
      var route = String(value || "/").split("?")[0].split("#")[0];
      if (!route.startsWith("/")) route = "/" + route;
      route = route.replace(/\\/g, "/").replace(/\/{2,}/g, "/");
      return route.slice(0, 180);
    }
    function routeLabel(route) {
      var last = normalizeRoute(route).split("/").filter(Boolean).pop() || "AstroCrown";
      return last.replace(/[-_]+/g, " ").replace(/\b\w/g, function (letter) {
        return letter.toUpperCase();
      });
    }
    var normalizedRoute = normalizeRoute(requestedRoute);
    var destinationName = destination || routeLabel(normalizedRoute);
    var pageId = config.pageId === "future-destination"
      ? "future-destination:" + normalizedRoute.toLowerCase()
      : config.pageId;

    function setCopy(key, value) {
      var nodes = dialog.querySelectorAll('[data-page-status-copy="' + key + '"]');
      Array.prototype.forEach.call(nodes, function (node) { node.textContent = String(value); });
    }

    setCopy("noticeTitle", config.pageId === "future-destination"
      ? destinationName + " is coming soon" : config.noticeTitle);
    setCopy("noticeIntro", config.noticeIntro);
    setCopy("readinessLabel", config.readinessLabel);
    setCopy("readinessDescription", config.readinessDescription);
    setCopy("launchLabel", config.launchLabel);
    setCopy("launchDescription", config.launchDescription);
    var actionList = dialog.querySelector("[data-page-status-actions]");
    if (!actionList) throw new Error("The page-specific action availability list is missing.");
    actionList.textContent = "";
    config.actionCapabilities.forEach(function (action) {
      var item = document.createElement("li");
      var state = document.createElement("strong");
      var copy = document.createElement("span");
      var detail = document.createElement("small");
      var stateLabel = action.state.replace(/_/g, " ").replace("TEST ONLY", "TEST-ONLY").replace("NOT YET AVAILABLE", "NOT YET AVAILABLE");
      state.className = "page-status-action-state page-status-action-state-" + action.state.toLowerCase().replace(/_/g, "-");
      state.textContent = stateLabel;
      copy.className = "page-status-action-label";
      copy.textContent = action.label;
      detail.textContent = action.detail;
      item.appendChild(state);
      item.appendChild(copy);
      item.appendChild(detail);
      actionList.appendChild(item);
    });
    setCopy("warningTitle", config.warningTitle);
    setCopy("restrictedActions", config.restrictedActions.join(" "));
    setCopy("warningText", config.warningText);
    setCopy("walletInteraction", config.walletInteraction);
    setCopy("privacyText", config.privacyText);
    setCopy("acknowledgementText", config.acknowledgementText);

    var envLabel = dialog.querySelector("[data-page-status-environment]");
    if (envLabel) envLabel.textContent = config.environment + " · " +
      (config.environment === "DEVELOPMENT" ? "development build" :
       config.environment === "STAGING" ? "hosted non-production candidate" : "production service");
    var effective = dialog.querySelector("[data-page-status-effective]");
    if (effective) effective.textContent =
      "Effective " + config.effectiveDate + " · Notice " + config.noticeVersion +
      " · Source review " + config.lastVerified + " · " + config.lastVerificationScope;
    var ribbon = document.querySelector("[data-page-environment]");
    if (ribbon) ribbon.textContent = config.environment + " · PRE-LAUNCH · " +
      (config.pageId === "market-discovery" ? "ILLUSTRATIVE MARKET DATA" :
       config.pageId === "genesis-programme" ? "PAYMENT ACCEPTANCE DISABLED" : "COMING SOON");

    var destinationHeading = document.querySelector("[data-requested-destination]");
    if (destinationHeading && config.pageId === "future-destination") {
      destinationHeading.textContent = destinationName + " is coming soon";
      document.title = "AstroCrown · " + destinationName + " — Coming Soon";
    }
    var routeElement = document.querySelector("[data-requested-route]");
    if (routeElement) routeElement.textContent = normalizedRoute;

    var pageVersion = config.noticeVersion;
    var pageAckKey = "astrocrown:page-status:" + pageId + ":" + pageVersion;
    var stagingAckKey = "astrocrown:staging-status:" + config.stagingNoticeVersion;

    function sessionGet(key) {
      try { return window.sessionStorage.getItem(key); } catch (_error) { return null; }
    }
    function sessionSet(key, value) {
      try { window.sessionStorage.setItem(key, value); } catch (_error) { /* Re-prompt on next page load. */ }
    }
    function stagingAcknowledgementValid() {
      if (!isWorkerStaging) return true;
      var cached = null;
      try { cached = JSON.parse(sessionGet(stagingAckKey) || "null"); } catch (_error) { cached = null; }
      return Boolean(cached && cached.version === config.stagingNoticeVersion &&
        typeof cached.expiresAt === "string" &&
        Number.isFinite(Date.parse(cached.expiresAt)) &&
        Date.parse(cached.expiresAt) > Date.now() + 30000);
    }

    checkbox.checked = false;
    continueButton.disabled = true;
    var pageFailSafe = document.querySelector(".page-status-failsafe");
    if (pageFailSafe) pageFailSafe.hidden = true;
    document.documentElement.classList.remove("page-status-pending");

    function showFeedback(message) {
      if (!feedback) return;
      feedback.textContent = message;
      feedback.hidden = !message;
    }
    function closeModal() {
      if (typeof dialog.close === "function" && dialog.open) dialog.close();
      else dialog.removeAttribute("open");
    }

    checkbox.addEventListener("change", function () {
      continueButton.disabled = !checkbox.checked;
    });
    continueButton.addEventListener("click", async function () {
      if (!checkbox.checked || continueButton.disabled) return;
      continueButton.disabled = true;
      continueButton.textContent = "Confirming acknowledgement…";
      showFeedback("");
      try {
        if (isWorkerStaging && !stagingAcknowledgementValid()) {
          var response = await fetch("/api/staging/acknowledge", {
            method: "POST",
            credentials: "same-origin",
            cache: "no-store",
            headers: { "Accept": "application/json", "Content-Type": "application/json" },
            body: JSON.stringify({ noticeVersion: config.stagingNoticeVersion })
          });
          var result = await response.json();
          if (!response.ok || result.acknowledged !== true ||
              result.noticeVersion !== config.stagingNoticeVersion ||
              typeof result.expiresAt !== "string") {
            throw new Error(result.error || "The staging acknowledgement could not be verified.");
          }
          sessionSet(stagingAckKey, JSON.stringify({
            version: config.stagingNoticeVersion,
            expiresAt: result.expiresAt
          }));
        }
        sessionSet(pageAckKey, "acknowledged");
        closeModal();
      } catch (error) {
        showFeedback(error && error.message ? error.message :
          "The acknowledgement could not be confirmed. Restricted services remain unavailable.");
        continueButton.textContent = "Retry acknowledgement";
        continueButton.disabled = !checkbox.checked;
      }
    });
    dialog.addEventListener("cancel", function (event) {
      event.preventDefault();
      showFeedback("Please acknowledge this page notice or leave this page using the link below.");
    });
    dialog.addEventListener("click", function (event) {
      if (event.target === dialog) {
        event.preventDefault();
        showFeedback("Please acknowledge this page notice or leave this page using the link below.");
      }
    });
    document.addEventListener("click", function (event) {
      var link = event.target && event.target.closest
        ? event.target.closest('a[href="#page-status-notice"]') : null;
      if (!link) return;
      event.preventDefault();
      checkbox.checked = false;
      continueButton.disabled = true;
      continueButton.textContent = initialContinueLabel;
      if (feedback) feedback.hidden = true;
      openModal();
    });

    if (sessionGet(pageAckKey) !== "acknowledged" || !stagingAcknowledgementValid()) {
      openModal();
    }
  } catch (error) {
    failClosed(error && error.message ? error.message : "Page status configuration could not be verified.");
  }
}());