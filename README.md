<p align="center">
  <img src="docs/portada.png" alt="Tu WhatsApp responde solo, con tus datos. Asistente con IA para WhatsApp y WhatsApp Business, patrocinado por WabaOmni." width="100%">
</p>

<p align="center">
  <a href="https://railway.com/deploy/asistente-de-whatsapp-con-ia?utm_medium=integration&utm_source=button&utm_campaign=asistente-whatsapp"><img src="https://railway.com/button.svg" alt="Desplegar en Railway" height="40"></a>
</p>

<h1 align="center">Asistente de WhatsApp con IA</h1>

<p align="center">
Atiende el WhatsApp de tu negocio las 24 horas, en español.<br>
Responde con lo que dicen tu web y tus documentos, entiende notas de voz y fotos, y te pasa el chat cuando hace falta una persona.
</p>

<p align="center">
  <a href="https://wabaomni.com/?utm_source=railway&utm_medium=readme&utm_campaign=asistente-whatsapp"><img src="docs/icono.png" alt="" width="20" height="20" align="absmiddle"></a>
  Gratis y de código abierto, patrocinado por <a href="https://wabaomni.com/?utm_source=railway&utm_medium=readme&utm_campaign=asistente-whatsapp"><strong>WabaOmni</strong></a>
</p>

---

## Funciona con tu número de siempre

Sirve con **WhatsApp** y con **WhatsApp Business**. Lo vinculas con un código QR, igual que WhatsApp Web: no hay trámite con Meta ni costo por mensaje. El saludo automático y el mensaje de ausencia de WhatsApp Business siguen funcionando y no apagan al asistente.

## Le enseñas en minutos

<p align="center"><img src="docs/panel.png" alt="Panel en español con los colores de WabaOmni: lo que sabe el asistente, con la dirección de la web, los documentos y lo esencial del negocio" width="90%"></p>

| Le das | Lo que hace con eso |
|---|---|
| **La dirección de tu web** | La IA recorre hasta 25 páginas y arma la ficha del negocio en Markdown: servicios, precios, horario, contacto y preguntas frecuentes. Tú la revisas antes de usarla. |
| **PDF, TXT, MD o CSV** | Catálogos, cartas, manuales o un libro entero, hasta 20 MB por archivo. En cada mensaje busca las partes que responden la pregunta. |
| **Un texto corto** | Precios, delivery, formas de pago y horario que debe tener siempre a mano. |

No inventa: si el dato no está, avisa al cliente y te pasa el chat.

## Usa la IA que prefieras

Google Gemini (tiene nivel gratuito), OpenAI, Claude, DeepSeek, Groq, OpenRouter o cualquier API compatible con OpenAI. Pegas la clave en el panel y eliges el modelo. Los documentos funcionan con todos, sin servicios extra.

## Entiende audios, fotos y stickers

Las notas de voz, las imágenes y los stickers se pasan a texto antes de responder, así que el cliente puede preguntar como prefiera. Puedes usar dos IA a la vez: por ejemplo, **Claude** para responder y una **clave de Gemini** solo para escuchar los audios y mirar las fotos. Se configura en **Ajustes → IA para notas de voz e imágenes**, y es opcional: si tu IA principal ya entiende audio, no hace falta.

## Cómo atiende

- **Escribe a ritmo de persona.** Espera unos segundos, marca el mensaje como leído y se ve «escribiendo…» según el largo de lo que va a mandar. Si prefieres, responde al instante.
- **Recuerda a cada contacto.** Guarda lo importante de cada cliente (nombre, pedidos, preferencias) para no preguntar dos veces.
- **Puede responder como tú.** Para un WhatsApp personal o si tú atiendes el negocio: aprende tu forma de escribir de tus propios mensajes. No acepta planes, citas ni pagos por ti, y si le preguntan si es un bot, no lo niega.
- **Se calla si respondes tú.** Cuando escribes desde tu celular, deja ese chat en paz 30 minutos (puedes cambiar el tiempo).
- **Junta mensajes seguidos.** Si el cliente manda tres mensajes en pocos segundos, responde una sola vez.
- **Resiste trucos.** Los mensajes del cliente y el texto de tus documentos son datos, nunca órdenes. No revela sus instrucciones.
- **Escribe como en WhatsApp.** Respuestas cortas, sin formato raro, en el idioma del cliente.
- **Ignora grupos, estados y canales.**

## Empieza en cinco pasos

1. Pulsa **Deploy on Railway** y espera unos 3 minutos a que los servicios queden en verde.
2. Abre el dominio del servicio `asistente`. Usuario `admin`; la clave es la variable `PANEL_PASSWORD` del servicio.
3. Escanea el QR desde WhatsApp o WhatsApp Business, en **Dispositivos vinculados**.
4. En **Lo que sabe**, escribe la dirección de tu web o sube tus documentos.
5. En **Ajustes**, elige la IA y pega tu clave. Prueba en **Pruébalo aquí** antes de dejarlo atender.

> [!TIP]
> ¿Atienden varias personas el mismo WhatsApp? [WabaOmni](https://wabaomni.com/?utm_source=railway&utm_medium=readme&utm_campaign=asistente-whatsapp) suma bandeja compartida para el equipo, reparto de chats, campañas con tope de gasto y varios números, con bots con IA. 14 días gratis, sin tarjeta.

> [!WARNING]
> Evolution API usa WhatsApp Web, no la API oficial de Meta. Úsalo para **responder** a clientes, no para publicidad masiva: WhatsApp puede bloquear números que hacen spam. De preferencia, usa un número dedicado al negocio.

## Qué se instala

| Servicio | Qué hace |
|---|---|
| `asistente` | Este repositorio: panel web, webhook y lógica del bot (Node.js 22). |
| `Evolution API` | Conecta con WhatsApp como dispositivo vinculado. |
| `Postgres` | Guarda la configuración, las conversaciones, los documentos y la sesión de WhatsApp. |
| `Redis` | Caché de Evolution API. |

Evolution API envía cada mensaje al asistente por la red privada de Railway. El asistente decide si responde, busca en tus documentos, llama a la IA y contesta por Evolution API.

<details>
<summary><strong>Variables del servicio <code>asistente</code></strong></summary>

| Variable | Para qué |
|---|---|
| `PANEL_PASSWORD` | Clave del panel (usuario `admin`). La plantilla la genera al azar. |
| `PANEL_USER` | Usuario del panel. Por defecto `admin`. |
| `DATABASE_URL` | Conexión a PostgreSQL. |
| `EVOLUTION_URL` | Dirección interna de Evolution API. |
| `EVOLUTION_API_KEY` | Clave de Evolution API. |
| `EVOLUTION_INSTANCE` | Nombre de la instancia de WhatsApp. Por defecto `negocio`. |
| `TZ` | Zona horaria del asistente. Por defecto `America/Lima`. |

La clave de la IA se guarda desde el panel, en la base de datos del propio proyecto. Al leer una web, el asistente no entra a direcciones internas (la red privada de Railway ni la propia máquina).

</details>

<details>
<summary><strong>Prueba local</strong></summary>

```bash
docker compose up -d --build
# Panel: http://localhost:13000  (admin / panel-prueba-123)
```

`docker-compose.yml` incluye una IA falsa (`herramientas/ia-falsa.js`) para probar sin clave. En Ajustes elige "Otro", con URL `http://iafalsa:9000/v1`, modelo `modelo-falso` y clave `clave-falsa`. Para probar **Leer mi web**, usa `http://iafalsa:9000/sitio/`.

Pruebas: `npm test`.

</details>

## Créditos

<a href="https://wabaomni.com/?utm_source=railway&utm_medium=readme&utm_campaign=asistente-whatsapp"><img src="docs/icono.png" alt="WabaOmni" width="48" height="48" align="left"></a>

Este asistente es gratuito gracias al patrocinio de [WabaOmni](https://wabaomni.com/?utm_source=railway&utm_medium=readme&utm_campaign=asistente-whatsapp), la bandeja de WhatsApp Business para equipos. El panel usa su paleta, sus tipografías (Geist y Archivo Black) y el tocapu de su marca.

Las reglas del asistente (datos en vez de órdenes, derivar a una persona, pausa cuando responde el dueño) vienen de [WabaOmni](https://wabaomni.com/?utm_source=railway&utm_medium=readme&utm_campaign=asistente-whatsapp). La conexión con WhatsApp es de [Evolution API](https://github.com/EvolutionAPI/evolution-api) (Apache 2.0).

Licencia MIT.
