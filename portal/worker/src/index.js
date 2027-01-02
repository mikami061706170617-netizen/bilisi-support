// Partner-listing API: Cloudflare Worker + D1 + R2. No passwords, no SMS.
// Agent signs up once -> owner approves -> agent gets a personal link with a token.
const enc = new TextEncoder();
const hex = (u8) => [...u8].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha = async (s) => hex(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s))));
const rnd = (n = 24) => hex(crypto.getRandomValues(new Uint8Array(n)));

// Words that point at refusing people by nationality / ethnicity / religion (EN, RU, KA).
const GROUPS = ["indian","indians","african","africans","arab","arabs","black","blacks","chinese","jew","jews","jewish","muslim","muslims","gay","foreigner","foreigners","turk","turks","iranian","iranians","pakistani","nigerian",
  "индийц","африкан","араб","негр","китайц","еврей","мусульман","иностран","турк","иранц","пакистан","нигерий","чеченц","цыган",
  "ინდოელ","აფრიკ","არაბ","ჩინელ","ებრაელ","მუსლიმ","უცხოელ","თურქ","ირანელ","პაკისტან"];
const CUES = ["no ","not ","only","without","never","don't","dont","refuse","не ","без","только","нельзя","запрещ","отказ","არ ","მხოლოდ","გარეშე","აკრძალ"];
function flagText(text) {
  const t = (text || "").toLowerCase(); const hit = [];
  for (const g of GROUPS) { let i = t.indexOf(g); while (i !== -1) {
    const w = t.slice(Math.max(0, i - 25), i + g.length + 25);
    if (CUES.some((c) => w.includes(c))) { hit.push(g); break; }
    i = t.indexOf(g, i + 1); } }
  return hit;
}
function isJpegOrPng(b) { return (b[0] === 0xff && b[1] === 0xd8) || (b[0] === 0x89 && b[1] === 0x50); }

export default {
  async fetch(req, env) {
    const url = new URL(req.url); const p = url.pathname; const m = req.method;
    const cors = { "Access-Control-Allow-Origin": env.ALLOW_ORIGIN, "Access-Control-Allow-Headers": "Authorization, X-Admin-Key, Content-Type", "Access-Control-Allow-Methods": "GET,POST,OPTIONS", "Vary": "Origin" };
    const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
    if (m === "OPTIONS") return new Response(null, { headers: cors });
    try {
      // ---------- public ----------
      if (m === "GET" && p === "/api/public") {
        const r = await env.DB.prepare("SELECT id,kind,district,price,currency,area,bedrooms,kitchen,note,photos,live_at FROM listings WHERE status='live' ORDER BY live_at DESC LIMIT 200").all();
        return J(r.results.map((x) => ({ code: "K" + x.id, kind: x.kind, district: x.district, price: x.price, currency: x.currency, area: x.area, bedrooms: x.bedrooms, kitchen: x.kitchen, note: x.note, photos: JSON.parse(x.photos || "[]").map((k) => "/api/photo/" + k), live_at: x.live_at })));
      }
      if (m === "GET" && p.startsWith("/api/photo/")) {
        const o = await env.PHOTOS.get(decodeURIComponent(p.slice(11)));
        if (!o) return new Response("not found", { status: 404, headers: cors });
        return new Response(o.body, { headers: { ...cors, "Content-Type": o.httpMetadata?.contentType || "image/jpeg", "Cache-Control": "public, max-age=86400" } });
      }
      if (m === "POST" && p === "/api/event") {
        const b = await req.json(); const id = parseInt(String(b.code || "").replace(/^K/, ""), 10);
        if (id && (b.type === "view" || b.type === "enquiry"))
          await env.DB.prepare(`UPDATE listings SET ${b.type === "view" ? "views" : "enquiries"}=${b.type === "view" ? "views" : "enquiries"}+1 WHERE id=? AND status='live'`).bind(id).run();
        return J({ ok: true });
      }
      // ---------- sign-up ----------
      if (m === "POST" && p === "/api/signup") {
        const b = await req.json();
        const name = String(b.name || "").trim().slice(0, 80), phone = String(b.phone || "").replace(/[^\d+]/g, "").slice(0, 20);
        if (!name || phone.length < 8 || b.consent !== true) return J({ error: "name, phone and consent are required" }, 400);
        const ex = await env.DB.prepare("SELECT id FROM agents WHERE phone=?").bind(phone).first();
        if (ex) return J({ ok: true, note: "already registered" });
        await env.DB.prepare("INSERT INTO agents(name,phone,lang,terms,consent_at) VALUES(?,?,?,?,?)").bind(name, phone, ["en", "ka", "ru"].includes(b.lang) ? b.lang : "en", env.TERMS_VERSION, new Date().toISOString()).run();
        return J({ ok: true });
      }
      // ---------- agent (Bearer token) ----------
      if (p.startsWith("/api/me") || p.startsWith("/api/listings")) {
        const tok = (req.headers.get("Authorization") || "").replace(/^Bearer /, "");
        const agent = tok ? await env.DB.prepare("SELECT * FROM agents WHERE token_hash=? AND status='active'").bind(await sha(tok)).first() : null;
        if (!agent) return J({ error: "unauthorized" }, 401);
        if (m === "GET" && p === "/api/me") {
          const r = await env.DB.prepare("SELECT id,status,kind,district,price,currency,area,bedrooms,note,photos,flagged,admin_note,views,enquiries,created_at FROM listings WHERE agent_id=? ORDER BY id DESC LIMIT 100").bind(agent.id).all();
          return J({ name: agent.name, fee_percent: Number(env.FEE_PERCENT), listings: r.results.map((x) => ({ ...x, code: "K" + x.id, photo: JSON.parse(x.photos || "[]")[0] ? "/api/photo/" + JSON.parse(x.photos)[0] : null, photos: undefined })) });
        }
        if (m === "POST" && p === "/api/listings") {
          const today = await env.DB.prepare("SELECT COUNT(*) c FROM listings WHERE agent_id=? AND created_at>datetime('now','-1 day')").bind(agent.id).first();
          if (today.c >= 10) return J({ error: "daily limit reached" }, 429);
          const fd = await req.formData(); const d = JSON.parse(fd.get("data") || "{}");
          const files = fd.getAll("photo").filter((f) => typeof f !== "string");
          if (files.length < 6 || files.length > 15) return J({ error: "6 to 15 photos are required" }, 400);
          const kind = d.kind === "rent" ? "rent" : "sale"; const price = Number(d.price), area = Number(d.area);
          if (!(price > 0) || !(area > 0) || !d.district) return J({ error: "price, area and district are required" }, 400);
          const cad = String(d.cadastral || "").trim().slice(0, 30);
          if (!/^[0-9.\-]{8,30}$/.test(cad)) return J({ error: "cadastral code looks wrong" }, 400);
          if (d.owner_ok !== true) return J({ error: "owner permission is required" }, 400);
          const dup = await env.DB.prepare("SELECT id FROM listings WHERE cadastral=? AND status IN ('pending','live') AND agent_id<>?").bind(cad, agent.id).first();
          const note = String(d.note || "").slice(0, 400); const hits = flagText(note);
          const folder = rnd(8); const keys = [];
          for (let i = 0; i < files.length; i++) {
            const buf = new Uint8Array(await files[i].arrayBuffer());
            if (buf.length > 2_000_000 || !isJpegOrPng(buf)) return J({ error: "photo " + (i + 1) + " must be JPEG/PNG under 2 MB" }, 400);
            const key = `l/${folder}/${i + 1}.jpg`; await env.PHOTOS.put(key, buf, { httpMetadata: { contentType: buf[0] === 0x89 ? "image/png" : "image/jpeg" } }); keys.push(key);
          }
          const r = await env.DB.prepare("INSERT INTO listings(agent_id,kind,district,price,currency,area,bedrooms,cadastral,kitchen,note,photos,flagged,flag_words,admin_note) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
            .bind(agent.id, kind, String(d.district).slice(0, 40), price, d.currency === "GEL" ? "GEL" : "USD", area, parseInt(d.bedrooms, 10) || 1, cad, String(d.kitchen || "").slice(0, 60), note, JSON.stringify(keys), hits.length ? 1 : 0, hits.join(","), dup ? "same cadastral code as listing #" + dup.id + " from another agent" : null).run();
          return J({ ok: true, code: "K" + r.meta.last_row_id });
        }
        const mc = p.match(/^\/api\/listings\/K?(\d+)\/close$/);
        if (m === "POST" && mc) {
          const L = await env.DB.prepare("SELECT * FROM listings WHERE id=? AND agent_id=?").bind(mc[1], agent.id).first();
          if (!L) return J({ error: "not found" }, 404);
          const b = await req.json(); const commission = Number(b.commission), fp = Number(b.final_price);
          if (!(commission >= 0) || !(fp > 0) || !b.closed_on) return J({ error: "date, final price and commission are required" }, 400);
          await env.DB.prepare("INSERT INTO closures(listing_id,closed_on,final_price,commission,fee_due,cadastral) VALUES(?,?,?,?,?,?)").bind(L.id, String(b.closed_on).slice(0, 10), fp, commission, Math.round(commission * Number(env.FEE_PERCENT)) / 100, String(b.cadastral || L.cadastral).slice(0, 30)).run();
          await env.DB.prepare("UPDATE listings SET status='closed' WHERE id=?").bind(L.id).run();
          return J({ ok: true });
        }
      }
      // ---------- owner (X-Admin-Key) ----------
      if (p.startsWith("/api/admin/")) {
        if (!env.ADMIN_KEY || req.headers.get("X-Admin-Key") !== env.ADMIN_KEY) return J({ error: "unauthorized" }, 401);
        if (m === "GET" && p === "/api/admin/queue") {
          const agents = await env.DB.prepare("SELECT id,name,phone,lang,consent_at,terms FROM agents WHERE status='pending'").all();
          const listings = await env.DB.prepare("SELECT l.*,a.name agent_name,a.phone agent_phone FROM listings l JOIN agents a ON a.id=l.agent_id WHERE l.status='pending' ORDER BY l.id").all();
          const closures = await env.DB.prepare("SELECT c.*,l.cadastral lc FROM closures c JOIN listings l ON l.id=c.listing_id WHERE c.status IN ('reported','verified','invoiced') ORDER BY c.id DESC").all();
          return J({ agents: agents.results, listings: listings.results.map((x) => ({ ...x, photos: JSON.parse(x.photos || "[]").map((k) => "/api/photo/" + k) })), closures: closures.results });
        }
        let mm = p.match(/^\/api\/admin\/agents\/(\d+)\/approve$/);
        if (m === "POST" && mm) {
          const token = rnd(24);
          await env.DB.prepare("UPDATE agents SET status='active', token_hash=? WHERE id=?").bind(await sha(token), mm[1]).run();
          return J({ link: `${env.SITE}/agents/#t=${token}` }); // shown once; send it by WhatsApp
        }
        mm = p.match(/^\/api\/admin\/listings\/(\d+)\/(approve|reject)$/);
        if (m === "POST" && mm) {
          const b = await req.json().catch(() => ({}));
          if (mm[2] === "approve") {
            const L = await env.DB.prepare("SELECT flagged FROM listings WHERE id=?").bind(mm[1]).first();
            if (L?.flagged && b.override !== true) return J({ error: "flagged text: ask the agent to fix it, or override" }, 409);
            await env.DB.prepare("UPDATE listings SET status='live', live_at=CURRENT_TIMESTAMP WHERE id=?").bind(mm[1]).run();
          } else await env.DB.prepare("UPDATE listings SET status='rejected', admin_note=? WHERE id=?").bind(String(b.note || "").slice(0, 300), mm[1]).run();
          return J({ ok: true });
        }
        mm = p.match(/^\/api\/admin\/closures\/(\d+)\/(verified|invoiced|paid)$/);
        if (m === "POST" && mm) {
          const b = await req.json().catch(() => ({}));
          await env.DB.prepare("UPDATE closures SET status=?, admin_note=COALESCE(?,admin_note) WHERE id=?").bind(mm[2], b.note ? String(b.note).slice(0, 300) : null, mm[1]).run();
          return J({ ok: true });
        }
      }
      return J({ error: "not found" }, 404);
    } catch (e) {
      return J({ error: "server error" }, 500);
    }
  },
};
