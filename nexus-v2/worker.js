const corsHeaders = (origin, env) => {
  const allowed = env.APP_ORIGIN || "";
  const ok = allowed && origin === allowed;
  return {
    "Access-Control-Allow-Origin": ok ? origin : "null",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
};

function json(data, status = 200, cors = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...cors }
  });
}

function constantTimeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || !a || !b) return false;
  const enc = new TextEncoder();
  const x = enc.encode(a), y = enc.encode(b);
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

function authorized(request, env, secretName = "NEXUS_ACCESS_TOKEN") {
  const supplied = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  return constantTimeEqual(supplied, env[secretName]);
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const cors = corsHeaders(origin, env);
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      if (cors["Access-Control-Allow-Origin"] === "null") return new Response(null, { status: 403 });
      return new Response(null, { status: 204, headers: cors });
    }

    if (url.pathname === "/api/health" && request.method === "GET") {
      return json({
        service: "NEXUS INFINITY AI 2.0 API",
        status: "online",
        aiConfigured: Boolean(env.GEMINI_API_KEY),
        databaseConfigured: Boolean(env.DB),
        miningConfigured: Boolean(env.MINING_INGEST_TOKEN),
        timestamp: new Date().toISOString()
      }, 200, cors);
    }

    if (cors["Access-Control-Allow-Origin"] === "null") {
      return json({ error: "Origin not allowed. Set APP_ORIGIN to the exact deployed app origin." }, 403, cors);
    }

    if (url.pathname === "/api/chat" && request.method === "POST") {
      if (!authorized(request, env)) return json({ error: "Unauthorised. Configure the NEXUS access token in the app and Worker." }, 401, cors);
      if (!env.GEMINI_API_KEY) return json({ error: "Gemini is not configured. Add GEMINI_API_KEY as a Worker secret." }, 503, cors);
      let body;
      try { body = await request.json(); } catch { return json({ error: "Invalid JSON body." }, 400, cors); }
      const message = String(body.message || "").trim();
      if (!message || message.length > 12000) return json({ error: "Message must contain 1–12,000 characters." }, 400, cors);

      const history = Array.isArray(body.history) ? body.history.slice(-12).map(m =>
        (m.role === "model" ? "NEXUS: " : "User: ") + String(m.text || "").slice(0, 4000)
      ).join("\n") : "";
      const system = "You are NEXUS, a helpful personal AI assistant. Be accurate, practical and transparent. Do not claim to have executed external actions. For actions involving money, accounts, publishing, deletion, or external communications, explain the plan and require explicit human confirmation. You do not have access to the user's files or accounts unless a tool is explicitly connected.";
      const input = (history ? "Conversation so far:\n" + history + "\n\n" : "") + "User: " + message;
      const model = env.GEMINI_MODEL || "gemini-3.8-flash";
      const upstream = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
        body: JSON.stringify({
          model,
          input,
          system_instruction: system,
          store: false,
          generation_config: { temperature: 0.6, max_output_tokens: 2048 }
        })
      });
      const result = await upstream.json().catch(() => ({}));
      if (!upstream.ok) return json({ error: result.error?.message || "Gemini request failed.", providerStatus: upstream.status }, 502, cors);
      const answer = (result.steps || [])
        .filter(step => step.type === "model_output")
        .flatMap(step => step.content || [])
        .filter(part => part.type === "text")
        .map(part => part.text || "")
        .join("\n").trim();
      if (!answer) return json({ error: "Gemini returned no text. Check model availability and API quota." }, 502, cors);
      return json({ answer, model, usage: result.usage || null }, 200, cors);
    }

    if (url.pathname === "/api/mining/latest" && request.method === "GET") {
      if (!authorized(request, env)) return json({ error: "Unauthorised." }, 401, cors);
      if (!env.DB) return json({ error: "D1 database binding DB is not configured." }, 503, cors);
      const row = await env.DB.prepare("SELECT * FROM mining_telemetry ORDER BY recorded_at DESC LIMIT 1").first();
      return json({ telemetry: row || null, mode: "monitor-only" }, 200, cors);
    }

    if (url.pathname === "/api/mining/ingest" && request.method === "POST") {
      if (!authorized(request, env, "MINING_INGEST_TOKEN")) return json({ error: "Mining device token rejected." }, 401, cors);
      if (!env.DB) return json({ error: "D1 database binding DB is not configured." }, 503, cors);
      let body;
      try { body = await request.json(); } catch { return json({ error: "Invalid JSON body." }, 400, cors); }

      const workerName = String(body.workerName || "unassigned").slice(0, 80);
      const pool = String(body.pool || "not-configured").slice(0, 160);
      const hashrate = Number(body.hashrate);
      const temperature = body.temperature == null ? null : Number(body.temperature);
      const accepted = body.acceptedShares == null ? null : Number(body.acceptedShares);
      const rejected = body.rejectedShares == null ? null : Number(body.rejectedShares);
      if (!Number.isFinite(hashrate) || hashrate < 0 || hashrate > 1e18) return json({ error: "Invalid hashrate." }, 400, cors);
      if (temperature !== null && (!Number.isFinite(temperature) || temperature < -50 || temperature > 200)) return json({ error: "Invalid temperature." }, 400, cors);

      await env.DB.prepare(
        "INSERT INTO mining_telemetry (worker_name,pool,hashrate,temperature,accepted_shares,rejected_shares,recorded_at) VALUES (?,?,?,?,?,?,?)"
      ).bind(workerName, pool, hashrate, temperature, accepted, rejected, new Date().toISOString()).run();

      return json({ accepted: true, mode: "monitor-only" }, 201, cors);
    }

    return json({ error: "Not found." }, 404, cors);
  }
};
