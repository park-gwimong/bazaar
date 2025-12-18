
# 2025 Year-End Charity Bazaar (V2)

A real-time, mobile-friendly auction system built for the 2025 Charity Bazaar.
This project is designed to run entirely within Docker, requiring **no local Node.js installation**.

## 🚀 Quick Start

1.  **Run the application**:
    ```bash
    docker compose up --build
    ```
    *(Note: The build process may take a few minutes the first time.)*

2.  **Access**:
    *   **User Interface**: [http://localhost:3000](http://localhost:3000)
    *   **Admin Dashboard**: [http://localhost:3000/admin](http://localhost:3000/admin)
        *   **Password**: `admin1234` (Default, configurable in `.env`)

## ✨ New Features (V2)

*   **Reset Bazaar**: Admin can now reset the event to "Scheduled" status via the dashboard. This keeps user sessions intact but resets the event flow.
*   **Re-Auction**: Items can be auctioned multiple times. Admin can "Re-Start Auction" on closed items. Previous winners are preserved in history.
*   **User Identity**:
    *   Users can **change their name** at any time (click your name in top right).
    *   **My Winnings**: Users can view their personal history of won items.
*   **Mobile Admin**: The admin dashboard is now fully responsive, with card-based layouts for mobile devices.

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
    *   **V2 Schema**: Introduced `auctions` table to separate item static data from auction instances.

## 🛠 Project Structure

```
├── .env.example        # Environment variables example
├── docker-compose.yml  # Docker orchestration
├── Dockerfile          # Multi-stage build definition
├── src
│   ├── backend         # Node.js Server Code
│   │   ├── server.js   # Entry point
│   │   ├── db.js       # SQLite connection & V2 Schema
│   │   ├── model.js    # Data Logic (Auctions, Bids, Users)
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

*   **Data Conflicts**: If you experience issues after the V2 update (schema changes), you may need to reset the database volume:
    ```bash
    docker compose down -v
    docker compose up --build
    ```
