# Deploy and Host Asistente de WhatsApp con IA on Railway

Asistente de WhatsApp con inteligencia artificial, en español, para atender a los clientes de tu negocio las 24 horas. Responde con la información que tú le das, no inventa precios y te pasa el chat cuando el cliente pide una persona. Vinculas tu WhatsApp con un código QR, sin trámites con Meta ni costo por mensaje.

## About Hosting Asistente de WhatsApp con IA

La plantilla crea cuatro servicios unidos por la red privada de Railway:

- **asistente**: panel web en español, webhook y lógica del bot (Node.js).
- **Evolution API**: conecta con WhatsApp como dispositivo vinculado.
- **Postgres**: configuración, conversaciones y sesión de WhatsApp.
- **Redis**: caché de Evolution API.

Cómo empezar:

1. Espera a que los servicios queden en verde (unos 3 minutos).
2. Abre el dominio del servicio `asistente`. Usuario: `admin`. Clave: la variable `PANEL_PASSWORD` del servicio `asistente`, generada al azar.
3. Escanea el código QR desde WhatsApp → Dispositivos vinculados.
4. Escribe la información de tu negocio: productos, precios, horario, delivery, formas de pago.
5. Elige la IA y pega tu clave. Google Gemini tiene nivel gratuito (aistudio.google.com); también funcionan OpenAI, Claude, DeepSeek, Groq, OpenRouter o cualquier API compatible con OpenAI.
6. Prueba las respuestas desde el panel y activa el asistente.

Qué hace el asistente:

- Responde en el idioma del cliente, en texto breve de WhatsApp.
- Si no sabe algo o el cliente pide una persona, avisa y deja de responder en ese chat hasta que lo devuelvas desde el panel.
- Si respondes tú desde el celular, se calla en ese chat 30 minutos (configurable).
- Junta los mensajes seguidos del cliente y responde una sola vez.
- Ignora grupos, estados y canales.
- Trata los mensajes del cliente como datos: no cambia de papel ni revela sus instrucciones.

## Common Use Cases

- Restaurantes, pollerías y cafeterías que reciben pedidos y consultas de delivery por WhatsApp.
- Tiendas y emprendimientos que responden precios, stock y formas de pago (Yape, Plin, transferencia).
- Consultorios, salones y talleres que reciben consultas de horarios y servicios.
- Agencias e implementadores que montan asistentes de WhatsApp para sus clientes.

## Dependencies for Asistente de WhatsApp con IA Hosting

- Evolution API v2 (imagen `evoapicloud/evolution-api`).
- PostgreSQL y Redis de Railway.
- Una clave de API de un proveedor de IA (Gemini tiene nivel gratuito).

### Deployment Dependencies

- Código del asistente: https://github.com/Kennethguerra3/whatsapp-ia-railway
- Evolution API: https://github.com/EvolutionAPI/evolution-api
- Clave gratuita de Gemini: https://aistudio.google.com

### Aviso

Evolution API usa WhatsApp Web, no la API oficial de Meta. Úsalo para responder a clientes, no para enviar publicidad masiva: WhatsApp puede bloquear números que hacen spam. De preferencia, usa un número dedicado al negocio.

## Why Deploy Asistente de WhatsApp con IA on Railway?

Railway es una plataforma que despliega toda tu infraestructura en un solo lugar: servidores, bases de datos, volúmenes y redes privadas, sin administrar máquinas. Al desplegar este asistente en Railway tienes tu WhatsApp atendido por IA en minutos, con la base de datos y la conexión a WhatsApp siempre encendidas, y pagas solo lo que consumes. Además puedes alojar junto a él tus aplicaciones, APIs y otras bases de datos.
