# 2026 Scouting App — Offline-First HTML/JS

A fully offline-capable FRC (FIRST Robotics Competition) scouting web app built with plain HTML5, CSS3 and vanilla JavaScript. Records save locally using **IndexedDB** and are pushed to the server automatically when internet is available.

## Features

- 🔌 **Works offline** — no internet required to record data
- 💾 **IndexedDB + localStorage** — all records persist through browser restarts
- 🍪 **Cookie-based JWT auth** — compatible with the NestJS backend (`Authorization` cookie)
- ⬆️ **Auto-sync** — pushes pending records when the device comes online
- 📊 **Dashboard** — view, filter, delete and manually sync records
- 📷 **Photo capture** — take robot photos in pit scouting (compressed, stored locally)
- 📥 **Export / Import JSON** — transfer records without a server
- 🌙 **Dark mode** — follows system preference

## Pages

| File | Description |
|---|---|
| `index.html` | Home / navigation hub with quick stats |
| `login.html` | Sign in or register (requires internet for first-time register) |
| `scouting.html` | 4-step match scouting form |
| `pit-scouting.html` | Pit scouting with camera photo capture |
| `dashboard.html` | All records, filters, sync and export |
| `settings.html` | Server URL, account management, data import/export |

## Quick Start

### Option A — Open directly in browser (no server needed)
1. Download or clone this repository.
2. Open `index.html` in a modern browser (Chrome, Edge, Firefox, Safari).
3. Start scouting — all data saves to IndexedDB automatically.
4. When you get internet access, go to **Settings**, set your server URL, sign in, then hit **Sync Now** on the Dashboard.

### Option B — Serve with a local web server (for full PWA behaviour)
```bash
# Python 3
python -m http.server 8080
# or Node.js
npx serve .
```
Then open `http://localhost:8080`.

## Backend Compatibility

This frontend is built to work with the NestJS backend at:
- `git clone git@github.com:eR3R3/2026-scouting-backend.git`

Set your server URL in **Settings → Server URL** (e.g. `https://your-backend.vercel.app`).

### API endpoints used

| Method | URL | Purpose |
|---|---|---|
| POST | `/auth/login` | Login |
| POST | `/user/register` | Registration |
| POST | `/scouting/record` | Submit match record |
| DELETE | `/scouting/delete/:id` | Delete match record |
| POST | `/pit-scouting/create` | Submit pit scouting |
| DELETE | `/pit-scouting/:teamNumber` | Delete pit record |
| GET | `/scout-event/findAll` | List events (cached) |
| GET | `/scout-event/:id/teams` | Event teams (cached) |
| GET | `/scout-event/:id/matches` | Event matches (cached) |

## Data Storage

All records are stored in a local **IndexedDB** database called `ScoutingDB` with:
- `matchRecords` store — match scouting entries
- `pitRecords` store — pit scouting entries
- `cache` store — cached server data (events, teams, matches) with TTL

Each record has a `status` field:
- `pending` — not yet sent to server
- `synced` — successfully sent to server
- `failed` — attempted sync but server returned an error

## Offline Flow

```
Record submitted → Saved to IndexedDB (status: pending)
     ↓
Internet detected? → Push to server → status: synced
     ↓ (no internet)
Stays pending until manual Sync or next online event
```

## Import / Export

Use **Dashboard → Export JSON** to download all records as a JSON file.
Use **Settings → Import JSON** to restore records on another device.

