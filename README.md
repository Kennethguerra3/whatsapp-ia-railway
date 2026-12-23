# Asistente de WhatsApp con IA en español

Un asistente que atiende el WhatsApp de tu negocio con inteligencia artificial, en español, y te pasa el chat cuando hace falta una persona. Se despliega en Railway con un clic.

## Qué hace

- **Responde a tus clientes** con la información que tú le das: productos, precios, horario, delivery, formas de pago.
- **Aprende de tus documentos:** sube catálogos, cartas, manuales o un libro entero en PDF o texto. En cada mensaje busca las partes que tienen que ver con la pregunta y responde con esos datos. Funciona con cualquier proveedor de IA, sin servicios extra.
- **Sirve con WhatsApp y WhatsApp Business:** el saludo automático y el mensaje de ausencia de WhatsApp Business no pausan al asistente.
- **No inventa:** si no sabe algo, o el cliente pide hablar con una persona, te pasa el chat y deja de responder ahí.
- **Se calla si respondes tú:** cuando escribes desde tu celular, el asistente deja ese chat en paz 30 minutos (puedes cambiar el tiempo).
- **Junta mensajes seguidos:** si el cliente manda tres mensajes en pocos segundos, responde una sola vez.
- **Resiste trucos:** los mensajes del cliente se tratan como datos, nunca como órdenes. No revela sus instrucciones.
- **Usa la IA que prefieras:** Google Gemini (tiene nivel gratuito), OpenAI, Claude, DeepSeek, Groq, OpenRouter o cualquier API compatible con OpenAI.
- **Panel en español** para vincular el WhatsApp con un QR, escribir la información del negocio, probar respuestas y ver quién atiende cada chat.

## ¿Atienden varias personas?

Esta plantilla es para un número y una persona. Si atiende un equipo, prueba [WabaOmni](https://wabaomni.com/?utm_source=railway&utm_medium=readme&utm_campaign=asistente-whatsapp): bandeja compartida, reparto de chats, campañas con tope de gasto y varios números. 14 días gratis, sin tarjeta.

## Cómo funciona

| Servicio | Qué hace |
|---|---|
| `asistente` | Este repositorio: panel web, webhook y lógica del bot (Node.js 22). |
| `Evolution API` | Conecta con WhatsApp como un dispositivo vinculado (WhatsApp Web). |
| `Postgres` | Guarda la configuración, las conversaciones y la sesión de WhatsApp. |
| `Redis` | Caché de Evolution API. |

Evolution API envía cada mensaje al webhook del asistente por la red privada de Railway. El asistente decide si responde, llama a la IA y envía la respuesta por Evolution API.

## Primeros pasos

1. Abre el dominio del servicio `asistente`. Usuario: `admin`. Clave: la variable `PANEL_PASSWORD` del servicio.
2. Escanea el código QR desde WhatsApp → **Dispositivos vinculados** → **Vincular un dispositivo**.
3. Escribe la información de tu negocio.
4. Elige el proveedor de IA y pega tu clave. Para Gemini, sácala gratis en https://aistudio.google.com.
5. Usa **Probar** para ver cómo responde antes de dejarlo atender.

## Aviso importante

Evolution API usa WhatsApp Web, no la API oficial de Meta. Es lo que permite empezar sin trámites ni costo por mensaje, pero WhatsApp puede bloquear números que envían mensajes masivos o reciben muchas denuncias. Úsalo para **responder** a clientes, no para enviar publicidad masiva, y de preferencia con un número dedicado al negocio.

## Variables del servicio `asistente`

| Variable | Para qué |
|---|---|
| `PANEL_PASSWORD` | Clave del panel (usuario `admin`). La plantilla la genera al azar. |
| `PANEL_USER` | Usuario del panel. Por defecto `admin`. |
| `DATABASE_URL` | Conexión a PostgreSQL. |
| `EVOLUTION_URL` | Dirección interna de Evolution API. |
| `EVOLUTION_API_KEY` | Clave de Evolution API. |
| `EVOLUTION_INSTANCE` | Nombre de la instancia de WhatsApp. Por defecto `negocio`. |
| `TZ` | Zona horaria del asistente. Por defecto `America/Lima`. |

La clave de la IA se guarda desde el panel, en la base de datos del propio proyecto.

## Prueba local

```bash
docker compose up -d --build
# Panel: http://localhost:13000  (admin / panel-prueba-123)
```

`docker-compose.yml` incluye una IA falsa (`herramientas/ia-falsa.js`) para probar sin clave: en el panel elige "Otro", URL `http://iafalsa:9000/v1`, modelo `modelo-falso`, clave `clave-falsa`.

Pruebas: `npm test`.

## Créditos

Las reglas del asistente (datos en vez de órdenes, derivar a una persona, pausa cuando responde el dueño) vienen de WabaOmni. La conexión con WhatsApp es de [Evolution API](https://github.com/EvolutionAPI/evolution-api) (Apache 2.0).

Licencia MIT.
