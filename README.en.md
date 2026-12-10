# Bazaar — live auctions for charity bazaars

[![CI](https://github.com/park-gwimong/bazaar/actions/workflows/ci.yml/badge.svg)](https://github.com/park-gwimong/bazaar/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

[한국어](README.md) · **English**

**Bazaar** is a mobile-friendly, real-time auction app for charity bazaars run by a company or a club.
Participants bid from their phones, and organizers put donated items up for auction one at a time from an admin screen.
The React frontend and the Node.js server ship as a single container image, and data lives in SQLite, so no separate database server is needed.

> **The user interface is Korean only**, and amounts are in Korean won (KRW). This document is a translated overview; the [Korean README](README.md) is the complete reference.

## Screens

| Home (before the event) | Admin (auction in progress) |
| --- | --- |
| ![Home before the event: time left until the start and buttons to register as a participant or donor](docs/screenshots/home.png) | ![Admin screen: current highest bid and time left for the running item, and the list of waiting items](docs/screenshots/admin.png) |

| Donated items and likes | Live auction |
| --- | --- |
| <img src="docs/screenshots/items-mobile.png" width="300" alt="Mobile item list: item cards showing who liked them"> | <img src="docs/screenshots/auction-mobile.png" width="300" alt="Mobile auction screen: highest bid, time left and the bid form"> |

The event name, people and items in the screenshots are made-up examples.

## At a glance

- **Easy to run.** One Docker image and one SQLite file.
- **Nothing to install for participants.** They join from a phone browser with a name and a 4-digit PIN.
- **Real time.** Bids, rankings, the timer and the running donation total update on every screen at once.
- **Covers the whole event.** Donor and item registration → auctions → winners' payment instructions, payment confirmation and a settlement sheet.
- **Try it without logging in.** After starting the app, open `/demo/` to practice registration, bidding and settlement with sample data.

## Features

**Donors and participants**

- Self-registration before the event as a participant or a donor, with a name and a 4-digit PIN
- Donors choose where the proceeds go: their own chosen cause (they enter their bank account) or the cause designated by the bazaar
- Donors register their own items with a name, starting price, category, description and photo, and can edit or delete them until they are queued for auction
- Likes on items, a "liked items" list, and a social-style summary of who liked each item
- Live bidding and ranking, a countdown to the event, and a server-synchronized auction timer
- A personal history of won items with the amount and bank account for each payee
- Hall of fame: top buyers and top donors
- Mobile layout with a bottom menu, safe-area spacing and keyboard-aware dialogs
- A public user guide (`/guide`) and a sample walkthrough (`/demo/`) built from the same components as the real screens

**Organizers** (`/admin`)

- Register, edit and search donors; link an existing donor to a participant account
- Set the bazaar's designated cause and its shared bank account once in the settings
- Register, edit and delete items, attach photos, and import items from CSV
- Run auctions: mark the next item → start → automatic close, with +30 seconds, close now and re-auction
- Settlement: manual payment confirmation per participant or per item, unpaid filter, settlement CSV download
- Event name, start time, auction duration and minimum bid increment
- Reset a participant's PIN

## Quick start

You need Docker and Docker Compose. Run these from the repository root.

```bash
cp .env.example .env
# Edit .env and set ADMIN_PASSWORD (required)

docker compose up --build -d
```

- Participants: <http://localhost:3000>
- Admin: <http://localhost:3000/admin>
- User guide: <http://localhost:3000/guide>
- Sample walkthrough: <http://localhost:3000/demo/>

> The server refuses to start if `ADMIN_PASSWORD` is empty or a well-known default such as `admin1234`.

You can also run a released image directly. See [Releases](https://github.com/park-gwimong/bazaar/releases) for the available tags.

```bash
docker run -d --name bazaar -p 3000:3000 -v bazaar_data:/data \
  -e ADMIN_PASSWORD='a-password-that-is-hard-to-guess' ghcr.io/park-gwimong/bazaar:latest
```

### Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `ADMIN_PASSWORD` | ✅ | Password for the admin screen |
| `SESSION_SECRET` | | Key that signs session cookies. If empty, one is generated on first start and stored in the database |
| `EVENT_TITLE` | | Initial event name (can be changed in the admin screen) |
| `PORT` | | Host port opened by docker compose (default 3000) |
| `TRUST_PROXY` | | Set to `1` only when the server runs behind a single proxy. `deploy/compose.yml` sets it; the local Compose file does not |

Data (the SQLite database and item photos) is stored in `/data` on the `bazaar_data` volume.

To deploy on a server with HTTPS, see [deploy/README.md](deploy/README.md) (Korean).

## Running an event

1. In **settings**, save the event details, the designated cause with its shared bank account, the auction duration and the minimum increment.
2. Share the home address. Donors and participants register themselves, and donors add their items and photos. Organizers can also register items for them or import a CSV file.
3. Press **start the bazaar**. The home screen of every logged-in participant switches to the auction.
4. For each item, mark it **next** and **start the auction**. It closes automatically when the time runs out.
5. When everything is sold, **end the bazaar**. Winners can still see their history and the bank accounts to pay.
6. In **participants · settlement**, compare the accounts with the actual deposits and confirm payment per item or for everyone. The app does not query banks or move money.

### CSV format

```csv
name,category,donator,start_price,description
Tumbler,Living,Hong Gildong,5000,Brand new
```

`description` is optional. If any row is invalid, nothing is imported and the row number is reported.

## Auction rules

- One item is auctioned at a time.
- The first bid must be at least the starting price; later bids must be at least **the current highest bid + the minimum increment**.
- A bid placed within the last 5 seconds extends the deadline by 5 seconds.
- Re-auction: a new winner replaces the previous result. If the re-auction gets no bids, the previous result stands.
- Totals, rankings and settlement count only the **last valid result** of each item.
- Every bid is kept in the database (`bids` table).

## How it works

- **The server is the source of truth.** On every change it broadcasts a full snapshot over WebSocket, and clients render it as is. A client that reconnects or wakes up fetches the latest state again.
- **WebSocket is receive-only.** Every action, including bidding, goes through a REST API authenticated by a session cookie, so nobody can bid under another person's name.
- **Timers follow the server clock.** Responses carry the server time, which corrects for device clock drift.
- **Schema changes are migrations** (`backend/src/db/migrations.js`). An existing database is upgraded automatically on start.

```
├── backend/     # Node.js + Express + Socket.IO + SQLite (models, routes, realtime, jobs, tests)
├── frontend/    # React + Vite + Tailwind CSS (pages, components, hooks, api)
├── deploy/      # Production Compose file, Caddyfile and deployment guide
├── docs/        # Screenshots
└── Dockerfile   # Multi-stage build into a single runtime image
```

## Development

Node.js 22 or later is required.

```bash
npm --prefix backend ci
npm --prefix frontend ci

# Backend (http://localhost:3000) — the admin password defaults to admin1234 in development
npm --prefix backend run dev

# Frontend (http://localhost:5173, proxies /api, /uploads and /socket.io to the backend)
npm --prefix frontend run dev
```

Checks, which also run in GitHub Actions:

```bash
npm --prefix backend run lint
npm --prefix backend test
npm --prefix frontend run lint
npm --prefix frontend test
npm --prefix frontend run build
docker build -t bazaar:check .
```

## Contributing

Bug reports, feature ideas and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) and the [code of conduct](CODE_OF_CONDUCT.md); both are in Korean, and issues and pull requests in English are fine. Report security problems as described in [SECURITY.md](SECURITY.md). Changes per version are listed in [CHANGELOG.md](CHANGELOG.md).

## License

[MIT](LICENSE)
