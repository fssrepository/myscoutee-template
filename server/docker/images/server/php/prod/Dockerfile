# syntax=docker/dockerfile:1.7
FROM php:8.4-cli-bookworm AS runtime
ARG MYSCOUTEE_API_UID=10001
ARG MYSCOUTEE_API_GID=10001
ARG TZ=Europe/Brussels
ENV HOME=/tmp TZ=${TZ}
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates wget imagemagick webp tzdata && \
    rm -rf /var/lib/apt/lists/* && \
    install -d -m 0700 -o "$MYSCOUTEE_API_UID" -g "$MYSCOUTEE_API_GID" /etc/myscoutee/configuration && \
    install -d -o "$MYSCOUTEE_API_UID" -g "$MYSCOUTEE_API_GID" /var/lib/myscoutee/update/staging /var/lib/myscoutee/update/requests /var/lib/myscoutee/update/jobs
RUN groupadd -g "$MYSCOUTEE_API_GID" myscoutee && useradd --no-create-home --uid "$MYSCOUTEE_API_UID" --gid "$MYSCOUTEE_API_GID" --shell /usr/sbin/nologin myscoutee
WORKDIR /opt/myscoutee/app/php
EXPOSE 8080
FROM runtime
ARG MYSCOUTEE_API_UID=10001
ARG MYSCOUTEE_API_GID=10001
COPY server/ /opt/myscoutee/
ARG MYSCOUTEE_ASSEMBLY=monolith
ENV MYSCOUTEE_ASSEMBLY=${MYSCOUTEE_ASSEMBLY}
USER ${MYSCOUTEE_API_UID}:${MYSCOUTEE_API_GID}
ENTRYPOINT ["php", "-d", "extension=/opt/myscoutee/ext/mongodb.so", "-d", "extension=/opt/myscoutee/ext/redis.so", "-d", "extension=/opt/myscoutee/ext/pcntl.so", "-d", "opcache.enable_cli=1", "main.php", "start"]
