<div align="center">

<img src="app/public/icon.svg" width="96" alt="Pretty Print logo" />

# Pretty Print

**A friendly print-request portal for a makerspace's 3D printers.**

Members drop in their models. Admins review them, pack plates, slice them with the real slicer and send them to the printers over the LAN, without ever opening a desktop slicer.

![Docker](https://img.shields.io/badge/runs_on-Docker-2496ED?logo=docker&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Hono](https://img.shields.io/badge/API-Hono-E36002?logo=hono&logoColor=white)
![Postgres](https://img.shields.io/badge/DB-Postgres_17-4169E1?logo=postgresql&logoColor=white)
![Bambu Studio](https://img.shields.io/badge/slicer-Bambu_Studio_CLI-00AE42)
![OrcaSlicer](https://img.shields.io/badge/slicer-OrcaSlicer_CLI-F0A030)

<img src="docs/screenshots/printers.png" width="860" alt="The Printers page: each printer drawn in its own colour, with its status and progress" />

</div>

---

## 📸 A look around

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/print.png" alt="Print page: drop files, follow your prints" /><br/><sub><b>Print</b>: drop STL or 3MF files, then follow each print to the printer.</sub></td>
    <td width="50%"><img src="docs/screenshots/queue.png" alt="The queue everyone can see" /><br/><sub><b>Queue</b>: everyone's prints in order, so you know when yours is up.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/all-prints.png" alt="All prints, for admins" /><br/><sub><b>All prints</b>: review, reject a file, tick parts and put them on a plate.</sub></td>
    <td><img src="docs/screenshots/plate-builder.png" alt="The plate builder with a part on the bed" /><br/><sub><b>Plate builder</b>: one plate per filament, arrange on the real bed, pick a profile.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/plate.png" alt="A sliced plate with its layer preview" /><br/><sub><b>Sliced plate</b>: scrub through every layer and move before it goes out.</sub></td>
    <td><img src="docs/screenshots/plates.png" alt="Plates page with cards" /><br/><sub><b>Plates</b>: what is ready, slicing, printing or failed, at a glance.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/printer-settings.png" alt="Printer settings: add printers by brand" /><br/><sub><b>Printer settings</b>: add any Bambu Lab, Prusa, Snapmaker, Voron or Ender printer.</sub></td>
    <td><img src="docs/screenshots/sign-in.png" alt="Sign-in page with everyone's pixel buddies" /><br/><sub><b>Sign in</b>: everyone gets a pixel buddy.</sub></td>
  </tr>
</table>

<sub>Screenshots show the demo data (<code>SEED_DEMO=1</code>): the people and prints are made up.</sub>

## ✏️ What it does

### For members
- **Files first.** Drop STL or 3MF files to get a live 3D view and a gram estimate from a real slice.
- **One print, many parts.** Each part has its own quantity, material and colour (new parts start as black PLA).
- **See where it stands.** My prints shows each print move through *In review → In queue → Printing → Completed*. A member can cancel a print, and sees the reason when a file is rejected.
- **A public queue.** It shows each print's place, ID and name, and nothing private.
- **A buddy.** Every account gets its own pixel creature, generated from its ID. It walks around the page, climbs onto cards and reacts to what you do.

### For admins
- **Review.** Approve a print with one click, or reject single files (the reason is optional).
- **Plate builder.**
  - Pick copies from the queue and lay them out on the real bed: move, rotate, clone, or auto-arrange with Bambu Studio's own arranger.
  - **Save** keeps a draft. **Slice** shows a progress bar, then a G-code preview with a layer slider. **Send to print** does it all.
- **Printers.**
  - Live state over the LAN: progress, layer, temperatures and AMS trays.
  - The plate on the bed, and the printer's camera behind a play button.
  - Pause, resume, stop, home, jog and temperatures.
- **Print again.** Reprint any finished plate or file. Copies beyond the waiting ones count as *extra*.
- **Right-click everywhere.** Context menus on every page for the usual actions.

### Looks
A hand-drawn **marker world**: ink outlines, a vivid marker palette, dotted paper, doodled scenes and printers drawn as animated marker sketches. Pixel art appears only in the creatures. Pick a colour theme at the top right, and your choice is remembered.

---

## 🧭 How a print flows

```mermaid
flowchart LR
  A[Member uploads<br/>STL / 3MF] --> B[In review]
  B -->|Approve| C[In queue]
  B -->|Reject all files| R[Rejected]
  C --> D[Plate builder<br/>arrange copies]
  D -->|Slice| E[Bambu Studio CLI<br/>G-code 3MF]
  E -->|Send| F[Printer over LAN<br/>FTPS + MQTT]
  F --> G[Printing]
  G --> H[Completed]
  G -->|Failed or stopped| C
```

---

## 🚀 Quick start

You need **Docker** with Compose. Nothing else is installed on the host.

```bash
git clone https://github.com/SanchakGarg/pretty-print.git
cd pretty-print
cp .env.example .env        # change POSTGRES_PASSWORD, and set APP_ENCRYPTION_KEY (see SECURITY.md)
docker compose up -d --build
```

Open **http://&lt;this-machine-ip&gt;:3000** and sign in as one of the seeded accounts. With no Zitadel settings there are no passwords: you pick *Makerspace Admin* or *Guest Member*. For real sign-in (Google, passwords and the rest, on Zitadel's own login page), set up Zitadel (see SECURITY.md); then only that sign-in exists.

> [!NOTE]
> Bambu Studio's Linux build is x86_64 only. On Apple Silicon, Docker emulates the slicer container. It works, but slices are slower than on an x86 server.

### Connect a printer
On each Bambu printer, turn on **LAN Only** mode and **Developer Mode**. Then open **Printers → Set up** in the portal and enter:

- its **IP address**
- its **serial number**
- its **access code**: Settings → Network on the printer's screen

For the camera, turn on **LAN Only Liveview** on the printer as well.

### Updating a running install
```bash
git pull --ff-only
docker compose up -d --build app slicer   # volumes (database, uploads) are kept
```

---

## ⚙️ Configuration

All settings live in `.env`, which `docker compose` reads automatically.

| Variable | Default | What it does |
|---|---|---|
| `PORT` | `3000` | The port the portal is published on, on all interfaces |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | `pretty` / `change-me` / `pretty_print` | Database credentials |
| `MAX_UPLOAD_MB` | `200` | Upload size limit |
| `ESTIMATE_MACHINE` / `ESTIMATE_PROCESS` / `ESTIMATE_FILAMENT` | P2S, 0.20 mm Standard, PLA Basic | Presets for the gram estimate members see |
| `SEED_DEMO` | `0` | Set to `1` to fill an empty database with demo people, prints and plates |
| `APP_ENCRYPTION_KEY` | none, **required** | Seals printer secrets in the database. `openssl rand -base64 32`. See [SECURITY.md](SECURITY.md) |
| `TRUST_PROXY` / `COOKIE_SECURE` | `0` / `0` | Behind an HTTPS reverse proxy set `TRUST_PROXY=1`. See [SECURITY.md](SECURITY.md) |
| `SESSION_HOURS` | `24` | How long a sign-in lasts |

Security settings, the encryption key and the reverse-proxy setup are explained in [SECURITY.md](SECURITY.md).

Your own Bambu Studio process and filament presets go in [`presets/`](presets) (`process/` and `filament/`). The slicer picks them up next to the system profiles.

---

## 🏗️ Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[React 19 + Vite<br/>Three.js viewers]
  end
  subgraph app [app container · Node 22]
    API[Hono API + static site]
    LINK[Printer links<br/>MQTT · FTPS · RTSPS→MJPEG]
  end
  subgraph slicer [slicer container · amd64]
    SVC[Node service]
    BS[Bambu Studio CLI]
  end
  DB[(Postgres 17)]
  P[[Bambu printers<br/>on the LAN]]

  UI <-->|HTTP + live events| API
  API <--> DB
  API -->|estimate · slice · arrange| SVC --> BS
  LINK <--> P
```

| Container | What it holds |
|---|---|
| **app** | The Vite-built site and its Hono API in one Node server. It runs migrations at start-up, talks to printers over MQTT and FTPS, and turns their camera streams into MJPEG with ffmpeg. |
| **slicer** | Bambu Studio's AppImage, unpacked, behind a small Node service. It flattens presets, writes plate 3MFs, slices one job at a time and reports progress from the CLI's own output. |
| **db** | Postgres 17. Data is stored with Drizzle ORM and SQL migrations in `app/drizzle/`. |

Volumes: `pgdata` holds the database, `appdata` holds plates, pictures and slicer work, and `models` holds the uploaded files, kept apart from everything else.

### Project layout
```
app/
  src/client/     React pages (print, queue, all-prints, plate-builder, plates, plate, printers), UI kit, Three.js viewers
  src/server/     Hono routes, plates & jobs logic, bambu/ (LAN link, camera, controls), seed data
  src/shared/     Types and pure logic used on both sides: geometry, statuses, printer state, filaments
  drizzle/        SQL migrations
  test/           Vitest suites
slicer/
  src/            The CLI wrapper: presets, slicing, arranging, mesh and 3MF writers, progress
presets/          Your own Bambu Studio process and filament presets
```

---

## 🧑‍💻 Developing

```bash
cd app
npm install
npm run dev            # Vite dev server for the site
npm run dev:server     # API with reload (needs DATABASE_URL and SLICER_URL)
npm test               # Vitest
npm run typecheck      # client; typecheck:server for the API
npm run seed           # fill the database with demo data; seed:clear removes it
```

The simplest loop is to run `db` and `slicer` in Docker and the app on your machine. You can also just rebuild the `app` container after each change:

```bash
docker compose up -d --build app
```

Commits follow [Conventional Commits](https://www.conventionalcommits.org) (`feat:`, `fix:`, `refactor:`, `docs:` …).

---

## 🗺️ Roadmap

- [x] Uploads, estimates, review and approval, and the queue
- [x] Plate builder, slicing with a G-code preview, and sending over the LAN
- [x] Live printer status, camera and controls for Bambu H2C and P2S
- [ ] **Any printer.** Add printers from a catalogue on a Settings page: every Bambu Lab model through Bambu Studio, plus Prusa, Snapmaker, Voron, Creality Ender and custom Klipper printers through **OrcaSlicer**. *(in progress)*
- [ ] A page for each printer, with *Ready*, *Printing* and *Under maintenance* tags
- [ ] Klipper (Moonraker) and PrusaLink connections, and Snapmaker U1 colour printing
- [x] Real sign-in (Zitadel, on our own page)

---

<div align="center">
<sub>Made for the makerspace, with marker ink and a lot of PLA.</sub>
</div>
