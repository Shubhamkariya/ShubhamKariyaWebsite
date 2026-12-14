import type { Config, Context } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import { createHash } from "node:crypto";

interface IgMediaItem {
  id: string;
  caption?: string;
  media_type?: string;
  media_product_type?: string;
  media_url?: string;
  thumbnail_url?: string;
  permalink?: string;
  timestamp?: string;
}

interface ReelOutput {
  ig: string;
  title: string;
  tag: "ai" | "career" | "life";
  cover: string;
  permalink: string;
  timestamp: string;
}

const CAREER_RE =
  /\b(google|deloitte|atos|fresher|freshers|resume|interview|salary|job|b\.?tech|bsc|b\.?sc|iit|referral|linkedin|career|rejected|hiring|switch|placement|dsa|ctc|offer)\b/i;
const AI_RE =
  /\b(ai|claude|chatgpt|gemini|llm|prompt|prompts|chatbot|chatbots|cursor|copilot|agent|agents|mcp|studio|edit|editor|automation|gpt)\b/i;

function classifyTag(text: string): "ai" | "career" | "life" {
  if (CAREER_RE.test(text)) return "career";
  if (AI_RE.test(text)) return "ai";
  return "life";
}

function extractTitle(caption?: string): string {
  if (!caption) return "Watch on Instagram";
  const firstLine = caption
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.length > 0 && !l.startsWith("#"));
  if (!firstLine) return "Watch on Instagram";
  const cleaned = firstLine.replace(/\s+#\S+/g, "").trim();
  return cleaned.length > 78 ? cleaned.slice(0, 75).trimEnd() + "…" : cleaned;
}

function extractShortcode(permalink?: string): string | null {
  if (!permalink) return null;
  const m = permalink.match(/\/(?:reel|p)\/([A-Za-z0-9_-]+)/);
  return m ? m[1] : null;
}

async function getAccessToken(): Promise<string | null> {
  const envToken = Netlify.env.get("IG_ACCESS_TOKEN")?.trim() || null;
  if (!envToken) return null;
  // Prefer the auto-refreshed token (see refresh-ig-token.mts), but only if it
  // was made from the token currently in Netlify. A token pasted by hand wins.
  try {
    const store = getStore({ name: "ig-auth", consistency: "strong" });
    const saved = (await store.get("token", { type: "json" })) as
      | { token?: string; source?: string }
      | null;
    if (saved?.token && saved.source === createHash("sha256").update(envToken).digest("hex")) {
      return saved.token;
    }
  } catch {
    // Blobs unavailable or nothing saved yet; fall back to the env var
  }
  return envToken;
}

export default async (_req: Request, _context: Context) => {
  const token = await getAccessToken();

  if (!token) {
    return Response.json(
      { configured: false, reels: [] },
      {
        headers: {
          "Netlify-CDN-Cache-Control": "public, max-age=60",
        },
      }
    );
  }

  const igUserId = Netlify.env.get("IG_USER_ID")?.trim();
  const fields =
    "id,caption,media_type,media_product_type,thumbnail_url,media_url,permalink,timestamp";
  const baseUrl = igUserId
    ? `https://graph.facebook.com/v21.0/${encodeURIComponent(igUserId)}/media`
    : "https://graph.instagram.com/v21.0/me/media";
  const url = `${baseUrl}?fields=${fields}&limit=30&access_token=${encodeURIComponent(token)}`;

  try {
    const res = await fetch(url);
    if (!res.ok) {
      const errText = await res.text();
      console.error("Instagram API error:", res.status, errText);
      return Response.json(
        { configured: true, error: "upstream_error", reels: [] },
        {
          status: 200,
          headers: {
            "Netlify-CDN-Cache-Control": "public, max-age=60",
          },
        }
      );
    }

    const data = (await res.json()) as { data?: IgMediaItem[] };
    const items = Array.isArray(data.data) ? data.data : [];

    const reels: ReelOutput[] = [];
    for (const item of items) {
      const isReel =
        item.media_product_type === "REELS" ||
        item.media_type === "VIDEO" ||
        (item.permalink?.includes("/reel/") ?? false);
      if (!isReel) continue;

      const ig = extractShortcode(item.permalink);
      if (!ig) continue;

      const cover = item.thumbnail_url || item.media_url || "";
      const caption = item.caption || "";
      reels.push({
        ig,
        title: extractTitle(caption),
        tag: classifyTag(caption),
        cover,
        permalink: item.permalink || `https://www.instagram.com/reel/${ig}/`,
        timestamp: item.timestamp || "",
      });
    }

    return Response.json(
      { configured: true, count: reels.length, reels },
      {
        headers: {
          "Netlify-CDN-Cache-Control":
            "public, durable, max-age=900, stale-while-revalidate=1800",
          "Cache-Control": "public, max-age=300",
        },
      }
    );
  } catch (err) {
    console.error("Failed to fetch Instagram reels:", err);
    return Response.json(
      { configured: true, error: "fetch_failed", reels: [] },
      {
        status: 200,
        headers: {
          "Netlify-CDN-Cache-Control": "public, max-age=60",
        },
      }
    );
  }
};

export const config: Config = {
  path: "/api/reels",
  method: "GET",
};
