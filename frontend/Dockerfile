# syntax=docker/dockerfile:1.6
# ---- Build stage: compile the React SPA ----
FROM node:20-alpine AS builder

WORKDIR /app
COPY package.json ./
# Install fresh — we don't ship a lockfile yet. Once package-lock.json is committed,
# switch this to `npm ci` for reproducible builds.
# Use a stable registry (npmmirror has global CDN nodes; works inside and outside CN).
# --maxsockets=2 is required: npm's default of 50 concurrent connections deadlocks
# inside BuildKit's network namespace (verified — same package.json hangs at 50,
# completes in ~4 min at 2). --fetch-timeout bounds any individual request.
RUN npm config set registry https://registry.npmmirror.com \
 && npm install --no-audit --no-fund --fetch-timeout=60000 --maxsockets=2

COPY tsconfig.json vite.config.ts index.html ./
COPY public ./public
COPY src ./src
RUN npm run build

# ---- Runtime stage: nginx serving static + reverse-proxying /api ----
FROM nginx:1.27-alpine AS runtime

# Replace the default config.
RUN rm /etc/nginx/conf.d/default.conf
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy the built SPA.
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

# Use the stock nginx entrypoint/CMD; nothing custom needed.
