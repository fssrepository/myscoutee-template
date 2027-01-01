# syntax=docker/dockerfile:1.7
FROM composer:2 AS composer
FROM php:8.4-cli-bookworm AS dependencies
WORKDIR /out
RUN apt-get update && apt-get install -y --no-install-recommends libssl-dev unzip && rm -rf /var/lib/apt/lists/*
RUN set -eu; export MAKEFLAGS="-j$(nproc)"; \
    docker-php-ext-install pcntl; \
    pecl install --configureoptions 'with-mongodb-ssl="openssl"' mongodb-2.6.0; \
    pecl install redis-6.3.0; \
    docker-php-ext-enable mongodb redis; \
    php --ri mongodb | grep -Fq "libmongoc SSL => enabled"; \
    mkdir ext; for ext in pcntl mongodb redis; do cp "$(php-config --extension-dir)/$ext.so" ext/; done
COPY --from=composer /usr/bin/composer /usr/local/bin/composer
COPY --from=server-base composer.json composer.lock ./
RUN --mount=type=cache,target=/root/.cache/composer composer install --prefer-dist --no-interaction --no-dev --no-plugins --no-scripts --optimize-autoloader

FROM dependencies AS build
COPY --from=server-base common/ base/common/
COPY --from=server-base domain/ base/domain/
COPY app/php/main.php app/php/main.php
COPY app/php/domain/ app/php/domain/

COPY app/resources/ /out/resources/

FROM build AS base-test
COPY --from=server-base tests/ base/tests/
ARG PHP_TEST_PATTERN=*Test.php
RUN --network=none set -e; for file in base/tests/${PHP_TEST_PATTERN}; do php "$file"; done

FROM build AS unit-test
COPY tests/php/ tests/php/
ARG PHP_TEST_PATTERN=*Test.php
RUN --network=none set -e; for file in tests/php/${PHP_TEST_PATTERN}; do php "$file"; done

FROM scratch AS artifact
COPY --from=build /out/ /server/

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
COPY --from=build /out/ /opt/myscoutee/
COPY --chmod=0555 docker/scripts/ensure_operator_configuration_master_key.sh /usr/local/bin/ensure-operator-configuration-key
USER ${MYSCOUTEE_API_UID}:${MYSCOUTEE_API_GID}
CMD ["/bin/sh", "-ec", "cd /opt/myscoutee/app/php && umask 077 && /usr/local/bin/ensure-operator-configuration-key && exec php -d extension=/opt/myscoutee/ext/mongodb.so -d extension=/opt/myscoutee/ext/redis.so -d extension=/opt/myscoutee/ext/pcntl.so -d opcache.enable_cli=1 main.php start"]
