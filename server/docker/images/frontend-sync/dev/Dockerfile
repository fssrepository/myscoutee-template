FROM node:22.22.3-bookworm-slim

ARG TZ=Europe/Brussels
ENV TZ=${TZ}

RUN apt-get update && \
    apt-get install -y --no-install-recommends bash rsync inotify-tools tzdata && \
    cp /usr/share/zoneinfo/${TZ} /etc/localtime && \
    echo "${TZ}" > /etc/timezone && \
    rm -rf /var/lib/apt/lists/*

CMD ["bash", "-c", "while true; do sleep 3600; done"]
