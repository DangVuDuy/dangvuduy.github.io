// worker/index.ts — Cloudflare Worker for cloudlab.one.
// Static pages are served by Workers Static Assets (see wrangler.jsonc);
// this Worker only handles /api/* (D1) and /media/* (R2).

type AppRow = {
  id: string;
  name: string;
  tagline: string;
  categories: string;
  accent: string;
  icon_key: string;
  hero_key: string | null;
  screenshot_keys: string;
  rating_score: number | null;
  rating_count: number | null;
  app_store_url: string;
  page_path: string;
};

type ContactInput = {
  name: string;
  email: string;
  topic: string | null;
  message: string;
};

const MAX_CONTACT_BODY_BYTES = 10_000;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CONTACT_NOTIFY_FROM = { email: "noreply@notify.cloudlab.one", name: "Cloudlab Website" };
const CONTACT_NOTIFY_TO = "admin@cloudlab.one";

function json(data: unknown, status = 200, headers: HeadersInit = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...headers },
  });
}

function mediaUrl(origin: string, key: string): string {
  return `${origin}/media/${key}`;
}

async function listApps(request: Request, env: Env): Promise<Response> {
  const { results } = await env.DB.prepare(
    `SELECT id, name, tagline, categories, accent, icon_key, hero_key, screenshot_keys,
            rating_score, rating_count, app_store_url, page_path
       FROM apps
      WHERE is_published = 1
      ORDER BY sort_order, name`,
  ).all<AppRow>();

  const origin = new URL(request.url).origin;
  const apps = results.map((row) => ({
    id: row.id,
    name: row.name,
    tagline: row.tagline,
    categories: JSON.parse(row.categories) as string[],
    accent: row.accent,
    rating: row.rating_score === null ? null : { score: row.rating_score, count: row.rating_count },
    appStoreUrl: row.app_store_url,
    pageUrl: `${origin}${row.page_path}`,
    media: {
      icon: mediaUrl(origin, row.icon_key),
      hero: row.hero_key ? mediaUrl(origin, row.hero_key) : null,
      screenshots: (JSON.parse(row.screenshot_keys) as string[]).map((key) => mediaUrl(origin, key)),
    },
  }));

  return json({ apps }, 200, { "cache-control": "public, max-age=300" });
}

function parseContact(body: unknown): ContactInput | string {
  if (typeof body !== "object" || body === null) return "Invalid JSON body.";
  const record = body as Record<string, unknown>;
  const text = (key: string) => (typeof record[key] === "string" ? (record[key] as string).trim() : "");

  const name = text("name");
  const email = text("email");
  const topic = text("topic");
  const message = text("message");

  if (name.length < 1 || name.length > 100) return "Name is required (max 100 characters).";
  if (!EMAIL_PATTERN.test(email) || email.length > 254) return "A valid email is required.";
  if (topic.length > 100) return "Topic is too long (max 100 characters).";
  if (message.length < 10 || message.length > 5000) return "Message must be 10–5000 characters.";

  return { name, email, topic: topic || null, message };
}

async function notifyContact(env: Env, input: ContactInput, country: string | null): Promise<void> {
  // Subject is a header: strip line breaks so user input cannot inject headers.
  const singleLine = (value: string) => value.replace(/[\r\n]+/g, " ");
  const subject = `[cloudlab.one] ${singleLine(input.topic ?? "Contact")} – ${singleLine(input.name)}`;

  try {
    await env.EMAIL.send({
      from: CONTACT_NOTIFY_FROM,
      to: CONTACT_NOTIFY_TO,
      replyTo: { email: input.email, name: singleLine(input.name) },
      subject,
      text: [
        `Name: ${input.name}`,
        `Email: ${input.email}`,
        `Topic: ${input.topic ?? "-"}`,
        `Country: ${country ?? "-"}`,
        "",
        input.message,
      ].join("\n"),
    });
  } catch (error) {
    // The message is already stored in D1; a failed notification must not fail the request.
    console.error("Contact notification failed", { error: String(error) });
  }
}

async function createContact(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return json({ error: "Cross-origin requests are not allowed." }, 403);
  }
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return json({ error: "Content-Type must be application/json." }, 415);
  }

  const raw = await request.text();
  if (raw.length > MAX_CONTACT_BODY_BYTES) return json({ error: "Request body too large." }, 413);

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "Invalid JSON body." }, 400);
  }

  // Honeypot: real users never fill the hidden "website" field.
  if (typeof body === "object" && body !== null && (body as Record<string, unknown>).website) {
    return json({ ok: true }, 201);
  }

  const input = parseContact(body);
  if (typeof input === "string") return json({ error: input }, 400);

  const country = (request.cf?.country as string | undefined) ?? null;
  await env.DB.prepare(
    "INSERT INTO contact_messages (name, email, topic, message, country) VALUES (?, ?, ?, ?, ?)",
  )
    .bind(input.name, input.email, input.topic, input.message, country)
    .run();

  ctx.waitUntil(notifyContact(env, input, country));
  return json({ ok: true }, 201);
}

async function health(env: Env): Promise<Response> {
  const [d1, r2] = await Promise.allSettled([
    env.DB.prepare("SELECT COUNT(*) AS apps FROM apps").first<{ apps: number }>(),
    env.MEDIA.head("apps/cloud-music/icon.png"),
  ]);

  const d1Ok = d1.status === "fulfilled";
  const r2Ok = r2.status === "fulfilled" && r2.value !== null;

  return json(
    {
      status: d1Ok && r2Ok ? "ok" : "degraded",
      d1: d1Ok ? { ok: true, apps: d1.value?.apps ?? 0 } : { ok: false },
      r2: { ok: r2Ok },
      time: new Date().toISOString(),
    },
    d1Ok && r2Ok ? 200 : 503,
    { "cache-control": "no-store" },
  );
}

async function serveMedia(request: Request, env: Env, key: string): Promise<Response> {
  if (!key || key.includes("..")) return new Response("Not found", { status: 404 });

  const object = await env.MEDIA.get(key, { onlyIf: request.headers });
  if (object === null) return new Response("Not found", { status: 404 });

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("etag", object.httpEtag);
  headers.set("cache-control", "public, max-age=86400");

  // onlyIf matched a precondition (e.g. If-None-Match): no body is returned.
  if (!("body" in object)) return new Response(null, { status: 304, headers });
  return new Response(request.method === "HEAD" ? null : object.body, { headers });
}

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method;

    try {
      if (pathname.startsWith("/media/")) {
        if (method !== "GET" && method !== "HEAD") return new Response("Method not allowed", { status: 405 });
        return await serveMedia(request, env, decodeURIComponent(pathname.slice("/media/".length)));
      }

      switch (pathname) {
        case "/api/apps":
          return method === "GET" ? await listApps(request, env) : json({ error: "Method not allowed" }, 405);
        case "/api/contact":
          return method === "POST" ? await createContact(request, env, ctx) : json({ error: "Method not allowed" }, 405);
        case "/api/health":
          return method === "GET" ? await health(env) : json({ error: "Method not allowed" }, 405);
      }

      if (pathname.startsWith("/api/")) return json({ error: "Not found" }, 404);
      return env.ASSETS.fetch(request);
    } catch (error) {
      console.error("Unhandled error", { pathname, method, error: String(error) });
      return json({ error: "Internal server error" }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
