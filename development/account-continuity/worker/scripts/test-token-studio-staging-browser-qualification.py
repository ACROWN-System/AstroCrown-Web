#!/usr/bin/env python3
"""Verify that the unauthenticated public staging route does not expose private Token Studio.

The actual Token Studio interface is qualified separately in the isolated local
Chromium workflow. In staging, /token-generator/ is intentionally private and
must return the generic not-found response unless a real authenticated account
has the separately authorized development capability. This test makes no
account, wallet, RPC, signing, transaction, payment or write request.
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
        parser.error("Only the exact public AstroCrown staging Token Studio route is permitted.")

    output_dir = Path(args.output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    report: dict = {
        "test": "AstroCrown staging Token Studio unauthenticated-route denial qualification",
        "tested_url": args.base_url,
        "environment": "public Cloudflare staging; unauthenticated request",
        "expected_http_status": 404,
        "private_preview_access": "denied",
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

    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(
                headless=True,
                args=["--no-sandbox", "--disable-dev-shm-usage"],
            )
            try:
                context = browser.new_context(
                    viewport={"width": 1440, "height": 900},
                    service_workers="block",
                )

                def restrict_network(route) -> None:
                    request_url = urlparse(route.request.url)
                    if (
                        request_url.scheme in ("data", "blob", "about")
                        or (request_url.scheme == "https" and request_url.hostname == ALLOWED_HOST)
                    ):
                        route.continue_()
                    else:
                        report["blocked_external_requests"].append(route.request.url)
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
                assert response.status == 404, (
                    "The unauthenticated Token Studio route must remain private "
                    f"(expected HTTP 404, received {response.status})."
                )

                content_type = response.headers.get("content-type", "").lower()
                assert "application/json" in content_type, (
                    "The private route should return the generic Worker denial, "
                    f"not a public HTML page (Content-Type: {content_type!r})."
                )
                payload = response.json()
                assert isinstance(payload, dict)
                assert payload.get("error") == "The requested resource does not exist.", (
                    "The unauthenticated route did not return the generic not-found response."
                )

                document = page.content().lower()
                for marker in (
                    'name="astro-page-id"',
                    'id="guided-flow"',
                    'id="token-config-form"',
                    'id="source-panel"',
                    "astro crown — token studio",
                ):
                    assert marker not in document, (
                        "Private Token Studio page content was exposed to an unauthenticated request: "
                        + marker
                    )

                assert page_errors == [], "Browser page errors: " + " | ".join(page_errors)
                assert report["blocked_external_requests"] == [], (
                    "The route attempted requests outside the staging origin: "
                    + " | ".join(report["blocked_external_requests"])
                )

                report["journeys"].append({
                    "name": "Unauthenticated public request cannot retrieve the private Token Studio UI",
                    "status": "passed",
                    "http_status": response.status,
                    "content_type": content_type,
                    "generic_not_found": True,
                    "private_page_markers_absent": True,
                })
                report["result"] = "PASS"
                report["page_errors"] = page_errors
                report["console_errors"] = browser_console_errors
                print(
                    "PASS: unauthenticated staging Token Studio request is denied "
                    "without exposing the private page.",
                    flush=True,
                )
            finally:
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
                    path=str(output_dir / "token-studio-staging-access-failure.png"),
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
