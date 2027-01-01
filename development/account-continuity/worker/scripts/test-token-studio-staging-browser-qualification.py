#!/usr/bin/env python3
"""Read-only Chromium qualification for the deployed AstroCrown Token Studio page.

The test runs from GitHub Actions against the public staging URL. It exercises
only local configuration, the source/plan tabs and the local liquidity
simulator. All non-staging network requests are blocked. No wallet provider,
RPC, signature, transaction, payment, upload, account or server-side write is
used.
"""

from __future__ import annotations

import argparse
import json
import sys
import traceback
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

DEFAULT_URL = (
    "https://astrocrown-account-staging-staging.sylvainbradford3.workers.dev/"
    "token-generator/"
)
ALLOWED_HOST = "astrocrown-account-staging-staging.sylvainbradford3.workers.dev"


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base-url", default=DEFAULT_URL)
    parser.add_argument("--output-dir", required=True)
    args = parser.parse_args()

    parsed = urlparse(args.base_url)
    if (
        parsed.scheme != "https"
        or parsed.hostname != ALLOWED_HOST
        or parsed.path.rstrip("/") != "/token-generator"
        or parsed.query
        or parsed.fragment
    ):
        parser.error("Only the exact public AstroCrown staging Token Studio URL is permitted.")

    output_dir = Path(args.output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    report: dict = {
        "test": "AstroCrown deployed Token Studio read-only browser qualification",
        "tested_url": args.base_url,
        "environment": "public Cloudflare staging route; GitHub-hosted Chromium",
        "allowed_origin": f"https://{ALLOWED_HOST}",
        "writes_allowed": False,
        "wallet_connection_attempts": 0,
        "wallet_signature_requests": 0,
        "transaction_submissions": 0,
        "blocked_external_requests": [],
        "journeys": [],
        "result": "NOT_COMPLETED",
    }
    page_errors: list[str] = []
    browser_console_errors: list[str] = []
    current_page = None

    def record(name: str, **details) -> None:
        report["journeys"].append({"name": name, "status": "passed", **details})
        print("PASS:", name, flush=True)

    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(
                headless=True,
                args=["--no-sandbox", "--disable-dev-shm-usage"],
            )
            context = browser.new_context(
                viewport={"width": 1440, "height": 1100},
                device_scale_factor=1,
                service_workers="block",
            )

            def restrict_network(route) -> None:
                request_url = route.request.url
                target = urlparse(request_url)
                if target.scheme in ("data", "blob", "about"):
                    route.continue_()
                elif target.scheme == "https" and target.hostname == ALLOWED_HOST:
                    route.continue_()
                else:
                    report["blocked_external_requests"].append(request_url)
                    route.abort()

            context.route("**/*", restrict_network)
            page = context.new_page()
            current_page = page
            page.on("pageerror", lambda error: page_errors.append(str(error)))
            page.on(
                "console",
                lambda message: browser_console_errors.append(message.text)
                if message.type == "error"
                else None,
            )

            response = page.goto(
                args.base_url,
                wait_until="domcontentloaded",
                timeout=45000,
            )
            assert response is not None, "The staging route returned no browser response."
            assert response.status == 200, (
                f"Expected HTTP 200 from the staging route, received {response.status}."
            )
            assert page.title() == "AstroCrown — Token Studio"
            assert page.locator('meta[name="astro-page-id"]').get_attribute("content") == "token-generator"

            ribbon = page.locator("[data-page-environment]")
            assert ribbon.count() == 1
            environment_text = ribbon.inner_text()
            assert "STAGING" in environment_text.upper(), (
                f"The deployed page did not identify itself as staging: {environment_text!r}"
            )

            notice = page.locator("[data-page-status-dialog]")
            if notice.count() and notice.is_visible():
                notice_environment = notice.locator("[data-page-status-environment]")
                if notice_environment.count():
                    assert notice_environment.inner_text().upper().startswith("STAGING")
                acknowledge = notice.locator("[data-page-status-ack]")
                if acknowledge.count() and not acknowledge.is_checked():
                    acknowledge.check()
                continue_button = notice.locator("[data-page-status-continue]")
                if continue_button.count():
                    continue_button.click()
                    page.wait_for_function(
                        "() => !document.querySelector('[data-page-status-dialog]')?.open",
                        timeout=10000,
                    )

            report["deployment_environment_label"] = environment_text
            report["desktop_viewport"] = page.evaluate(
                "() => ({width: window.innerWidth, height: window.innerHeight, "
                "documentWidth: document.documentElement.scrollWidth})"
            )
            record(
                "Staging route loads and identifies itself correctly",
                http_status=response.status,
                title=page.title(),
                environment=environment_text,
                viewport=report["desktop_viewport"],
            )

            # Follow the real guided workflow. The configuration card is
            # intentionally hidden until Step 3, and source/plan tabs are
            # intentionally available only at Step 6.
            guided_flow = page.locator("#guided-flow")
            guided_next_step = page.locator("#guided-next-step")
            guided_previous_step = page.locator("#guided-previous-step")
            configuration_form = page.locator("#token-config-form")
            assert guided_flow.get_attribute("data-current-step") == "1"
            assert configuration_form.count() == 1
            assert configuration_form.is_hidden(), (
                "Token identity fields must remain out of view until the user reaches guided Step 3."
            )

            # Steps 1 and 2 require no wallet, connection or signature.
            for expected_step in (2, 3):
                guided_next_step.click()
                page.wait_for_function(
                    "expectedStep => document.querySelector('#guided-flow')?.dataset.currentStep === String(expectedStep)",
                    arg=expected_step,
                    timeout=10000,
                )

            configuration_form.wait_for(state="visible", timeout=10000)
            assert page.locator("#configuration-card").is_visible()
            source_lines = page.locator("#source-lines")
            initial_source = source_lines.text_content() or ""
            assert "Example Token" in initial_source
            assert "EXAMPLE" in initial_source

            # Change only in-memory form values at the guided identity step.
            # The source is rendered in Step 6, but its text updates immediately.
            name_field = page.locator("#token-name")
            symbol_field = page.locator("#token-symbol")
            name_field.fill("Staging QA Token")
            symbol_field.fill("STGQA")
            updated_source = source_lines.text_content() or ""
            assert updated_source != initial_source, "The source blueprint did not change after editing token settings."
            assert "Staging QA Token" in updated_source
            assert "STGQA" in updated_source

            decimals = page.locator("#token-decimals")
            decimals.select_option("0")
            compatibility = page.locator("#asset-compatibility-summary").inner_text()
            assert "FungibleAsset" in compatibility
            assert page.locator('[data-feature="animation-generation"]').is_enabled()
            assert page.locator("#animation-format").is_enabled()
            decimals.select_option("6")
            assert "Fungible" in page.locator("#asset-compatibility-summary").inner_text()
            assert page.locator('[data-feature="animation-generation"]').is_disabled()
            assert page.locator("#animation-format").is_disabled()

            # Continue through the remaining configuration steps without
            # selecting a wallet or invoking any chain-facing action.
            for expected_step in (4, 5, 6):
                guided_next_step.click()
                page.wait_for_function(
                    "expectedStep => document.querySelector('#guided-flow')?.dataset.currentStep === String(expectedStep)",
                    arg=expected_step,
                    timeout=10000,
                )

            source_panel = page.locator("#source-panel")
            plan_panel = page.locator("#plan-panel")
            source_tab = page.locator("#source-tab")
            plan_tab = page.locator("#plan-tab")
            assert source_panel.is_visible()
            assert plan_panel.is_hidden()
            assert source_tab.get_attribute("aria-selected") == "true"
            visible_source = source_lines.inner_text()
            assert "Staging QA Token" in visible_source
            assert "STGQA" in visible_source

            plan_tab.click()
            assert plan_panel.is_visible()
            assert source_panel.is_hidden()
            assert plan_tab.get_attribute("aria-selected") == "true"
            assert page.locator("#plan-steps li").count() > 0
            source_tab.click()
            assert source_panel.is_visible()
            assert plan_panel.is_hidden()

            # Return to Step 3 and restore the original in-memory configuration.
            for expected_step in (5, 4, 3):
                guided_previous_step.click()
                page.wait_for_function(
                    "expectedStep => document.querySelector('#guided-flow')?.dataset.currentStep === String(expectedStep)",
                    arg=expected_step,
                    timeout=10000,
                )
            name_field.fill("Example Token")
            symbol_field.fill("EXAMPLE")
            decimals.select_option("6")
            restored_source = source_lines.text_content() or ""
            assert "Example Token" in restored_source
            assert "EXAMPLE" in restored_source
            record(
                "Guided Token Studio flow reveals configuration at Step 3 and source/plan review at Step 6; local edits update the source and are restored",
                initial_source_lines=len(initial_source.splitlines()),
                updated_source_lines=len(updated_source.splitlines()),
                local_configuration_restored=True,
                wallet_connection_attempts=0,
                wallet_signature_requests=0,
            )

            # The local simulator is inside the deliberately collapsed
            # Advanced Tools disclosure. Open that disclosure as a real user
            # would before interacting with its controls.
            advanced_tools = page.locator("#advanced-tools")
            assert advanced_tools.count() == 1
            assert not advanced_tools.evaluate("(element) => element.open")
            advanced_tools.locator(":scope > summary").click()
            assert advanced_tools.evaluate("(element) => element.open")

            # Exercise the synthetic constant-product simulator. This is
            # entirely local UI code; no wallet, RPC or DEX is involved.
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
            simulator = page.locator("#liquidity-simulation-result")
            simulator.wait_for(state="visible")
            simulation_text = simulator.inner_text()
            assert "1974 TEST-B" in simulation_text, simulation_text
            assert "3 TEST-A" in simulation_text, simulation_text
            assert "1.00%" in simulation_text, simulation_text
            assert "1954 TEST-B" in simulation_text, simulation_text
            page.locator("#sim-reserve-a").fill("0")
            page.locator("#simulate-swap-button").click()
            assert "greater than zero" in simulator.inner_text().lower()
            record(
                "Local liquidity simulator calculates a swap and rejects invalid reserves",
                expected_output="1974 TEST-B",
                invalid_reserve_rejected=True,
                observed=simulation_text,
            )

            # The default mode remains Mainnet configuration only. Selecting
            # DevNet is deliberately not performed here: the remote staging
            # check must never contact even the public DevNet RPC.
            assert page.locator('input[name="operating-mode"][value="mainnet"]').is_checked()
            assert page.locator("#verify-devnet-button").is_disabled()
            assert page.locator("#devnet-wallet-connected").is_hidden()
            assert page.locator("#create-devnet-token").is_disabled()

            storage_state = page.evaluate(
                """() => ({
                  keys: Object.keys(localStorage),
                  tokenConfiguration: localStorage.getItem("astrocrown.token-generator.configuration.v1"),
                  pendingIssuance: localStorage.getItem("astrocrown.token-studio.devnet-pending-issuance.v1")
                })"""
            )
            assert storage_state["tokenConfiguration"] is None
            assert storage_state["pendingIssuance"] is None
            record(
                "No wallet, signing, RPC or persistent configuration action was performed",
                default_mode="mainnet",
                wallet_ui_connected=False,
                local_storage=storage_state,
            )

            # Check a narrow mobile viewport and preserve real visual evidence.
            page.set_viewport_size({"width": 390, "height": 844})
            page.wait_for_timeout(150)
            mobile_layout = page.evaluate(
                "() => ({width: window.innerWidth, height: window.innerHeight, "
                "documentWidth: document.documentElement.scrollWidth, "
                "bodyWidth: document.body.scrollWidth})"
            )
            assert mobile_layout["documentWidth"] <= mobile_layout["width"], (
                f"Horizontal overflow at mobile viewport: {mobile_layout}"
            )
            assert mobile_layout["bodyWidth"] <= mobile_layout["width"], (
                f"Body horizontal overflow at mobile viewport: {mobile_layout}"
            )
            report["mobile_viewport"] = mobile_layout
            page.screenshot(path=str(output_dir / "token-studio-staging-mobile.png"), full_page=True)
            page.set_viewport_size({"width": 1440, "height": 1100})
            page.screenshot(path=str(output_dir / "token-studio-staging-desktop.png"), full_page=True)

            assert page_errors == [], "Browser page errors: " + " | ".join(page_errors)
            assert report["blocked_external_requests"] == [], (
                "The page attempted requests outside the staging origin: "
                + " | ".join(report["blocked_external_requests"])
            )
            report["result"] = "PASS"
            report["page_errors"] = page_errors
            report["console_errors"] = browser_console_errors
            report["wallet_connection_attempts"] = 0
            report["wallet_signature_requests"] = 0
            report["transaction_submissions"] = 0
            report["persistent_configuration_writes"] = 0
            print("PASS: deployed Token Studio staging browser qualification completed.", flush=True)
            browser.close()

    except Exception:
        report["result"] = "FAIL"
        report["error"] = traceback.format_exc()
        report["page_errors"] = page_errors
        report["console_errors"] = browser_console_errors
        print(report["error"], file=sys.stderr, flush=True)
        if current_page is not None:
            try:
                current_page.screenshot(
                    path=str(output_dir / "token-studio-staging-failure.png"),
                    full_page=True,
                )
            except Exception:
                pass
        (output_dir / "report.json").write_text(
            json.dumps(report, indent=2), encoding="utf-8"
        )
        return 1

    (output_dir / "report.json").write_text(
        json.dumps(report, indent=2), encoding="utf-8"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
