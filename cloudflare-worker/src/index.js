const corsHeaders = (allowedOrigin) => ({
  "Access-Control-Allow-Origin": allowedOrigin,
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
});

function normalized(text) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function deterministicReply(message) {
  const text = normalized(message);

  if (/^(hola|buenos dias|buenas tardes|buenas noches)\b/.test(text)) {
    return "Hola. ¿En qué puedo ayudarte?";
  }

  if (/^(como estas|como te va)\b/.test(text)) {
    return "Estoy funcionando y listo para ayudarte.";
  }

  if (/\b(que hora|hora actual|hora es)\b/.test(text)) {
    const now = new Intl.DateTimeFormat("es-CL", {
      timeZone: "America/Santiago",
      dateStyle: "long",
      timeStyle: "medium",
    }).format(new Date());
    return `En Chile son ${now}.`;
  }

  if (/\b(que fecha|fecha actual|dia es hoy)\b/.test(text)) {
    const now = new Intl.DateTimeFormat("es-CL", {
      timeZone: "America/Santiago",
      dateStyle: "full",
    }).format(new Date());
    return `La fecha actual en Chile es ${now}.`;
  }

  const calculation = text.match(/(?:cuanto es|calcula)\s+(.+)/);
  if (calculation) {
    const expression = calculation[1]
      .replace(/por/g, "*")
      .replace(/dividido entre|entre/g, "/")
      .replace(/mas/g, "+")
      .replace(/menos/g, "-")
      .replace(/[^\d+\-*/().\s]/g, "");

    if (/^[\d+\-*/().\s]+$/.test(expression)) {
      try {
        const value = Function(`"use strict"; return (${expression})`)();
        if (Number.isFinite(value)) {
          return `El resultado es ${value}.`;
        }
      } catch {
        // Fall through to the model for unsupported expressions.
      }
    }
  }

  return null;
}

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

    const quickReply = deterministicReply(message);
    if (quickReply) {
      return Response.json({ reply: quickReply, mode: "deterministic" }, { headers });
    }

    try {
      const result = await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", {
        messages: [
          {
            role: "system",
            content: "Eres Jarvis, un asistente personal chileno. Responde en español claro y útil. No afirmes tener acceso a datos en tiempo real ni a herramientas que no existen. Si no sabes algo, dilo y explica cómo verificarlo. Sé breve salvo que pidan detalle.",
          },
          { role: "user", content: message },
        ],
      });

      if (!result?.response) {
        throw new Error("El modelo no devolvió texto.");
      }

      return Response.json({ reply: result.response, mode: "model" }, { headers });
    } catch (error) {
      return Response.json(
        { error: "No fue posible generar una respuesta.", details: error.message },
        { status: 502, headers }
      );
    }
  },
};
