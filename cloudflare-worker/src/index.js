const corsHeaders = (allowedOrigin) => ({
  "Access-Control-Allow-Origin": allowedOrigin,
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
});

async function googleSearch(query, env) {
  if (!env.GOOGLE_SEARCH_API_KEY || !env.GOOGLE_SEARCH_CX) {
    return { unavailable: true, results: [] };
  }

  const url = new URL("https://www.googleapis.com/customsearch/v1");
  url.searchParams.set("key", env.GOOGLE_SEARCH_API_KEY);
  url.searchParams.set("cx", env.GOOGLE_SEARCH_CX);
  url.searchParams.set("q", query);
  url.searchParams.set("num", "5");

  const response = await fetch(url);
  if (!response.ok) {
    return { unavailable: true, results: [], status: response.status };
  }

  const data = await response.json();
  return {
    unavailable: false,
    results: (data.items || []).map((item) => ({
      title: item.title,
      url: item.link,
      snippet: item.snippet || "",
    })),
  };
}

function searchQuery(message) {
  const text = normalized(message);
  if (!/\b(busca|buscar|revisa|revisar|informacion en la web|información en la web)\b/.test(text)) {
    return null;
  }
  return text
    .replace(/^(busca|buscar|revisa|revisar)\s*/i, "")
    .replace(/\b(informacion|información)\b.*\b(web|internet)\b/i, "")
    .replace(/\b(en la web|en internet)\b/g, "")
    .trim() || message;
}

function relevantSources(message, sources) {
  if (!Array.isArray(sources) || sources.length === 0) return [];
  const terms = normalized(message).split(/\s+/).filter((term) => term.length > 3);
  const chunks = [];

  for (const source of sources) {
    const text = String(source.text || "").replace(/\s+/g, " ").trim();
    if (!text) continue;
    const paragraphs = text.split(/(?<=[.!?])\s+|\n+/);
    for (const paragraph of paragraphs) {
      if (!paragraph.trim()) continue;
      const score = terms.reduce(
        (total, term) => total + (normalized(paragraph).includes(term) ? 1 : 0),
        0
      );
      chunks.push({ name: source.name, text: paragraph.slice(0, 1200), score });
    }
  }

  return chunks
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .filter((chunk) => chunk.score > 0 || chunks.length <= 8);
}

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

    const sources = relevantSources(message, payload.sources);
    const sourceContext = sources.length
      ? `Fuentes cargadas por el usuario:\n${sources.map((source) => `[${source.name}] ${source.text}`).join("\n\n")}`
      : "";

    const query = searchQuery(message);
    let searchContext = "";
    let searchResults = [];
    if (query) {
      const search = await googleSearch(query, env);
      if (search.unavailable) {
        return Response.json({
          reply: "La búsqueda web no está configurada todavía. Falta GOOGLE_SEARCH_API_KEY y GOOGLE_SEARCH_CX en los secretos del Worker.",
          mode: "search-unconfigured",
        }, { headers });
      }
      searchResults = search.results;
      searchContext = searchResults.length
        ? `Resultados de búsqueda verificables:\n${searchResults.map((item, index) => `${index + 1}. ${item.title}\n${item.url}\n${item.snippet}`).join("\n\n")}`
        : "La búsqueda no devolvió resultados.";
    }

    try {
      const profileName = payload.profile?.name ? `El usuario dijo que se llama ${payload.profile.name}.` : "No hay un nombre recordado.";
      const history = Array.isArray(payload.history)
        ? payload.history.map((item) => `${item.role}: ${item.content}`).join("\n")
        : "";
      const result = await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", {
        messages: [
          {
            role: "system",
            content: `Eres Jarvis, un asistente personal chileno. ${profileName} Responde en español claro y útil. Si hay fuentes cargadas, responde principalmente con ellas y menciona el nombre de la fuente. Si hay resultados de búsqueda, resume solo esos resultados y cita sus URLs. No inventes coincidencias ni afirmes haber buscado si no hay resultados.\n\nHistorial:\n${history}\n\n${sourceContext}\n\n${searchContext}`,
          },
          { role: "user", content: message },
        ],
      });

      if (!result?.response) {
        throw new Error("El modelo no devolvió texto.");
      }

      return Response.json({
        reply: result.response,
        mode: searchResults.length ? "search-model" : sources.length ? "sources-model" : "model",
        sources: searchResults,
      }, { headers });
    } catch (error) {
      return Response.json(
        { error: "No fue posible generar una respuesta.", details: error.message },
        { status: 502, headers }
      );
    }
  },
};
