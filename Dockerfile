FROM node:26.4 AS node
ENV CI=true
WORKDIR /build

RUN npm install --global corepack@latest && corepack enable pnpm

COPY map/pnpm-lock.yaml map/package.json map/pnpm-workspace.yaml ./map/
RUN cd map && pnpm install --frozen-lockfile

COPY . .
RUN cd map && pnpm build

FROM hugomods/hugo:0.157.0@sha256:b3120a7fb2a29fca732193ec1273d21bae2353c81a432fa5f64902aaebc1e547 AS hugo
WORKDIR /build
COPY --from=node /build/static ./static/
COPY --from=node /build/content ./content/
COPY --from=node /build/layouts ./layouts/
COPY --from=node /build/hugo_docker.toml .
RUN hugo build --config hugo_docker.toml --cleanDestinationDir --minify --gc

FROM registry.access.redhat.com/hi/caddy:2.11
COPY --from=hugo /build/public /usr/share/caddy
