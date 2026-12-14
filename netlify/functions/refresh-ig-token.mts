import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import { createHash } from "node:crypto";

// Runs every day. About once a week it swaps the Instagram token for a fresh
// 60-day one and saves it in the "ig-auth" blob store, where /api/reels reads it.
// If you paste a new IG_ACCESS_TOKEN in Netlify by hand, the saved one is ignored
// and the cycle starts again from your new token.

const DAY_MS = 24 * 60 * 60 * 1000;
const REFRESH_EVERY_DAYS = 7;

interface SavedToken {
  token: string;
  source: string; // hash of the IG_ACCESS_TOKEN this one was refreshed from
  refreshedAt: string;
  expiresAt?: string;
  kind: "instagram" | "facebook";
}

const hash = (t: string) => createHash("sha256").update(t).digest("hex");

export default async (_req: Request) => {
  const envToken = Netlify.env.get("IG_ACCESS_TOKEN")?.trim();
  if (!envToken) {
    console.error("[ig-refresh] IG_ACCESS_TOKEN is not set in Netlify.");
    return;
  }

  const store = getStore({ name: "ig-auth", consistency: "strong" });
  const source = hash(envToken);

  let saved: SavedToken | null = null;
  try {
    saved = (await store.get("token", { type: "json" })) as SavedToken | null;
  } catch {
    saved = null;
  }
  if (saved && saved.source !== source) saved = null; // token was replaced by hand

  const lastRefresh = saved ? Date.parse(saved.refreshedAt) : 0;
  const ageDays = (Date.now() - lastRefresh) / DAY_MS;
  if (saved && ageDays < REFRESH_EVERY_DAYS) {
    console.log(`[ig-refresh] Skipped: refreshed ${ageDays.toFixed(1)} days ago, expires ${saved.expiresAt ?? "unknown"}.`);
    return;
  }

  const current = saved?.token || envToken;
  const kind: SavedToken["kind"] = current.startsWith("IG") ? "instagram" : "facebook";

  let url: string;
  if (kind === "instagram") {
    url =
      "https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token" +
      `&access_token=${encodeURIComponent(current)}`;
  } else {
    const appId = Netlify.env.get("FB_APP_ID")?.trim();
    const appSecret = Netlify.env.get("FB_APP_SECRET")?.trim();
    if (!appId || !appSecret) {
      console.error(
        "[ig-refresh] This is a Facebook-type token. Add FB_APP_ID and FB_APP_SECRET " +
          "(Meta app > App settings > Basic) in Netlify so it can be refreshed."
      );
      return;
    }
    url =
      "https://graph.facebook.com/v21.0/oauth/access_token?grant_type=fb_exchange_token" +
      `&client_id=${encodeURIComponent(appId)}` +
      `&client_secret=${encodeURIComponent(appSecret)}` +
      `&fb_exchange_token=${encodeURIComponent(current)}`;
  }

  let body: { access_token?: string; expires_in?: number; error?: unknown } = {};
  let status = 0;
  try {
    const res = await fetch(url);
    status = res.status;
    body = await res.json().catch(() => ({}));
  } catch (err) {
    console.error("[ig-refresh] Request failed:", String(err));
    return;
  }

  if (!body.access_token) {
    console.error(`[ig-refresh] Refresh failed (${kind}, HTTP ${status}):`, JSON.stringify(body.error ?? body));
    return;
  }

  const expiresAt = body.expires_in
    ? new Date(Date.now() + body.expires_in * 1000).toISOString()
    : undefined;

  await store.setJSON("token", {
    token: body.access_token,
    source,
    refreshedAt: new Date().toISOString(),
    expiresAt,
    kind,
  } satisfies SavedToken);

  console.log(`[ig-refresh] OK (${kind} token). New token expires ${expiresAt ?? "unknown"}.`);
};

export const config: Config = {
  schedule: "@daily",
};
