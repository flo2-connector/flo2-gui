// This page at its real address, https://flo2.io/account/draw/, before it is there: only its own files are answered from here, under the
// headers flo2.io sends its account pages with today, and everything else is the real flo2.io, its sign-in service included. Nobody signs in.
import * as playwright from "playwright";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const BROWSER = process.env.BROWSER || "chromium", HOME = "https://flo2.io/account/draw/";
const files = join(dirname(fileURLToPath(import.meta.url)), "..", "page"), kinds = { html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", svg: "image/svg+xml" };
let failed = 0;
const check = (what, ok, detail = "") => { if (!ok) failed++; console.log(`${ok ? "PASS" : "FAIL"}  ${BROWSER} at flo2.io: ${what}${ok ? "" : "  [" + detail + "]"}`); };

const sent = (await fetch("https://flo2.io/account/")).headers;
const headers = Object.fromEntries(["content-security-policy", "x-content-type-options", "referrer-policy"].map((h) => [h, sent.get(h)]));
const browser = await playwright[BROWSER].launch(), page = await (await browser.newContext()).newPage(), troubles = [];
page.setDefaultTimeout(15000);
page.on("pageerror", (e) => troubles.push(String(e))); page.on("console", (m) => { if (m.type() === "error") troubles.push(m.text()); });
await page.route((url) => url.href.startsWith(HOME), (route) => {
  const file = join(files, new URL(route.request().url()).pathname.slice(new URL(HOME).pathname.length) || "index.html");
  return existsSync(file) ? route.fulfill({ body: readFileSync(file), headers: { ...headers, "content-type": kinds[file.split(".").at(-1)] } }) : route.fulfill({ status: 404 });
});
const open = async () => { await page.goto(HOME + "?check"); await page.waitForFunction(() => window.page); await page.waitForTimeout(300); };
try {
  await open(); await page.keyboard.type("Garden", { delay: 12 });
  const drawn = await page.evaluate("JSON.stringify(page.design)");
  await page.getByRole("button", { name: "Open", exact: true }).click(); await page.getByRole("button", { name: "Sign in" }).waitFor();
  check("the real sign-in service loads under the page's policy, and says nobody is signed in", true);
  check("nothing was blocked, and nothing failed", !troubles.length, troubles.join(" | "));
  await page.getByRole("button", { name: "Save to flo2" }).click();
  await page.waitForURL(/accounts\.flo2\.io\/sign-in/, { waitUntil: "commit" });
  check("Save leads someone signed out to the sign-in, which knows the way back here", page.url().includes(encodeURIComponent("/account/draw/")), page.url());
  await open(); await page.getByText("not signed in").waitFor();
  check("back without signing in, they stay, and the drawing is there", page.url().startsWith(HOME) && (await page.evaluate("JSON.stringify(page.design)")) === drawn, page.url());
} catch (e) { check("the run went to its end", false, e.message + " | " + troubles.join(" | ")); }
await browser.close();
process.exit(failed ? 1 : 0);
