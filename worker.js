// The Worker entry. Wraps the one OpenNext generates so that every path the
// site does not own is answered by the `share` Worker over a service binding.
//
// Adam, 2026-09-18: "put everything that's on share.adammirmina just on
// adammirmina.com/x. if it's an interactive app rather than page, put it on
// x.adammirmina." So adammirmina.com/<slug> is a share page now, served by
// that Worker with this hostname on the request (it renders canonical URLs
// and footers from it); an app is its own subdomain, which share owns too.
//
// Static assets never reach this file (the assets binding answers them
// first). What arrives is the site's own routes, listed in OWN, and anything
// else, which goes to share; a 404 from share falls back to the site's own
// not-found page, so an unknown path still looks like this site.

import { dotlessRedirect } from "./dothost.js";
import next from "./.open-next/worker.js";
export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from "./.open-next/worker.js";

const APEX = "adammirmina.com";

// Every route Next builds here (app-paths-manifest.json), plus its own
// runtime paths. A new page or route handler in app/ is a line here too.
const OWN = new Set(["/", "/og-card", "/robots.txt", "/sitemap.xml", "/favicon.ico", "/icon.png", "/apple-icon.png"]);
// A path here wins over a share page of the same name.
const SHORT = { "/ling": "https://seamless.adammirmina.com/p/ling-slang-7d5c" };
const ownPrefix =(p) => p.startsWith("/_next/") || p.startsWith("/cdn-cgi/") || p.startsWith("/og-card/");

function scheme(request, url) {
  const forwarded = request.headers.get("x-forwarded-proto");
  const s = forwarded && forwarded.split(",")[0].trim();
  if (s) return s;
  try { return JSON.parse(request.headers.get("cf-visitor") || "{}").scheme || url.protocol.replace(":", ""); } catch { return url.protocol.replace(":", ""); }
}

export default {
  async fetch(request, env, ctx) {
    const dotless = dotlessRedirect(request);
    if (dotless) return dotless;
    const url = new URL(request.url);
    const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    const path = url.pathname.replace(/\/+$/, "") || "/";

    if (local || OWN.has(path) || ownPrefix(path) || !env.SHARE) return next.fetch(request, env, ctx);

    // The same two redirects middleware.ts does for the site's own paths, so a
    // share page reached as www or http lands on one canonical address.
    if (url.hostname === `www.${APEX}` || scheme(request, url) === "http") {
      url.hostname = APEX;
      url.protocol = "https:";
      return Response.redirect(url.toString(), 301);
    }

    // A deck's presenter remote: the same address with a ! on the end (adammirmina.com/ling!)
    // opens the remote for that deck on seamless, where the deck lives.
    if (path.endsWith("!")) {
      const bare = path.slice(0, -1).toLowerCase();
      const deck = SHORT[bare] || (/^\/[a-z0-9]+(-[a-z0-9]+)*-[a-z2-9]{4}$/.test(bare) ? `https://seamless.adammirmina.com/p${bare}` : "");
      if (deck && deck.startsWith("https://seamless.adammirmina.com/p/")) {
        return new Response(null, { status: 302, headers: { Location: `${deck}!${url.search}`, "X-Robots-Tag": "noindex", "Cache-Control": "no-store", "Strict-Transport-Security": "max-age=31536000; includeSubDomains" } });
      }
    }

    // Short addresses he types by hand. 302, so one can be pointed elsewhere.
    const short = SHORT[path.toLowerCase()];
    if (short) return new Response(null, { status: 302, headers: { Location: short, "X-Robots-Tag": "noindex", "Cache-Control": "no-store", "Strict-Transport-Security": "max-age=31536000; includeSubDomains" } });

    // A published page's pictures.
    if (env.PAGES && path.startsWith("/_a/")) return env.PAGES.fetch(new Request(`https://pages.adammirmina.com${path}`, request));

    // Only a path share does not have goes on to the pages seamless publishes
    // (adammirmina.com/<slug>, sandboxed there), so one never shadows the other.
    const slug = /^\/[a-z0-9]+(-[a-z0-9]+)*$/.test(path) && env.PAGES;
    const toPages = (r) => env.PAGES.fetch(new Request(`https://pages.adammirmina.com${path}${url.search}`, r));
    // share cannot be asked with a POST (it errors on a path it does not have),
    // so a page's PIN form asks it with a GET first.
    if (slug && request.method === "POST" && (await env.SHARE.fetch(new Request(url, { headers: request.headers }))).status === 404) {
      const page = await toPages(request.clone());
      if (page.status !== 404) return page;
    }
    const shared = await env.SHARE.fetch(request);
    if (shared.status === 404 && slug && request.method !== "POST") {
      const page = await toPages(request);
      if (page.status !== 404) return page;
    }
    if (shared.status === 404) return next.fetch(request, env, ctx);
    const h = new Headers(shared.headers);
    h.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    return new Response(shared.body, { status: shared.status, statusText: shared.statusText, headers: h });
  },
};
