ARG caddy_version=2.11@sha256:cfeb0b281bc44a5a51fecde39e9e577c60d863c0b6196e6bbdf58fd00960887f
ARG caddy_builder_version=2.11-builder@sha256:ea6e54f62d2033b80747b022923ae0dd4f817ec4eefa2ca3a34cbebf16b6468c

FROM node:26.9@sha256:fa271c47a5d81dc321f4a45be01362f5b3de7559edc7e76b8c4089be1e50d866 AS node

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

FROM registry.access.redhat.com/hi/caddy:latest@sha256:aaba5d4d7f872e8fb5bebccac051fd9a85230f6acd66547c62b6c521523d1de6
COPY --from=builder /build/public /usr/share/caddy
