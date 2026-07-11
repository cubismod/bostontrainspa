FROM node:26.4 AS toolchain
ENV CI=true
WORKDIR /build
RUN npm install --global corepack@latest && corepack enable pnpm

FROM toolchain AS deps
COPY map/pnpm-lock.yaml map/package.json map/pnpm-workspace.yaml ./map/
RUN cd map && pnpm install --frozen-lockfile

FROM deps AS build
COPY map/ ./map/
RUN cd map && pnpm build

FROM hugomods/hugo:0.157.0@sha256:b3120a7fb2a29fca732193ec1273d21bae2353c81a432fa5f64902aaebc1e547 AS hugo
WORKDIR /build
COPY static/ ./static/
COPY --from=build /build/static ./static/
COPY content/ ./content/
COPY layouts/ ./layouts/
COPY hugo_docker.toml .
RUN hugo build --config hugo_docker.toml --cleanDestinationDir --minify --gc

FROM registry.access.redhat.com/hi/caddy:2.11
COPY --from=hugo /build/public /usr/share/caddy
