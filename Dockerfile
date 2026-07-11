FROM node:26.4 AS node
ENV CI=true
WORKDIR /build

RUN npm install --global corepack@latest

ADD map/pnpm-lock.yaml map/package.json map/pnpm-workspace.yaml ./map/
RUN cd ./map && corepack enable pnpm && pnpm install --frozen-lockfile

ADD . .

RUN cd ./map && pnpm build

FROM hugomods/hugo:0.157.0@sha256:b3120a7fb2a29fca732193ec1273d21bae2353c81a432fa5f64902aaebc1e547 AS hugo
WORKDIR /build
COPY --from=node /build .
RUN hugo build --config hugo_docker.toml --cleanDestinationDir --minify --gc --baseURL https://dev-fe.bostontraintracker.com/

FROM registry.access.redhat.com/hi/caddy:latest
COPY --from=hugo /build/public /usr/share/caddy
