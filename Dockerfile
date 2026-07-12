ARG caddy_version=2.11@sha256:cfeb0b281bc44a5a51fecde39e9e577c60d863c0b6196e6bbdf58fd00960887f
ARG caddy_builder_version=2.11-builder@sha256:ea6e54f62d2033b80747b022923ae0dd4f817ec4eefa2ca3a34cbebf16b6468c

FROM node:26.4@sha256:b46a10d964ad15136ebdf9012142131481caa0697d7a4d4eafe4bbabd818f876 AS node

ENV CI=true

WORKDIR /build
ADD . .

WORKDIR /build/map

RUN npm install --global corepack@latest && corepack enable pnpm
RUN pnpm install && pnpm build

FROM hugomods/hugo:0.157.0@sha256:b3120a7fb2a29fca732193ec1273d21bae2353c81a432fa5f64902aaebc1e547 AS builder
WORKDIR /build

COPY --from=node /build .

RUN hugo build --config hugo_docker.toml --cleanDestinationDir --minify --gc

FROM registry.access.redhat.com/hi/caddy:latest@sha256:453e6b9ce615a1400a031a0ef3ff9fb217b18f1977f90ddbe6bb2552840767c8
COPY --from=builder /build/public /usr/share/caddy
