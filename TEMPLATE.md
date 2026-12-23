# Deploy and Host Asistente de WhatsApp con IA on Railway

![Tu WhatsApp responde solo, con tus datos](https://raw.githubusercontent.com/Kennethguerra3/whatsapp-ia-railway/main/docs/portada.png)

Asistente de WhatsApp con inteligencia artificial, en español, que atiende a los clientes de tu negocio las 24 horas. **Funciona con WhatsApp y con WhatsApp Business**: lo vinculas con un código QR, sin trámites con Meta ni costo por mensaje. Responde con lo que dicen tu web y tus documentos, entiende notas de voz y fotos, no inventa precios y te pasa el chat cuando hace falta una persona.

**Gratis y de código abierto**, gracias al patrocinio de [WabaOmni](https://wabaomni.com/?utm_source=railway&utm_medium=plantilla-overview&utm_campaign=asistente-whatsapp).

## About Hosting Asistente de WhatsApp con IA

![Panel en español del asistente, con los colores de WabaOmni](https://raw.githubusercontent.com/Kennethguerra3/whatsapp-ia-railway/main/docs/panel.png)

**Le enseñas en minutos:**

- **Tu página web:** escribes la dirección y la IA recorre hasta 25 páginas y arma la ficha del negocio en Markdown (servicios, precios, horario, contacto y preguntas frecuentes). La revisas antes de usarla.
- **Tus documentos:** PDF, TXT, MD o CSV de hasta 20 MB: catálogos, cartas, manuales o un libro entero. En cada mensaje busca las partes que responden la pregunta.
- **Lo esencial:** precios, delivery, formas de pago y horario en un texto corto.

**Usa la IA que prefieras:** Google Gemini (tiene nivel gratuito), OpenAI, Claude, DeepSeek, Groq, OpenRouter o cualquier API compatible con OpenAI.

**Entiende audios, fotos y stickers:** los pasa a texto antes de responder. Puedes usar dos IA a la vez, por ejemplo Claude para responder y una clave de Gemini solo para escuchar los audios y mirar las fotos (opcional, en Ajustes).

**Cómo empezar:**

1. Espera a que los servicios queden en verde (unos 3 minutos).
2. Abre el dominio del servicio `asistente`. Usuario `admin`; la clave es la variable `PANEL_PASSWORD` del servicio, generada al azar.
3. Escanea el QR desde WhatsApp o WhatsApp Business, en Dispositivos vinculados.
4. En **Lo que sabe**, escribe la dirección de tu web o sube tus documentos.
5. En **Ajustes**, elige la IA y pega tu clave. Prueba las respuestas desde el panel antes de dejarlo atender.

**Cómo atiende:**

- Responde breve, en el idioma del cliente, a ritmo de persona: marca como leído y se ve «escribiendo…» según el largo del mensaje.
- Recuerda lo importante de cada contacto: nombre, pedidos y preferencias.
- Puede responder como tú en un WhatsApp personal, con tu forma de escribir. No acepta planes, citas ni pagos por ti.
- Si no sabe algo o el cliente pide una persona, avisa y deja de responder en ese chat hasta que lo devuelvas desde el panel.
- Si respondes tú desde el celular, se calla en ese chat 30 minutos (configurable). El saludo automático de WhatsApp Business no lo apaga.
- Junta los mensajes seguidos del cliente y responde una sola vez.
- Ignora grupos, estados y canales.
- Trata los mensajes del cliente y tus documentos como datos: no cambia de papel ni revela sus instrucciones.

**¿Atienden varias personas el mismo WhatsApp?** [WabaOmni](https://wabaomni.com/?utm_source=railway&utm_medium=plantilla-overview&utm_campaign=asistente-whatsapp) suma bandeja compartida, reparto de chats, campañas con tope de gasto y varios números, con bots con IA. 14 días gratis, sin tarjeta.

## Common Use Cases

- Restaurantes, pollerías y cafeterías que reciben pedidos y consultas de delivery por WhatsApp.
- Tiendas y emprendimientos que responden precios, stock y formas de pago (Yape, Plin, transferencia).
- Consultorios, salones, academias y talleres que reciben consultas de horarios y servicios.
- Negocios con manuales, reglamentos o catálogos largos que quieren respuestas coherentes con sus documentos.
- Agencias e implementadores que montan asistentes de WhatsApp para sus clientes.

## Dependencies for Asistente de WhatsApp con IA Hosting

- Evolution API v2 (imagen `evoapicloud/evolution-api`).
- PostgreSQL y Redis de Railway.
- Una clave de API de un proveedor de IA (Gemini tiene nivel gratuito).
- Opcional: una segunda clave de Gemini para las notas de voz y las imágenes.

### Deployment Dependencies

- Código del asistente: https://github.com/Kennethguerra3/whatsapp-ia-railway
- Evolution API: https://github.com/EvolutionAPI/evolution-api
- Clave gratuita de Gemini: https://aistudio.google.com

### Aviso

Evolution API usa WhatsApp Web, no la API oficial de Meta. Úsalo para responder a clientes, no para publicidad masiva: WhatsApp puede bloquear números que hacen spam. De preferencia, usa un número dedicado al negocio.

## Why Deploy Asistente de WhatsApp con IA on Railway?

Railway es una plataforma que despliega toda tu infraestructura en un solo lugar: servidores, bases de datos, volúmenes y redes privadas, sin administrar máquinas. Al desplegar este asistente en Railway tienes tu WhatsApp atendido por IA en minutos, con la base de datos y la conexión a WhatsApp siempre encendidas, y pagas solo lo que consumes. Además puedes alojar junto a él tus aplicaciones, APIs y otras bases de datos.
