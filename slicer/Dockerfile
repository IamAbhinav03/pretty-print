# syntax=docker/dockerfile:1.7
#
# The slicing worker: Bambu Studio's and OrcaSlicer's Linux builds plus a
# small Node service. Bambu Lab printers slice with Bambu Studio, the rest with Orca.
# Bambu ships Linux only as an x86_64 AppImage, so this image is linux/amd64.
# On an Apple Silicon host Docker runs it emulated; on an x86 server natively.

ARG BS_VERSION=02.09.02.65
ARG BS_APPIMAGE=BambuStudio_ubuntu24.04-v02.09.02.65-20261208142859.AppImage
ARG ORCA_VERSION=2.5.4
ARG ORCA_APPIMAGE=OrcaSlicer_Linux_AppImage_Ubuntu2404_V2.5.4.AppImage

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

# --- 1b. OrcaSlicer, for every printer that is not a Bambu Lab. ------------
FROM --platform=$BUILDPLATFORM ubuntu:24.04 AS extract-orca
ARG ORCA_VERSION
ARG ORCA_APPIMAGE
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl squashfs-tools python3 \
 && rm -rf /var/lib/apt/lists/*
COPY scripts/appimage-offset.py /usr/local/bin/appimage-offset.py
RUN curl -fsSL -o /tmp/orca.AppImage \
      "https://github.com/SoftFever/OrcaSlicer/releases/download/v${ORCA_VERSION}/${ORCA_APPIMAGE}" \
 && unsquashfs -q -o "$(python3 /usr/local/bin/appimage-offset.py /tmp/orca.AppImage)" \
      -d /opt/orca-slicer /tmp/orca.AppImage \
 && rm /tmp/orca.AppImage
# The AppImage packs its profiles in a binary format (.opc), so take the
# same release's JSON profiles from the source, for the brands offered.
RUN apt-get update && apt-get install -y --no-install-recommends git && rm -rf /var/lib/apt/lists/* \
 && git clone -q --depth 1 --branch "v${ORCA_VERSION}" --filter=blob:none --sparse \
      https://github.com/SoftFever/OrcaSlicer.git /tmp/orca-src \
 && cd /tmp/orca-src \
 && git sparse-checkout set --no-cone \
      '/resources/profiles/*.json' \
      '/resources/profiles/Prusa/' '/resources/profiles/Snapmaker/' '/resources/profiles/Voron/' \
      '/resources/profiles/Creality/' '/resources/profiles/Custom/' '/resources/profiles/OrcaFilamentLibrary/' \
 && mkdir -p /opt/orca-profiles \
 && for v in Prusa Snapmaker Voron Creality Custom OrcaFilamentLibrary; do \
      cp "resources/profiles/$v.json" /opt/orca-profiles/ && cp -r "resources/profiles/$v" /opt/orca-profiles/; \
    done \
 && find /opt/orca-profiles \( -name '*.png' -o -name '*.stl' -o -name '*.svg' \) -delete \
 && rm -rf /tmp/orca-src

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
COPY --from=extract-orca /opt/orca-slicer /opt/orca-slicer
COPY --from=extract-orca /opt/orca-profiles /opt/orca-profiles

WORKDIR /srv
COPY --from=deps /srv/node_modules ./node_modules
COPY package.json ./
COPY src ./src

ENV PORT=4000 DATA_DIR=/data USER_PRESETS=/presets
EXPOSE 4000
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "src/server.js"]
