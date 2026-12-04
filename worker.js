/* APL TV: proxy https para o GitHub Pages (Cloudflare Worker).
   Faz o papel do "helper" que a versão web usa: lê playlists e guias que o Safari não deixa ler direto (CORS)
   e também playlists http:// (o Worker busca em http e entrega em https).
   Rotas: GET /ping, GET /fetch?u=<url>, POST /sget {url, headers}.
   Configure a variável ALLOWED_ORIGIN (ex.: https://SEU-USUARIO.github.io) para só o seu site poder usar. */
const OK_HEADERS = /^(cookie|user-agent|x-user-agent|authorization|referer|accept-language)$/i;

function cors(origin, allowed) {
  const h = new Headers();
  if (!allowed || allowed === "*" || origin === allowed) h.set("Access-Control-Allow-Origin", allowed === "*" || !allowed ? "*" : origin);
  h.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  h.set("Access-Control-Allow-Headers", "Content-Type");
  h.set("Vary", "Origin");
  return h;
}
function reply(body, status, ch, type) {
  const h = new Headers(ch);
  h.set("Content-Type", type || "application/json; charset=utf-8");
  h.set("Cache-Control", "no-store");
  return new Response(body, { status, headers: h });
}
async function pass(url, headers, ch) {
  let r;
  try {
    r = await fetch(url, { headers, redirect: "follow" });
  } catch (e) {
    return reply(JSON.stringify({ error: String((e && e.message) || e) }), 502, ch);
  }
  const type = /json/i.test(r.headers.get("content-type") || "") ? "application/json; charset=utf-8" : "text/plain; charset=utf-8";
  return reply(r.body, r.status, ch, type);
}

export default {
  async fetch(req, env) {
    const allowed = (env && env.ALLOWED_ORIGIN) || "*";
    const origin = req.headers.get("Origin") || "";
    const ch = cors(origin, allowed);
    if (allowed !== "*" && origin && origin !== allowed) return reply('{"error":"origin not allowed"}', 403, ch);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: ch });

    const u = new URL(req.url);
    if (u.pathname === "/ping") return reply(JSON.stringify({ ok: 1, v: "web-proxy" }), 200, ch);

    if (u.pathname === "/fetch") {
      const target = u.searchParams.get("u") || "";
      if (!/^https?:\/\//i.test(target)) return reply('{"error":"bad url"}', 400, ch);
      return pass(target, {}, ch);
    }
    if (u.pathname === "/sget" && req.method === "POST") {
      let b = null;
      try { b = JSON.parse(await req.text()); } catch (e) {}
      if (!b || !/^https?:\/\//i.test(b.url || "")) return reply('{"error":"bad request"}', 400, ch);
      const hd = {};
      Object.keys(b.headers || {}).forEach((k) => { if (OK_HEADERS.test(k)) hd[k] = String(b.headers[k]).slice(0, 2000); });
      return pass(b.url, hd, ch);
    }
    return reply('{"error":"not found"}', 404, ch);
  },
};
