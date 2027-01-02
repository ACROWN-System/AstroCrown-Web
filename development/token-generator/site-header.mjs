/**
 * Small shared-site navigation controller for the Token Studio header.
 *
 * Account and Wallet dialogs remain owned by the existing Account runtime.
 * This module only handles the canonical navigation dropdowns and bridges the
 * Wallet button to those existing Account events.
 */
export function initializeSharedSiteHeader({
  documentObject = globalThis.document,
  windowObject = globalThis.window,
} = {}) {
  if (!documentObject || typeof documentObject.addEventListener !== "function") {
    throw new TypeError("A document is required to initialize the shared site header.");
  }

  function closeAllMenus(except = null) {
    for (const slot of documentObject.querySelectorAll(".site-header .menu-slot.is-open")) {
      if (except && slot.contains(except)) continue;
      slot.classList.remove("is-open");
      const trigger = slot.querySelector("[data-menu]");
      if (trigger) trigger.setAttribute("aria-expanded", "false");
    }
  }

  function dispatch(name) {
    const EventConstructor = windowObject?.CustomEvent || globalThis.CustomEvent;
    if (typeof EventConstructor !== "function") return;
    documentObject.dispatchEvent(new EventConstructor(name));
  }

  function handleClick(event) {
    const target = event.target;
    if (!target || typeof target.closest !== "function") return;

    const trigger = target.closest(".site-header [data-menu]");
    if (trigger) {
      event.preventDefault();
      if (trigger.id === "wallet-connect-trigger") {
        closeAllMenus();
        if (documentObject.documentElement?.getAttribute("data-admin-wallet-connect-pending") === "true") {
          dispatch("astrocrown:header-wallet-connect");
        } else {
          dispatch("astrocrown:open-wallet-dialog");
        }
        return;
      }
      const slot = trigger.closest(".menu-slot");
      if (!slot) return;
      const willOpen = !slot.classList.contains("is-open");
      closeAllMenus(slot);
      slot.classList.toggle("is-open", willOpen);
      trigger.setAttribute("aria-expanded", willOpen ? "true" : "false");
      return;
    }

    if (target.closest(".site-header .nav-panel a, .site-header .control-panel a")) {
      closeAllMenus();
      return;
    }
    if (!target.closest(".site-header .menu-slot")) closeAllMenus();
  }

  function handleKeydown(event) {
    if (event.key !== "Escape") return;
    const openSlot = documentObject.querySelector(".site-header .menu-slot.is-open");
    const trigger = openSlot?.querySelector("[data-menu]");
    if (openSlot) {
      closeAllMenus();
      trigger?.focus();
    }
  }

  function handleAdminWalletState(event) {
    const status = documentObject.getElementById("wallet-menu-status");
    const note = documentObject.getElementById("wallet-menu-note");
    const trigger = documentObject.getElementById("wallet-connect-trigger");
    const state = event?.detail?.state || "idle";
    if (!status || !note || !trigger) return;
    if (state === "waiting") {
      status.textContent = "Administrator verification requested";
      note.textContent = "Use Connect administrator wallet in the request panel, or Wallet in this header. Only a registered administrator wallet can complete the account's separate proof-of-control check. No transaction or balance is required.";
      trigger.setAttribute("aria-label", "Connect wallet for administrator verification");
    } else if (state === "connected") {
      status.textContent = "Connected for administrator verification";
      note.textContent = "The wallet is being used only to prove control for this administrator request. Review each exact message before signing. No transaction will be submitted.";
      trigger.setAttribute("aria-label", "Wallet connected for administrator verification");
    } else {
      status.textContent = "Available on request";
      note.textContent = "The Wallet button opens the shared AstroCrown Wallet account dialog. Administrator verification is a separate, explicit action.";
      trigger.setAttribute("aria-label", "Connect your wallet");
    }
  }

  documentObject.addEventListener("click", handleClick);
  documentObject.addEventListener("keydown", handleKeydown);
  documentObject.addEventListener("astrocrown:admin-wallet-connect-state", handleAdminWalletState);

  return function disposeSharedSiteHeader() {
    documentObject.removeEventListener("click", handleClick);
    documentObject.removeEventListener("keydown", handleKeydown);
    documentObject.removeEventListener("astrocrown:admin-wallet-connect-state", handleAdminWalletState);
  };
}
