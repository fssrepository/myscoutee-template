#!/usr/bin/env bash
# Build the selected server and its seed together before starting a disposable stack.
set -euo pipefail
cd "$(dirname "$0")/../.."
compose=(docker compose --parallel 1 -f server/docker-compose.e2e.yml "$@")
if [[ ${MYSCOUTEE_BASE_REPOSITORY:-} == file:///* ]] &&
    [[ "$("${compose[@]}" config --environment | sed -n 's/^SERVER_LANGUAGE=//p')" == java ]]; then
    export E2E_MAVEN_DIRECTORY="${MYSCOUTEE_BASE_REPOSITORY#file://}"
    test -d "$E2E_MAVEN_DIRECTORY/com/raxim/myscoutee/base" || {
        echo 'Stage the Java Base modules with ./gradlew publishRelease first.' >&2
        exit 1
    }
    compose+=(-f tests/e2e/staged-base.yml)
fi

for service in server mongodb minio mcp nginx; do
    "${compose[@]}" build "$service"
done
"${compose[@]}" up --detach --wait --wait-timeout 240 --no-build
