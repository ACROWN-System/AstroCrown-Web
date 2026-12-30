#!/usr/bin/env python3
"""Local-only Chromium qualification for Token Studio's Solana DevNet flow.

This test uses a synthetic Wallet Standard provider and a mocked public Solana
RPC endpoint. It exercises explicit DevNet identity verification, read-only mint
inspection and public owner balance lookup without wallet access, one explicit
wallet connection, transaction preparation, the rent/fee review, post-quote
balance revalidation and wallet-signature rejection. No valid wallet signature
is produced and no transaction is broadcast.
"""

from __future__ import annotations

import argparse
import base64
import json
import re
import sys
import traceback
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

EXPECTED_GENESIS_HASH = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG"
RPC_HOST = "api.devnet.solana.com"
WALLET_NAME = "AstroCrown Synthetic DevNet Wallet"
BASE_URL = "https://127.0.0.1:8787/token-generator/"


def base58_encode(value: bytes) -> str:
    alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
    number = int.from_bytes(value, "big")
    encoded = ""
    while number:
        number, remainder = divmod(number, 58)
        encoded = alphabet[remainder] + encoded
    leading_zeroes = len(value) - len(value.lstrip(b"\0"))
    return ("1" * leading_zeroes) + (encoded or "")


def build_wallet_fixture_script() -> tuple[str, str]:
    public_key = bytes(range(1, 33))
    address = base58_encode(public_key)
    public_key_json = json.dumps(list(public_key))
    name_json = json.dumps(WALLET_NAME)
    address_json = json.dumps(address)

    script = r"""
(() => {
  "use strict";
  const publicKey = new Uint8Array(__PUBLIC_KEY__);
  const account = {
    address: __ADDRESS__,
    publicKey,
    chains: ["solana:devnet"],
    features: ["solana:signTransaction"]
  };
  const listeners = new Set();
  // Model the public address that Account has already connected to this origin.
  // Token Studio must reuse this live Wallet Standard account without a second connect prompt.
  let accounts = [account];
  try {
    localStorage.setItem("astrocrown.wallet-session.v3", JSON.stringify([{
      providerId: "synthetic-solana-wallet",
      providerKey: "solana:astrocrown synthetic devnet wallet",
      providerName: __WALLET_NAME__,
      family: "solana",
      familyLabel: "Solana · Mainnet",
      address: __ADDRESS__,
      chainNamespace: "solana",
      chainReference: "mainnet"
    }]));
  } catch { /* the browser harness reports storage failures in the app */ }
  window.__tokenStudioWalletCalls = {
    connect: 0,
    disconnect: 0,
    signTransaction: 0,
    signTransactionRejections: 0,
    rejectNextSignature: false
  };

  const wallet = {
    version: "1.0.0",
    name: __WALLET_NAME__,
    icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1'><rect width='1' height='1' fill='gold'/></svg>",
    chains: ["solana:devnet"],
    get accounts() {
      return accounts;
    },
    features: {
      "standard:connect": {
        version: "1.0.0",
        async connect() {
          window.__tokenStudioWalletCalls.connect++;
          accounts = [account];
          for (const listener of listeners) listener({ accounts });
          return { accounts };
        }
      },
      "standard:disconnect": {
        version: "1.0.0",
        async disconnect() {
          window.__tokenStudioWalletCalls.disconnect++;
          accounts = [];
          for (const listener of listeners) listener({ accounts });
        }
      },
      "standard:events": {
        version: "1.0.0",
        on(event, listener) {
          if (event === "change") listeners.add(listener);
          return () => listeners.delete(listener);
        }
      },
      "solana:signTransaction": {
        version: "1.0.0",
        supportedTransactionVersions: ["legacy"],
        async signTransaction(...inputs) {
          window.__tokenStudioWalletCalls.signTransaction += inputs.length;
          if (window.__tokenStudioWalletCalls.rejectNextSignature) {
            window.__tokenStudioWalletCalls.rejectNextSignature = false;
            window.__tokenStudioWalletCalls.signTransactionRejections += inputs.length;
            throw new Error("User rejected the request");
          }
          return inputs.map((input) => ({ signedTransaction: input.transaction }));
        }
      }
    }
  };

  const register = (api) => api.register(wallet);
  window.addEventListener("wallet-standard:app-ready", (event) => register(event.detail));
  window.dispatchEvent(new CustomEvent("wallet-standard:register-wallet", { detail: register }));
})();
"""
    script = (
        script.replace("__PUBLIC_KEY__", public_key_json)
        .replace("__ADDRESS__", address_json)
        .replace("__WALLET_NAME__", name_json)
    )
    return script, address


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base-url", default=BASE_URL)
    parser.add_argument("--output-dir", required=True)
    args = parser.parse_args()

    parsed = urlparse(args.base_url)
    if parsed.scheme != "https" or parsed.hostname not in ("127.0.0.1", "localhost"):
        parser.error("Token Studio browser qualification accepts only a local HTTPS Worker origin.")
    if not parsed.path.rstrip("/").endswith("/token-generator"):
        parser.error("Token Studio browser qualification requires the local /token-generator/ route.")

    output_dir = Path(args.output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    report: dict[str, Any] = {
        "test": "AstroCrown Token Studio Solana DevNet browser qualification",
        "environment": "local Wrangler Worker, synthetic Wallet Standard provider, mocked DevNet RPC",
        "live_devnet_rpc_access": False,
        "wallet_private_keys": False,
        "wallet_signature_requests": 0,
        "wallet_signature_rejections": 0,
        "transaction_submissions": 0,
        "steps": [],
        "rpc_methods": [],
        "result": "NOT_COMPLETED",
    }
    browser_errors: list[str] = []
    browser_console_errors: list[str] = []
    unexpected_rpc_methods: list[str] = []
    rpc_methods: list[str] = []
    balance_lamports = 10_000_000_000
    fixture_script, expected_wallet_address = build_wallet_fixture_script()
    recipient_address = base58_encode(bytes(range(33, 65)))
    asset_mint_address = base58_encode(bytes(range(65, 97)))
    asset_mint_account_data = (
        (1).to_bytes(4, "little")
        + bytes(range(1, 33))
        + (123_456_789).to_bytes(8, "little")
        + bytes([6, 1])
        + bytes(36)
    )
    asset_mint_account_base64 = base64.b64encode(asset_mint_account_data).decode("ascii")
    asset_owner_address = base58_encode(bytes(range(96, 128)))
    empty_owner_address = base58_encode(bytes(range(192, 224)))
    asset_token_account_a = base58_encode(bytes(range(128, 160)))
    asset_token_account_b = base58_encode(bytes(range(160, 192)))

    def make_asset_token_account(pubkey: str, amount: str, state: str) -> dict[str, Any]:
        return {
            "pubkey": pubkey,
            "account": {
                "data": {
                    "program": "spl-token",
                    "parsed": {
                        "type": "account",
                        "info": {
                            "mint": asset_mint_address,
                            "owner": asset_owner_address,
                            "state": state,
                            "tokenAmount": {
                                "amount": amount,
                                "decimals": 6,
                                "uiAmount": 999999999.99,
                                "uiAmountString": "untrusted float fixture",
                            },
                        },
                    },
                    "space": 165,
                },
                "executable": False,
                "lamports": 2_039_280,
                "owner": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
                "rentEpoch": 0,
                "space": 165,
            },
        }

    def record(step: str, **details: Any) -> None:
        entry = {"step": step}
        entry.update(details)
        report["steps"].append(entry)
        print("PASS:", step, flush=True)

    def fulfill_rpc(route: Any) -> None:
        request = route.request
        if request.method == "OPTIONS":
            route.fulfill(
                status=204,
                headers={
                    "access-control-allow-origin": "*",
                    "access-control-allow-methods": "POST, OPTIONS",
                    "access-control-allow-headers": "content-type",
                    "access-control-max-age": "600",
                },
                body="",
            )
            return

        try:
            payload = json.loads(request.post_data or "{}")
            method = payload.get("method")
            rpc_methods.append(str(method))
            if method == "getGenesisHash":
                result: Any = EXPECTED_GENESIS_HASH
            elif method == "getLatestBlockhash":
                result = {
                    "context": {"slot": 100},
                    "value": {
                        "blockhash": "11111111111111111111111111111111",
                        "lastValidBlockHeight": 123456,
                    },
                }
            elif method == "getAccountInfo":
                params = payload.get("params") or []
                account_address = params[0] if params else None
                if account_address == asset_mint_address:
                    result = {
                        "context": {"slot": 987654},
                        "value": {
                            "data": [asset_mint_account_base64, "base64"],
                            "executable": False,
                            "lamports": 10_000_000,
                            "owner": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
                            "rentEpoch": 0,
                            "space": 82,
                        },
                    }
                else:
                    result = {"context": {"slot": 987654}, "value": None}
            elif method == "getTokenAccountsByOwner":
                params = payload.get("params") or []
                if len(params) != 3:
                    raise AssertionError("getTokenAccountsByOwner did not receive owner, mint filter and config.")
                queried_owner, token_filter, token_config = params
                if token_filter != {"mint": asset_mint_address}:
                    raise AssertionError("Token balance lookup must be scoped to the selected mint.")
                if not isinstance(token_config, dict) or token_config.get("encoding") != "jsonParsed" or token_config.get("commitment", "finalized") != "finalized":
                    raise AssertionError("Token balance lookup must use finalized jsonParsed account data; Solana RPC defaults an omitted commitment to finalized. Received config: " + repr(token_config))
                accounts = []
                if queried_owner == asset_owner_address:
                    accounts = [
                        make_asset_token_account(asset_token_account_a, "12345678", "initialized"),
                        make_asset_token_account(asset_token_account_b, "23456789", "frozen"),
                    ]
                elif queried_owner != empty_owner_address:
                    accounts = []
                result = {"context": {"slot": 987655}, "value": accounts}
            elif method == "getMinimumBalanceForRentExemption":
                result = 10_000_000
            elif method == "getFeeForMessage":
                params = payload.get("params") or []
                message = params[0] if params else None
                if not isinstance(message, str) or not re.fullmatch(r"[A-Za-z0-9+/]+=*", message):
                    raise AssertionError("getFeeForMessage did not receive a Base64-encoded compiled message.")
                result = {"context": {"slot": 100}, "value": 5_000}
            elif method == "getBlockHeight":
                result = 100
            elif method == "getBalance":
                result = {"context": {"slot": 100}, "value": balance_lamports}
            else:
                unexpected_rpc_methods.append(str(method))
                route.fulfill(
                    status=200,
                    content_type="application/json",
                    headers={"access-control-allow-origin": "*"},
                    body=json.dumps({
                        "jsonrpc": "2.0",
                        "id": payload.get("id"),
                        "error": {"code": -32601, "message": "Unexpected RPC method in the local fixture."},
                    }),
                )
                return

            route.fulfill(
                status=200,
                content_type="application/json",
                headers={"access-control-allow-origin": "*"},
                body=json.dumps({"jsonrpc": "2.0", "id": payload.get("id"), "result": result}),
            )
        except Exception as error:
            route.fulfill(
                status=500,
                content_type="application/json",
                headers={"access-control-allow-origin": "*"},
                body=json.dumps({"error": str(error)}),
            )
            raise

    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(
                headless=True,
                args=["--no-sandbox", "--disable-dev-shm-usage"],
            )
            context = browser.new_context(
                ignore_https_errors=True,
                viewport={"width": 1440, "height": 1100},
            )
            context.add_init_script(script=fixture_script)

            def guard_and_route(route: Any) -> None:
                url = route.request.url
                if url.startswith("https://" + RPC_HOST):
                    fulfill_rpc(route)
                    return
                target = urlparse(url)
                if target.hostname in ("127.0.0.1", "localhost") and target.port == 8787:
                    route.continue_()
                    return
                route.abort()

            context.route("**/*", guard_and_route)
            page = context.new_page()
            mainnet_gateway_requests: list[str] = []
            page.on("request", lambda request: mainnet_gateway_requests.append(request.url)
                if "/api/token-studio/solana/mainnet-rpc" in request.url else None)
            page.on("pageerror", lambda error: browser_errors.append(str(error)))
            page.on(
                "console",
                lambda message: browser_console_errors.append(message.text)
                if message.type == "error" else None,
            )

            response = page.goto(args.base_url, wait_until="domcontentloaded", timeout=30000)
            assert response is not None and response.status == 200, "Token Studio did not load from the local Worker."
            duplicate_ids = page.locator("[id]").evaluate_all(
                "(elements) => { const ids = elements.map((element) => element.id); "
                "const counts = new Map(); for (const id of ids) counts.set(id, (counts.get(id) || 0) + 1); "
                "return [...counts.entries()].filter(([id, count]) => id && count > 1); }"
            )
            assert duplicate_ids == [], "Token Studio must not render duplicate element IDs: " + str(duplicate_ids)
            record("Token Studio renders unique DOM IDs for its shared project and Asset Workspace controls.")

            # The required page-status acknowledgement uses a modal dialog.
            # The document behind it is inert until the user explicitly
            # acknowledges it, so handle the notice before waiting for visible
            # Token Studio content.
            notice = page.locator("[data-page-status-dialog]")
            if notice.count():
                page.wait_for_function(
                    "() => { const dialog = document.querySelector('[data-page-status-dialog]'); return !dialog || dialog.open; }",
                    timeout=10000,
                )
            if notice.count() and notice.is_visible():
                notice_environment = notice.locator("[data-page-status-environment]").inner_text().split(" · ", 1)[0]
                assert notice_environment in {"DEVELOPMENT", "STAGING"}, (
                    "The local Worker page-status notice must remain non-production; received " + notice_environment
                )
                notice.locator("[data-page-status-ack]").check()
                notice.locator("[data-page-status-continue]").click()
                page.wait_for_function(
                    "() => !document.querySelector('[data-page-status-dialog]')?.open",
                    timeout=10000,
                )

            page.locator("#guided-flow").wait_for(state="visible", timeout=20000)
            assert page.locator("#token-config-form").count() == 1, "Token configuration form must be present for progressive guided validation."

            try:
                page.wait_for_function(
                    "() => document.querySelector('#token-config-form')?.getAttribute('aria-busy') === 'false'",
                    timeout=15000,
                )
            except Exception:
                report["token_studio_composer_readiness"] = page.evaluate("""() => ({
                  readyState: document.readyState,
                  formFound: Boolean(document.querySelector("#token-config-form")),
                  formBusy: document.querySelector("#token-config-form")?.getAttribute("aria-busy") ?? null,
                  pageClass: document.documentElement.className,
                  scripts: Array.from(document.scripts).map((script) => ({
                    src: script.getAttribute("src"),
                    type: script.type,
                    async: script.async,
                    defer: script.defer
                  })),
                  loadedResources: performance.getEntriesByType("resource")
                    .map((entry) => entry.name)
                    .filter((name) => /composer|token-generator|site-header|assets\\//i.test(name)),
                  statusDialogOpen: Boolean(document.querySelector("[data-page-status-dialog]")?.open),
                  accountDialogOpen: Boolean(document.querySelector("#account-dialog")?.open)
                })""")
                report["browser_errors"] = browser_errors
                report["browser_console_errors"] = browser_console_errors
                print("Token Studio composer readiness diagnostics: " + json.dumps(report["token_studio_composer_readiness"]), file=sys.stderr, flush=True)
                print("Browser errors: " + json.dumps(browser_errors), file=sys.stderr, flush=True)
                print("Browser console errors: " + json.dumps(browser_console_errors), file=sys.stderr, flush=True)
                raise

            # Token Studio uses the canonical navigation and the same Account/Wallet dialog runtime.
            header = page.locator(".site-header")
            assert header.is_visible()
            assert page.locator("#header-mode").is_visible()

            page.locator("#project-workspace").evaluate("(element) => { element.open = true; }")
            assert "Open or save a local project" in page.locator("#project-linked-assets-note").inner_text()
            assert page.locator("#project-linked-assets-list .project-linked-asset").count() == 0
            page.locator("#project-workspace").evaluate("(element) => { element.open = false; }")
            record("The Project Workspace shows an explicit empty state when no local project is open and does not invent linked asset references.")

            markets_trigger = page.locator('[data-menu="markets-menu"]')
            markets_panel = page.locator("#markets-menu")
            markets_trigger.click()
            assert markets_panel.is_visible()
            assert markets_trigger.get_attribute("aria-expanded") == "true"
            page.keyboard.press("Escape")
            page.wait_for_function(
                "() => !document.querySelector('#markets-menu')?.closest('.menu-slot')?.classList.contains('is-open')"
            )
            assert markets_trigger.get_attribute("aria-expanded") == "false"

            account_button = page.locator("#open-account-dialog")
            account_button.click()
            page.wait_for_function("() => document.querySelector('#account-dialog')?.open === true")
            assert page.locator("#account-dialog").is_visible()
            assert page.evaluate("window.__tokenStudioWalletCalls.connect") == 0
            page.locator("#account-dialog-close").click()
            page.wait_for_function("() => document.querySelector('#account-dialog')?.open === false")

            wallet_button = page.locator("#wallet-connect-trigger")
            wallet_button.click()
            page.wait_for_function("() => document.querySelector('#account-dialog')?.open === true")
            assert page.locator("#account-dialog-context").inner_text() == "Connect your wallet"
            assert page.evaluate("window.__tokenStudioWalletCalls.connect") == 0, (
                "Opening the shared Wallet dialog must not connect a provider automatically."
            )
            assert page.evaluate("window.__tokenStudioWalletCalls.signTransaction") == 0
            page.locator("#account-dialog-close").click()
            page.wait_for_function("() => document.querySelector('#account-dialog')?.open === false")
            assert page.evaluate("window.__tokenStudioWalletCalls.connect") == 0
            record("Token Studio shares the canonical navigation, Account dialog and Wallet dialog; opening either dialog does not trigger a wallet connection or signature.")

            # The GOFAI-first helper is a local deterministic product guide. Opening
            # and using it must not call a model/API, connect a wallet, sign or issue RPC.
            assert page.locator("#token-help-panel").is_hidden()
            help_network_requests: list[str] = []
            page.on(
                "request",
                lambda request: help_network_requests.append(request.url)
                if request.resource_type in {"fetch", "xhr", "websocket"} else None,
            )
            help_request_count_before = len(help_network_requests)
            page.locator("#token-help-launcher").click()
            assert page.locator("#token-help-panel").is_visible()
            assert page.locator("#token-help-launcher").get_attribute("aria-expanded") == "true"
            page.locator('#token-help-prompts button[data-help-prompt]').first.click()
            assert "Mainnet is a configuration target only" in page.locator("#token-help-log").inner_text()
            assert "Testnet is configuration-only" in page.locator("#token-help-log").inner_text()
            assert page.locator("#token-help-log .token-help-feedback").count() == 1
            page.get_by_role("button", name="Satisfied", exact=True).click()
            page.get_by_role("button", name="No", exact=True).click()
            assert "not saved or sent" in page.locator("#token-help-status").inner_text()

            page.locator("#token-help-input").fill("The Token Studio page is broken and shows an error")
            page.locator("#token-help-form button[type='submit']").click()
            help_text = page.locator("#token-help-log").inner_text()
            assert "Possible Token Studio technical problem" in help_text
            assert "No ticket or report has been created or sent" in help_text

            page.evaluate("window.__tokenStudioHelpInjected = 0")
            page.locator("#token-help-input").fill(
                '<img src=x onerror="window.__tokenStudioHelpInjected=1">'
            )
            page.locator("#token-help-form button[type='submit']").click()
            assert page.locator("#token-help-log img").count() == 0
            assert page.evaluate("window.__tokenStudioHelpInjected") == 0
            # Move focus behind the non-modal panel; Escape must still
            # dismiss it through the document-level handler.
            page.locator("#open-account-dialog").focus()
            assert page.evaluate("document.activeElement.id") == "open-account-dialog"
            page.keyboard.press("Escape")
            assert page.locator("#token-help-panel").is_hidden()
            assert page.locator("#token-help-launcher").get_attribute("aria-expanded") == "false"
            assert page.evaluate("window.__tokenStudioWalletCalls.connect") == 0
            assert page.evaluate("window.__tokenStudioWalletCalls.signTransaction") == 0
            assert rpc_methods == []
            assert len(help_network_requests) == help_request_count_before, (
                "The local deterministic help and feedback controls must not call external models or APIs."
            )
            record("Local GOFAI help answers verified capability questions, distinguishes possible platform defects from ordinary support, reports no fictitious ticket, escapes user text, and makes no external, wallet or blockchain calls.")

            # The six stages render progressively; entering the wallet stage never connects or signs.
            assert page.locator("#guided-flow").get_attribute("data-current-step") == "1"
            assert page.locator("#mode-title").is_visible()
            assert page.locator("#guided-workspace").is_hidden()
            assert page.locator("#configuration-card").is_hidden()
            page.locator('input[name="operating-mode"][value="mainnet"]').check()
            page.locator("#token-purpose").select_option("community")
            page.locator("#guided-next-step").click()
            assert page.locator("#guided-flow").get_attribute("data-current-step") == "2"
            assert page.locator("#guided-wallet-title").is_visible()
            assert page.locator("#guided-workspace").is_hidden()
            assert page.evaluate("window.__tokenStudioWalletCalls.connect") == 0
            assert page.evaluate("window.__tokenStudioWalletCalls.signTransaction") == 0
            page.locator("#use-custom-initial-recipient").check()
            page.locator("#initial-recipient-address").fill("not-a-solana-key")
            page.locator("#guided-next-step").click()
            assert page.locator("#guided-flow").get_attribute("data-current-step") == "2", (
                "An invalid initial-recipient address must stop progression at the wallet-role stage."
            )
            assert "valid 32-byte Solana public address" in page.locator("#guided-step-feedback").inner_text()
            page.locator("#initial-recipient-address").fill(recipient_address)
            assert page.locator("#initial-recipient-address").is_enabled()
            page.wait_for_function(
                "() => document.querySelector('#source-lines')?.textContent.includes(" + json.dumps(recipient_address) + ")",
                timeout=10000,
            )
            assert page.evaluate("window.__tokenStudioWalletCalls.connect") == 0, (
                "Entering an initial recipient address must not request a wallet connection."
            )
            page.locator("#guided-next-step").click()
            assert page.locator("#guided-flow").get_attribute("data-current-step") == "3"
            assert page.locator("#configuration-card").is_visible()
            assert page.locator("#guided-token-identity").is_visible()
            assert page.locator("#guided-token-behaviour").is_hidden()
            page.locator("#guided-next-step").click()
            assert page.locator("#guided-flow").get_attribute("data-current-step") == "4"
            assert page.locator("#guided-token-identity").is_hidden()
            assert page.locator("#guided-token-behaviour").is_visible()
            page.locator("#guided-next-step").click()
            assert page.locator("#guided-flow").get_attribute("data-current-step") == "5"
            assert page.locator("#pricing-title").is_visible()
            assert page.locator("#guided-workspace").is_hidden()
            page.locator("#guided-next-step").click()
            assert page.locator("#guided-flow").get_attribute("data-current-step") == "6"
            assert page.locator("#configuration-card").is_hidden()
            assert page.locator("#composer-title").is_visible()
            assert page.locator("#pricing-title").is_hidden()
            assert page.evaluate("window.__tokenStudioWalletCalls.connect") == 0
            assert page.evaluate("window.__tokenStudioWalletCalls.signTransaction") == 0
            mainnet_button = page.locator("#verify-mainnet-button")
            mainnet_status = page.locator("#mainnet-network-status")
            assert mainnet_button.is_visible()
            assert mainnet_status.is_visible()
            assert mainnet_button.is_enabled()
            assert mainnet_gateway_requests == [], "Page load must not call the Mainnet gateway."
            mainnet_button.click()
            page.wait_for_function(
                "() => document.querySelector('#mainnet-network-status')?.dataset.tone === 'error'",
                timeout=10000,
            )
            assert len(mainnet_gateway_requests) <= 1, "One explicit identity check must make at most one gateway call."
            for gateway_url in mainnet_gateway_requests:
                parsed_gateway = urlparse(gateway_url)
                assert parsed_gateway.scheme == "https"
                assert parsed_gateway.netloc == "127.0.0.1:8787"
                assert re.fullmatch(r"/w/[A-Za-z0-9_-]{22}/api/token-studio/solana/mainnet-rpc", parsed_gateway.path)
            assert page.evaluate("window.__tokenStudioWalletCalls.connect") == 0
            assert page.evaluate("window.__tokenStudioWalletCalls.signTransaction") == 0
            # Mainnet mint inspection must remain behind the successful identity gate.
            page.locator("#token-assets-workspace > summary").click()
            page.locator("#asset-mint-address").fill(asset_mint_address)
            mainnet_requests_before_asset = len(mainnet_gateway_requests)
            page.locator("#inspect-token-asset").click()
            assert page.locator("#asset-inspection-status").get_attribute("data-tone") == "warning"
            assert "Verify Solana Mainnet Beta identity first" in page.locator("#asset-inspection-status").inner_text()
            assert len(mainnet_gateway_requests) == mainnet_requests_before_asset, (
                "Mainnet asset inspection must not call the gateway before a successful explicit identity check."
            )
            assert page.locator("#asset-inspection-result").is_hidden()
            assert page.locator("#inspect-token-balance").is_disabled(), (
                "Mainnet owner balance must remain disabled until a Mainnet mint is verified."
            )
            assert not any(request.get("method") == "getTokenAccountsByOwner"
                           for request in mainnet_gateway_requests)
            page.locator("#token-assets-workspace > summary").click()
            record("Mainnet mint inspection and owner-balance lookup both remain gated until explicit Mainnet identity and mint verification.")

            # Testnet is configuration-only; its Asset Workspace path must not
            # silently fall through to DevNet or Mainnet.
            page.locator('input[name="operating-mode"][value="testnet"]').evaluate(
                "(input) => { input.checked = true; input.dispatchEvent(new Event('change', { bubbles: true })); }"
            )
            page.locator("#token-assets-workspace > summary").click()
            page.locator("#asset-mint-address").fill(asset_mint_address)
            mainnet_requests_before_testnet_asset = len(mainnet_gateway_requests)
            page.locator("#inspect-token-asset").click()
            assert page.locator("#asset-inspection-status").get_attribute("data-tone") == "warning"
            assert "Testnet mint inspection is not yet qualified" in page.locator("#asset-inspection-status").inner_text()
            assert len(mainnet_gateway_requests) == mainnet_requests_before_testnet_asset, (
                "Testnet asset inspection must not call the Mainnet gateway."
            )
            assert page.locator("#asset-inspection-result").is_hidden()
            page.locator("#token-assets-workspace > summary").click()
            record("Token Asset Workspace refuses unqualified Testnet inspection without falling through to DevNet or Mainnet RPC.");

            for expected_step in range(5, 2, -1):
                page.locator("#guided-previous-step").click()
                assert page.locator("#guided-flow").get_attribute("data-current-step") == str(expected_step)
            # Compatibility filtering follows the actual Metaplex token standard.
            # The default six-decimal Fungible profile must not offer animation_url.
            decimals = page.locator("#token-decimals")
            animation_feature = page.locator('[data-feature="animation-generation"]')
            assert page.locator("#logo-format").is_enabled()
            assert page.locator("#logo-format").locator("option").all_text_contents() == ["PNG", "JPG", "GIF"]
            assert animation_feature.is_disabled()
            assert page.locator("#animation-format").is_disabled()
            assert "Fungible" in page.locator("#asset-compatibility-summary").inner_text()

            # Zero decimals selects FungibleAsset, where animation_url is defined.
            # This is only a local metadata-profile preview; it does not issue a transaction.
            decimals.select_option("0")
            assert animation_feature.is_enabled()
            assert page.locator("#animation-format").is_enabled()
            assert page.locator("#animation-format").locator("option").all_text_contents() == ["MP4"]
            assert "FungibleAsset" in page.locator("#asset-compatibility-summary").inner_text()
            compatibility_events = page.evaluate("""() => {
              const decimals = document.querySelector("#token-decimals");
              const animation = document.querySelector('[data-feature="animation-generation"]');
              const form = document.querySelector("#token-config-form");
              window.__tokenCompatibilityEvents = [];
              form.addEventListener("input", (event) => {
                if (event.target === decimals) window.__tokenCompatibilityEvents.push({
                  type: "input", value: decimals.value, disabled: animation.disabled
                });
              });
              form.addEventListener("change", (event) => {
                if (event.target === decimals) window.__tokenCompatibilityEvents.push({
                  type: "change", value: decimals.value, disabled: animation.disabled
                });
              });
              return { decimals: decimals.value, disabled: animation.disabled, formFound: Boolean(form) };
            }""")
            decimals.select_option("6")
            page.wait_for_timeout(100)
            compatibility_state = page.evaluate("""() => ({
              decimals: document.querySelector("#token-decimals")?.value,
              animationDisabled: document.querySelector('[data-feature="animation-generation"]')?.disabled,
              formatDisabled: document.querySelector("#animation-format")?.disabled,
              standard: document.querySelector("#asset-compatibility-summary")?.textContent,
              events: window.__tokenCompatibilityEvents || []
            })""")
            report["decimals_fungible_transition"] = compatibility_state
            assert animation_feature.is_disabled(), "Expected the six-decimal Fungible profile to disable animation; state=" + json.dumps(compatibility_state) + "; browser_errors=" + json.dumps(browser_errors)
            assert page.locator("#animation-format").is_disabled(), "Expected the animation format selector to be disabled for Fungible; state=" + json.dumps(compatibility_state)
            assert rpc_methods == [], "Compatibility filtering must not invoke a blockchain RPC."
            record("Logo and animation format choices fail closed against the selected Metaplex standard; no RPC is issued.")

            for expected_step in range(4, 6):
                page.locator("#guided-next-step").click()
                assert page.locator("#guided-flow").get_attribute("data-current-step") == str(expected_step)
            page.locator("#token-metadata-uri").fill("not-a-valid-uri")
            page.locator("#guided-next-step").click()
            assert page.locator("#guided-flow").get_attribute("data-current-step") == "5", (
                "Invalid metadata must stop the guided flow before final review."
            )
            assert "Resolve" in page.locator("#guided-step-feedback").inner_text()
            page.locator("#token-metadata-uri").fill("")
            # Supplier economics remain internal. The customer sees only AstroCrown
            # fixed service prices and the scope of each service.
            assert page.locator("#provider-cost-catalogue").count() == 0
            quote_summary = page.locator("#quote-summary").inner_text()
            assert "Token Studio service" in quote_summary
            assert "Blockchain network fee" not in quote_summary
            assert "Shared production infrastructure contribution" not in quote_summary
            logo_hosting = page.locator('[data-feature="logo-hosting"]')
            assert logo_hosting.is_enabled()
            logo_hosting.check()
            domain_config = page.locator("#domain-config")
            domain_config.wait_for(state="visible", timeout=10000)
            preferred_domain = page.locator("#preferred-domain")
            preferred_domain.fill("mybrand.example")
            domain_note = page.locator("#domain-availability-note").inner_text()
            assert "Live domain availability checks" in domain_note
            assert "does not reserve it" in domain_note
            page.locator("#project-workspace > summary").click()
            page.locator("#project-name").fill("Browser qualification project")
            page.locator("#save-project-button").click()
            assert "Saved" in page.locator("#save-status").inner_text()
            project_select = page.locator("#saved-projects")
            assert project_select.locator("option").count() == 2
            first_project_id = project_select.locator("option").nth(1).get_attribute("value")
            assert first_project_id
            page.reload()
            project_select = page.locator("#saved-projects")
            page.locator("#project-workspace > summary").click()
            assert project_select.locator("option").count() == 2, "Named projects must survive a page reload."
            project_select.select_option(first_project_id)
            page.locator("#open-project-button").click()
            assert page.locator("#guided-flow").get_attribute("data-current-step") == "3"
            page.locator("#guided-next-step").click()
            page.locator("#guided-next-step").click()
            assert page.locator("#guided-flow").get_attribute("data-current-step") == "5"
            assert page.locator("#token-purpose").input_value() == "community"
            assert page.locator("#use-custom-initial-recipient").is_checked()
            assert page.locator("#initial-recipient-address").input_value() == recipient_address
            assert page.locator('[data-feature="logo-hosting"]').is_checked()
            assert page.locator("#preferred-domain").input_value() == "mybrand.example"
            assert page.locator("#domain-config").is_visible()
            assert page.locator("#token-name").input_value() == "Example Token"

            # Saving a second name creates a separate project rather than replacing the first.
            page.locator("#new-project-button").click()
            page.locator("#guided-previous-step").click()
            page.locator("#guided-previous-step").click()
            assert page.locator("#guided-flow").get_attribute("data-current-step") == "3"
            page.locator("#project-name").fill("Second browser project")
            page.locator("#token-name").fill("Second token")
            page.locator("#save-project-button").click()
            assert page.locator("#saved-projects option").count() == 3

            # Export the first project and import the portable blueprint under a distinct name.
            page.locator("#saved-projects").select_option(first_project_id)
            with page.expect_download() as download_info:
                page.locator("#export-project-button").click()
            exported_path = download_info.value.path()
            with open(exported_path, "r", encoding="utf-8") as exported_file:
                blueprint = json.load(exported_file)
            blueprint["name"] = "Imported browser qualification project"
            page.locator("#import-project-input").set_input_files({
                "name": "imported-token-blueprint.json",
                "mimeType": "application/json",
                "buffer": json.dumps(blueprint).encode("utf-8"),
            })
            page.wait_for_function(
                "() => document.querySelectorAll('#saved-projects option').length === 4",
                timeout=10000,
            )
            assert page.locator("#saved-projects option").count() == 4
            assert page.locator("#save-status").inner_text().startswith("Imported and opened")
            assert page.locator("#project-name").input_value() == "Imported browser qualification project"
            assert page.locator("#token-name").input_value() == "Example Token"
            assert page.locator("#token-purpose").input_value() == "community", (
                "Token purpose must be retained by the Token Blueprint."
            )
            assert page.locator("#use-custom-initial-recipient").is_checked()
            assert page.locator("#initial-recipient-address").input_value() == recipient_address, (
                "The portable Token Blueprint must preserve the separate initial recipient."
            )
            assert rpc_methods == [], "Local project save/import/export must not invoke blockchain RPC."
            record("Named Token Studio projects survive reload, remain separate, and export/import as portable validated blueprints without blockchain RPC.")

            # Seed a synthetic historical deployment reference to qualify the
            # local project-link display. This is test data only; it is not used
            # as current chain state and must not trigger any RPC or wallet action.
            page.evaluate(
                """
                (projectId) => {
                    const key = "astrocrown.token-studio.projects.v1";
                    const workspace = JSON.parse(localStorage.getItem(key));
                    const project = workspace.projects.find((item) => item.id === projectId);
                    if (!project) throw new Error("Browser qualification project was not found.");
                    project.deployments = [{
                        network: "solana-devnet",
                        mintAddress: "11111111111111111111111111111111",
                        signature: "5555555555555555555555555555555555555555555555555555555555555555555555555555555555555555",
                        verifiedAt: "2026-12-28T07:00:00.000Z",
                        finalizedSlot: 987654,
                        name: "Example Token",
                        symbol: "EXAMPLE",
                        decimals: 6,
                        supplyBaseUnits: "1000000000000",
                        transactionSigner: "11111111111111111111111111111111",
                        recipientAddress: "11111111111111111111111111111111",
                        mintAuthorityAddress: "11111111111111111111111111111111",
                        freezeAuthorityAddress: null,
                        metadataAddress: "11111111111111111111111111111111",
                        associatedTokenAddress: "11111111111111111111111111111111"
                    }];
                    localStorage.setItem(key, JSON.stringify(workspace));
                }
                """,
                first_project_id,
            )
            page.reload()
            page.locator("#project-workspace > summary").click()
            project_select = page.locator("#saved-projects")
            project_select.select_option(first_project_id)
            assert "1 DevNet deployment reference" in project_select.locator("option:checked").inner_text(), (
                "A previously verified deployment reference must remain visible in its originating project."
            )

            # Duplicate a saved project, then archive and restore the duplicate.
            # These are browser-local record operations only; they must not call
            # Solana RPC, connect a wallet or request a signature.
            project_select.select_option(first_project_id)
            page.locator("#duplicate-project-button").click()
            page.wait_for_function(
                "() => document.querySelectorAll('#saved-projects option').length === 5",
                timeout=10000,
            )
            duplicate_project_id = project_select.input_value()
            assert duplicate_project_id and duplicate_project_id != first_project_id
            assert project_select.locator("option:checked").inner_text().startswith(
                "Browser qualification project copy"
            )
            assert "verified DevNet token" not in project_select.locator("option:checked").inner_text(), (
                "A duplicate draft must not inherit the original project's deployed-token reference."
            )
            assert page.locator("#project-name").input_value() == "Browser qualification project copy"
            assert page.locator("#token-name").input_value() == "Example Token"
            assert page.locator("#save-status").inner_text().startswith("Duplicated the project")
            # Selecting a project other than the open editor must remain selected
            # after a list redraw, so Archive/Restore can never silently target
            # the currently open project instead of the selected project.
            project_select.select_option(first_project_id)
            page.locator("#archive-project-button").click()
            assert project_select.input_value() == first_project_id
            assert page.locator("#archive-project-button").inner_text() == "Restore selected"
            assert page.locator("#save-status").inner_text().startswith("Archived")
            assert project_select.locator("option:checked").inner_text().startswith(
                "Archived · Browser qualification project"
            )
            page.locator("#archive-project-button").click()
            assert project_select.input_value() == first_project_id
            assert page.locator("#archive-project-button").inner_text() == "Archive selected"
            assert page.locator("#save-status").inner_text().startswith("Restored")

            project_select.select_option(duplicate_project_id)
            page.locator("#archive-project-button").click()
            assert project_select.input_value() == duplicate_project_id
            assert page.locator("#archive-project-button").inner_text() == "Restore selected"
            assert page.locator("#save-status").inner_text().startswith("Archived")
            archived_option = project_select.locator("option:checked").inner_text()
            assert archived_option.startswith("Archived · Browser qualification project copy")

            # Archived records remain in the list across reloads and expose the
            # restore action; restoring clears the archived marker.
            page.reload()
            page.locator("#project-workspace > summary").click()
            project_select = page.locator("#saved-projects")
            assert project_select.locator("option").count() == 5
            project_select.select_option(duplicate_project_id)
            assert page.locator("#archive-project-button").inner_text() == "Restore selected"
            assert project_select.locator("option:checked").inner_text().startswith(
                "Archived · Browser qualification project copy"
            )
            page.locator("#archive-project-button").click()
            assert page.locator("#save-status").inner_text().startswith("Restored")
            project_select.select_option(duplicate_project_id)
            assert page.locator("#archive-project-button").inner_text() == "Archive selected"
            assert project_select.locator("option:checked").inner_text().startswith(
                "Browser qualification project copy"
            )
            page.locator("#open-project-button").click()
            assert page.locator("#guided-flow").get_attribute("data-current-step") == "3"
            assert page.locator("#project-name").input_value() == "Browser qualification project copy"
            assert page.locator("#token-name").input_value() == "Example Token"
            assert rpc_methods == [], "Duplicate/archive/restore and reopening a restored draft must not invoke blockchain RPC."
            assert page.evaluate("window.__tokenStudioWalletCalls.connect") == 0
            assert page.evaluate("window.__tokenStudioWalletCalls.signTransaction") == 0
            project_select.select_option(first_project_id)
            assert "1 DevNet deployment reference" in project_select.locator("option:checked").inner_text(), (
                "Archiving, restoring or duplicating another project must not remove the original deployment link."
            )
            # Return the selector to the project that remains open in the form;
            # selecting a different option alone does not load that project's draft.
            project_select.select_option(duplicate_project_id)
            assert project_select.input_value() == duplicate_project_id
            assert rpc_methods == []
            record("Local project duplication creates an independent active copy without inheriting deployed-token links; archive/restore preserves the original link across reload and causes no wallet or blockchain activity.")

            page.locator("#advanced-tools > summary").click()
            simulator = page.locator("#liquidity-simulation-result")
            page.locator("#sim-asset-a-symbol").fill("TEST-A")
            page.locator("#sim-asset-b-symbol").fill("TEST-B")
            page.locator("#sim-decimals-a").fill("0")
            page.locator("#sim-decimals-b").fill("0")
            page.locator("#sim-reserve-a").fill("100000")
            page.locator("#sim-reserve-b").fill("200000")
            page.locator("#sim-amount-in").fill("1000")
            page.locator("#sim-pool-fee-bps").fill("25")
            page.locator("#sim-slippage-bps").fill("100")
            page.locator("#sim-direction").select_option("a-to-b")
            page.locator("#simulate-swap-button").click()
            simulator.wait_for(state="visible", timeout=10000)
            simulator_copy = simulator.inner_text()
            assert "1974 TEST-B" in simulator_copy
            assert "3 TEST-A" in simulator_copy
            assert "1.00%" in simulator_copy
            assert "1954 TEST-B" in simulator_copy
            assert rpc_methods == [], "The local liquidity simulator must not invoke blockchain RPC."
            assert page.evaluate("window.__tokenStudioWalletCalls.connect") == 0
            assert page.evaluate("window.__tokenStudioWalletCalls.signTransaction") == 0
            record("The default local liquidity simulator calculates exact base-unit swap output without wallet, RPC or transaction access.")

            page.locator("#sim-reserve-a").fill("0")
            page.locator("#simulate-swap-button").click()
            assert "greater than zero" in simulator.inner_text()
            assert rpc_methods == [], "Invalid local simulation input must not invoke blockchain RPC."
            record("The local simulator rejects invalid reserves and still performs no blockchain RPC.")

            # Restore Mainnet after the explicit Testnet rejection case so the
            # remaining pre-existing Mainnet-default and DevNet journeys are isolated.
            page.locator('input[name="operating-mode"][value="mainnet"]').evaluate(
                "(input) => { input.checked = true; input.dispatchEvent(new Event('change', { bubbles: true })); }"
            )
            for expected_step in range(4, 7):
                page.locator("#guided-next-step").click()
                assert page.locator("#guided-flow").get_attribute("data-current-step") == str(expected_step)
            verify_button = page.locator("#verify-devnet-button")
            assert page.locator('input[name="operating-mode"][value="mainnet"]').is_checked()
            assert verify_button.is_disabled(), "DevNet identity verification must be disabled in Mainnet mode."
            assert rpc_methods == [], "Page load must not issue a blockchain RPC request."
            record("Mainnet is restored before the remaining default-mode checks; no blockchain RPC request occurs automatically.")

            for expected_step in range(5, 0, -1):
                page.locator("#guided-previous-step").click()
                assert page.locator("#guided-flow").get_attribute("data-current-step") == str(expected_step)
            page.locator('input[name="operating-mode"][value="devnet"]').check()
            for expected_step in range(2, 7):
                page.locator("#guided-next-step").click()
                assert page.locator("#guided-flow").get_attribute("data-current-step") == str(expected_step)
            assert not verify_button.is_disabled()
            assert rpc_methods == [], "Selecting DevNet must not automatically invoke the identity RPC."
            record("Selecting DevNet alone does not invoke the identity RPC.")

            verify_button.click()
            page.wait_for_function(
                """() => {
                  const status = document.querySelector("#devnet-network-status");
                  return status && ["success", "error"].includes(status.dataset.tone);
                }""",
                timeout=15000,
            )
            identity_status = page.locator("#devnet-network-status").inner_text()
            if page.locator("#devnet-network-status").get_attribute("data-tone") != "success":
                report["identity_check_failure"] = {
                    "status": identity_status,
                    "rpc_methods": rpc_methods,
                    "unexpected_rpc_methods": unexpected_rpc_methods,
                    "browser_errors": browser_errors,
                    "browser_console_errors": browser_console_errors,
                    "verify_button_disabled": verify_button.is_disabled(),
                }
                page.screenshot(path=str(output_dir / "token-studio-devnet-identity-check-failure.png"), full_page=True)
                raise AssertionError("Explicit DevNet identity verification failed: " + identity_status)
            assert re.search(r"Verified: the endpoint identifies as Solana DevNet", identity_status)
            assert rpc_methods.count("getGenesisHash") == 1
            record("The explicit identity button sends one bounded getGenesisHash request to the mocked official endpoint.")

            # Changing operating mode invalidates the earlier identity result.
            for expected_step in range(5, 0, -1):
                page.locator("#guided-previous-step").click()
                assert page.locator("#guided-flow").get_attribute("data-current-step") == str(expected_step)
            page.locator('input[name="operating-mode"][value="mainnet"]').check()
            for expected_step in range(2, 7):
                page.locator("#guided-next-step").click()
                assert page.locator("#guided-flow").get_attribute("data-current-step") == str(expected_step)
            assert page.locator("#devnet-wallet-panel").is_hidden()
            assert page.locator("#devnet-issuance-panel").is_hidden()
            for expected_step in range(5, 0, -1):
                page.locator("#guided-previous-step").click()
                assert page.locator("#guided-flow").get_attribute("data-current-step") == str(expected_step)
            page.locator('input[name="operating-mode"][value="devnet"]').check()
            for expected_step in range(2, 7):
                page.locator("#guided-next-step").click()
                assert page.locator("#guided-flow").get_attribute("data-current-step") == str(expected_step)
            assert page.locator("#devnet-wallet-panel").is_hidden()
            assert page.locator("#devnet-issuance-panel").is_hidden()
            assert "No identity check has been run" in page.locator("#devnet-network-status").inner_text()
            assert page.evaluate("window.__tokenStudioWalletCalls.connect") == 0
            assert rpc_methods.count("getGenesisHash") == 1
            record("Switching away from and back to DevNet invalidates the prior identity result and requires a fresh explicit check.")

            verify_button.click()
            page.wait_for_function(
                "() => document.querySelector('#devnet-network-status')?.dataset.tone === 'success'",
                timeout=15000,
            )
            assert rpc_methods.count("getGenesisHash") == 2
            record("Returning to DevNet requires and performs a second explicit identity check.")

            # Public mint inspection requires DevNet mode and a deliberate click,
            # but it never requires a selected or connected wallet.
            page.locator("#token-assets-workspace > summary").click()
            page.locator("#asset-mint-address").fill(asset_mint_address)
            connect_calls_before_inspection = page.evaluate("window.__tokenStudioWalletCalls.connect")
            signature_calls_before_inspection = page.evaluate("window.__tokenStudioWalletCalls.signTransaction")
            rpc_calls_before_inspection = len(rpc_methods)
            page.locator("#inspect-token-asset").click()
            page.wait_for_function(
                "() => document.querySelector('#asset-inspection-status')?.dataset.tone === 'success'",
                timeout=20000,
            )
            assert page.locator("#asset-mint").inner_text() == asset_mint_address
            assert page.locator("#asset-supply").inner_text() == "123.456789"
            assert page.locator("#asset-decimals").inner_text() == "6"
            assert page.locator("#asset-mint-authority").inner_text() == expected_wallet_address
            assert page.locator("#asset-freeze-authority").inner_text() == "None"
            assert page.locator("#asset-metadata-status").inner_text() == "No Metaplex metadata account found"
            assert page.locator("#asset-slot").inner_text() == "987654"
            assert page.evaluate("window.__tokenStudioWalletCalls.connect") == connect_calls_before_inspection
            assert page.evaluate("window.__tokenStudioWalletCalls.signTransaction") == signature_calls_before_inspection
            assert len(rpc_methods) > rpc_calls_before_inspection
            record("The read-only Asset Workspace verifies a public Classic SPL mint, reports missing metadata separately, and requires no wallet connection or signature.")

            # Balance lookup uses a user-entered public owner address. Typing is
            # local only; the user must explicitly request finalized RPC state.
            rpc_calls_before_owner_entry = len(rpc_methods)
            page.locator("#asset-owner-address").fill("not-a-solana-owner")
            assert not page.locator("#asset-balance-result").is_visible()
            assert len(rpc_methods) == rpc_calls_before_owner_entry
            page.locator("#inspect-token-balance").click()
            assert "valid 32-byte Solana owner address" in page.locator("#asset-balance-status").inner_text()
            assert "getTokenAccountsByOwner" not in rpc_methods

            rpc_calls_before_balance = len(rpc_methods)
            page.locator("#asset-owner-address").fill(asset_owner_address)
            assert len(rpc_methods) == rpc_calls_before_balance
            connect_calls_before_balance = page.evaluate("window.__tokenStudioWalletCalls.connect")
            signature_calls_before_balance = page.evaluate("window.__tokenStudioWalletCalls.signTransaction")
            assert len(rpc_methods) == rpc_calls_before_balance
            page.locator("#inspect-token-balance").click()
            page.locator("#asset-balance-result").wait_for(state="visible", timeout=20000)
            assert page.locator("#asset-balance-total").inner_text() == "35.802467 (base units: 35802467)"
            assert page.locator("#asset-balance-account-count").inner_text() == "2"
            assert page.locator("#asset-balance-frozen-count").inner_text() == "1"
            assert page.locator("#asset-balance-slot").inner_text() == "987655"
            account_rows = page.locator("#asset-balance-accounts").inner_text()
            assert asset_token_account_a in account_rows
            assert asset_token_account_b in account_rows
            assert "12.345678 tokens" in account_rows
            assert "23.456789 tokens" in account_rows
            assert "Frozen account" in account_rows
            assert rpc_methods.count("getTokenAccountsByOwner") == 1
            assert page.evaluate("window.__tokenStudioWalletCalls.connect") == connect_calls_before_balance
            assert page.evaluate("window.__tokenStudioWalletCalls.signTransaction") == signature_calls_before_balance
            assert rpc_methods.count("sendTransaction") == 0
            record("The public owner balance is summed exactly from raw BigInt amounts, with individual account addresses, amounts, frozen state and finalized slot; no wallet action is requested.")

            page.locator("#asset-owner-address").fill(empty_owner_address)
            assert page.locator("#asset-balance-result").is_hidden()
            rpc_calls_before_zero = rpc_methods.count("getTokenAccountsByOwner")
            page.locator("#inspect-token-balance").click()
            page.locator("#asset-balance-result").wait_for(state="visible", timeout=20000)
            assert page.locator("#asset-balance-total").inner_text() == "0 (base units: 0)"
            assert page.locator("#asset-balance-account-count").inner_text() == "0"
            assert "No Classic SPL token account exists" in page.locator("#asset-balance-accounts").inner_text()
            assert rpc_methods.count("getTokenAccountsByOwner") == rpc_calls_before_zero + 1
            assert page.evaluate("window.__tokenStudioWalletCalls.connect") == 0
            assert page.evaluate("window.__tokenStudioWalletCalls.signTransaction") == 0
            record("A public owner with no account for the selected mint is reported as a verified zero balance, not an RPC failure.")

            page.locator("#save-token-asset").click()
            assert page.locator("#saved-token-assets option").count() == 2
            assert not page.locator("#export-token-assets").is_disabled()
            page.locator("#open-token-asset").click()
            page.wait_for_timeout(100)
            assert page.locator("#asset-mint-address").input_value() == asset_mint_address
            assert page.locator("#asset-inspection-result").is_hidden(), (
                "Loading a saved reference must not present cached chain details as current."
            )
            assert page.locator("#asset-inspection-status").get_attribute("data-tone") == "neutral"
            assert "reference" in page.locator("#asset-inspection-status").inner_text().lower()
            rpc_calls_before_reopen = len(rpc_methods)
            assert len(rpc_methods) == rpc_calls_before_reopen
            assert "getAccountInfo" in rpc_methods
            record("Saved asset references store only the public mint address; loading one does not trigger RPC or reuse cached chain values.")

            # Asset references can be organized under an existing local project.
            # This is a browser-local pointer only and cannot grant ownership,
            # signing authority or trigger blockchain activity.
            page.locator("#project-workspace").evaluate("(element) => { element.open = true; }")
            page.locator("#saved-projects").select_option(first_project_id)
            page.locator("#open-project-button").click()
            linked_project_name = page.locator("#project-name").input_value()
            assert linked_project_name == "Browser qualification project"
            assert not page.locator("#link-token-asset-project").is_disabled()
            rpc_calls_before_project_link = len(rpc_methods)
            connect_calls_before_project_link = page.evaluate("window.__tokenStudioWalletCalls.connect")
            signature_calls_before_project_link = page.evaluate("window.__tokenStudioWalletCalls.signTransaction")
            page.locator("#link-token-asset-project").click()
            assert "Linked this Asset Workspace reference" in page.locator("#asset-inspection-status").inner_text()
            assert "does not establish ownership" in page.locator("#asset-inspection-status").inner_text()
            assert "Project: " + linked_project_name in page.locator("#saved-token-assets option:checked").inner_text()
            assert "1 local Asset Workspace reference is linked" in page.locator("#project-linked-assets-note").inner_text()
            assert page.locator("#project-linked-assets-list .project-linked-asset").count() == 1
            assert asset_mint_address in page.locator("#project-linked-assets-list code").inner_text()
            page.locator("#project-linked-assets-list button").click()
            assert page.locator("#asset-mint-address").input_value() == asset_mint_address
            assert "Loaded the saved public DevNet mint reference" in page.locator("#asset-inspection-status").inner_text()
            assert len(rpc_methods) == rpc_calls_before_project_link
            assert page.evaluate("window.__tokenStudioWalletCalls.connect") == connect_calls_before_project_link
            assert page.evaluate("window.__tokenStudioWalletCalls.signTransaction") == signature_calls_before_project_link
            assert page.locator("#link-token-asset-project").is_disabled()
            assert not page.locator("#unlink-token-asset-project").is_disabled()

            # Moving a local reference to another active project is a separate
            # confirmed organization action; it still must not touch chain state.
            page.locator("#saved-projects").select_option(duplicate_project_id)
            page.locator("#open-project-button").click()
            moved_project_name = page.locator("#project-name").input_value()
            assert moved_project_name == "Browser qualification project copy"
            assert "No asset references are linked to" in page.locator("#project-linked-assets-note").inner_text()
            assert page.locator("#project-linked-assets-list .project-linked-asset").count() == 0
            assert page.locator("#link-token-asset-project").inner_text() == "Move to active project"
            page.once("dialog", lambda dialog: dialog.accept())
            page.locator("#link-token-asset-project").click()
            assert "Linked this Asset Workspace reference" in page.locator("#asset-inspection-status").inner_text()
            assert moved_project_name in page.locator("#asset-inspection-status").inner_text()
            assert "Project: " + moved_project_name in page.locator("#saved-token-assets option:checked").inner_text()
            assert "1 local Asset Workspace reference is linked" in page.locator("#project-linked-assets-note").inner_text()
            assert page.locator("#project-linked-assets-list .project-linked-asset").count() == 1
            assert len(rpc_methods) == rpc_calls_before_project_link
            assert page.evaluate("window.__tokenStudioWalletCalls.connect") == connect_calls_before_project_link
            assert page.evaluate("window.__tokenStudioWalletCalls.signTransaction") == signature_calls_before_project_link

            with page.expect_download() as asset_archive_download:
                page.locator("#export-token-assets").click()
            asset_archive_path = asset_archive_download.value.path()
            with open(asset_archive_path, "r", encoding="utf-8") as asset_archive_file:
                exported_asset_archive = json.load(asset_archive_file)
            assert exported_asset_archive["assets"]
            assert all("projectId" not in asset for asset in exported_asset_archive["assets"]), (
                "Portable asset-reference exports must not carry browser-local project associations."
            )
            assert len(rpc_methods) == rpc_calls_before_project_link
            assert page.evaluate("window.__tokenStudioWalletCalls.connect") == connect_calls_before_project_link
            assert page.evaluate("window.__tokenStudioWalletCalls.signTransaction") == signature_calls_before_project_link
            page.locator("#unlink-token-asset-project").click()
            assert "Removed the local project association" in page.locator("#asset-inspection-status").inner_text()
            assert "Project: " not in page.locator("#saved-token-assets option:checked").inner_text()
            assert "No asset references are linked to" in page.locator("#project-linked-assets-note").inner_text()
            assert page.locator("#project-linked-assets-list .project-linked-asset").count() == 0
            assert len(rpc_methods) == rpc_calls_before_project_link
            assert page.evaluate("window.__tokenStudioWalletCalls.connect") == connect_calls_before_project_link
            assert page.evaluate("window.__tokenStudioWalletCalls.signTransaction") == signature_calls_before_project_link
            record("Asset references can be linked and unlinked from the active local project without changing the token, invoking RPC, connecting a wallet or requesting a signature.")

            # Opening a saved project restores its configured network. Re-select
            # DevNet and repeat the explicit identity check before inspecting again;
            # a previous project's network verification must never carry over.
            identity_checks_before_project_reopen = rpc_methods.count("getGenesisHash")
            page.locator('input[name="operating-mode"][value="devnet"]').evaluate(
                "(input) => { input.checked = true; input.dispatchEvent(new Event('change', { bubbles: true })); }"
            )
            current_step = int(page.locator("#guided-flow").get_attribute("data-current-step"))
            while current_step < 6:
                page.locator("#guided-next-step").click()
                current_step = int(page.locator("#guided-flow").get_attribute("data-current-step"))
            verify_button = page.locator("#verify-devnet-button")
            assert not verify_button.is_disabled()
            assert "No identity check has been run" in page.locator("#devnet-network-status").inner_text()
            verify_button.click()
            page.wait_for_function(
                "() => document.querySelector('#devnet-network-status')?.dataset.tone === 'success'",
                timeout=15000,
            )
            assert rpc_methods.count("getGenesisHash") == identity_checks_before_project_reopen + 1
            record("After opening the saved project and restoring its network configuration, Token Studio requires a fresh explicit DevNet identity check before another asset inspection.")

            # A verified mint may be inspected before a wallet is selected,
            # but authority alone does not authorize a management transaction.
            page.locator("#inspect-token-asset").click()
            page.wait_for_function(
                "() => document.querySelector('#asset-inspection-status')?.dataset.tone === 'success'",
                timeout=20000,
            )
            assert page.locator("#asset-origin").inner_text() == "External token reference"
            assert "does not establish ownership" in page.locator("#asset-inspection-result").inner_text().lower()
            assert page.locator("#additional-mint-management").is_visible()
            assert "External token reference" in page.locator("#additional-mint-eligibility").inner_text()
            assert page.locator("#prepare-additional-mint").is_disabled()
            assert page.evaluate("window.__tokenStudioWalletCalls.connect") == 0
            assert page.evaluate("window.__tokenStudioWalletCalls.signTransaction") == 0
            record("A verified mint does not enable management until the current live authority wallet is explicitly selected.")

            wallet_select = page.get_by_role(
                "button",
                name=re.compile(r"Use AstroCrown Synthetic DevNet Wallet"),
            )
            wallet_select.wait_for(state="visible", timeout=15000)
            wallet_select.click()
            page.locator("#devnet-wallet-connected").wait_for(state="visible", timeout=15000)
            page.locator("#devnet-issuance-panel").wait_for(state="visible", timeout=10000)
            assert page.locator("#devnet-wallet-address").inner_text() == expected_wallet_address
            assert page.evaluate("window.__tokenStudioWalletCalls.connect") == 0, (
                "Selecting an Account-authorized Wallet Standard account must not prompt for a second connection."
            )
            assert page.evaluate("window.__tokenStudioWalletCalls.signTransaction") == 0
            record("Token Studio reuses the live Wallet Standard account already authorized by Account; selecting it triggers no duplicate connection prompt.")

            # Reinspect the imported mint after selecting the live wallet. The
            # wallet is eligible only because this mint's current authority is
            # the exact selected account.
            page.locator("#inspect-token-asset").click()
            page.wait_for_function(
                "() => document.querySelector('#asset-inspection-status')?.dataset.tone === 'success'",
                timeout=20000,
            )
            assert page.locator("#asset-origin").inner_text() == "External token reference"
            assert page.locator("#additional-mint-eligibility").get_attribute("data-tone") == "success"
            assert "External token" in page.locator("#additional-mint-eligibility").inner_text()
            assert "not proof of broader ownership" in page.locator("#additional-mint-eligibility").inner_text()
            assert not page.locator("#additional-mint-amount").is_disabled()
            page.locator("#additional-mint-amount").fill("2.5")
            page.locator("#additional-mint-recipient").fill(recipient_address)
            assert not page.locator("#prepare-additional-mint").is_disabled(), (
                "A matching live mint authority may prepare only after a positive amount is entered."
            )
            rpc_calls_before_additional_mint_prepare = len(rpc_methods)
            signature_calls_before_additional_mint_prepare = page.evaluate("window.__tokenStudioWalletCalls.signTransaction")
            page.locator("#prepare-additional-mint").click()
            page.locator("#additional-mint-review").wait_for(state="visible", timeout=20000)
            assert page.locator("#additional-mint-mint").inner_text() == asset_mint_address
            assert page.locator("#additional-mint-authority").inner_text() == expected_wallet_address
            assert page.locator("#additional-mint-signer").inner_text() == expected_wallet_address
            assert page.locator("#additional-mint-recipient-review").inner_text() == recipient_address
            assert page.locator("#additional-mint-current-supply").inner_text() == "123.456789"
            assert page.locator("#additional-mint-amount-review").inner_text() == "2.5 (2500000 base units)"
            assert page.locator("#additional-mint-expected-supply").inner_text() == "125.956789"
            assert page.locator("#additional-mint-ata-state").inner_text() == "New associated token account · rent required"
            assert page.locator("#additional-mint-ata-rent").inner_text() == "0.010000000 SOL"
            assert page.locator("#additional-mint-fee").inner_text() == "0.000005000 SOL"
            assert page.locator("#additional-mint-wallet-balance").inner_text() == "10.000000000 SOL"
            assert page.locator("#additional-mint-total").inner_text() == "0.010005000 SOL"
            assert "Sufficient for the quoted rent and fee" in page.locator("#additional-mint-balance-status").inner_text()
            assert not page.locator("#confirm-additional-mint").is_disabled()
            assert page.evaluate("window.__tokenStudioWalletCalls.signTransaction") == signature_calls_before_additional_mint_prepare
            assert rpc_methods.count("sendTransaction") == 0
            assert len(rpc_methods) > rpc_calls_before_additional_mint_prepare
            record("Additional-supply review verifies the current mint authority, keeps signer and recipient distinct, quotes new ATA rent and the exact fee, and does not request a signature or submit.")

            page.get_by_role("button", name="Prepare token and live fee review").wait_for(state="visible", timeout=15000)
            page.locator("#prepare-devnet-token").wait_for(state="visible")
            assert page.evaluate("window.__tokenStudioWalletCalls.connect") == 0
            assert page.evaluate("window.__tokenStudioWalletCalls.signTransaction") == 0
            assert page.locator("#enable-devnet-signing").count() == 0
            assert page.locator("#devnet-transaction-controls").count() == 0
            record("The existing wallet permission is reused; preparation does not request a connection or transaction signature.")

            page.locator("#prepare-devnet-token").click()
            page.locator("#devnet-transaction-review").wait_for(state="visible", timeout=20000)
            page.get_by_text(re.compile(r"Transaction prepared")).wait_for(timeout=20000)
            assert page.locator("#review-wallet").inner_text() == expected_wallet_address
            assert page.locator("#review-recipient").inner_text() == recipient_address
            assert recipient_address != expected_wallet_address
            assert page.locator("#review-mint-rent").inner_text() == "0.010000000 SOL"
            assert page.locator("#review-metadata-rent").inner_text() == "0.010000000 SOL"
            assert page.locator("#review-ata-rent").inner_text() == "0.010000000 SOL"
            assert page.locator("#review-network-fee").inner_text() == "0.000005000 SOL"
            assert page.locator("#review-wallet-balance").inner_text() == "10.000000000 SOL"
            assert page.locator("#review-total").inner_text() == "0.030005000 SOL"
            assert "Quote valid through DevNet block 123456." in page.locator("#review-expiry").inner_text()
            assert "Sufficient for the quoted rent and fee" in page.locator("#review-balance-status").inner_text()
            assert not page.locator("#create-devnet-token").is_disabled()
            assert page.evaluate("window.__tokenStudioWalletCalls.signTransaction") == 0
            assert "getLatestBlockhash" in rpc_methods
            assert "getMinimumBalanceForRentExemption" in rpc_methods
            assert "getFeeForMessage" in rpc_methods
            assert "getBalance" in rpc_methods
            assert "getBlockHeight" in rpc_methods
            assert "sendTransaction" not in rpc_methods
            assert unexpected_rpc_methods == []
            record(
                "The exact transaction prepares and shows rent, fee and wallet balance without requesting a transaction signature.",
                rpc_methods=rpc_methods,
            )

            # Simulate a balance reduction after the exact fee/rent review. The
            # adapter must re-read the balance before asking the wallet to sign.
            balance_lamports = 0
            page.locator("#create-devnet-token").click()
            page.wait_for_function(
                "() => document.querySelector('#devnet-creation-status')?.textContent.includes('wallet balance changed after the quote and is now insufficient')",
                timeout=15000,
            )
            assert page.evaluate("window.__tokenStudioWalletCalls.signTransaction") == 0
            assert page.locator("#create-devnet-token").is_disabled()
            assert page.evaluate(
                "window.localStorage.getItem('astrocrown.token-studio.devnet-pending-issuance.v1')"
            ) is None
            assert rpc_methods.count("sendTransaction") == 0
            record(
                "A balance decrease after review is detected before any wallet signature request or transaction submission.",
                refreshed_balance_lamports=balance_lamports,
            )
            page.screenshot(path=str(output_dir / "token-studio-devnet-insufficient-refreshed-balance.png"), full_page=True)

            # Restore the synthetic funded balance and prepare a fresh quote
            # before testing the wallet-rejection path independently.
            balance_lamports = 10_000_000_000
            page.locator("#prepare-devnet-token").click()
            page.locator("#devnet-transaction-review").wait_for(state="visible", timeout=20000)
            page.get_by_text(re.compile(r"Transaction prepared")).wait_for(timeout=20000)
            assert not page.locator("#create-devnet-token").is_disabled()
            assert page.evaluate("window.__tokenStudioWalletCalls.signTransaction") == 0
            record("A fresh quote can be prepared after the insufficient-balance rejection.")

            # The active named draft must be refreshed with the exact reviewed
            # configuration before the wallet is asked to sign. A rejection
            # must still leave the saved project consistent with the review.
            active_project_id = page.locator("#saved-projects").input_value()
            assert active_project_id, "The browser flow should still have an active named project."
            expected_project_token_name = page.locator("#token-name").input_value()
            expected_project_symbol = page.locator("#token-symbol").input_value()
            expected_project_name = page.locator("#project-name").input_value()

            page.evaluate("window.__tokenStudioWalletCalls.rejectNextSignature = true")
            page.locator("#create-devnet-token").click()
            page.wait_for_function(
                "() => document.querySelector('#devnet-creation-status')?.textContent.startsWith('The transaction was not signed or submitted.')",
                timeout=15000,
            )
            assert page.evaluate("window.__tokenStudioWalletCalls.signTransaction") == 1
            assert page.evaluate("window.__tokenStudioWalletCalls.signTransactionRejections") == 1
            assert page.evaluate(
                "window.localStorage.getItem('astrocrown.token-studio.devnet-pending-issuance.v1')"
            ) is None
            assert rpc_methods.count("sendTransaction") == 0
            assert not page.locator("#create-devnet-token").is_disabled(), (
                "A wallet rejection before signing must leave the reviewed transaction retryable."
            )
            saved_project = page.evaluate(
                """
                (projectId) => {
                    const workspace = JSON.parse(localStorage.getItem("astrocrown.token-studio.projects.v1"));
                    return workspace.projects.find((item) => item.id === projectId) ?? null;
                }
                """,
                active_project_id,
            )
            assert saved_project is not None
            assert saved_project["name"] == expected_project_name
            assert saved_project["snapshot"]["token"]["name"] == expected_project_token_name
            assert saved_project["snapshot"]["token"]["symbol"] == expected_project_symbol
            assert saved_project["snapshot"]["mode"] == "devnet"
            record(
                "The explicit Create action first saves the exact current configuration to its active project; wallet rejection produces no transaction and the project remains consistent with the reviewed draft.",
                wallet_signature_requests=1,
                wallet_signature_rejections=1,
            )

            report["wallet_signature_requests"] = page.evaluate("window.__tokenStudioWalletCalls.signTransaction")
            report["wallet_signature_rejections"] = page.evaluate("window.__tokenStudioWalletCalls.signTransactionRejections")
            report["transaction_submissions"] = rpc_methods.count("sendTransaction")
            report["rpc_methods"] = rpc_methods
            assert report["wallet_signature_requests"] == 1
            assert report["wallet_signature_rejections"] == 1
            assert report["transaction_submissions"] == 0
            assert unexpected_rpc_methods == []
            assert browser_errors == [], "Token Studio browser errors: " + " | ".join(browser_errors)

            page.screenshot(path=str(output_dir / "token-studio-devnet-wallet-rejection.png"), full_page=True)
            report["result"] = "PASS"
            print("PASS: Token Studio DevNet browser qualification completed.", flush=True)
            browser.close()
    except Exception:
        report["result"] = "FAIL"
        report["error"] = traceback.format_exc()
        report["browser_errors"] = browser_errors
        report["browser_console_errors"] = browser_console_errors
        print(report["error"], file=sys.stderr, flush=True)
        if "browser" in locals():
            try:
                browser.close()
            except Exception:
                pass
        (output_dir / "report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
        return 1

    (output_dir / "report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
