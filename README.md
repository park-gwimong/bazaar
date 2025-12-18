
# 2025 Year-End Charity Bazaar

A real-time, mobile-friendly auction system built for the 2025 Charity Bazaar.
This project is designed to run entirely within Docker, requiring **no local Node.js installation**.

## 🚀 Quick Start

1.  **Run the application**:
    ```bash
    docker compose up --build
    ```
    *(Note: The build process may take a few minutes the first time as it compiles the Frontend and sets up the Backend environment.)*

2.  **Access**:
    *   **User Interface**: [http://localhost:3000](http://localhost:3000)
    *   **Admin Dashboard**: [http://localhost:3000/admin](http://localhost:3000/admin)
        *   **Password**: `admin1234` (Default, configurable in `.env`)

## 🏗 Architecture

To satisfy the "lightweight" and "no local node" requirements, this project uses a **Single Container Monolith** approach via a multi-stage Dockerfile.

*   **Frontend**: React + Vite + Tailwind CSS
    *   Built inside Docker (`frontend-builder` stage).
    *   Compiles to static HTML/JS/CSS in `/public`.
*   **Backend**: Node.js + Express + Socket.io + Better-SQLite3
    *   Serves the static Frontend files.
    *   Provides REST APIs for data.
    *   Provides Real-time WebSocket connection for bidding.
*   **Database**: SQLite (`bazaar.db`)
    *   Persisted via Docker Volume (`bazaar_data`).

## 📱 Features

### User Experience
*   **Real-time Bidding**: Bids appear instantly for all users via WebSockets.
*   **Live Updates**: Auction status (Start/End) updates without refresh.
*   **Mobile First**: Responsive design optimized for phones.
*   **Persistent Session**: User name is remembered via cookies.

### Admin Tools
*   **Bazaar Control**: Set Start Time, Start/End entire event.
*   **Item Management**: Register items with start price and provider.
*   **Auction Control**: Start and Close auctions for specific items individually.

## 🛠 Project Structure

```
├── .env.example        # Environment variables example
├── docker-compose.yml  # Docker orchestration
├── Dockerfile          # Multi-stage build definition
├── src
│   ├── backend         # Node.js Server Code
│   │   ├── server.js   # Entry point
│   │   ├── db.js       # SQLite connection & Schema
│   │   ├── model.js    # Data Logic
│   │   ├── routes.js   # REST API
│   │   └── socket.js   # WebSocket Logic
│   └── frontend        # React Client Code
│       ├── src
│       │   ├── components # UI Pages (Landing, Auction, Admin)
│       │   └── App.jsx    # Main Router/Logic
│       └── vite.config.js # Build Config
└── README.md
```

## ⚠️ Troubleshooting

*   **Port Config**: If port 3000 is in use, modify `docker-compose.yml`.
*   **Data Reset**: To reset the database, run:
    ```bash
    docker compose down -v
    ```
    This deletes the volume.
