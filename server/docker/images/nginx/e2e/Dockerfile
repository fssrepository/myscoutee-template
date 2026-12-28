# syntax=docker/dockerfile:1.7

ARG NODE_BASE_IMAGE=node:22.22.3-alpine
ARG NGINX_BASE_IMAGE=ghcr.io/fssrepository/myscoutee-nginx:1.5.1@sha256:59731879d14774e4f113ef2591de9a963e7a67c3edceefb809464df77b534990

FROM ${NODE_BASE_IMAGE} AS frontend-builder

ENV CI=true \
    PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
WORKDIR /frontend

COPY --from=frontend-source package.json package-lock.json .npmrc ./
RUN --mount=type=secret,id=npmrc,target=/root/.npmrc,required=true \
    --mount=type=bind,from=frontend-snapshots,target=/build/snapshots \
    --mount=type=cache,id=myscoutee-e2e-npm,target=/root/.npm \
    npm ci --no-audit --no-fund

# Resolve the same sibling common/ tree as the selected local workspace.
RUN --mount=type=bind,from=frontend-source,target=/source \
    --mount=type=bind,from=frontend-common,target=/common \
    set -e; \
    cp -r /source/src .; \
    if [ -f /source/angular.json ]; then \
      cp -r /source/angular.json /source/tsconfig*.json /source/scripts .; \
      ln -s ../common/src shared-assets; \
    else \
      cp /source/vite.config.mjs /source/index.html .; \
    fi; \
    npm run build:e2e

FROM ${NGINX_BASE_IMAGE}
COPY --from=nginx-config http/public-routes.map /etc/nginx/public-routes.map
COPY --from=nginx-partitions countryPartitions.json /etc/nginx/countryPartitions.json

COPY --from=nginx-config http/runtime-status.conf /etc/nginx/conf.d/runtime-status.conf
COPY --from=nginx-config nginx.conf /etc/nginx/nginx.conf
COPY --from=nginx-config http/spring.conf /etc/nginx/conf.d/spring.conf
RUN sed -i 's/server_name localhost;/server_name 127.0.0.1;/g' /etc/nginx/conf.d/spring.conf
COPY --from=nginx-config http/routing.conf /etc/nginx/conf.d/routing.conf
COPY --from=nginx-config http/http-transport-policy.prod.conf /etc/nginx/conf.d/http-transport-policy.conf
COPY --from=nginx-config http/https-response-policy.prod.conf /etc/nginx/conf.d/https-response-policy.conf
COPY --from=nginx-config stream/mongodb.conf /etc/nginx/stream_conf.d/mongodb.conf
COPY --from=frontend-builder /frontend/e2e/ /usr/share/nginx/html/

EXPOSE 80 443 27017

ENTRYPOINT ["/scripts/nginx-e2e-entrypoint.sh"]
