// A trailing-dot host must 301 to the clean one before any hostname branch.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dotlessRedirect } from "../dothost.js";

const r = dotlessRedirect(new Request("https://call.adammirmina.com./a/b?q=1"));
assert.equal(r.status, 301);
assert.equal(r.headers.get("location"), "https://call.adammirmina.com/a/b?q=1");
assert.equal(dotlessRedirect(new Request("http://meet.adammirmina.com./")).headers.get("location"), "https://meet.adammirmina.com/");
assert.equal(dotlessRedirect(new Request("https://seamless.adammirmina.com./api", { method: "POST" })).status, 308);
assert.equal(dotlessRedirect(new Request("https://call.adammirmina.com/")), null);

const src = readFileSync(new URL("../worker.js", import.meta.url), "utf8");
const body = src.slice(src.indexOf("async fetch("));
const at = body.indexOf("dotlessRedirect(request)");
assert.ok(at > 0 && at < body.indexOf("url.hostname"), "the Worker redirects before it reads the hostname");
console.log("dot-host ok");
