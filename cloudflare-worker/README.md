# Jarvis Cloudflare Worker

Este Worker ofrece el endpoint serverless de Jarvis usando Cloudflare Workers AI.

## Requisitos

- Cuenta de Cloudflare.
- Node.js y Wrangler (`npm install -D wrangler`).
- Cuota gratuita disponible en la cuenta; los límites y precios pueden cambiar.

## Despliegue

Desde este directorio:

```bash
npx wrangler login
npx wrangler deploy
```

Wrangler mostrará una URL como `https://jarvis-api.<subdominio>.workers.dev`.
Configura esa URL en `config.js` del sitio, agregando `/chat`:

```js
window.JARVIS_CONFIG = {
  apiUrl: "https://jarvis-api.TU-SUBDOMINIO.workers.dev/chat",
};
```

Haz commit y push de `config.js` para publicarlo en GitHub Pages.
