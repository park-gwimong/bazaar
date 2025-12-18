
# ==========================================
# Stage 1: Build Frontend
# ==========================================
FROM node:20-alpine AS frontend-builder

WORKDIR /app/frontend

# Copy frontend config
COPY src/frontend/package.json src/frontend/package-lock.json* ./
RUN npm install

# Copy frontend source
COPY src/frontend/ .

# Build for production
RUN npm run build

# ==========================================
# Stage 2: Setup Backend & Runtime
# ==========================================
FROM node:20-alpine

WORKDIR /app

# Install native dependencies for better-sqlite3
RUN apk add --no-cache python3 make g++

# Install Backend Dependencies
COPY src/backend/package.json src/backend/package-lock.json* ./
RUN npm install --production

# Copy Backend Source
COPY src/backend/ .

# Copy Built Frontend from Stage 1 to public folder
# We will serve these static files from Express
COPY --from=frontend-builder /app/frontend/dist ./public

# Create data directory for SQLite
RUN mkdir -p /data

# Environment Defaults
ENV PORT=3000
ENV DB_PATH=/data/bazaar.db

# Expose Port
EXPOSE 3000

# Start Server
CMD ["node", "server.js"]
