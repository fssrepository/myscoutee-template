# syntax=docker/dockerfile:1.7
ARG SERVER_LANGUAGE

FROM golang:1.26.2-bookworm AS build-go
WORKDIR /src/app/go
COPY --from=server-base . /src/myscoutee-base/server/go/
COPY app/go/ ./
RUN --mount=type=cache,target=/go/pkg/mod --mount=type=cache,target=/root/.cache/go-build \
    CGO_ENABLED=0 go build -mod=readonly -trimpath -o /server .

FROM rust:1.100.1-bookworm AS build-rust
RUN apt-get update && apt-get install -y --no-install-recommends cmake && rm -rf /var/lib/apt/lists/*
WORKDIR /src/app/rust
COPY --from=server-base Cargo.toml /src/myscoutee-base/server/rust/
COPY --from=server-base src/ /src/myscoutee-base/server/rust/src/
COPY app/rust/ ./
# Docker checks source content, while Cargo can reuse local crates with older source timestamps.
# Rebuild only the two local packages on a layer miss and keep compiled dependencies.
RUN --mount=type=cache,target=/usr/local/cargo/registry --mount=type=cache,target=/src/app/rust/target,sharing=locked \
    export CARGO_HTTP_MULTIPLEXING=false && \
    cargo clean --locked --release -p myscoutee-base -p myscoutee-template-server && \
    cargo build --locked --release && cp target/release/myscoutee-template-server /server

FROM build-${SERVER_LANGUAGE} AS executable
FROM scratch AS artifact
COPY --from=executable /server /server

FROM debian:bookworm-slim
ARG MYSCOUTEE_API_UID=10001
ARG MYSCOUTEE_API_GID=10001
ARG TZ=Europe/Brussels
ENV HOME=/tmp TZ=${TZ}
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates wget imagemagick webp tzdata && \
    rm -rf /var/lib/apt/lists/* && \
    install -d -m 0700 -o "$MYSCOUTEE_API_UID" -g "$MYSCOUTEE_API_GID" \
      /etc/myscoutee/configuration
EXPOSE 8080
COPY --from=executable --chmod=0555 /server /usr/local/bin/myscoutee-server
COPY --chmod=0555 docker/scripts/ensure_operator_configuration_master_key.sh /usr/local/bin/ensure-operator-configuration-key
USER ${MYSCOUTEE_API_UID}:${MYSCOUTEE_API_GID}
CMD ["/bin/sh", "-ec", "umask 077 && /usr/local/bin/ensure-operator-configuration-key && exec /usr/local/bin/myscoutee-server"]
