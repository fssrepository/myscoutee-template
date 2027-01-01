# syntax=docker/dockerfile:1.7
FROM node:24-bookworm-slim AS dependencies
WORKDIR /out
COPY --from=server-base package*.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-fund --no-audit --ignore-scripts --omit=dev

FROM dependencies AS build
COPY --from=server-base common/ base/common/
COPY --from=server-base domain/ base/domain/
COPY app/nodejs/main.mjs app/nodejs/main.mjs
COPY app/nodejs/domain/ app/nodejs/domain/

COPY app/resources/ /out/resources/

FROM build AS base-test
COPY --from=server-base tests/ base/tests/
ARG NODE_TEST_PATTERN=*.test.mjs
RUN --network=none node --experimental-test-module-mocks --test base/tests/${NODE_TEST_PATTERN}

FROM build AS unit-test
COPY tests/nodejs/ tests/nodejs/
ARG NODE_TEST_PATTERN=*.test.mjs
RUN --network=none node --experimental-test-module-mocks --test tests/nodejs/${NODE_TEST_PATTERN}

FROM scratch AS artifact
COPY --from=build /out/ /server/

FROM node:24-bookworm-slim AS runtime
ARG MYSCOUTEE_API_UID=10001
ARG MYSCOUTEE_API_GID=10001
ARG TZ=Europe/Brussels
ENV HOME=/tmp TZ=${TZ}
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates wget imagemagick webp tzdata && \
    rm -rf /var/lib/apt/lists/* && \
    install -d -m 0700 -o "$MYSCOUTEE_API_UID" -g "$MYSCOUTEE_API_GID" /etc/myscoutee/configuration && \
    install -d -o "$MYSCOUTEE_API_UID" -g "$MYSCOUTEE_API_GID" /var/lib/myscoutee/update/staging /var/lib/myscoutee/update/requests /var/lib/myscoutee/update/jobs
WORKDIR /opt/myscoutee/app/nodejs
EXPOSE 8080
ENV NODE_ENV=production
COPY --from=build /out/ /opt/myscoutee/
COPY --chmod=0555 docker/scripts/ensure_operator_configuration_master_key.sh /usr/local/bin/ensure-operator-configuration-key
USER ${MYSCOUTEE_API_UID}:${MYSCOUTEE_API_GID}
CMD ["/bin/sh", "-ec", "cd /opt/myscoutee/app/nodejs && umask 077 && /usr/local/bin/ensure-operator-configuration-key && exec node main.mjs"]
