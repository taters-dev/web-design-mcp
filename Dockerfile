# Chromium and ffmpeg in one image, for a small Fly.io or Railway service.
# Expect about 1 GB of RAM once Playwright launches a page. Do not deploy this
# until you are ready; the image is only the packaging.
FROM node:22-bookworm-slim AS build

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npx tsc -p tsconfig.json

FROM node:22-bookworm-slim

WORKDIR /app
COPY package.json package-lock.json ./
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
  && npm ci --omit=dev \
  && npx playwright install --with-deps chromium \
  && rm -rf /var/lib/apt/lists/*

COPY --from=build /app/dist ./dist

ENV HOST=0.0.0.0 \
    PORT=8080 \
    DATA_DIR=/data \
    NODE_ENV=production

# Railway rejects Dockerfiles that declare VOLUME. The app still writes to DATA_DIR.
RUN mkdir -p /data
EXPOSE 8080
CMD ["node", "dist/index.js"]
