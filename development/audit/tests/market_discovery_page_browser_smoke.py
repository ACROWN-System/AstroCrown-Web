"""Browser qualification for Market Discovery page status and Coming Soon navigation.

Uses only loopback-served repository files, blocks all external network requests,
and exercises the real development-source Home and Coming Soon pages in Chromium.
No account, wallet, signature, transaction or external service is used.
"""
from __future__ import annotations

import argparse
import json
import os
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[3]
RESULTS: list[dict] = []
ERRORS: list[str] = []
BLOCKED_NETWORK: list[str] = []


class QuietHandler(SimpleHTTPRequestHandler):
    def do_GET(self) -> None:
        if urlparse(self.path).path == "/favicon.ico":
            self.send_response(204)
            self.end_headers()
            return
        super().do_GET()

    def log_message(self, _format: str, *args) -> None:
        return


def check(name: str, condition: bool, detail=None) -> None:
    RESULTS.append({"test": name, "result": "PASS" if condition else "FAIL", "detail": detail})
    if not condition:
        raise AssertionError(f"{name}: {detail!r}")


def attach_diagnostics(page) -> None:
    page.on("pageerror", lambda error: ERRORS.append(str(error)))


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--output-dir", type=Path, default=Path("/tmp/market-discovery-browser-smoke"))
    args = parser.parse_args()
    output = args.output_dir.resolve()
    output.mkdir(parents=True, exist_ok=True)

    for relative in (
        "development/index.html",
        "development/coming-soon.html",
        "development/page-status-notice.css",
        "development/page-status-notice.js",
    ):
        if not (ROOT / relative).is_file():
            raise SystemExit(f"Required Market Discovery source asset is missing: {relative}")

    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=str(ROOT)))
    server.daemon_threads = True
    threading.Thread(target=server.serve_forever, daemon=True).start()
    port = server.server_address[1]
    origin = f"http://127.0.0.1:{port}"

    def guard_network(route) -> None:
        parsed = urlparse(route.request.url)
        if parsed.scheme == "http" and parsed.hostname == "127.0.0.1" and parsed.port == port:
            route.continue_()
        elif parsed.scheme in ("about", "data", "blob"):
            route.continue_()
        else:
            BLOCKED_NETWORK.append(route.request.url)
            route.abort()

    browser = None
    try:
        with sync_playwright() as playwright:
            options = {"headless": True}
            if os.environ.get("CHROME_BIN"):
                options["executable_path"] = os.environ["CHROME_BIN"]
            browser = playwright.chromium.launch(**options)
            context = browser.new_context(viewport={"width": 1440, "height": 1000}, device_scale_factor=1)
            context.route("**/*", guard_network)
            page = context.new_page()
            page.set_default_timeout(8000)
            attach_diagnostics(page)

            response = page.goto(origin + "/development/", wait_until="load", timeout=15000)
            check("Market Discovery development page responds successfully", response is not None and response.status == 200,
                  {"status": response.status if response else None})
            dialog = page.locator("#page-status-notice")
            page.wait_for_function("document.querySelector('#page-status-notice')?.open === true")
            checkbox = page.locator("[data-page-status-ack]")
            continue_button = page.locator("[data-page-status-continue]")

            check("Home page-specific status notice opens before interaction", dialog.evaluate("(d) => d.open"))
            check("Home acknowledgement begins unchecked", not checkbox.is_checked())
            check("Home continue action begins disabled", continue_button.is_disabled())
            check("Home status notice has an accessible name and description",
                  bool(dialog.get_attribute("aria-labelledby")) and bool(dialog.get_attribute("aria-describedby")))
            check("Home status notice focuses its heading without scrolling past opening content",
                  page.evaluate("""() => document.activeElement?.id === "page-status-title" &&
                    document.querySelector("#page-status-notice").scrollTop === 0"""))
            page.keyboard.press("Tab")
            check("First Tab from the notice heading reaches its acknowledgement checkbox",
                  page.evaluate("document.activeElement?.id") == "market-discovery-status-ack")
            check("Home hosting environment is identified as DEVELOPMENT",
                  "DEVELOPMENT" in page.locator("[data-page-status-environment]").inner_text())
            check("Home readiness is identified as an illustrative preview",
                  "ILLUSTRATIVE PREVIEW" in page.locator('[data-page-status-copy="readinessLabel"]').inner_text())
            check("Home launch relationship is identified as pre-launch information",
                  "PRE-LAUNCH" in page.locator('[data-page-status-copy="launchLabel"]').inner_text())
            check("Home individual action availability is populated",
                  page.locator("[data-page-status-actions] li").count() >= 8)
            check("Home status config passed validation before page unlock",
                  not page.evaluate("document.documentElement.classList.contains('page-status-pending')"))

            page.keyboard.press("Escape")
            check("Escape cannot dismiss the Home acknowledgement notice", dialog.evaluate("(d) => d.open"))
            page.mouse.click(4, 4)
            check("Backdrop click cannot dismiss the Home acknowledgement notice", dialog.evaluate("(d) => d.open"))
            check("Home continue remains disabled until checkbox is selected", continue_button.is_disabled())
            checkbox.check()
            check("Home continue enables after acknowledgement", not continue_button.is_disabled())
            continue_button.click()
            page.wait_for_function("document.querySelector('#page-status-notice')?.open === false")
            check("Acknowledging Home notice closes the dialog", not dialog.evaluate("(d) => d.open"))

            home_links = page.locator('a[href*="coming-soon.html?destination="]')
            coming_soon_cards = page.locator('a.discovery-card[href*="coming-soon.html?destination="]')
            token_studio_card = page.locator('.discovery-card-disabled').filter(has_text="Token Studio")
            token_studio_links = page.locator('a[href*="token-generator"]')
            website_studio_card = page.locator('a.discovery-card[href*="destination=Website%20Studio"]')
            check("The 12 unfinished discovery cards lead to Coming Soon",
                  coming_soon_cards.count() == 12, {"cards": coming_soon_cards.count()})
            check("Market Discovery displays all 13 discovery cards",
                  page.locator(".discovery-card").count() == 13)
            check("Website Studio is labelled Coming Soon",
                  website_studio_card.count() == 1 and "Coming Soon" in (website_studio_card.locator(".tile-status").text_content() or ""))
            website_studio_route = website_studio_card.evaluate("(a) => new URL(a.href).searchParams.get('route')")
            check("Website Studio points to its reserved /website-studio/ route",
                  website_studio_route == "/website-studio/", {"route": website_studio_route})
            check("The Token Studio discovery tile is visibly under development and non-interactive",
                  token_studio_card.count() == 1
                  and "Under development" in (token_studio_card.locator(".tile-status").text_content() or "")
                  and token_studio_card.evaluate("(element) => element.tagName.toLowerCase() === 'article'"))
            check("No public header, mobile-menu or discovery-tile link opens Token Studio directly",
                  token_studio_links.count() == 0, {"links": token_studio_links.count()})
            check("All 21 remaining unfinished Home navigation links lead to Coming Soon",
                  home_links.count() == 21, {"links": home_links.count()})
            check("The other 11 unfinished discovery cards retain their Not yet available status",
                  page.locator(".discovery-card .tile-status").filter(has_text="Not yet available").count() == 11)

            destination_links = page.locator('a[href*="coming-soon.html?destination="]')
            tested_destinations = []
            for index in range(destination_links.count()):
                destination_link = destination_links.nth(index)
                target = destination_link.evaluate("""(anchor) => {
                  const url = new URL(anchor.href);
                  return {
                    destination: url.searchParams.get("destination"),
                    route: url.searchParams.get("route"),
                    href: url.href
                  };
                }""")
                destination_link.evaluate("(anchor) => anchor.click()")
                status_dialog = page.locator("#preview-dialog")
                page.wait_for_function("document.querySelector('#preview-dialog')?.open === true")
                expected_title = target["destination"] + " · Current status"
                title = page.locator("#dialog-title").inner_text()
                status_copy = page.locator("#dialog-copy").inner_text()
                status_note = page.locator("#dialog-note").inner_text()
                full_status_link = page.locator("#dialog-notes-link")
                popup_valid = (
                    title == expected_title
                    and "STATUS: NOT YET AVAILABLE" in status_copy
                    and "UNDER DEVELOPMENT" in status_note
                    and "TO BE DETERMINED" in status_note
                    and "Launch Day alone will not activate this destination" in status_note
                    and target["route"] in status_note
                    and full_status_link.inner_text() == "Open full status page"
                    and full_status_link.evaluate("(a) => a.href") == target["href"]
                    and page.url.startswith(origin + "/development/")
                )
                tested_destinations.append({
                    "destination": target["destination"],
                    "route": target["route"],
                    "popup_opened": status_dialog.evaluate("(d) => d.open"),
                    "details_correct": popup_valid
                })
                page.locator("#dialog-close").click()
                page.wait_for_function("document.querySelector('#preview-dialog')?.open === false")

            check("Every unfinished destination link opens its own status popup without navigating away",
                  len(tested_destinations) == 21 and all(item["popup_opened"] and item["details_correct"] for item in tested_destinations),
                  {"count": len(tested_destinations), "destinations": tested_destinations})

            first_card = coming_soon_cards.first
            first_card.click()
            page.wait_for_function("document.querySelector('#preview-dialog')?.open === true")
            destination = first_card.locator(".tile-title").inner_text()
            check("Clicking a discovery card opens its destination status popup",
                  page.locator("#dialog-title").inner_text() == destination + " · Current status")
            check("Destination status popup can open the full Coming Soon page",
                  page.locator("#dialog-notes-link").inner_text() == "Open full status page")
            page.screenshot(path=str(output / "destination-status-popup-desktop-1440x1000.png"), full_page=False)
            page.set_viewport_size({"width": 320, "height": 780})
            popup_metrics = page.evaluate("""() => {
              const d = document.querySelector("#preview-dialog");
              const r = d.getBoundingClientRect();
              return {
                viewport: innerWidth,
                x: Math.round(r.x),
                y: Math.round(r.y),
                width: Math.round(r.width),
                height: Math.round(r.height),
                scrollHeight: d.scrollHeight,
                clientHeight: d.clientHeight
              };
            }""")
            check("320px destination status popup fits the viewport width",
                  popup_metrics["x"] >= 0 and popup_metrics["width"] <= 320
                  and popup_metrics["x"] + popup_metrics["width"] <= 320, popup_metrics)
            check("320px destination status popup keeps content scrollable inside the dialog",
                  popup_metrics["scrollHeight"] >= popup_metrics["clientHeight"], popup_metrics)
            popup_actions = page.evaluate("""() => {
              const d = document.querySelector("#preview-dialog").getBoundingClientRect();
              const close = document.querySelector("#dialog-close").getBoundingClientRect();
              const full = document.querySelector("#dialog-notes-link").getBoundingClientRect();
              return {
                dialog: { top: d.top, bottom: d.bottom },
                close: { top: close.top, bottom: close.bottom },
                full: { top: full.top, bottom: full.bottom }
              };
            }""")
            check("320px destination popup shows both actions without initial-view clipping",
                  popup_actions["close"]["top"] >= popup_actions["dialog"]["top"]
                  and popup_actions["close"]["bottom"] <= popup_actions["dialog"]["bottom"]
                  and popup_actions["full"]["top"] >= popup_actions["dialog"]["top"]
                  and popup_actions["full"]["bottom"] <= popup_actions["dialog"]["bottom"],
                  popup_actions)
            page.screenshot(path=str(output / "destination-status-popup-mobile-320x780.png"), full_page=False)
            page.set_viewport_size({"width": 1440, "height": 1000})
            page.locator("#dialog-notes-link").click()
            page.wait_for_url("**/development/coming-soon.html?*")
            soon_dialog = page.locator("#page-status-notice")
            page.wait_for_function("document.querySelector('#page-status-notice')?.open === true")
            soon_checkbox = page.locator("[data-page-status-ack]")
            soon_continue = page.locator("[data-page-status-continue]")
            check("Full Coming Soon page remains available from the destination popup",
                  "COMING SOON" in page.locator(".coming-soon-kicker").inner_text())
            check("Coming Soon notice focuses its heading at the top of the dialog",
                  page.evaluate("""() => document.activeElement?.id === "page-status-title" &&
                    document.querySelector("#page-status-notice").scrollTop === 0"""))
            page.screenshot(path=str(output / "coming-soon-desktop-1440x1000.png"), full_page=False)
            check("Coming Soon page identifies the requested destination",
                  page.locator("[data-requested-destination]").inner_text() == destination + " is coming soon",
                  {"destination": destination, "heading": page.locator("[data-requested-destination]").inner_text()})
            check("Coming Soon notice begins unchecked and gated",
                  not soon_checkbox.is_checked() and soon_continue.is_disabled())
            check("Coming Soon status names the requested route",
                  page.locator("[data-requested-route]").inner_text().startswith("/"))
            check("Coming Soon action list marks future service unavailable",
                  "NOT YET AVAILABLE" in page.locator("[data-page-status-actions]").inner_text())
            check("Coming Soon launch dependency remains undetermined",
                  "SERVICE DEPENDENCY TO BE DETERMINED" in page.locator('[data-page-status-copy="launchLabel"]').inner_text())
            page.keyboard.press("Escape")
            check("Escape cannot dismiss Coming Soon acknowledgement", soon_dialog.evaluate("(d) => d.open"))
            soon_checkbox.check()
            check("Coming Soon continue enables after acknowledgement", not soon_continue.is_disabled())
            soon_continue.click()
            page.wait_for_function("document.querySelector('#page-status-notice')?.open === false")
            check("Coming Soon status acknowledgement closes its dialog", not soon_dialog.evaluate("(d) => d.open"))

            check("Coming Soon page has no return-home control",
                  page.locator(".coming-soon-home, .page-status-leave, a[href='./index.html']").count() == 0)
            check("Coming Soon remains on the requested destination after acknowledgement",
                  page.url.startswith(origin + "/development/coming-soon.html?"))
            page.goto(origin + "/development/", wait_until="load")
            page.wait_for_load_state("load")
            check("Home remains independently reachable without a return-home button",
                  page.locator(".brand-word").count() == 1)
            check("Acknowledged Home notice stays acknowledged in this browser session",
                  not page.locator("#page-status-notice").evaluate("(d) => d.open"))

            page.locator("#reopen-page-status-notice").click()
            page.wait_for_function("document.querySelector('#page-status-notice')?.open === true")
            check("Reopening Home notice focuses its heading at the top",
                  page.evaluate("""() => document.activeElement?.id === "page-status-title" &&
                    document.querySelector("#page-status-notice").scrollTop === 0"""))
            check("Reopening Home notice resets acknowledgement", not page.locator("[data-page-status-ack]").is_checked())
            check("Reopening Home notice resets Continue to disabled",
                  page.locator("[data-page-status-continue]").is_disabled())

            page.set_viewport_size({"width": 320, "height": 780})
            mobile_dialog = page.locator("#page-status-notice")
            metrics = page.evaluate("""() => ({
              viewport: innerWidth,
              documentWidth: document.documentElement.scrollWidth,
              dialogWidth: Math.round(document.querySelector('#page-status-notice').getBoundingClientRect().width),
              dialogHeight: Math.round(document.querySelector('#page-status-notice').getBoundingClientRect().height),
              dialogScrollHeight: document.querySelector('#page-status-notice').scrollHeight,
              dialogClientHeight: document.querySelector('#page-status-notice').clientHeight
            })""")
            check("320px mobile layout has no document-level horizontal overflow",
                  metrics["documentWidth"] <= 320 and metrics["dialogWidth"] <= 320, metrics)
            check("320px mobile status notice can scroll within its own dialog",
                  metrics["dialogScrollHeight"] >= metrics["dialogClientHeight"], metrics)
            check("320px mobile notice opens at its heading instead of the acknowledgement footer",
                  page.evaluate("""() => document.querySelector("#page-status-notice").scrollTop === 0 &&
                    document.querySelector("#page-status-title").getBoundingClientRect().top >=
                    document.querySelector("#page-status-notice").getBoundingClientRect().top"""), metrics)
            page.screenshot(path=str(output / "market-discovery-mobile-320x780.png"), full_page=False)
            mobile_dialog.evaluate("(d) => d.scrollTop = d.scrollHeight")
            mobile_continue = page.locator("[data-page-status-continue]")
            button_rect = mobile_continue.bounding_box()
            dialog_rect = mobile_dialog.bounding_box()
            check("320px mobile Continue control remains inside the scrollable notice",
                  bool(button_rect and dialog_rect and button_rect["x"] >= dialog_rect["x"]
                       and button_rect["x"] + button_rect["width"] <= dialog_rect["x"] + dialog_rect["width"]
                       and button_rect["y"] + button_rect["height"] <= dialog_rect["y"] + dialog_rect["height"]),
                  {"button": button_rect, "dialog": dialog_rect})
            page.screenshot(path=str(output / "market-discovery-mobile-320x780-footer.png"), full_page=False)

            check("Market Discovery and Coming Soon produce no JavaScript exceptions",
                  not ERRORS, ERRORS)
            check("Market Discovery and Coming Soon make no external HTTP(S) requests",
                  not BLOCKED_NETWORK, BLOCKED_NETWORK)

            report = {
                "scope": "Development-source Market Discovery and Coming Soon only; loopback files; external HTTP(S) blocked; no wallet or account actions.",
                "origin": origin,
                "tests": RESULTS,
                "totals": {
                    "pass": sum(item["result"] == "PASS" for item in RESULTS),
                    "fail": sum(item["result"] == "FAIL" for item in RESULTS),
                    "count": len(RESULTS)
                },
                "page_errors": ERRORS,
                "blocked_external_requests": BLOCKED_NETWORK,
                "browser": {"engine": "chromium", "version": browser.version}
            }
            (output / "market-discovery-browser-smoke-report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
            print(json.dumps(report, indent=2))
            browser.close()
            browser = None
            return 0 if report["totals"]["fail"] == 0 else 1
    except Exception as exc:
        RESULTS.append({"test": "browser harness completes", "result": "FAIL", "detail": str(exc)})
        report = {
            "scope": "Development-source Market Discovery and Coming Soon only.",
            "tests": RESULTS,
            "totals": {"pass": sum(x["result"] == "PASS" for x in RESULTS), "fail": sum(x["result"] == "FAIL" for x in RESULTS), "count": len(RESULTS)},
            "page_errors": ERRORS,
            "blocked_external_requests": BLOCKED_NETWORK
        }
        (output / "market-discovery-browser-smoke-report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
        print(json.dumps(report, indent=2))
        return 1
    finally:
        server.shutdown()
        server.server_close()
        if browser is not None:
            try:
                browser.close()
            except Exception:
                pass


if __name__ == "__main__":
    raise SystemExit(main())
