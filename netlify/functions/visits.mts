import type { Config } from "@netlify/functions";
import { getDatabase } from "@netlify/database";

const db = getDatabase();

export default async (req: Request) => {
  const headers = { "Cache-Control": "no-store" };

  try {
    if (req.method === "POST") {
      const [row] = await db.sql<{ value: string }>`
        INSERT INTO site_stats (key, value, updated_at)
        VALUES ('visits', 1, NOW())
        ON CONFLICT (key)
        DO UPDATE SET value = site_stats.value + 1, updated_at = NOW()
        RETURNING value
      `;
      return Response.json({ visits: Number(row?.value ?? 0) }, { headers });
    }

    if (req.method === "GET") {
      const [row] = await db.sql<{ value: string }>`
        SELECT value FROM site_stats WHERE key = 'visits'
      `;
      return Response.json({ visits: Number(row?.value ?? 0) }, { headers });
    }

    return new Response("Method not allowed", { status: 405, headers });
  } catch (err) {
    console.error("Visitor counter error:", err);
    return Response.json({ visits: null, error: "unavailable" }, { status: 503, headers });
  }
};

export const config: Config = {
  path: "/api/visits",
  method: ["GET", "POST"],
};
