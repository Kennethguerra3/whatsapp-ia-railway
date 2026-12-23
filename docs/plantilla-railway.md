# Datos para la ficha de la plantilla en Railway

Se pegan a mano en Railway: **Workspace → Templates → Asistente de WhatsApp con IA → Edit**. El texto largo (Overview) es `TEMPLATE.md`.

## Ficha

- **Nombre:** Asistente de WhatsApp con IA
- **Descripción corta:** Bot de WhatsApp con IA en español: lee tu web, entiende audios y te pasa el chat
- **Categoría:** Bots
- **Etiquetas:** whatsapp, chatbot, ai, evolution-api, spanish, gemini, claude, openai
- **Icono:** `docs/icono.png` (512 × 512, el tocapu de WabaOmni)
- **Imagen del Overview:** `docs/portada.png` (1280 × 640), ya enlazada en `TEMPLATE.md`

## Descripciones de las variables

Railway las muestra al desplegar. Solo hace falta describir las que la persona puede querer cambiar.

| Servicio | Variable | Descripción |
|---|---|---|
| asistente | `PANEL_PASSWORD` | Clave para entrar al panel (usuario admin). Se genera al azar; puedes cambiarla. |
| asistente | `TZ` | Zona horaria del asistente, para el horario de atención. Por ejemplo America/Lima o America/Bogota. |
| asistente | `EVOLUTION_URL` | Dirección interna de Evolution API. No la cambies. |
| asistente | `EVOLUTION_API_KEY` | Clave de Evolution API, tomada del otro servicio. No la cambies. |
| asistente | `DATABASE_URL` | Conexión a PostgreSQL. No la cambies. |
| Evolution API | `AUTHENTICATION_API_KEY` | Clave interna de Evolution API. Se genera al azar. |
| Evolution API | `TZ` | Zona horaria de Evolution API. Usa la misma que el asistente. |

## Variable nueva de Evolution API

Agrégala en el servicio **Evolution API** de la plantilla:

| Variable | Valor | Por qué |
|---|---|---|
| `LOG_LEVEL` | `ERROR,WARN` | Con el valor por defecto, Evolution escribe en el registro cada mensaje completo y la cabecera `apikey`. Así llenaba el límite de 500 líneas por segundo de Railway y dejaba la clave a la vista de quien lea los registros. |
| `DATABASE_SAVE_DATA_HISTORIC` | `false` | Si Evolution guarda el historial, busca cada aviso de estado en su base y, como los mensajes nuevos no se guardan, descarta el aviso. Ese aviso es el que trae el @lid del contacto: sin él, el asistente no puede unir solo el chat oculto con el del número. |
