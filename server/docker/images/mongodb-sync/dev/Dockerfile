FROM mongo:8.0.4

ARG TZ=Europe/Brussels

RUN apt-get update && \
    apt-get install -y --no-install-recommends bash inotify-tools tzdata && \
    ln -snf "/usr/share/zoneinfo/${TZ}" /etc/localtime && \
    echo "${TZ}" > /etc/timezone && \
    rm -rf /var/lib/apt/lists/*

ENV MYSCOUTEE_MIGRATION_DIRECTORY=/migrations
COPY --from=migrations / /migrations/
COPY --from=packaging --chmod=0644 /run-data-migrations.js /migrations/
COPY --chmod=0755 docker/images/mongodb-sync/dev/mongodb-seed-sync.sh /usr/local/bin/mongodb-seed-sync
