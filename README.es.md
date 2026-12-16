# Agave Tanker Bot

[🇺🇸 English](README.md) · 🇲🇽 Español

Bot de Telegram construido sobre **n8n** que sigue cada pipa (tanker) de jarabe de agave desde que llega hasta que se descarga. Se construyó para una planta de producción de bebidas. <!-- PENDIENTE: confirmar con mi empleador la redacción final de esta frase antes de hacer público el repositorio. --> Este repositorio es una **copia anonimizada**: personas, empresas, correos, IDs y servidores están sustituidos por valores de ejemplo.

**Temas:** `n8n` · `telegram-bot` · `claude-vision` · `automation` · `supply-chain`

## El problema

Cada paso dependía de que alguien se acordara de avisar al siguiente: registrar la llegada, pedir el muestreo a Calidad, esperar la respuesta de la Dirección de Calidad, asignar silo y avisar a Almacén. El bot lleva el estado de cada tanker y manda los avisos a Calidad, Almacén y transportistas. El correo a la Dirección de Calidad con los resultados del muestreo lo sigue enviando una persona.

## Flujo de trabajo

```mermaid
flowchart LR
    A["📷 Foto del Packing List"] -->|la lee Claude| B[Recibido]
    B -->|correo a Calidad| C["Muestreado<br/>(resultados de laboratorio)"]
    C -->|la Directora responde por correo| D{Estatus}
    D -->|aprobado| E["Asignado<br/>silo + fecha"]
    D -->|on hold| H[On hold]
    D -->|rechazado| R[Rechazado]
    H -->|aprobado después| E
    E -->|2 fotos de verificación| F[Descargado]
    F --> G["Inventario del silo<br/>consumo FIFO desde el reporte del ERP"]
    G --> I["Correo de reporte diario"]
```

## Impacto

- 65 pipas registradas desde septiembre de 2026 (contadas en los registros del bot, hasta el 16 de diciembre).
- 65 avisos de muestreo a Calidad y 65 avisos de descarga a Almacén enviados por el bot.
- 57 descargas documentadas con fotos de verificación.
- Registrar una pipa y avisar a Calidad tomaba unos 3 min a mano (estimación del autor, no cronometrada).

Las cifras provienen del uso en producción en una planta de bebidas. Los conteos salen de los registros del bot; los tiempos son estimaciones.

## Arquitectura

```mermaid
flowchart TB
    U[Blending y Calidad] <-->|Telegram| N[Workflows de n8n]
    N -->|visión y texto| AI[API de Claude]
    N -->|Excel y fotos| OD[OneDrive / Microsoft Graph]
    N -->|estado| DT[(Data Tables de n8n)]
    N -->|enviar y leer| MS[Microservicio de correo<br/>FastAPI + Exchange]
    MS --> ERP[Reporte de producción del ERP]
```

## Qué hace

- **Recepción:** Claude Vision lee la foto del Packing List, el usuario confirma, se archiva en OneDrive y se escribe en Excel.
- **Calidad:** una conversación guiada captura Pfund, Brix, sensorial e iniciales.
- **Aprobación:** revisa el buzón cada 10 minutos y Claude interpreta el correo en texto libre de la Directora.
- **Descarga:** control de cupo de silos, descargas parciales y reprogramación. Cerrar una descarga exige dos fotos, o un motivo escrito para omitirlas.
- **Consumos:** descuenta el inventario de los silos (FIFO) a partir del reporte de producción del ERP.
- **Incidencias:** la documentación faltante y los daños a la llegada se envían por correo al transportista (los daños, con fotos). Los daños durante la descarga se registran.
- **Reportes y seguridad:** correo de reporte entre semana, lista de chats autorizados, un workflow de manejo de errores y respaldo nocturno de los workflows principal, de aprobación y de errores más las Data Tables (hasta 250 filas por tabla).

## Comandos

| Comando | Para qué |
|---|---|
| `/menu` | Menú de botones |
| `/nuevotanker` | Registrar un tanker con la foto del Packing List |
| `/parametros` | Capturar resultados de laboratorio |
| `/avisarcalidad` | Reenviar el aviso de muestreo |
| `/estatus` | Poner aprobado / hold / rechazado a mano |
| `/silo`, `/reprogramar` | Asignar o reprogramar una descarga |
| `/parcial`, `/descargado` | Registrar descarga parcial o completa |
| `/fotonumero`, `/fotovacio` | Fotos de verificación |
| `/descargadosinfoto` | Cerrar sin fotos, dando un motivo |
| `/vaciarsilo` | Ajustar el inventario de un silo |
| `/documentacion`, `/dano`, `/fotodano`, `/enviardano` | Incidencias con el transportista |
| `/danodescarga` | Registrar un daño durante la descarga |
| `/estado`, `/silos`, `/reporte` | Estado y reportes |
| `/eliminatanker`, `/confirmarborrado` | Deshacer un registro |
| `/ayuda` | Ayuda |

## Capturas

Tomadas del editor de n8n.

**Bot principal: recepción desde el Packing List**
![Bot principal: recepción desde el Packing List](docs/img/screenshots/bot-intake.png)

**Bot principal: captura de Calidad**
![Bot principal: captura de Calidad](docs/img/screenshots/bot-quality.png)

**Lector del correo de aprobación**
![Lector del correo de aprobación](docs/img/screenshots/approval-reader.png)

**Consumo de silos**
![Consumo de silos](docs/img/screenshots/silo-consumption.png)

Diagramas completos: [bot principal (257 nodos)](docs/img/tanker-bot.svg) · [lector de aprobación](docs/img/approval-email-reader.svg) · [consumo de silos](docs/img/silo-consumption.svg) · [respaldo diario](docs/img/daily-backup.svg) · [manejo de errores](docs/img/error-handler.svg)

## Estructura

| Ruta | Contenido |
|---|---|
| `workflows/` | Workflows exportados de n8n |
| `src/` | JavaScript de cada nodo Code, para leer y revisar |
| `mailservice/` | Endpoint que procesa el reporte de producción del ERP (parte de un servicio FastAPI no incluido) |
| `docs/img/` | Diagramas de los workflows |

## Instalación

1. Importa en n8n los archivos de `workflows/`.
2. Crea las credenciales: bot de Telegram, API de Anthropic (header auth), Microsoft OneDrive OAuth2, servicio de correo (basic auth) y API de n8n.
3. Crea las Data Tables y sustituye los marcadores `TBL_*` y `WF_*`.
4. Sustituye los chat IDs, correos y `n8n.example.com` de ejemplo.
5. Proporciona un servicio de correo con `/send-mail`, `/read-mail` y `/production-usage`, y apunta `mail-service.example.com` a él.
6. Ajusta `TIMEZONE` (por defecto `Etc/UTC`) en los nodos Code `Guardia 5am`, `Guardia 7am` y `Armar menu`, y comprueba que los Schedule Trigger cubran las 05:00 y las 07:00 de esa zona.
7. En los ajustes de cada workflow, elige el manejador de errores como Error Workflow.

No se incluyen los esquemas de las tablas ni las plantillas de Excel: es una implementación de referencia, no una instalación de un clic.

## Licencia

[MIT](LICENSE)
