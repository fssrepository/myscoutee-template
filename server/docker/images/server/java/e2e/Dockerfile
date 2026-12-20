# syntax=docker/dockerfile:1.7

ARG E2E_BUILD_IMAGE=eclipse-temurin:25.0.2_10-jdk
ARG E2E_RUNTIME_IMAGE=eclipse-temurin:25.0.2_10-jre-alpine

# The optional Compose build context supplies staged Maven binaries during local qualification.
FROM scratch AS staged-base
FROM ${E2E_BUILD_IMAGE} AS builder

ARG MYSCOUTEE_VERSION=1.6.0
ENV MYSCOUTEE_VERSION=${MYSCOUTEE_VERSION}

WORKDIR /workspace

COPY app/java/gradlew app/java/settings.gradle ./
COPY app/java/gradle/ ./gradle/
COPY app/java/build.gradle ./build.gradle
COPY app/java/src/main/ ./src/main/

ARG MYSCOUTEE_BASE_REPOSITORY
RUN --mount=type=bind,from=staged-base,target=/staged-base \
    --mount=type=secret,id=github-packages,target=/root/.gradle/gradle.properties,required=true \
    --mount=type=cache,id=myscoutee-template-e2e-gradle,target=/root/.gradle \
    ./gradlew \
      --no-daemon \
      --project-cache-dir /tmp/myscoutee-project-cache \
      :bootJar && \
    test "$(find build/libs -maxdepth 1 -type f -name 'myscoutee-template-server-*.jar' | wc -l)" -eq 1

FROM ${E2E_RUNTIME_IMAGE}

ARG TZ=Europe/Brussels
ENV HOME=/tmp \
    TZ=${TZ}

EXPOSE 8080

RUN apk add --no-cache imagemagick libwebp-tools tzdata && \
    ln -snf "/usr/share/zoneinfo/${TZ}" /etc/localtime && \
    echo "${TZ}" > /etc/timezone && \
    addgroup -S -g 10001 myscoutee && \
    adduser -S -D -H -u 10001 -G myscoutee myscoutee && \
    install -d -o myscoutee -g myscoutee \
      /app \
      /etc/myscoutee/configuration

COPY --from=builder --chown=10001:10001 \
    /workspace/build/libs/myscoutee-template-server-*.jar \
    /app/spring-boot-application.jar
COPY --chmod=0555 \
    docker/scripts/ensure_operator_configuration_master_key.sh \
    /usr/local/bin/ensure-operator-configuration-key
COPY --chmod=0555 \
    docker/images/server/java/e2e/entrypoint.sh \
    /usr/local/bin/myscoutee-e2e-entrypoint

WORKDIR /app
USER 10001:10001

ENTRYPOINT ["/usr/local/bin/myscoutee-e2e-entrypoint"]
