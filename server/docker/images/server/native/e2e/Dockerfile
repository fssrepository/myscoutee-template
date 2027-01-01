# syntax=docker/dockerfile:1.7
ARG SERVER_LANGUAGE
ARG RUST_BUILDER=plain

FROM golang:1.26.2-bookworm AS go-source
WORKDIR /src/app/go
COPY --from=server-base . /src/myscoutee-base/server/go/
COPY app/go/ ./

FROM go-source AS test-go
RUN --mount=type=cache,target=/go/pkg/mod --mount=type=cache,target=/root/.cache/go-build \
    CGO_ENABLED=0 go test -count=1 -v -run '^TestCardQueryBounds$' ./domain/showcase/service

FROM go-source AS build-go
RUN --mount=type=cache,target=/go/pkg/mod --mount=type=cache,target=/root/.cache/go-build \
    CGO_ENABLED=0 go build -mod=readonly -trimpath -o /server .

FROM rust:1.100.1-bookworm AS rust-plain
RUN apt-get update && apt-get install -y --no-install-recommends cmake && rm -rf /var/lib/apt/lists/*

# Opt in with RUST_BUILDER=kache on Linux/amd64. Plain Cargo remains the default.
FROM rust-plain AS rust-kache
ADD --checksum=sha256:8777f1ed84f04a5951e1d556599e5ab5fbd25ce7f547e324a9392b7c82db958f \
    https://github.com/kunobi-ninja/kache/releases/download/v2.6.0/kache-x86_64-unknown-linux-musl.tar.gz /tmp/kache.tar.gz
RUN tar -xzf /tmp/kache.tar.gz -C /usr/local/bin kache kache-engine && \
    kache --version
ENV RUSTC_WRAPPER=kache KACHE_CACHE_DIR=/var/cache/kache KACHE_MAX_SIZE=4GiB

FROM rust-${RUST_BUILDER} AS rust-source
WORKDIR /src/app/rust
COPY --from=server-base Cargo.toml /src/myscoutee-base/server/rust/
COPY --from=server-base src/ /src/myscoutee-base/server/rust/src/
COPY app/rust/ ./

FROM rust-source AS test-rust
COPY --from=server-base tests/ /src/myscoutee-base/server/rust/tests/
ARG RUST_TEST_FILTER=card_query_bounds
ARG RUST_TEST_PACKAGE=myscoutee-template-server
ARG RUST_INTEGRATION_TEST=
# Reuse optimized dependencies, but skip release optimization of local code for spot tests.
ARG RUST_TARGET_CACHE=/src/app/rust/target
RUN --mount=type=cache,target=/usr/local/cargo/registry \
    --mount=type=cache,id=${RUST_TARGET_CACHE},target=/src/app/rust/target,sharing=locked \
    set -eu; \
    if [ -n "$RUST_INTEGRATION_TEST" ]; then set -- --test "$RUST_INTEGRATION_TEST"; \
    elif [ "$RUST_TEST_PACKAGE" = myscoutee-base ]; then set -- --lib; \
    else cargo clean --locked --release -p myscoutee-template-server; set -- --bins; fi; \
    MEDIA_ENABLED=false FIREBASE_ENABLED=false MEMBER_USER="" MYSCOUTEE_VERSION=test OPERATOR_UPDATE_ENABLED=false OPERATOR_UPDATE_MONITOR_ENABLED=false cargo test --locked --release \
        --config 'profile.release.package.myscoutee-base.opt-level=0' \
        --config 'profile.release.package.myscoutee-template-server.opt-level=0' \
        -p "$RUST_TEST_PACKAGE" "$@" -- "$RUST_TEST_FILTER"

FROM rust-source AS build-rust
# Docker checks source content, while Cargo can reuse local crates with older source timestamps.
# Rebuild only the two local packages on a layer miss and keep compiled dependencies.
ARG RUST_TARGET_CACHE=/src/app/rust/target
ARG RUST_ARTIFACT_CACHE=/var/cache/kache
RUN --mount=type=cache,id=${RUST_ARTIFACT_CACHE},target=/var/cache/kache,sharing=locked \
    --mount=type=cache,target=/usr/local/cargo/registry \
    --mount=type=cache,id=${RUST_TARGET_CACHE},target=/src/app/rust/target,sharing=locked \
    export CARGO_HTTP_MULTIPLEXING=false && \
    cargo clean --locked --release -p myscoutee-base -p myscoutee-template-server && \
    cargo build --locked --release && \
    if [ "$RUSTC_WRAPPER" = kache ]; then kache stats && kache daemon stop; fi && \
    cp target/release/myscoutee-template-server /server

FROM test-${SERVER_LANGUAGE} AS unit-test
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
