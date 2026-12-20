# syntax=docker/dockerfile:1.7
FROM python:3.13-slim-bookworm AS runtime
ARG MYSCOUTEE_API_UID=10001
ARG MYSCOUTEE_API_GID=10001
ARG TZ=Europe/Brussels
ENV HOME=/tmp TZ=${TZ}
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates wget imagemagick webp tzdata && \
    rm -rf /var/lib/apt/lists/* && \
    install -d -m 0700 -o "$MYSCOUTEE_API_UID" -g "$MYSCOUTEE_API_GID" /etc/myscoutee/configuration && \
    install -d -o "$MYSCOUTEE_API_UID" -g "$MYSCOUTEE_API_GID" /var/lib/myscoutee/update/staging /var/lib/myscoutee/update/requests /var/lib/myscoutee/update/jobs
WORKDIR /opt/myscoutee/app/python
EXPOSE 8080
ENV PYTHONPATH=/opt/myscoutee
FROM runtime
ARG MYSCOUTEE_API_UID=10001
ARG MYSCOUTEE_API_GID=10001
COPY server/ /opt/myscoutee/
ARG MYSCOUTEE_ASSEMBLY=monolith
ENV MYSCOUTEE_ASSEMBLY=${MYSCOUTEE_ASSEMBLY}
USER ${MYSCOUTEE_API_UID}:${MYSCOUTEE_API_GID}
ENTRYPOINT ["python", "-B", "main.py"]
