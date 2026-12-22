const corsHeaders = (allowedOrigin) => ({
  "Access-Control-Allow-Origin": allowedOrigin,
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
});

export default {
  async fetch(request, env) {
    const allowedOrigin = env.ALLOWED_ORIGIN || "https://trimpulso.github.io";
    const origin = request.headers.get("Origin") || "";
    const headers = corsHeaders(origin === allowedOrigin ? allowedOrigin : "");

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }

    if (request.method !== "POST") {
      return Response.json({ error: "Método no permitido." }, { status: 405, headers });
    }

    if (!origin || origin !== allowedOrigin) {
      return Response.json({ error: "Origen no permitido." }, { status: 403, headers });
    }

    let payload;
    try {
      payload = await request.json();
    } catch {
      return Response.json({ error: "JSON inválido." }, { status: 400, headers });
    }

    const message = String(payload.message || "").trim();
    if (!message) {
      return Response.json({ error: "El mensaje no puede estar vacío." }, { status: 400, headers });
    }

    try {
      const result = await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", {
        messages: [
          {
            role: "system",
            content: "Eres Jarvis, un asistente personal. Responde en español claro y breve.",
          },
          { role: "user", content: message },
        ],
      });

      if (!result?.response) {
        throw new Error("El modelo no devolvió texto.");
      }

      return Response.json({ reply: result.response }, { headers });
    } catch (error) {
      return Response.json(
        { error: "No fue posible generar una respuesta.", details: error.message },
        { status: 502, headers }
      );
    }
  },
};
