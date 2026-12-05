// A sentence that ends "...at call.adammirmina.com." makes a mail client link the
// period, and "host." is a different hostname to every exact comparison. Send it to
// the clean host, keeping path and query (2026-12-05, a prospect got the wrong page).
export function dotlessRedirect(request) {
  const url = new URL(request.url);
  if (!url.hostname.endsWith(".")) return null;
  url.hostname = url.hostname.replace(/\.+$/, "");
  url.protocol = "https:";
  const status = request.method === "GET" || request.method === "HEAD" ? 301 : 308;
  return new Response(null, { status, headers: { Location: url.toString(), "Strict-Transport-Security": "max-age=31536000; includeSubDomains" } });
}
