# syntax=docker/dockerfile:1

# --- Stage 1: build the frontend ---
FROM node:25-alpine AS frontend-build
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# --- Stage 2: install backend production dependencies ---
FROM node:25-alpine AS backend-deps
WORKDIR /app
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

# --- Stage 3: runtime ---
FROM node:25-alpine
ENV NODE_ENV=production \
    PORT=3000 \
    DB_PATH=/data/bazaar.db
WORKDIR /app

COPY --from=backend-deps /app/node_modules ./node_modules
COPY backend/package.json ./
COPY backend/src ./src
COPY --from=frontend-build /app/frontend/dist ./public

# The database and uploaded item photos live in /data (mount a volume there).
RUN mkdir -p /data
VOLUME /data
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
    CMD wget -qO- http://127.0.0.1:3000/api/public/state > /dev/null || exit 1

CMD ["node", "src/server.js"]
