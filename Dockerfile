# AstroTask production image.
#   docker build -t astrotask .
#   docker run -p 3000:3000 -e JWT_SECRET=<32+ chars> -v astrotask-data:/data astrotask

# ---- 1. Install dependencies ----
FROM node:22-bookworm-slim AS deps
WORKDIR /app
# Prisma's engine needs OpenSSL
RUN apt-get update && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
# The schema is needed because installing @prisma/client generates the client
COPY prisma ./prisma
RUN npm ci

# ---- 2. Build the app ----
FROM deps AS build
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npx prisma generate && npx next build

# ---- 3. Run ----
FROM node:22-bookworm-slim AS runner
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /data && chown node:node /data

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    DATABASE_URL=file:/data/astrotask.db

COPY --from=build --chown=node:node /app ./

# Run as the built-in non-root user
USER node
EXPOSE 3000
# The database lives here: mount a volume so data survives restarts
VOLUME /data

# /api/health answers 200 only when the app can reach its database
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:' + process.env.PORT + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

# Create or update the database tables (never drops data), then start the server
CMD ["sh", "-c", "npx prisma db push --skip-generate && npx next start"]
