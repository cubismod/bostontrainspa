ARG caddy_version=2.11@sha256:cfeb0b281bc44a5a51fecde39e9e577c60d863c0b6196e6bbdf58fd00960887f
ARG caddy_builder_version=2.11-builder@sha256:ea6e54f62d2033b80747b022923ae0dd4f817ec4eefa2ca3a34cbebf16b6468c

FROM node:26.6@sha256:3e9ed202a2401a08687cb02367f7454a51c2a9e757d8e45728ec97a3c6241158 AS node

ENV CI=true

WORKDIR /build
ADD . .

WORKDIR /build/map

RUN npm install --global corepack@latest && corepack enable pnpm
RUN pnpm install && pnpm build

FROM hugomods/hugo:0.164.0@sha256:8e0437ccd0ba94f484a935edecb669678effcd558bb25d5cf21f851019bbbd29 AS builder
WORKDIR /build

COPY --from=node /build .

RUN hugo build --config hugo_docker.toml --cleanDestinationDir --minify --gc

FROM registry.access.redhat.com/hi/caddy:latest@sha256:f4e737d9b4360c468d0b4b94b2d9e61e23f0c00317d2949eb8665b3a7fa8b63e
COPY --from=builder /build/public /usr/share/caddy
