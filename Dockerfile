ARG caddy_version=2.11@sha256:cfeb0b281bc44a5a51fecde39e9e577c60d863c0b6196e6bbdf58fd00960887f
ARG caddy_builder_version=2.11-builder@sha256:ea6e54f62d2033b80747b022923ae0dd4f817ec4eefa2ca3a34cbebf16b6468c

FROM node:26.10@sha256:9965105b7a4e201d7f07268402bb4971670592b46c9b9058cc643961199a1ab6 AS node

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

FROM registry.access.redhat.com/hi/caddy:latest@sha256:d9abaa813a837de2c734c29a5fccfc4fb0b231cd69ebf1132a123636fba0cd8e
COPY --from=builder /build/public /usr/share/caddy
