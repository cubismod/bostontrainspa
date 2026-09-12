ARG caddy_version=2.11@sha256:cfeb0b281bc44a5a51fecde39e9e577c60d863c0b6196e6bbdf58fd00960887f
ARG caddy_builder_version=2.11-builder@sha256:ea6e54f62d2033b80747b022923ae0dd4f817ec4eefa2ca3a34cbebf16b6468c

FROM node:26.8@sha256:e961046fec20896e8904f2b4a8b4c7e5ca91826d84d8d33d83dbaa61f942069e AS node

ENV CI=true

WORKDIR /build
ADD . .

WORKDIR /build/map

RUN npm install --global corepack@latest && corepack enable pnpm
RUN pnpm install && pnpm build

FROM hugomods/hugo:0.165.0@sha256:cf1a2009a1edf807d0880af344c4dd13b40b308c340501128fb54e5aab17b009 AS builder
WORKDIR /build

COPY --from=node /build .

RUN hugo build --config hugo_docker.toml --cleanDestinationDir --minify --gc

FROM registry.access.redhat.com/hi/caddy:latest@sha256:6eef6872ac960bdd1256670ffacfe249fa4306dbbf6d4a4dd02984c3203ae0cc
COPY --from=builder /build/public /usr/share/caddy
