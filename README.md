# Agave Tanker Bot

🇺🇸 English · [🇲🇽 Español](README.es.md)

A Telegram bot built on **n8n** that follows every agave syrup tanker from arrival to unloading. It was built for a beverage production plant. <!-- TODO: confirm the final wording of this sentence with my employer before making the repository public. --> This repository is an **anonymized copy**: people, companies, e-mail addresses, IDs and servers are replaced with placeholders.

**Topics:** `n8n` · `telegram-bot` · `claude-vision` · `automation` · `supply-chain`

## The problem

Each step depended on someone remembering to tell the next person: register the arrival, ask Quality to sample, wait for the Quality Director's answer, assign a silo, warn the Warehouse. The bot keeps the state of every tanker and sends the notices to Quality, Warehouse and carriers. The e-mail with sample results to the Quality Director is still sent by a person.

## Workflow

```mermaid
flowchart LR
    A["📷 Packing List photo"] -->|Claude reads it| B[Received]
    B -->|e-mail to Quality| C["Sampled<br/>(lab results)"]
    C -->|Director replies by e-mail| D{Status}
    D -->|approved| E["Assigned<br/>silo + date"]
    D -->|on hold| H[On hold]
    D -->|rejected| R[Rejected]
    H -->|approved later| E
    E -->|2 verification photos| F[Unloaded]
    F --> G["Silo stock<br/>FIFO consumption from ERP report"]
    G --> I["Daily report e-mail"]
```

## Impact

- 65 tankers tracked since September 2026 (counted from the bot's records, through 16 December).
- 65 sampling notices to Quality and 65 unloading notices to the Warehouse sent by the bot.
- 57 unloads documented with verification photos.
- Registering a tanker and notifying Quality took an estimated ~3 min by hand (author's estimate, not timed).

Figures come from production use in a beverage plant. Counts come from the bot's records; times are estimates.

## Architecture

```mermaid
flowchart TB
    U[Blending and Quality] <-->|Telegram| N[n8n workflows]
    N -->|vision and text| AI[Claude API]
    N -->|Excel and photos| OD[OneDrive / Microsoft Graph]
    N -->|state| DT[(n8n Data Tables)]
    N -->|send and read| MS[mail microservice<br/>FastAPI + Exchange]
    MS --> ERP[ERP production report]
```

## What it does

- **Intake:** a photo of the Packing List is read with Claude Vision, confirmed by the user, filed in OneDrive and written to Excel.
- **Quality:** a guided conversation captures Pfund, Brix, sensory and initials.
- **Approval:** the inbox is checked every 10 minutes and Claude interprets the Director's free-text e-mail.
- **Unloading:** silo capacity control, partial unloads and rescheduling. Closing an unload requires two photos, or a written reason to skip them.
- **Consumption:** silo stock is discounted automatically (FIFO) from the ERP production report.
- **Incidents:** missing documents and damage on arrival are e-mailed to the carrier (damage with photos). Damage during unloading is recorded.
- **Reports and safety:** weekday report e-mail, a chat allow-list, an error-handler workflow, and a nightly backup of the main, approval and error workflows plus the data tables (up to 250 rows per table).

## Commands

| Command | Purpose |
|---|---|
| `/menu` | Button menu |
| `/nuevotanker` | Register a tanker from a Packing List photo |
| `/parametros` | Capture lab results |
| `/avisarcalidad` | Resend the sampling notice |
| `/estatus` | Set approved / hold / rejected manually |
| `/silo`, `/reprogramar` | Assign or reschedule an unload |
| `/parcial`, `/descargado` | Record a partial or complete unload |
| `/fotonumero`, `/fotovacio` | Verification photos |
| `/descargadosinfoto` | Close without photos, giving a reason |
| `/vaciarsilo` | Adjust silo stock |
| `/documentacion`, `/dano`, `/fotodano`, `/enviardano` | Carrier incidents |
| `/danodescarga` | Record damage during unloading |
| `/estado`, `/silos`, `/reporte` | Status and reports |
| `/eliminatanker`, `/confirmarborrado` | Undo a registration |
| `/ayuda` | Help |

## Screenshots

Taken from the n8n editor.

**Main bot: intake from the Packing List**
![Main bot: intake from the Packing List](docs/img/screenshots/bot-intake.png)

**Main bot: quality capture**
![Main bot: quality capture](docs/img/screenshots/bot-quality.png)

**Approval e-mail reader**
![Approval e-mail reader](docs/img/screenshots/approval-reader.png)

**Silo consumption**
![Silo consumption](docs/img/screenshots/silo-consumption.png)

Full diagrams: [main bot (257 nodes)](docs/img/tanker-bot.svg) · [approval reader](docs/img/approval-email-reader.svg) · [silo consumption](docs/img/silo-consumption.svg) · [daily backup](docs/img/daily-backup.svg) · [error handler](docs/img/error-handler.svg)

## Repository layout

| Path | Content |
|---|---|
| `workflows/` | n8n workflow exports |
| `src/` | JavaScript of every Code node, for reading and review |
| `mailservice/` | Endpoint that parses the ERP production report (part of a FastAPI service not included here) |
| `docs/img/` | Workflow diagrams |

Code comments and bot messages are mostly in Spanish; e-mails are in English, except the internal "closed without photos" notice.

## Setup

1. Import the files in `workflows/` into n8n.
2. Create the credentials: Telegram bot, Anthropic API (header auth), Microsoft OneDrive OAuth2, mail service (basic auth) and n8n API.
3. Create the Data Tables and replace the `TBL_*` and `WF_*` placeholders.
4. Replace the example chat IDs, e-mail addresses and `n8n.example.com`.
5. Provide a mail service with `/send-mail`, `/read-mail` and `/production-usage`, and point `mail-service.example.com` to it.
6. Set `TIMEZONE` (default `Etc/UTC`) in the `Guardia 5am`, `Guardia 7am` and `Armar menu` Code nodes, and check that the Schedule Triggers cover 05:00 and 07:00 in that zone.
7. In the settings of each workflow, choose the error handler as Error Workflow.

The table schemas and the Excel templates are not included, so this is a reference implementation rather than a one-click install.

## License

[MIT](LICENSE)
