# syntax=docker/dockerfile:1.7
FROM python:3.13-slim-bookworm AS dependencies
WORKDIR /out
COPY --from=server-base requirements.txt ./
RUN --mount=type=cache,target=/root/.cache/pip pip install --no-compile --target . -r requirements.txt

FROM dependencies AS build
COPY --from=server-base common/ base/common/
COPY --from=server-base domain/ base/domain/
COPY app/python/main.py app/python/main.py
COPY app/python/domain/ app/python/domain/

COPY app/resources/ /out/resources/

FROM build AS base-test
COPY --from=server-base tests/ base/tests/
ARG PYTHON_TEST_PATTERN=test_*.py
RUN --network=none python -B -m unittest discover -s base/tests -p "$PYTHON_TEST_PATTERN" -v

FROM build AS unit-test
COPY tests/python/ tests/python/
ARG PYTHON_TEST_PATTERN=test_*.py
RUN --network=none python -B -m unittest discover -s tests/python -p "$PYTHON_TEST_PATTERN" -v

FROM scratch AS artifact
COPY --from=build /out/ /server/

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
COPY --from=build /out/ /opt/myscoutee/
COPY --chmod=0555 docker/scripts/ensure_operator_configuration_master_key.sh /usr/local/bin/ensure-operator-configuration-key
USER ${MYSCOUTEE_API_UID}:${MYSCOUTEE_API_GID}
CMD ["/bin/sh", "-ec", "cd /opt/myscoutee/app/python && umask 077 && /usr/local/bin/ensure-operator-configuration-key && exec python -B main.py"]
