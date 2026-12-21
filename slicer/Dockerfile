# syntax=docker/dockerfile:1.7
#
# The slicing worker: Bambu Studio's Linux build plus a small Node service.
# Bambu ships Linux only as an x86_64 AppImage, so this image is linux/amd64.
# On an Apple Silicon host Docker runs it emulated; on an x86 server natively.

ARG BS_VERSION=02.09.02.65
ARG BS_APPIMAGE=BambuStudio_ubuntu24.04-v02.09.02.65-20261208142859.AppImage

# --- 1. Unpack the AppImage. Arch-independent, so it runs natively. --------
FROM --platform=$BUILDPLATFORM ubuntu:24.04 AS extract
ARG BS_VERSION
ARG BS_APPIMAGE
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl squashfs-tools python3 \
 && rm -rf /var/lib/apt/lists/*
COPY scripts/appimage-offset.py /usr/local/bin/appimage-offset.py
RUN curl -fsSL -o /tmp/bs.AppImage \
      "https://github.com/bambulab/BambuStudio/releases/download/v${BS_VERSION}/${BS_APPIMAGE}" \
 && unsquashfs -q -o "$(python3 /usr/local/bin/appimage-offset.py /tmp/bs.AppImage)" \
      -d /opt/bambu-studio /tmp/bs.AppImage \
 && rm /tmp/bs.AppImage

# --- 2. Node dependencies (pure JS). ---------------------------------------
FROM --platform=$BUILDPLATFORM node:22-bookworm-slim AS deps
WORKDIR /srv
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM --platform=linux/amd64 node:22-bookworm-slim AS node

# --- 3. Runtime. -----------------------------------------------------------
FROM --platform=linux/amd64 ubuntu:24.04
ENV DEBIAN_FRONTEND=noninteractive
# The libraries the bambu-studio binary links against that the AppImage does
# not bundle (found with ldd), plus Xvfb for anything that wants a display.
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      ca-certificates tini xvfb xauth \
      libgl1 libegl1 libglu1-mesa libx11-6 libcairo2 libdbus-1-3 libdrm2 libfontconfig1 \
      libgtk-3-0t64 libgdk-pixbuf-2.0-0 libglib2.0-0t64 \
      libgstreamer1.0-0 libgstreamer-plugins-base1.0-0 \
      libwebkit2gtk-4.1-0 libjavascriptcoregtk-4.1-0 \
      libpango-1.0-0 libpangocairo-1.0-0 libpangoft2-1.0-0 \
      libwayland-client0 libwayland-server0 \
 && rm -rf /var/lib/apt/lists/*

COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=extract /opt/bambu-studio /opt/bambu-studio

WORKDIR /srv
COPY --from=deps /srv/node_modules ./node_modules
COPY package.json ./
COPY src ./src

ENV PORT=4000 DATA_DIR=/data USER_PRESETS=/presets
EXPOSE 4000
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "src/server.js"]
