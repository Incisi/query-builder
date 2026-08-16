# ── Stage 1: Build React client ──
FROM node:20-alpine AS client-build
WORKDIR /app/client
COPY client/package.json client/package-lock.json* ./
RUN npm ci --no-audit
COPY client/ ./
RUN npm run build

# ── Stage 2: Install server deps ──
FROM node:20-alpine AS server-deps
WORKDIR /app/server
COPY server/package.json server/package-lock.json* ./
RUN npm ci --no-audit --omit=dev

# ── Stage 3: Production image ──
FROM node:20-alpine
WORKDIR /app

COPY server/ ./server/
COPY --from=server-deps /app/server/node_modules ./server/node_modules
COPY --from=client-build /app/client/dist ./client/dist

# Create data directory for SQLite
RUN mkdir -p /app/server/data

ENV NODE_ENV=production
ENV PORT=80
ENV DB_PATH=/app/server/data/mentor.db

EXPOSE 80

CMD ["node", "server/src/index.js"]
