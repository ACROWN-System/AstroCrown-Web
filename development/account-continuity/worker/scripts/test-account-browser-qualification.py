#!/usr/bin/env python3
"""Real-browser qualification for the wallet-owned AstroCrown account flow.

Synthetic wallet keys are generated inside an ephemeral CI runner. The browser can target a local Wrangler Worker, a local Worker with disposable
remote D1, or the explicitly authorized live staging Worker. The live-staging
mode writes synthetic account fixtures only to the isolated staging D1.
The browser receives no Cloudflare credentials. No funded wallet, blockchain
transaction or external blockchain RPC is used by this test.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import traceback
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from eth_account import Account
from eth_account.messages import encode_defunct
from playwright.sync_api import sync_playwright


BASE_URL = "https://127.0.0.1:8787"
EXPECTED_ACCOUNT_ID = re.compile(r"^AC-[A-F0-9]{10}$")


def build_wallet_provider_script(wallets: list[dict[str, object]]) -> str:
    """Install isolated EIP-1193 test providers, including one multi-address wallet."""
    safe_wallets = json.dumps(
        [{
            "address": wallet["address"],
            "addresses": wallet.get("addresses") or [wallet["address"]],
            "brand": wallet["brand"],
        } for wallet in wallets]
    )
    return r"""
(() => {
  "use strict";
  const walletDefinitions = __WALLETS__;
  try {
    sessionStorage.setItem("astrocrown.wallet-session.v1", JSON.stringify([
      { connectionId: "legacy-wallet", providerId: "legacy", providerName: "Stale wallet",
        family: "evm", address: "0x0000000000000000000000000000000000000001",
        chainNamespace: "eip155", chainReference: "1" }
    ]));
    sessionStorage.setItem("astrocrown.wallet-session.active", "legacy-wallet");
  } catch (_error) {
    // Opaque or restricted documents may not expose sessionStorage.
  }
  window.__astroCrownTestRpcMethods = [];
  function makeProvider(definition, index) {
    const listeners = new Map();
    const providerPermissionKey = "astroCrownTest.walletPermission." + String(index);
    let siteConnected = false;
    try {
      siteConnected = localStorage.getItem(providerPermissionKey) === "true";
    } catch (_error) {
      // The synthetic extension keeps its permission state in this test tab.
    }
    function persistPermissionState() {
      try {
        localStorage.setItem(providerPermissionKey, siteConnected ? "true" : "false");
      } catch (_error) {
        // The fixture still works for the current document.
      }
    }
    const providerAccounts = () => Array.isArray(definition.addresses)
      ? definition.addresses.slice()
      : [definition.address];
    function emit(eventName, value) {
      const group = listeners.get(eventName);
      if (group) group.forEach((listener) => listener(value));
    }
    const provider = {
      isMetaMask: definition.brand === "MetaMask",
      isRabby: definition.brand === "Rabby",
      isConnected: () => siteConnected,
      on(eventName, listener) {
        if (!listeners.has(eventName)) listeners.set(eventName, new Set());
        listeners.get(eventName).add(listener);
        return provider;
      },
      removeListener(eventName, listener) {
        const group = listeners.get(eventName);
        if (group) group.delete(listener);
        return provider;
      },
      __setSiteConnected(value) {
        siteConnected = value === true;
        persistPermissionState();
        emit("accountsChanged", siteConnected ? providerAccounts() : []);
        if (!siteConnected) emit("disconnect", { code: 4900, message: "Synthetic site disconnection." });
        else emit("connect", { chainId: "0x1" });
      },
      async request(payload) {
        const method = payload && payload.method;
        const params = payload && Array.isArray(payload.params) ? payload.params : [];
        window.__astroCrownTestRpcMethods.push(String(method || ""));
        if (method === "wallet_requestPermissions") {
          return [{
            parentCapability: "eth_accounts",
            caveats: [{
              type: "restrictReturnedAccounts",
              value: providerAccounts()
            }]
          }];
        }
        if (method === "eth_accounts") {
          return siteConnected ? providerAccounts() : [];
        }
        if (method === "eth_requestAccounts") {
          siteConnected = true;
          persistPermissionState();
          emit("accountsChanged", providerAccounts());
          return providerAccounts();
        }
        if (method === "eth_chainId") return "0x1";
        if (method === "net_version") return "1";
        if (method === "personal_sign") {
          const messageHex = params[0];
          const requestedAddress = params[1];
          if (typeof messageHex !== "string" || !/^0x(?:[0-9a-f]{2})+$/i.test(messageHex)) {
            throw Object.assign(new Error("The test wallet received a malformed personal_sign payload."), { code: -32602 });
          }
          if (typeof requestedAddress !== "string" ||
              !providerAccounts().some((address) => address.toLowerCase() === requestedAddress.toLowerCase())) {
            throw Object.assign(new Error("The test wallet was asked to sign for a different address."), { code: 4100 });
          }
          return window.__astroCrownTestSignMessage(requestedAddress, messageHex);
        }
        throw Object.assign(
          new Error("The isolated qualification wallet does not support " + String(method) + "."),
          { code: -32601 }
        );
      }
    };
    return provider;
  }
  const providers = walletDefinitions.map((definition, index) => makeProvider(definition, index));
  window.__astroCrownTestSetWalletConnected = (index, value) => {
    const provider = providers[index];
    if (!provider) throw new Error("Unknown synthetic wallet provider index.");
    provider.__setSiteConnected(value);
  };
  const aggregate = {
    providers,
    request(payload) {
      return providers[0].request(payload);
    }
  };
  Object.defineProperty(window, "ethereum", {
    configurable: true,
    enumerable: true,
    writable: false,
    value: aggregate
  });
})();
""".replace("__WALLETS__", safe_wallets)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base-url", default=BASE_URL)
    parser.add_argument("--environment", choices=("local", "remote-ephemeral", "live-staging"), default="local")
    parser.add_argument("--output-dir", required=True)
    args = parser.parse_args()

    if args.environment == "live-staging":
        target = urlparse(args.base_url)
        if (
            target.scheme != "https" or
            not re.fullmatch(
                r"astrocrown-account-staging-staging\.[a-z0-9-]+\.workers\.dev",
                target.netloc,
                flags=re.IGNORECASE,
            ) or
            target.path not in ("", "/") or target.query or target.fragment
        ):
            parser.error(
                "live-staging mode accepts only the HTTPS AstroCrown account staging Worker origin."
            )
        args.base_url = args.base_url.rstrip("/")

    output_dir = Path(args.output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    report: dict[str, Any] = {
        "test": "AstroCrown wallet-owned account browser qualification",
        "environment": (
            "deployed AstroCrown staging Worker with its isolated shared staging D1"
            if args.environment == "live-staging"
            else "ephemeral Cloudflare remote Worker preview with disposable remote D1"
            if args.environment == "remote-ephemeral"
            else "ephemeral local Wrangler Worker and local D1"
        ),
        "remote_cloudflare_access": args.environment in ("remote-ephemeral", "live-staging"),
        "shared_staging_database_access": args.environment == "live-staging",
        "synthetic_staging_accounts_created": 0,
        "test_account_retention": (
            "Any synthetic, unfunded test accounts successfully created in the staging-only D1 remain there and are not automatically deleted."
            if args.environment == "live-staging"
            else "No shared staging account records are created."
        ),
        "production_database_access": False,
        "funded_wallets": False,
        "blockchain_transactions": False,
        "steps": [],
        "result": "NOT_COMPLETED",
    }

    # Fresh ephemeral EVM identities are created for each workflow run.
    owner = Account.create()
    secondary = Account.create()
    secondary_alt = Account.create()
    workspace_owner = Account.create()
    wallets = [
        {"brand": "MetaMask", "address": owner.address, "private_key": owner.key.hex()},
        {
            "brand": "Rabby",
            "address": secondary.address,
            "addresses": [secondary.address, secondary_alt.address],
            "private_key": secondary.key.hex(),
        },
        {"brand": "Browser wallet", "address": workspace_owner.address, "private_key": workspace_owner.key.hex()},
    ]
    key_by_address = {
        wallet["address"].lower(): wallet["private_key"] for wallet in wallets
    }
    key_by_address[secondary_alt.address.lower()] = secondary_alt.key.hex()
    signing_events: list[str] = []
    browser_errors: list[str] = []

    def sign_message(address: str, message_hex: str) -> str:
        normalized = str(address).lower()
        private_key = key_by_address.get(normalized)
        if private_key is None:
            raise ValueError("The synthetic wallet was asked to sign for an unknown test address.")
        if not isinstance(message_hex, str) or not re.fullmatch(r"0x(?:[0-9a-fA-F]{2})+", message_hex):
            raise ValueError("The synthetic wallet received a malformed message.")
        message = bytes.fromhex(message_hex[2:]).decode("utf-8")
        signed = Account.sign_message(
            encode_defunct(text=message),
            private_key=private_key,
        )
        signing_events.append(normalized)
        return "0x" + bytes(signed.signature).hex()

    def record(step: str, **details: Any) -> None:
        entry = {"step": step}
        entry.update(details)
        report["steps"].append(entry)
        print("PASS:", step, flush=True)

    def acknowledge_workspace_notice(browser_page: Any) -> None:
        notice = browser_page.locator("[data-page-status-dialog]")
        notice.wait_for(state="visible", timeout=20000)
        assert notice.locator("[data-page-status-environment]").inner_text().startswith("STAGING"), (
            "A workspace did not show its own hosted-staging page-status notice."
        )
        notice.locator("[data-page-status-ack]").check()
        notice.locator("[data-page-status-continue]").click()
        browser_page.wait_for_function(
            "() => !document.querySelector('[data-page-status-dialog]').open",
            timeout=15000,
        )

    browser = None
    page = None
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(
                headless=True,
                args=["--no-sandbox", "--disable-dev-shm-usage"],
            )
            context = browser.new_context(
                ignore_https_errors=True,
                viewport={"width": 1440, "height": 1000},
            )
            context.expose_function("__astroCrownTestSignMessage", sign_message)
            context.add_init_script(script=build_wallet_provider_script(wallets))
            context.add_init_script(
                script=r"""
(() => {
  window.__astroCrownWalletBrowserEvents = [];
  document.addEventListener("astrocrown:wallet-browser-connection-changed", (event) => {
    const detail = event.detail || {};
    window.__astroCrownWalletBrowserEvents.push({
      connectionScope: detail.connectionScope,
      durableAuthorizationsChanged: detail.durableAuthorizationsChanged,
      wallet: detail.wallet || null
    });
  });
})();
"""
            )
            page = context.new_page()
            page.on("pageerror", lambda error: browser_errors.append(str(error)))

            response = page.goto(args.base_url, wait_until="domcontentloaded", timeout=30000)
            assert response is not None and response.status == 200, (
                "The local Worker homepage did not return HTTP 200."
            )

            # The session panel remains attached to the sticky header, keeps its
            # copy/action row aligned, clears the news bar, and uses a two-part
            # fixed viewport frame that cannot intercept pointer input.
            session_geometry = page.evaluate("""() => {
              const root = document.documentElement;
              const header = document.querySelector(".site-header");
              const warning = document.getElementById("account-session-warning");
              const continueButton = document.getElementById("account-session-continue");
              const infoBar = document.querySelector(".info-bar-wrap");
              const warningCopy = warning && warning.querySelector(".account-session-warning-copy");
              if (!header || !warning || !continueButton || !infoBar || !warningCopy) return {found:false};
              const oldScroll = window.scrollY;
              const oldBehavior = root.style.scrollBehavior;
              const oldHidden = warning.hidden;
              const oldContinueHidden = continueButton.hidden;
              const frameStyle = document.createElement("style");
              frameStyle.textContent = "html::after { transition: none !important; border-color: rgba(229,72,77,.72) !important; }";
              document.head.appendChild(frameStyle);
              warning.hidden = false;
              continueButton.hidden = false;
              root.style.scrollBehavior = "auto";
              const sample = () => {
                const headerRect = header.getBoundingClientRect();
                const warningRect = warning.getBoundingClientRect();
                const infoBarRect = infoBar.getBoundingClientRect();
                const copyRect = warningCopy.getBoundingClientRect();
                const buttonRect = continueButton.getBoundingClientRect();
                const frame = getComputedStyle(root, "::after");
                return {
                  headerPosition: getComputedStyle(header).position,
                  headerTop: headerRect.top,
                  headerBottom: headerRect.bottom,
                  contentPaddingTop: getComputedStyle(document.querySelector(".page-shell")).paddingTop,
                  warningPosition: getComputedStyle(warning).position,
                  warningTop: warningRect.top,
                  warningToHeaderGap: warningRect.top - headerRect.bottom,
                  panelInfoBarGap: infoBarRect.top - warningRect.bottom,
                  panelCopyButtonCenterDelta: Math.abs(
                    (copyRect.top + copyRect.height / 2) - (buttonRect.top + buttonRect.height / 2)
                  ),
                  panelLeft: warningRect.left,
                  panelRight: warningRect.right,
                  viewportWidth: window.innerWidth,
                  panelBorderColor: getComputedStyle(warning).borderTopColor,
                  panelBorderWidth: getComputedStyle(warning).borderTopWidth,
                  framePosition: frame.position,
                  frameTop: frame.top,
                  frameRight: frame.right,
                  frameBottom: frame.bottom,
                  frameLeft: frame.left,
                  framePointerEvents: frame.pointerEvents,
                  frameBorderWidth: frame.borderTopWidth,
                  frameBorderStyle: frame.borderTopStyle,
                  frameBorderColor: frame.borderTopColor,
                  frameAnimationName: frame.animationName,
                  frameAnimationDuration: frame.animationDuration,
                  frameAnimationTimingFunction: frame.animationTimingFunction,
                  frameAnimationIterationCount: frame.animationIterationCount
                };
              };
              const before = sample();
              const scrollTarget = Math.min(360, Math.max(0, root.scrollHeight - window.innerHeight));
              window.scrollTo({top:scrollTarget, left:0, behavior:"instant"});
              const after = sample();
              window.scrollTo({top:oldScroll, left:0, behavior:"instant"});
              root.style.scrollBehavior = oldBehavior;
              frameStyle.remove();
              warning.hidden = oldHidden;
              continueButton.hidden = oldContinueHidden;
              return {found:true, scrollTarget, before, after};
            }""")
            check_scroll = (
                session_geometry.get("found") is True
                and session_geometry.get("scrollTarget", 0) > 0
                and (
                    -1 <= session_geometry["before"]["headerTop"] <= 40
                    and abs(session_geometry["after"]["headerTop"]) <= 1
                )
                and session_geometry["before"]["panelInfoBarGap"] >= 5
                and session_geometry["before"]["panelCopyButtonCenterDelta"] <= 2
                and session_geometry["before"]["contentPaddingTop"] == "8px"
                and all(
                    sample["headerPosition"] == "sticky"
                    and sample["warningPosition"] == "absolute"
                    and abs(sample["warningToHeaderGap"] - 3) <= 1
                    and sample["panelBorderColor"] == "rgba(0, 0, 0, 0)"
                    and sample["panelBorderWidth"] == "1px"
                    and sample["panelLeft"] >= 0
                    and sample["panelRight"] <= sample["viewportWidth"]
                    and sample["framePosition"] == "fixed"
                    and all(sample[key] == "2px" for key in ("frameTop", "frameRight", "frameBottom", "frameLeft"))
                    and sample["framePointerEvents"] == "none"
                    and sample["frameBorderWidth"] == "3px"
                    and sample["frameBorderStyle"] == "solid"
                    and "229" in sample["frameBorderColor"]
                    and "0.72" in sample["frameBorderColor"]
                    and sample["frameAnimationName"] == "astro-session-viewport-breathe"
                    and sample["frameAnimationDuration"] == "6s"
                    and sample["frameAnimationTimingFunction"] == "ease-in-out"
                    and sample["frameAnimationIterationCount"] == "infinite"
                    for sample in (session_geometry["before"], session_geometry["after"])
                )
            )
            assert check_scroll, (
                "Session warning geometry did not clear the news bar or preserve the fixed viewport frame: "
                + json.dumps(session_geometry, sort_keys=True)
            )
            record("Session panel stays aligned below the sticky header, clears the news bar, and the independent viewport frame stays fixed during scroll")

            responsive_session_geometry = []
            for viewport in ({"width":768,"height":1000}, {"width":390,"height":844}):
                page.set_viewport_size(viewport)
                geometry = page.evaluate("""() => {
                  const header = document.querySelector(".site-header");
                  const warning = document.getElementById("account-session-warning");
                  const continueButton = document.getElementById("account-session-continue");
                  const infoBar = document.querySelector(".info-bar-wrap");
                  const warningCopy = warning && warning.querySelector(".account-session-warning-copy");
                  if (!header || !warning || !continueButton || !infoBar || !warningCopy) return {found:false};
                  const oldHidden = warning.hidden;
                  const oldContinueHidden = continueButton.hidden;
                  warning.hidden = false;
                  continueButton.hidden = false;
                  const panelRect = warning.getBoundingClientRect();
                  const infoBarRect = infoBar.getBoundingClientRect();
                  const copyRect = warningCopy.getBoundingClientRect();
                  const buttonRect = continueButton.getBoundingClientRect();
                  const result = {
                    found:true,
                    width:window.innerWidth,
                    panelInfoBarGap:infoBarRect.top - panelRect.bottom,
                    copyButtonCenterDelta:Math.abs(
                      (copyRect.top + copyRect.height / 2) - (buttonRect.top + buttonRect.height / 2)
                    ),
                    panelWithinViewport:panelRect.left >= 0 && panelRect.right <= window.innerWidth,
                    contentPaddingTop:getComputedStyle(document.querySelector(".page-shell")).paddingTop
                  };
                  warning.hidden = oldHidden;
                  continueButton.hidden = oldContinueHidden;
                  return result;
                }""")
                responsive_session_geometry.append(geometry)
            page.set_viewport_size({"width":1440,"height":1000})
            responsive_ok = all(
                item.get("found") is True
                and item.get("panelInfoBarGap", -1) >= 5
                and item.get("copyButtonCenterDelta", 99) <= 2
                and item.get("panelWithinViewport") is True
                and item.get("contentPaddingTop") == ("22px" if item.get("width") == 768 else "24px")
                for item in responsive_session_geometry
            )
            assert responsive_ok, (
                "The session action row overlaps the news bar or leaves the viewport at tablet/mobile widths: "
                + json.dumps(responsive_session_geometry, sort_keys=True)
            )
            record("Session panel remains aligned and clears the news bar at tablet and mobile viewport widths", viewports=responsive_session_geometry)

            assert page.locator('meta[name="astro-account-runtime"]').get_attribute("content") == "worker-staging", (
                "The restricted staging site build did not include the account Worker runtime marker."
            )
            workspace_id = page.evaluate("() => sessionStorage.getItem('astrocrown.account.workspace.v1')")
            assert isinstance(workspace_id, str) and re.fullmatch(r"[A-Za-z0-9_-]{22}", workspace_id), (
                "The browser did not initialize a cryptographically random account workspace identifier."
            )
            legacy_wallet_storage = page.evaluate(
                """() => Object.keys(sessionStorage).filter((key) => key.startsWith("astrocrown.wallet-session."))"""
            )
            assert legacy_wallet_storage == [], (
                "Legacy Wallet-button connection records were not removed at application startup."
            )
            record("Browser opened with an independent workspace and no persisted wallet-connection history")

            # Confirm the page-specific safety notice and the server-side acknowledgement.
            notice = page.locator("[data-page-status-dialog]")
            notice.wait_for(state="visible", timeout=20000)
            assert notice.locator("[data-page-status-environment]").inner_text().startswith("STAGING"), (
                "The page-status dialog did not identify the hosted non-production candidate."
            )
            notice.locator("[data-page-status-ack]").check()
            notice.locator("[data-page-status-continue]").click()
            page.wait_for_function(
                "() => !document.querySelector('[data-page-status-dialog]').open",
                timeout=15000,
            )
            record("Page-specific notice acknowledged through the local Worker")

            # Wallet-only connection is independent from AstroCrown account ownership.
            wallet_signatures_before = len(signing_events)
            page.locator("#wallet-connect-trigger").click()
            wallet_dialog = page.locator("#account-dialog")
            wallet_dialog.wait_for(state="visible", timeout=10000)
            assert page.locator("#account-dialog-context").inner_text() == "Connect your wallet"
            wallet_agreement = page.locator("#wallet-connection-agreement-accepted")
            assert wallet_agreement.is_checked() is False, (
                "The Wallet agreement checkbox must start unchecked for each new connection flow."
            )
            wallet_dialog.locator(".wallet-add-section > summary").click()
            owner_card = page.locator(
                '.account-wallet-detected-card[data-wallet-provider-id="injected-0"]'
            )
            owner_card.wait_for(state="visible", timeout=15000)
            assert wallet_dialog.locator(".wallet-session-item").count() == 0, (
                "An extension permission that already exposes eth_accounts must not populate Connected wallets before the user completes AstroCrown's Wallet flow."
            )
            rpc_before_agreement = list(page.evaluate("window.__astroCrownTestRpcMethods || []"))
            owner_card.click()
            assert page.locator("#account-wallet-provider").input_value() == "injected-0", (
                "Selecting a detected wallet must select it without starting a connection."
            )
            assert page.locator("#wallet-only-connect-action").is_enabled(), (
                "The explicit Connect action must become available after selecting a detected wallet."
            )
            assert page.evaluate("window.__astroCrownTestRpcMethods || []") == rpc_before_agreement, (
                "Selecting a detected wallet must not contact the wallet provider."
            )
            page.locator("#wallet-only-connect-action").click()
            assert page.locator("#wallet-agreement-error").is_visible(), (
                "Wallet connection proceeded without the Wallet Terms and Privacy acknowledgement."
            )
            assert page.evaluate("window.__astroCrownTestRpcMethods || []") == rpc_before_agreement, (
                "A wallet provider was contacted before the Wallet agreement checkbox was checked."
            )
            wallet_agreement.check()
            try:
                with page.expect_response(
                    lambda response: "/api/wallet/connection/consent" in response.url,
                    timeout=15000,
                ) as wallet_consent_info:
                    page.locator("#wallet-only-connect-action").click()
                wallet_consent_response = wallet_consent_info.value
            except Exception:
                diagnostics = page.evaluate(
                    """() => ({
                      rpcMethods: window.__astroCrownTestRpcMethods || [],
                      selectedProvider: document.getElementById("account-wallet-provider")?.value || "",
                      selectedAddress: document.getElementById("account-wallet-account")?.value || "",
                      accountFieldHidden: document.getElementById("account-wallet-account")?.closest("label")?.hidden ?? true,
                      feedback: document.getElementById("account-feedback")?.textContent || "",
                      walletAgreementError: document.getElementById("wallet-agreement-error")?.textContent || "",
                      walletRows: document.querySelectorAll(".wallet-session-item").length,
                      walletStatusText: document.getElementById("wallet-session-count")?.textContent || ""
                    })"""
                )
                print("WALLET CONNECT DIAGNOSTICS:", json.dumps(diagnostics, sort_keys=True))
                print("BROWSER PAGE ERRORS:", json.dumps(browser_errors))
                raise
            wallet_consent = wallet_consent_response.json()
            assert wallet_consent_response.status == 200 and wallet_consent.get("accepted") is True
            assert wallet_consent.get("consentScope") == "wallet"
            assert wallet_consent.get("transactionAuthorized") is False
            assert wallet_consent.get("accountCreated") is False
            assert wallet_consent.get("accountLinked") is False
            assert len(signing_events) == wallet_signatures_before, (
                "Wallet-only connection unexpectedly requested an authentication signature."
            )
            wallet_status = page.evaluate(
                """async () => {
                  const response = await fetch("/w/" + sessionStorage.getItem("astrocrown.account.workspace.v1") + "/api/account/status", { credentials: "same-origin", cache: "no-store" });
                  return { status: response.status, body: await response.json() };
                }"""
            )
            assert wallet_status["status"] == 200 and wallet_status["body"].get("authenticated") is False, (
                "Wallet-only connection created or authenticated an AstroCrown account."
            )
            assert wallet_dialog.locator(".wallet-session-item").count() == 1
            connected_events = page.evaluate("window.__astroCrownWalletBrowserEvents || []")
            assert any(
                event
                and event.get("connectionScope") == "browser-session"
                and event.get("durableAuthorizationsChanged") is False
                and isinstance(event.get("wallet"), dict)
                for event in connected_events
            ), "A successful browser wallet connection must emit an explicitly browser-scoped event without changing durable authorizations."
            legacy_wallet_storage = page.evaluate(
                """() => Object.keys(sessionStorage).filter((key) =>
                  key === "astrocrown.wallet-session.v1" ||
                  key === "astrocrown.wallet-session.active"
                )"""
            )
            assert legacy_wallet_storage == [], "Obsolete wallet-session records were not removed."
            stored_wallet_sessions = page.evaluate(
                """() => JSON.parse(localStorage.getItem("astrocrown.wallet-session.v3") || "[]")"""
            )
            assert len(stored_wallet_sessions) == 1, (
                "A successful Wallet connection must retain one browser-persistent restoration record."
            )
            expected_wallet_fields = {
                "providerId", "providerKey", "providerName", "family", "familyLabel",
                "address", "chainNamespace", "chainReference"
            }
            assert set(stored_wallet_sessions[0]) == expected_wallet_fields, (
                "The persistent restoration record must contain only public connection metadata."
            )
            assert not any(
                re.search(r"private|secret|seed|mnemonic|signature|credential", key, re.I)
                for key in stored_wallet_sessions[0]
            ), "The wallet restoration record must never contain credentials or signatures."
            assert wallet_dialog.locator("#wallet-session-list button.wallet-session-item").count() == 0, (
                "Connected wallet status rows must not be interactive reconnect buttons."
            )
            assert wallet_agreement.is_checked() is False, (
                "The agreement checkbox was not reset after the first wallet connection."
            )

            # The success result must be clear, dismissible, and must not close
            # the Wallet dialog behind it.
            success_dialog = page.locator('dialog.account-result-dialog[data-kind="wallet-success"]')
            success_dialog.wait_for(state="visible", timeout=10000)
            assert page.locator("#account-result-dialog-title").inner_text() == "Wallet connected successfully"
            success_message = page.locator("#account-result-dialog-message").inner_text()
            assert "is now connected to AstroCrown for this browser session" in success_message
            assert "no AstroCrown account was created or linked" in success_message
            assert "no transaction or spending permission was authorized" in success_message
            success_dialog.get_by_role("button", name="Done", exact=True).click()
            success_dialog.wait_for(state="hidden", timeout=10000)
            assert wallet_dialog.is_visible(), "Dismissing the result popup must leave the Wallet dialog open."

            # A full page refresh must passively restore the same consented address
            # from this tab's session record. It must not repeat the permission request
            # or display the explicit-connect success dialog.
            page.reload(wait_until="domcontentloaded")
            page.locator("#wallet-connect-trigger").click()
            wallet_dialog.wait_for(state="visible", timeout=10000)
            page.wait_for_function(
                """() => document.querySelectorAll(".wallet-session-item").length === 1""",
                timeout=15000,
            )
            reload_rpc_methods = page.evaluate("window.__astroCrownTestRpcMethods || []")
            assert reload_rpc_methods and set(reload_rpc_methods).issubset({"eth_accounts", "eth_chainId"}), (
                "Restoration after reload must use only passive account/network reads."
            )
            assert "eth_requestAccounts" not in reload_rpc_methods, (
                "Page refresh unexpectedly requested wallet permission again."
            )
            assert not page.locator('dialog.account-result-dialog[data-kind="wallet-success"]').is_visible(), (
                "Automatic restoration must not interrupt the user with a connection success popup."
            )
            wallet_dialog.locator(".wallet-add-section > summary").click()
            record("A page refresh silently restores the exact previously connected wallet using passive reads only")

            # A separate tab in the same browser profile must recover the same
            # public identity record and revalidate the extension permission.
            second_tab = context.new_page()
            second_tab.on("pageerror", lambda error: browser_errors.append(str(error)))
            second_tab_response = second_tab.goto(args.base_url, wait_until="domcontentloaded", timeout=30000)
            assert second_tab_response is not None and second_tab_response.status == 200
            acknowledge_workspace_notice(second_tab)
            second_tab.locator("#wallet-connect-trigger").click()
            second_tab_wallet_dialog = second_tab.locator("#account-dialog")
            second_tab_wallet_dialog.wait_for(state="visible", timeout=10000)
            second_tab.wait_for_function(
                "() => document.querySelectorAll('.wallet-session-item').length === 1",
                timeout=15000,
            )
            assert not second_tab.locator('dialog.account-result-dialog[data-kind="wallet-success"]').is_visible()
            second_tab.close()
            record("A new tab silently restores the exact previously connected wallet from browser-persistent metadata")

            # The just-connected provider must become visibly unavailable in Add wallet.
            # Other detected providers remain selectable, and a synthetic delegated
            # click cannot bypass the disabled state.
            owner_card.wait_for(state="visible", timeout=10000)
            assert owner_card.is_disabled(), "The already-connected wallet choice was not disabled."
            assert "is-already-connected" in (owner_card.get_attribute("class") or "")
            assert owner_card.get_attribute("data-wallet-already-connected") == "true"
            assert owner_card.locator(".account-wallet-detected-status").inner_text() == "Already connected"
            disabled_cursor = owner_card.evaluate("(element) => getComputedStyle(element).cursor")
            assert "data:image/svg+xml" in disabled_cursor and "not-allowed" in disabled_cursor, (
                "The already-connected choice did not display the red prohibition cursor."
            )
            secondary_card = page.locator(
                '.account-wallet-detected-card[data-wallet-provider-id="injected-1"]'
            )
            secondary_card.wait_for(state="visible", timeout=10000)
            assert secondary_card.is_enabled(), "Connecting one provider must not disable another detected wallet."
            wallet_agreement.check()
            rpc_before_blocked_click = list(page.evaluate("window.__astroCrownTestRpcMethods || []"))
            page.evaluate("""() => {
              const button = document.querySelector('.account-wallet-detected-card[data-wallet-provider-id="injected-0"]');
              if (!button) throw new Error("The already-connected wallet card disappeared.");
              button.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
            }""")
            assert page.evaluate("window.__astroCrownTestRpcMethods || []") == rpc_before_blocked_click, (
                "A delegated click on an already-connected wallet reached the provider."
            )
            assert wallet_dialog.locator(".wallet-session-item").count() == 1

            record("The wallet success popup confirms the outcome and only the connected provider is disabled in Add wallet")

            # Simulate an AstroCrown-side consent-recording failure. It must show
            # a plain-language result popup and must not add the attempted wallet.
            def fail_wallet_consent_for_qualification(route):
                route.fulfill(
                    status=503,
                    content_type="application/json",
                    body=json.dumps({
                        "error": "Synthetic wallet consent service failure for qualification.",
                        "code": "QUALIFICATION_503",
                    }),
                )

            secondary_card.click()
            assert page.locator("#wallet-only-connect-action").is_enabled(), (
                "Selecting the second wallet must make the explicit Connect action available."
            )
            page.locator("#wallet-only-connect-action").click()
            address_selector = page.locator("#account-wallet-account")
            address_selector.wait_for(state="visible", timeout=10000)
            assert address_selector.locator("option").count() == 3, (
                "The multi-address wallet must expose both current addresses plus the placeholder."
            )
            rpc_before_address_selection = list(page.evaluate("window.__astroCrownTestRpcMethods || []"))
            address_selector.select_option(value=secondary.address)
            assert page.evaluate("window.__astroCrownTestRpcMethods || []") == rpc_before_address_selection, (
                "Choosing an address must not start the wallet connection or contact the provider again."
            )
            assert page.locator("#wallet-only-connect-action").is_enabled()
            page.route("**/api/wallet/connection/consent", fail_wallet_consent_for_qualification)
            with page.expect_response(
                lambda response: "/api/wallet/connection/consent" in response.url,
                timeout=15000,
            ) as failed_wallet_consent_info:
                page.locator("#wallet-only-connect-action").click()
            failed_wallet_consent_response = failed_wallet_consent_info.value
            assert failed_wallet_consent_response.status == 503
            failure_dialog = page.locator('dialog.account-result-dialog[data-kind="error"]')
            failure_dialog.wait_for(state="visible", timeout=10000)
            assert page.locator("#account-result-dialog-title").inner_text() == "Wallet connection not completed"
            failure_message = page.locator("#account-result-dialog-message").inner_text()
            assert "AstroCrown's account service encountered a problem while confirming the connection" in failure_message
            assert "This is a website-side failure" in failure_message
            technical_panel = failure_dialog.locator(".account-result-technical")
            assert technical_panel.is_visible()
            technical_panel.locator("summary").click()
            technical_text = failure_dialog.locator(".account-result-technical-copy").inner_text()
            assert "Error type: AccountServiceHttpError" in technical_text
            assert "Provider/server code: QUALIFICATION_503" in technical_text
            assert "HTTP status: 503" in technical_text
            assert "Synthetic wallet consent service failure for qualification." in technical_text
            assert wallet_dialog.locator(".wallet-session-item").count() == 1, (
                "A failed consent recording must not add the attempted wallet to the session list."
            )
            assert secondary_card.is_enabled(), "A failed attempt must not mark the wallet as already connected."
            failure_dialog.get_by_role("button", name="Close", exact=True).click()
            failure_dialog.wait_for(state="hidden", timeout=10000)
            page.unroute("**/api/wallet/connection/consent", fail_wallet_consent_for_qualification)
            record("A failed wallet connection shows a plain-language and technical result without adding a session wallet")

            # Retry after the simulated service failure. A successful retry is
            # recorded once, resets the consent checkbox and shows the success popup.
            with page.expect_response(
                lambda response: "/api/wallet/connection/consent" in response.url,
                timeout=15000,
            ) as second_wallet_consent_info:
                page.locator("#wallet-only-connect-action").click()
            second_wallet_consent_response = second_wallet_consent_info.value
            second_wallet_consent = second_wallet_consent_response.json()
            assert second_wallet_consent_response.status == 200
            assert second_wallet_consent.get("consentScope") == "wallet"
            assert wallet_dialog.locator(".wallet-session-item").count() == 2
            assert wallet_agreement.is_checked() is False, (
                "Adding another wallet did not reset the Wallet agreement checkbox."
            )
            assert len(signing_events) == wallet_signatures_before, (
                "Adding a Wallet-only address unexpectedly requested a signature."
            )
            second_success_dialog = page.locator('dialog.account-result-dialog[data-kind="wallet-success"]')
            second_success_dialog.wait_for(state="visible", timeout=10000)
            assert page.locator("#account-result-dialog-title").inner_text() == "Wallet connected successfully"
            second_success_dialog.get_by_role("button", name="Done", exact=True).click()
            second_success_dialog.wait_for(state="hidden", timeout=10000)
            assert secondary_card.is_disabled(), "A successfully connected second provider should now be disabled in Add wallet."
            record("A second wallet can be added after a failed attempt, with its own clear success popup")

            # Reopening must not reuse old visual verification; both existing
            # connections return only after fresh passive provider checks.
            rpc_before_popup_reopen = list(page.evaluate("window.__astroCrownTestRpcMethods || []"))
            page.locator("#account-dialog-close").click()
            wallet_dialog.wait_for(state="hidden", timeout=10000)
            page.locator("#wallet-connect-trigger").click()
            wallet_dialog.wait_for(state="visible", timeout=10000)
            assert wallet_dialog.locator(".wallet-session-item").count() == 0, (
                "A previous Connected display must not be reused before the popup's fresh verification."
            )
            page.wait_for_function(
                """() => document.querySelectorAll(".wallet-session-item").length === 2""",
                timeout=15000,
            )
            rpc_after_popup_reopen = list(page.evaluate("window.__astroCrownTestRpcMethods || []"))
            reopened_rpc_methods = rpc_after_popup_reopen[len(rpc_before_popup_reopen):]
            assert reopened_rpc_methods and set(reopened_rpc_methods).issubset({"eth_accounts", "eth_chainId"}), (
                "Reopening Connected wallets must perform only passive provider status reads."
            )
            assert "eth_requestAccounts" not in reopened_rpc_methods
            record("Reopening the Wallet popup hides old status until both connections pass fresh passive verification")

            # Disconnect the first wallet in the extension; status refresh must be passive.
            rpc_before_extension_disconnect = list(page.evaluate("window.__astroCrownTestRpcMethods || []"))
            page.evaluate("window.__astroCrownTestSetWalletConnected(0, false)")
            page.wait_for_function(
                """() => {
                  const rows = Array.from(document.querySelectorAll(".wallet-session-item"));
                  return rows.length === 1 && !rows[0].textContent.includes("MetaMask");
                }""",
                timeout=10000,
            )
            assert page.locator("#wallet-session-list button.wallet-session-item").count() == 0
            assert owner_card.is_enabled(), "A disconnected wallet must become selectable in Add wallet again."
            assert secondary_card.is_disabled(), "The still-connected wallet must remain protected from duplicate addition."
            rpc_after_extension_disconnect = list(page.evaluate("window.__astroCrownTestRpcMethods || []"))
            new_rpc_methods = rpc_after_extension_disconnect[len(rpc_before_extension_disconnect):]
            assert new_rpc_methods and set(new_rpc_methods).issubset({"eth_accounts", "eth_chainId"}), (
                "Disconnect status refresh must use passive account/network reads only."
            )
            assert "eth_requestAccounts" not in new_rpc_methods, (
                "A passive status refresh unexpectedly prompted the wallet to reconnect."
            )
            record("Disconnecting one extension removes it from Connected wallets while retaining only the still-verified connection")

            # When the same previously authorized address becomes readable again,
            # the provider event silently restores it without requesting permission.
            rpc_before_wallet_unlock = list(page.evaluate("window.__astroCrownTestRpcMethods || []"))
            page.evaluate("window.__astroCrownTestSetWalletConnected(0, true)")
            page.wait_for_function(
                """() => {
                  const rows = Array.from(document.querySelectorAll(".wallet-session-item"));
                  return rows.length === 2 && rows.some((row) => row.textContent.includes("MetaMask"));
                }""",
                timeout=10000,
            )
            unlock_rpc_methods = page.evaluate("window.__astroCrownTestRpcMethods || []")
            newly_used_unlock_methods = unlock_rpc_methods[len(rpc_before_wallet_unlock):]
            assert newly_used_unlock_methods and set(newly_used_unlock_methods).issubset({"eth_accounts", "eth_chainId"}), (
                "Restoring an existing wallet authorization must use passive reads only."
            )
            assert "eth_requestAccounts" not in newly_used_unlock_methods, (
                "Unlock restoration unexpectedly requested wallet permission again."
            )
            assert not page.locator('dialog.account-result-dialog[data-kind="wallet-success"]').is_visible(), (
                "Restoring an existing authorization must not show the explicit-Connect success popup."
            )
            record("Unlocking or restoring the same wallet permission silently returns it to Connected")

            # Return the first provider to Detected before testing the second provider's revocation.
            page.evaluate("window.__astroCrownTestSetWalletConnected(0, false)")
            page.wait_for_function(
                """() => document.querySelectorAll(".wallet-session-item").length === 1""",
                timeout=10000,
            )
            page.evaluate("window.__astroCrownTestSetWalletConnected(1, false)")
            page.wait_for_function(
                """() => {
                  const owner = document.querySelector('.account-wallet-detected-card[data-wallet-provider-id="injected-0"]');
                  const second = document.querySelector('.account-wallet-detected-card[data-wallet-provider-id="injected-1"]');
                  return document.querySelectorAll(".wallet-session-item").length === 0 &&
                    owner && !owner.disabled && second && !second.disabled &&
                    document.getElementById("wallet-session-count").textContent === "No wallets currently connected.";
                }""",
                timeout=10000,
            )
            assert page.locator("#wallet-session-count").inner_text() == "No wallets currently connected."
            assert owner_card.is_enabled() and secondary_card.is_enabled()
            disconnected_events = page.evaluate("window.__astroCrownWalletBrowserEvents || []")
            assert any(
                event
                and event.get("connectionScope") == "browser-session"
                and event.get("durableAuthorizationsChanged") is False
                and event.get("wallet") is None
                for event in disconnected_events
            ), "A browser disconnect must emit a null browser connection without implying durable permission revocation."
            assert page.locator("#account-wallet-provider").input_value() == "", (
                "Disconnecting the active wallet must clear the previous provider selection."
            )
            assert page.locator("#account-wallet-account").input_value() == "", (
                "Disconnecting the active wallet must clear its previous address from the chooser."
            )
            assert page.locator("#account-wallet-account").locator("xpath=..").is_hidden(), (
                "The previous wallet address selector must be hidden after disconnection."
            )
            record("Connected wallets becomes empty and clears the previous provider/address selection when no wallet remains verified")

            # Reconnection is available through Add wallet, not through a historical row.
            wallet_dialog.locator(".wallet-add-section > summary").click()
            owner_card.wait_for(state="visible", timeout=10000)
            wallet_agreement.check()
            owner_card.click()
            assert page.locator("#wallet-only-connect-action").is_enabled()
            page.locator("#wallet-only-connect-action").click()
            reconnect_success_dialog = page.locator('dialog.account-result-dialog[data-kind="wallet-success"]')
            reconnect_success_dialog.wait_for(state="visible", timeout=10000)
            assert page.locator("#account-result-dialog-title").inner_text() == "Wallet connected successfully"
            reconnect_success_dialog.get_by_role("button", name="Done", exact=True).click()
            reconnect_success_dialog.wait_for(state="hidden", timeout=10000)
            assert wallet_dialog.locator(".wallet-session-item").count() == 1
            assert wallet_dialog.locator("#wallet-session-list button.wallet-session-item").count() == 0
            assert owner_card.is_disabled(), "A newly reconnected wallet should still be protected from duplicate addition."
            record("A disconnected wallet can be reconnected through Add wallet and appears only after confirmation")

            page.locator("#account-dialog-close").click()
            wallet_dialog.wait_for(state="hidden", timeout=10000)

            # Open the single Account dialog. A wallet click before agreement must not
            # request address access or a signature; the same dialog then detects a new owner.
            page.locator("#open-account-dialog").click()
            account_dialog = page.locator("#account-dialog")
            account_dialog.wait_for(state="visible", timeout=10000)
            assert page.locator("#account-dialog-context").inner_text() == "Wallet account"
            assert page.locator("#account-agreement-accepted").is_checked() is False
            owner_card = page.locator(
                '.account-wallet-detected-card[data-wallet-provider-id="injected-0"]'
            )
            owner_card.wait_for(state="visible", timeout=15000)
            assert owner_card.is_enabled(), (
                "The wallet-only duplicate guard must not disable owner-wallet sign-in in the Account context."
            )
            assert "is-already-connected" not in (owner_card.get_attribute("class") or "")
            account_rpc_before_agreement = list(page.evaluate("window.__astroCrownTestRpcMethods || []"))
            owner_card.click()
            assert page.locator("#account-agreement-error").is_visible(), (
                "Account connection proceeded without current Account Terms and Privacy acknowledgement."
            )
            assert page.evaluate("window.__astroCrownTestRpcMethods || []") == account_rpc_before_agreement, (
                "A wallet provider was contacted before the Account agreement checkbox was checked."
            )
            page.locator("#account-agreement-accepted").check()

            before_create_signatures = len(signing_events)
            with page.expect_response(
                lambda response: "/api/account/primary-wallet/verify" in response.url,
                timeout=20000,
            ) as new_owner_verify_info:
                owner_card.click()
            new_owner_verify_response = new_owner_verify_info.value
            assert new_owner_verify_response.status == 409, (
                "A previously unknown wallet should be asked to acknowledge the permanent-owner warning before account creation."
            )
            owner_panel = page.locator("#account-new-owner-panel")
            owner_panel.wait_for(state="visible", timeout=10000)
            assert page.locator("#account-wallet-loss-accepted").is_checked() is False
            assert not owner_panel.locator("#account-create-confirmed").is_disabled()
            assert len(signing_events) == before_create_signatures + 1, (
                "The initial owner-wallet check did not perform exactly one off-chain proof."
            )
            status = page.evaluate(
                """async () => {
                  const response = await fetch("/w/" + sessionStorage.getItem("astrocrown.account.workspace.v1") + "/api/account/status", { credentials: "same-origin", cache: "no-store" });
                  return { status: response.status, body: await response.json() };
                }"""
            )
            assert status["status"] == 200 and status["body"].get("authenticated") is False, (
                "The first wallet proof created an account before the owner warning was acknowledged."
            )
            record("The unified Account dialog identifies a new owner but does not create an account before the separate owner acknowledgement")

            # The new-user-only permanent-owner warning is independent from legal agreement.
            page.locator("#account-wallet-loss-accepted").check()
            with page.expect_response(
                lambda response: "/api/account/primary-wallet/verify" in response.url,
                timeout=20000,
            ) as create_verify_info:
                page.locator("#account-create-confirmed").click()
            create_verify_response = create_verify_info.value
            assert create_verify_response.status == 200, (
                "The explicitly acknowledged new-account creation did not complete successfully."
            )

            success_dialog = page.locator("dialog.account-result-dialog")
            success_dialog.wait_for(state="visible", timeout=10000)
            assert page.locator("#account-result-dialog-title").inner_text() == "Account created successfully"
            success_dialog.get_by_role("button", name="OK", exact=True).click()
            page.wait_for_function(
                "() => { const node = document.querySelector('#account-dashboard'); return node && !node.hidden; }",
                timeout=20000,
            )
            record("Account created successfully dialog acknowledged with OK before opening Account Profile")

            # Capture the newly created account identity before exercising wallet
            # linking, logout and owner-wallet continuity below.
            created_status = page.evaluate(
                """async () => {
                  const response = await fetch("/w/" + sessionStorage.getItem("astrocrown.account.workspace.v1") + "/api/account/status", { credentials: "same-origin", cache: "no-store" });
                  return { status: response.status, body: await response.json() };
                }"""
            )
            assert created_status["status"] == 200 and created_status["body"].get("authenticated") is True, (
                "Successful signup did not establish the expected authenticated account session."
            )
            assert created_status["body"].get("adminRoleAssigned") is False, (
                "A newly created ordinary account must not receive an administrator role."
            )
            assert created_status["body"].get("adminDashboardEntryAllowed") is False, (
                "A newly created ordinary account must not receive the Admin dashboard entry permission."
            )
            assert page.locator('[data-account-feature="admin-dashboard-entry"]').count() == 0, (
                "The ordinary User dashboard must not render an Admin button or disabled placeholder."
            )
            account_id = created_status["body"].get("accountIdentifier")
            assert isinstance(account_id, str) and EXPECTED_ACCOUNT_ID.fullmatch(account_id), (
                "Successful signup did not return a valid AstroCrown account identifier."
            )
            assert created_status["body"].get("primaryIdentityWallet", {}).get("address", "").lower() == owner.address.lower(), (
                "The created account does not identify the selected wallet as its primary owner."
            )
            if args.environment == "live-staging":
                report["synthetic_staging_accounts_created"] += 1
            record("New account identifier and primary owner were confirmed after signup")

            # The signup-result OK action has already navigated to the account
            # profile and closed the signup dialog. Authentication must not open
            # the account menu by itself; the avatar click should open it.
            account_menu = page.locator("#account-menu")
            assert account_menu.is_hidden(), (
                "The authenticated account menu should remain closed until the user explicitly opens it."
            )
            account_trigger = page.locator("#open-account-dialog")
            assert account_trigger.get_attribute("data-account-authenticated") == "true", (
                "The account avatar did not retain the authenticated server session state after signup."
            )
            assert account_trigger.get_attribute("aria-haspopup") == "menu", (
                "The authenticated account avatar did not expose its account-menu role."
            )
            account_trigger.click()
            account_menu.wait_for(state="visible", timeout=10000)

            # Exercise the real private Profile & identity Settings path with the
            # authenticated owner. Saving profile presentation fields must not
            # publish them, alter the owner wallet or create a public profile.
            account_menu.locator('[data-account-menu-action="settings"]').click()
            page.wait_for_function(
                "() => { const node = document.querySelector('#account-settings-page'); return node && !node.hidden; }",
                timeout=15000,
            )
            assert page.locator("#account-settings-title").inner_text() == "Settings"
            assert page.locator("#profile-public-handle").input_value() == ""
            # Public handles are globally unique in the retained staging D1.
            # Derive this synthetic handle from the newly created unique account ID
            # so later qualification runs cannot collide with earlier retained data.
            profile_handle = "browser_test_" + account_id[3:].lower()
            assert re.fullmatch(r"browser_test_[a-f0-9]{10}", profile_handle)
            page.locator("#profile-public-handle").fill(profile_handle)
            page.locator("#profile-display-name").fill("Browser Qualification Owner")
            page.locator("#profile-biography").fill("A private profile created by an isolated browser test.\nNothing is published.")
            page.locator("#profile-representation").select_option("person")
            with page.expect_response(
                lambda response: "/api/account/profile-settings" in response.url and response.request.method == "POST",
                timeout=20000,
            ) as profile_save_info:
                page.locator("#save-account-profile-settings").click()
            profile_save_response = profile_save_info.value
            if profile_save_response.status != 200:
                try:
                    failure_detail = profile_save_response.json()
                except Exception:
                    failure_detail = profile_save_response.text()[:500]
                raise AssertionError(
                    "Saving private Profile & identity settings returned HTTP "
                    + str(profile_save_response.status)
                    + ": "
                    + str(failure_detail)[:500]
                )
            profile_save_body = profile_save_response.json()
            assert profile_save_body.get("publicHandle") == profile_handle
            assert profile_save_body.get("displayName") == "Browser Qualification Owner"
            assert profile_save_body.get("biography") == "A private profile created by an isolated browser test.\nNothing is published."
            assert profile_save_body.get("profileRepresentation") == "person"
            assert profile_save_body.get("publicProfilePublished") is False, (
                "Saving profile details unexpectedly marked the public profile as published."
            )
            persisted_profile = page.evaluate(
                """async () => {
                  const workspaceId = sessionStorage.getItem("astrocrown.account.workspace.v1");
                  const response = await fetch("/w/" + workspaceId + "/api/account/status", {
                    credentials: "same-origin",
                    cache: "no-store"
                  });
                  return { status: response.status, body: await response.json() };
                }"""
            )
            assert persisted_profile["status"] == 200
            assert persisted_profile["body"].get("publicHandle") == profile_handle
            assert persisted_profile["body"].get("displayName") == "Browser Qualification Owner"
            assert persisted_profile["body"].get("publicProfilePublished") is False
            assert not page.locator("#account-settings-page").get_attribute("data-public-profile-url"), (
                "Private Settings unexpectedly exposed a public-profile URL."
            )
            # Reload while remaining on #settings to prove persisted values are
            # restored only inside the authenticated owner workspace.
            page.reload(wait_until="domcontentloaded", timeout=30000)
            page.wait_for_function(
                "() => { const node = document.querySelector('#account-settings-page'); return node && !node.hidden; }",
                timeout=20000,
            )
            assert page.locator("#profile-public-handle").input_value() == profile_handle
            assert page.locator("#profile-display-name").input_value() == "Browser Qualification Owner"
            assert page.locator("#profile-representation").input_value() == "person"
            # A regular user sees the Personal Profile and Dashboard destinations,
            # but receives only the two quiet Environment boundary lines—no mode choices.
            account_trigger.click()
            account_menu.wait_for(state="visible", timeout=10000)
            assert account_menu.locator('[data-account-menu-action="personal-profile"]').inner_text() == "Personal Profile"
            assert account_menu.locator('[data-account-menu-action="profile"]').inner_text() == "Dashboard"
            assert page.locator("#account-menu-environment-options").is_hidden()
            assert account_menu.locator(".account-menu-environment-boundary .account-menu-separator").count() == 2
            account_menu.locator('[data-account-menu-action="personal-profile"]').click()
            page.wait_for_function(
                "() => { const node = document.querySelector('#account-personal-profile-page'); return node && !node.hidden; }",
                timeout=15000,
            )
            assert profile_handle in page.locator("#account-personal-profile-content").inner_text()
            assert "PRIVATE · NOT PUBLISHED" in page.locator("#account-personal-profile-content").inner_text().upper()
            record(
                "Private Personal Profile overview is separate from the Dashboard and remains unpublished",
                public_profile_published=False,
                profile_fields=["publicHandle", "displayName", "biography", "profileRepresentation"],
            )
            account_trigger.click()
            account_menu.wait_for(state="visible", timeout=10000)
            account_menu.locator('[data-account-menu-action="profile"]').click()
            page.wait_for_function(
                "() => { const node = document.querySelector('#account-dashboard'); return node && !node.hidden; }",
                timeout=15000,
            )
            record(
                "Private Profile & identity settings saved through the authenticated Worker and persisted across reload without public publication",
                public_profile_published=False,
                profile_fields=["publicHandle", "displayName", "biography", "profileRepresentation"],
            )

            # The isolated loopback Worker explicitly enables the private workspace
            # for this disposable browser account. Verify the real same-origin Token
            # Studio UI loads, then return to Account without losing the existing
            # per-tab session or prompting for another wallet signature.
            development_card = page.locator(
                "#account-dashboard-content .account-development-workspace-card"
            )
            assert development_card.count() == 1, (
                "The locally authorized development account must see the Development Workspace card."
            )
            assert development_card.is_visible()
            assert "private" in development_card.inner_text().lower()
            workspace_link = development_card.locator('a[href$="/development-workspace/"]')
            assert workspace_link.count() == 1
            workspace_id = page.evaluate(
                "sessionStorage.getItem('astrocrown.account.workspace.v1')"
            )
            assert re.fullmatch(r"[A-Za-z0-9_-]{22}", workspace_id or "")
            assert workspace_link.get_attribute("href") == (
                "/w/" + workspace_id + "/development-workspace/"
            )

            wallet_provider_methods_before_workspace = list(
                page.evaluate("window.__astroCrownTestRpcMethods || []")
            )
            wallet_signatures_before_workspace = len(signing_events)
            workspace_link.click()
            page.wait_for_function(
                "() => location.pathname.endsWith('/development-workspace/') && "
                "document.querySelector('#token-studio-frame')",
                timeout=20000,
            )
            assert page.locator("h2#workshop-title").inner_text() == "Token Studio · Live product preview"
            token_frame = page.frame_locator("#token-studio-frame")
            token_frame.locator("#guided-flow-title").wait_for(state="visible", timeout=30000)
            assert token_frame.locator("#guided-flow-title").inner_text() == "Build your token step by step"
            assert token_frame.locator('meta[name="astro-account-runtime"]').get_attribute("content") == "worker-staging"
            frame_url = page.locator("#token-studio-frame").get_attribute("src")
            assert frame_url.endswith("/w/" + workspace_id + "/token-generator/"), (
                "The product preview must retain the same per-tab Account workspace route."
            )
            assert len(signing_events) == wallet_signatures_before_workspace, (
                "Opening the private workspace or Token Studio preview unexpectedly requested a wallet signature."
            )
            wallet_provider_methods_after_workspace = list(
                page.evaluate("window.__astroCrownTestRpcMethods || []")
            )
            assert wallet_provider_methods_after_workspace == wallet_provider_methods_before_workspace, (
                "Opening the private workspace unexpectedly called the wallet provider."
            )
            record(
                "The authorized local Development Workspace opens the real Token Studio UI in the same Account workspace without wallet prompts or signatures",
                workspace_session_preserved=True,
                real_product_preview=True,
                wallet_signatures=0,
                wallet_provider_calls=0,
            )

            page.locator(".return-link").click()
            page.wait_for_function(
                "() => location.hash === '#account' && "
                "document.querySelector('#account-dashboard') && "
                "!document.querySelector('#account-dashboard').hidden",
                timeout=20000,
            )
            restored_account = page.evaluate(
                """async () => {
                  const workspaceId = sessionStorage.getItem("astrocrown.account.workspace.v1");
                  const response = await fetch("/w/" + workspaceId + "/api/account/status", {
                    credentials: "same-origin",
                    cache: "no-store"
                  });
                  const body = await response.json();
                  return {
                    status: response.status,
                    authenticated: body.authenticated,
                    accountIdentifier: body.accountIdentifier,
                    developmentWorkspaceAccess: body.developmentWorkspaceAccess,
                    workspaceId
                  };
                }"""
            )
            assert restored_account["status"] == 200
            assert restored_account["authenticated"] is True, (
                "Returning from the Development Workspace must preserve the existing Account session."
            )
            assert restored_account["workspaceId"] == workspace_id
            assert restored_account["developmentWorkspaceAccess"] is True
            assert page.locator("#account-dashboard-content .account-development-workspace-card").is_visible()
            assert page.locator("#account-dialog").is_hidden()
            assert len(signing_events) == wallet_signatures_before_workspace, (
                "Returning to Account unexpectedly requested a wallet signature."
            )
            record(
                "Returning from the private Development Workspace restores the same authenticated Account and tab-scoped session",
                account_session_preserved=True,
                account_identifier=restored_account["accountIdentifier"],
                wallet_signatures=0,
            )

            account_trigger.click()
            account_menu.wait_for(state="visible", timeout=10000)

            # Three top-level pages in the same Chromium browser context share the
            # browser cookie jar but must keep independent workspace sessions.
            with context.expect_page() as workspace_b_page_info:
                account_menu.locator('[data-account-menu-action="new-workspace"]').click()
            workspace_b_page = workspace_b_page_info.value
            workspace_b_page.on("pageerror", lambda error: browser_errors.append(str(error)))
            workspace_b_page.wait_for_load_state("domcontentloaded", timeout=20000)
            acknowledge_workspace_notice(workspace_b_page)
            record("Second workspace independently acknowledged its page-status safety notice")
            assert workspace_b_page.evaluate("window.opener === null") is True, (
                "The new workspace retained an opener relationship to the signed-in workspace."
            )
            workspace_b_id = workspace_b_page.evaluate(
                "(sessionStorage.getItem('astrocrown.account.workspace.v1'))"
            )
            assert isinstance(workspace_b_id, str) and re.fullmatch(r"[A-Za-z0-9_-]{22}", workspace_b_id), (
                "Opening another workspace did not initialize a valid workspace identifier."
            )
            assert workspace_b_id != workspace_id, (
                "The new workspace inherited the source tab's workspace identifier."
            )

            workspace_c_page = context.new_page()
            workspace_c_page.on("pageerror", lambda error: browser_errors.append(str(error)))
            workspace_c_response = workspace_c_page.goto(
                args.base_url, wait_until="domcontentloaded", timeout=30000
            )
            assert workspace_c_response is not None and workspace_c_response.status == 200
            acknowledge_workspace_notice(workspace_c_page)
            record("Third workspace independently acknowledged its page-status safety notice")
            workspace_c_id = workspace_c_page.evaluate(
                "sessionStorage.getItem('astrocrown.account.workspace.v1')"
            )
            assert isinstance(workspace_c_id, str) and re.fullmatch(r"[A-Za-z0-9_-]{22}", workspace_c_id), (
                "A third top-level page did not initialize a valid workspace identifier."
            )
            assert workspace_c_id not in (workspace_id, workspace_b_id), (
                "The third workspace reused another top-level page's workspace identifier."
            )

            def account_status_for_workspace(browser_page, workspace_identifier):
                return browser_page.evaluate(
                    """async (workspaceId) => {
                      const response = await fetch(
                        "/w/" + workspaceId + "/api/account/status",
                        { credentials: "same-origin", cache: "no-store" }
                      );
                      return { status: response.status, body: await response.json() };
                    }""",
                    workspace_identifier,
                )

            # Authenticate a different synthetic primary owner in the second workspace.
            workspace_b_page.locator("#open-account-dialog").click()
            workspace_b_dialog = workspace_b_page.locator("#account-dialog")
            workspace_b_dialog.wait_for(state="visible", timeout=10000)
            assert workspace_b_page.locator("#account-dialog-context").inner_text() == "Wallet account"
            workspace_b_page.locator("#account-agreement-accepted").check()
            workspace_b_owner_card = workspace_b_page.locator(
                '.account-wallet-detected-card[data-wallet-provider-id="injected-2"]'
            )
            workspace_b_owner_card.wait_for(state="visible", timeout=15000)
            with workspace_b_page.expect_response(
                lambda response: "/api/account/primary-wallet/verify" in response.url,
                timeout=20000,
            ) as workspace_b_owner_verify_info:
                workspace_b_owner_card.click()
            workspace_b_owner_verify_response = workspace_b_owner_verify_info.value
            assert workspace_b_owner_verify_response.status == 409, (
                "A new owner in the second workspace should receive the permanent-owner acknowledgement gate."
            )
            workspace_b_owner_panel = workspace_b_page.locator("#account-new-owner-panel")
            workspace_b_owner_panel.wait_for(state="visible", timeout=10000)
            workspace_b_page.locator("#account-wallet-loss-accepted").check()
            with workspace_b_page.expect_response(
                lambda response: "/api/account/primary-wallet/verify" in response.url,
                timeout=20000,
            ) as workspace_b_create_info:
                workspace_b_page.locator("#account-create-confirmed").click()
            workspace_b_create_response = workspace_b_create_info.value
            assert workspace_b_create_response.status == 200, (
                "The second workspace could not create an account using its separate synthetic owner wallet."
            )
            workspace_b_success = workspace_b_page.locator("dialog.account-result-dialog")
            workspace_b_success.wait_for(state="visible", timeout=10000)
            workspace_b_success.get_by_role("button", name="OK", exact=True).click()
            workspace_b_page.wait_for_function(
                "() => { const node = document.querySelector('#account-dashboard'); return node && !node.hidden; }",
                timeout=20000,
            )
            if args.environment == "live-staging":
                report["synthetic_staging_accounts_created"] += 1

            workspace_a_status = account_status_for_workspace(page, workspace_id)
            workspace_b_status = account_status_for_workspace(workspace_b_page, workspace_b_id)
            workspace_c_status = account_status_for_workspace(workspace_c_page, workspace_c_id)
            assert workspace_a_status["status"] == 200 and workspace_a_status["body"].get("authenticated") is True, (
                "Signing into the second workspace disturbed the first authenticated account."
            )
            assert workspace_b_status["status"] == 200 and workspace_b_status["body"].get("authenticated") is True, (
                "The second workspace did not retain its own authenticated account session."
            )
            workspace_b_account_id = workspace_b_status["body"].get("accountIdentifier")
            assert isinstance(workspace_b_account_id, str) and EXPECTED_ACCOUNT_ID.fullmatch(workspace_b_account_id), (
                "The second workspace did not receive a valid AstroCrown account identifier."
            )
            assert workspace_b_account_id != account_id, (
                "The two simultaneous workspaces unexpectedly resolved to the same AstroCrown account."
            )
            assert workspace_c_status["status"] == 200 and workspace_c_status["body"].get("authenticated") is False, (
                "The third workspace inherited either authenticated account session."
            )
            record(
                "Three simultaneous top-level pages retained two independent signed-in owner accounts and one isolated signed-out workspace",
                workspace_count=3,
                authenticated_workspace_count=2,
                account_identifiers_distinct=True,
            )

            workspace_c_page.close()

            # Return to the first account's profile so the remaining link/logout
            # qualification continues in the original authenticated workspace.
            page.locator("#open-account-dialog").click()
            account_menu = page.locator("#account-menu")
            account_menu.wait_for(state="visible", timeout=10000)
            account_menu.locator('[data-account-menu-action="profile"]').click()
            page.wait_for_function(
                "() => { const node = document.querySelector('#account-dashboard'); return node && !node.hidden; }",
                timeout=15000,
            )

            # The new standard account is not automatically a Genesis enrolment.
            genesis_profile = page.evaluate(
                """async () => {
                  const response = await fetch("/w/" + sessionStorage.getItem("astrocrown.account.workspace.v1") + "/api/genesis/me", { credentials: "same-origin", cache: "no-store" });
                  return { status: response.status, body: await response.json() };
                }"""
            )
            assert genesis_profile["status"] == 200, (
                "The authenticated account could not access its own Genesis profile endpoint."
            )
            assert genesis_profile["body"].get("enrolled") is False, (
                "A standard AstroCrown account was incorrectly enrolled into Genesis automatically."
            )
            assert genesis_profile["body"].get("status") == "NOT_ENROLLED", (
                "The Genesis profile did not report the correct separate-programme status."
            )
            record("Same account can access its Genesis profile without automatic enrolment")

            # Link a separate wallet only after both the owner and candidate wallet sign.
            linked_provider = page.locator("#account-linked-wallet-provider")
            linked_provider.wait_for(state="visible", timeout=15000)
            linked_provider.select_option(value="injected-1")
            page.locator("#account-linked-wallet-connect").click()
            linked_address = page.locator("#account-linked-wallet-address")
            linked_address.wait_for(state="visible", timeout=10000)
            assert linked_address.locator("option").count() >= 2, (
                "The secondary wallet address was not offered for explicit selection."
            )
            linked_address.select_option(value=secondary.address)
            page.locator("#account-linked-wallet-permission").check()
            page.locator("#account-linked-wallet-link").click()
            page.wait_for_function(
                """() => {
                  const node = document.querySelector("#account-linked-wallet-feedback");
                  return node && /linked|authorized/i.test(node.textContent);
                }""",
                timeout=20000,
            )
            after_link = page.evaluate(
                """async () => {
                  const response = await fetch("/w/" + sessionStorage.getItem("astrocrown.account.workspace.v1") + "/api/account/status", { credentials: "same-origin", cache: "no-store" });
                  return { status: response.status, body: await response.json() };
                }"""
            )
            assert after_link["status"] == 200 and after_link["body"].get("authenticated") is True
            assert after_link["body"].get("accountIdentifier") == account_id, (
                "Linking a secondary wallet changed the AstroCrown account identity."
            )
            assert after_link["body"].get("primaryIdentityWallet", {}).get("address", "").lower() == owner.address.lower(), (
                "Linking a secondary wallet replaced the immutable owner."
            )
            linked_wallets = after_link["body"].get("linkedWallets") or []
            assert any(wallet.get("address", "").lower() == secondary.address.lower() for wallet in linked_wallets), (
                "The second wallet did not appear as a linked wallet after dual-signature authorization."
            )
            record("Additional wallet linked only after owner and secondary off-chain signatures")

            # Sign out; browser recognition must not preserve an account session.
            page.on("dialog", lambda dialog: dialog.accept())
            page.locator("#account-signout").click()
            page.wait_for_function(
                """async () => {
                  const response = await fetch("/w/" + sessionStorage.getItem("astrocrown.account.workspace.v1") + "/api/account/status", { credentials: "same-origin", cache: "no-store" });
                  const body = await response.json();
                  return body.authenticated === false;
                }""",
                timeout=15000,
            )
            page.locator("#account-dashboard").wait_for(state="hidden", timeout=15000)
            assert not page.locator("#account-dashboard").is_visible()
            record("Explicit sign-out ended the server account session and returned the browser to the public view")

            workspace_b_after_a_signout = account_status_for_workspace(workspace_b_page, workspace_b_id)
            assert workspace_b_after_a_signout["status"] == 200 and workspace_b_after_a_signout["body"].get("authenticated") is True, (
                "Signing out of the first workspace revoked or replaced the separate second workspace session."
            )
            record("Signing out of the first account left the second workspace account authenticated")
            workspace_b_page.close()

            # A linked wallet is still not the owner wallet and cannot sign in or recover the account.
            page.locator("#open-account-dialog").click()
            account_dialog.wait_for(state="visible", timeout=10000)
            wrong_wallet_card = page.locator(
                '.account-wallet-detected-card[data-wallet-provider-id="injected-1"]'
            )
            wrong_wallet_card.wait_for(state="visible", timeout=15000)
            page.locator("#account-agreement-accepted").check()
            before_wrong_sign = len(signing_events)
            wrong_wallet_card.click()
            wrong_wallet_address = page.locator("#account-wallet-account")
            wrong_wallet_address.wait_for(state="visible", timeout=10000)
            assert wrong_wallet_address.locator("option").count() == 3, (
                "The linked multi-address wallet must expose both addresses for explicit Account identity selection."
            )
            with page.expect_response(
                lambda response: "/api/account/primary-wallet/verify" in response.url,
                timeout=15000,
            ) as wrong_wallet_response_info:
                wrong_wallet_address.select_option(value=secondary.address)
            wrong_wallet_response = wrong_wallet_response_info.value
            page.wait_for_function(
                """() => {
                  const feedback = document.querySelector("#account-feedback");
                  return feedback && feedback.textContent.trim().length > 0;
                }""",
                timeout=15000,
            )
            assert len(signing_events) > before_wrong_sign, (
                "The wrong-wallet test did not exercise an actual signed browser challenge."
            )
            wrong_wallet_verification = {
                "url": wrong_wallet_response.url,
                "status": wrong_wallet_response.status,
            }
            assert wrong_wallet_verification["status"] == 409, (
                "The backend did not explicitly reject the linked secondary wallet with HTTP 409; "
                f"received HTTP {wrong_wallet_verification['status']}."
            )
            rejected_status = page.evaluate(
                """async () => {
                  const response = await fetch("/w/" + sessionStorage.getItem("astrocrown.account.workspace.v1") + "/api/account/status", { credentials: "same-origin", cache: "no-store" });
                  return { status: response.status, body: await response.json() };
                }"""
            )
            assert rejected_status["status"] == 200 and rejected_status["body"].get("authenticated") is False, (
                "The already-linked secondary wallet improperly authenticated as the owner account."
            )
            assert not page.locator("#account-dashboard").is_visible(), (
                "The dashboard remained accessible after an incorrect owner-wallet login attempt."
            )
            record("Linked secondary wallet was rejected as a substitute for the permanent owner")

            # Re-authenticate using the original primary wallet. A fresh Account
            # agreement confirmation is required even though the account already exists.
            page.locator("#account-agreement-accepted").check()
            with page.expect_response(
                lambda response: "/api/account/primary-wallet/verify" in response.url,
                timeout=20000,
            ) as owner_signin_info:
                page.locator(
                    '.account-wallet-detected-card[data-wallet-provider-id="injected-0"]'
                ).click()
            owner_signin_response = owner_signin_info.value
            assert owner_signin_response.status == 200, (
                "The original owner wallet did not authenticate the existing account."
            )
            returning_dialog = page.locator("dialog.account-result-dialog")
            returning_dialog.wait_for(state="visible", timeout=10000)
            assert page.locator("#account-result-dialog-title").inner_text() == "Welcome back, Browser Qualification Owner"
            returning_dialog.get_by_role("button", name="OK", exact=True).click()
            page.wait_for_function(
                "() => !document.querySelector('#account-dialog').open",
                timeout=10000,
            )
            restored = page.evaluate(
                """async () => {
                  const response = await fetch("/w/" + sessionStorage.getItem("astrocrown.account.workspace.v1") + "/api/account/status", { credentials: "same-origin", cache: "no-store" });
                  return { status: response.status, body: await response.json() };
                }"""
            )
            assert restored["status"] == 200 and restored["body"].get("authenticated") is True
            assert restored["body"].get("termsVersion") == "account-terms-draft-0.6-2026-12-03"
            assert restored["body"].get("termsAcceptedAt") != created_status["body"].get("termsAcceptedAt"), (
                "The returning sign-in did not record a fresh account agreement acceptance."
            )
            assert restored["body"].get("accountIdentifier") == account_id, (
                "Signing in again with the original owner wallet did not restore the same account."
            )
            assert restored["body"].get("primaryIdentityWallet", {}).get("address", "").lower() == owner.address.lower(), (
                "The restored account has a different owner wallet."
            )
            assert any(
                wallet.get("address", "").lower() == secondary.address.lower()
                for wallet in (restored["body"].get("linkedWallets") or [])
            ), "The secondary wallet link did not persist across sign-out and sign-in."
            record("Original owner wallet signed back into the exact same account")

            rpc_methods = set(page.evaluate("window.__astroCrownTestRpcMethods || []"))
            forbidden = {
                "eth_sendTransaction",
                "eth_signTransaction",
                "wallet_sendCalls",
                "eth_sendRawTransaction",
            }
            assert not (rpc_methods & forbidden), (
                "The account workflow unexpectedly requested a transaction-capable wallet method."
            )
            assert signing_events, "No EIP-191 personal_sign operation was performed."
            assert not browser_errors, "The browser emitted uncaught JavaScript errors: " + "; ".join(browser_errors)
            record("The browser used off-chain EIP-191 signatures only and raised no uncaught JavaScript errors")

            page.screenshot(path=str(output_dir / "account-browser-qualification.png"), full_page=True)
            report["result"] = "PASSED"
            report["account_identifier"] = account_id
            report["owner_wallet_immutable"] = True
            report["wallet_only_connections"] = 2
            report["wallet_only_connections_have_no_account_link"] = True
            report["wallet_only_connection_signature_count"] = wallet_signatures_before
            report["fresh_account_agreement_on_every_sign_in"] = True
            report["secondary_wallet_linked"] = True
            report["secondary_wallet_cannot_authenticate"] = True
            report["genesis_enrolment_remains_separate"] = True
            report["signature_count"] = len(signing_events)
            report["rpc_methods"] = sorted(rpc_methods)
            report["page_errors"] = browser_errors
            report["wrong_wallet_verification_status"] = wrong_wallet_verification["status"]

    except Exception as error:
        report["result"] = "FAILED"
        report["error"] = str(error)
        report["traceback"] = traceback.format_exc()
        try:
            if page is not None:
                page.screenshot(path=str(output_dir / "account-browser-qualification-failure.png"), full_page=True)
        except Exception:
            pass
        print(report["traceback"], file=sys.stderr, flush=True)
    finally:
        if browser is not None:
            try:
                browser.close()
            except Exception:
                pass
        # Never write private keys or full wallet addresses into test artifacts.
        wallets.clear()
        key_by_address.clear()
        (output_dir / "report.json").write_text(
            json.dumps(report, indent=2) + "\n",
            encoding="utf-8",
        )

    print("Browser qualification result:", report["result"], flush=True)
    return 0 if report["result"] == "PASSED" else 1


if __name__ == "__main__":
    raise SystemExit(main())
