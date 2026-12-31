(function () {
  "use strict";

  var workspaceMatch = window.location.pathname.match(/^\/w\/([A-Za-z0-9_-]{22})\/development-workspace(?:\/|$)/);
  var workspacePrefix = workspaceMatch ? "/w/" + workspaceMatch[1] : "";
  var frame = document.getElementById("token-studio-frame");
  var errorPanel = document.getElementById("preview-error");
  var liveRegion = document.getElementById("workspace-live-region");
  var viewportLabel = document.getElementById("viewport-label");
  var device = document.getElementById("preview-device");
  var refreshButton = document.getElementById("refresh-preview");
  var openPreview = document.getElementById("open-preview");
  var viewportButtons = Array.from(document.querySelectorAll("[data-viewport]"));
  var previewLoaded = false;

  function showAccessError() {
    if (frame) frame.hidden = true;
    if (errorPanel) errorPanel.hidden = false;
    if (liveRegion) liveRegion.textContent = "Development workspace access is no longer authorized.";
  }

  function setViewport(value, announce) {
    if (!device || !["desktop", "tablet", "mobile"].includes(value)) return;
    device.dataset.viewport = value;
    viewportButtons.forEach(function (button) {
      var selected = button.dataset.viewport === value;
      button.setAttribute("aria-pressed", selected ? "true" : "false");
    });
    var labels = {
      desktop: "Desktop · responsive preview",
      tablet: "Tablet · 768 pixel viewport",
      mobile: "Mobile · 390 pixel viewport"
    };
    if (viewportLabel) viewportLabel.textContent = labels[value];
    if (announce && liveRegion) liveRegion.textContent = labels[value] + " selected.";
  }

  async function initialize() {
    if (!workspacePrefix || !frame || !errorPanel) {
      showAccessError();
      return;
    }
    try {
      var response = await fetch(workspacePrefix + "/api/development-workspace/status", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
        headers: { Accept: "application/json" }
      });
      if (!response.ok) throw new Error("Development workspace authorization is no longer active.");
      var state = await response.json();
      if (!state || state.authorized !== true || state.environment !== "staging" ||
          !Array.isArray(state.modules) || !state.modules.some(function (module) {
            return module && module.id === "token-studio";
          })) {
        throw new Error("The development workspace authorization response was invalid.");
      }
      var previewPath = workspacePrefix + "/token-generator/";
      errorPanel.hidden = true;
      frame.hidden = false;
      if (!previewLoaded) {
        frame.src = previewPath;
        previewLoaded = true;
      }
      if (openPreview) openPreview.href = previewPath;
      setViewport(device && device.dataset.viewport ? device.dataset.viewport : "desktop", false);
    } catch (_error) {
      showAccessError();
    }
  }

  viewportButtons.forEach(function (button) {
    button.addEventListener("click", function () {
      setViewport(button.dataset.viewport, true);
    });
  });

  if (refreshButton && frame) {
    refreshButton.addEventListener("click", function () {
      if (!frame.src) return;
      frame.src = frame.src;
      if (liveRegion) liveRegion.textContent = "Token Studio preview refreshed.";
    });
  }

  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") initialize();
  });

  initialize();
}());
