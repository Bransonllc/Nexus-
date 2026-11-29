
export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/chat") {
      if (request.method !== "POST") {
        return Response.json(
          { error: "Use POST for chat requests." },
          { status: 405 }
        );
      }

      if (!env.GEMINI_API_KEY) {
        return Response.json(
          { error: "Gemini API key is not configured." },
          { status: 503 }
        );
      }

      let body;

      try {
        body = await request.json();
      } catch {
        return Response.json(
          { error: "Invalid JSON request." },
          { status: 400 }
        );
      }

      const messages = Array.isArray(body.messages)
        ? body.messages.slice(-16)
        : [];

      const contents = messages
        .filter(
          m =>
            m &&
            ["user", "model"].includes(m.role) &&
            typeof m.text === "string"
        )
        .map(m => ({
          role: m.role,
          parts: [{ text: m.text.slice(0, 8000) }]
        }));

      if (
        !contents.length ||
        contents[contents.length - 1].role !== "user"
      ) {
        return Response.json(
          { error: "Send a user message to begin." },
          { status: 400 }
        );
      }

      try {
        const upstream = await fetch(
          "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": env.GEMINI_API_KEY
            },
            body: JSON.stringify({
              systemInstruction: {
                parts: [{
                  text: "You are NEXUS INFINITY AI, a helpful, honest and capable AI assistant. Give clear answers. Never claim an action happened unless verified."
                }]
              },
              contents,
              generationConfig: {
                maxOutputTokens: 1200
              }
            })
          }
        );

        const data = await upstream.json();

        if (!upstream.ok) {
          return Response.json(
            {
              error: data?.error?.message || "Gemini request failed.",
              upstreamStatus: upstream.status
            },
            { status: 502 }
          );
        }

        const reply = (
          data.candidates?.[0]?.content?.parts || []
        )
          .map(part => part.text || "")
          .join("")
          .trim();

        if (!reply) {
          return Response.json(
            { error: "Gemini returned no text." },
            { status: 502 }
          );
        }

        return Response.json({
          reply,
          model: "gemini-3.8-flash"
        });

      } catch {
        return Response.json(
          { error: "Could not reach Gemini. Try again." },
          { status: 502 }
        );
      }
    }

    return env.ASSETS.fetch(request);
  }
};
