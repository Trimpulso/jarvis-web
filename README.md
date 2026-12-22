# jarvis-web

La interfaz es estática y puede publicarse en GitHub Pages. El chat y la voz
están desactivados: no se realizan llamadas a Cloud Run ni hay otro backend
configurado. El historial guardado en el navegador sigue disponible y se puede
borrar.

Este cambio no elimina recursos de Google Cloud ni detiene su facturación. Para
retirar el servicio existente, selecciónalo en la consola de Cloud Run (región
`us-central1`) y elimínalo. Revisa por separado otros recursos y cargos del
proyecto. La eliminación puede afectar a otros clientes que usen ese servicio.

## Auditoría rápida en Google Cloud Console

1. **Cloud Run**
   Abre Cloud Run en el proyecto correcto y filtra por `us-central1`.
   Revisa estado, tráfico y últimos errores del servicio `jarvis-api`.

2. **Artifact Registry / Container Registry**
   Revisa imágenes antiguas asociadas al servicio y elimina las que no uses.

3. **Secret Manager**
   Revisa secretos como `GEMINI_API_KEY` y elimina versiones no usadas.

4. **Billing (Costes)**
   En Facturación, revisa costos por producto (Cloud Run, Artifact Registry,
   Logging). Confirma que no quedan cargos residuales.

5. **Logging y Monitoring**
   Busca errores 5xx recientes del servicio para validar que su apagado no
   afecta otros flujos.

## Comprobaciones recomendadas antes de eliminar Cloud Run

- Confirmar que GitHub Pages es el único frontend activo.
- Confirmar que no hay clientes externos consumiendo `/chat`.
- Confirmar que no existen jobs/workflows que dependan del endpoint.
- Confirmar copia de configuración por si necesitas restaurar.

## Verificación posterior al retiro

- Abrir `https://trimpulso.github.io/jarvis-web/` y validar que la UI carga.
- Confirmar que el chat permanece desactivado sin errores en consola.
- Revisar facturación al día siguiente para verificar reducción de costos.