# syntax=docker/dockerfile:1.7
FROM mcr.microsoft.com/dotnet/sdk:11.0 AS dependencies
WORKDIR /src/app/dotnet
ENV DOTNET_CLI_TELEMETRY_OPTOUT=1
COPY --from=server-base MyScoutee.Base.csproj packages.lock.json /src/myscoutee-base/server/dotnet/
COPY app/dotnet/MyScoutee.Template.csproj app/dotnet/packages.lock.json ./
RUN --mount=type=cache,target=/root/.nuget/packages dotnet restore --locked-mode

FROM dependencies AS source
COPY --from=server-base common/ /src/myscoutee-base/server/dotnet/common/
COPY --from=server-base domain/ /src/myscoutee-base/server/dotnet/domain/
COPY app/dotnet/ ./

FROM source AS base-test
COPY app/resources/ /src/tests/dotnet/bin/resources/
COPY tests/dotnet/Cards.Tests.csproj /src/tests/dotnet/
COPY --from=server-base tests/ /src/tests/dotnet/
ARG DOTNET_TEST_CLASS=MyScoutee.Tests
RUN --mount=type=cache,target=/root/.nuget/packages dotnet run --project /src/tests/dotnet/Cards.Tests.csproj -- --filter "FullyQualifiedName~$DOTNET_TEST_CLASS" --minimum-expected-tests 1

FROM source AS unit-test
COPY --from=server-base tests/support/ /src/tests/dotnet/support/
COPY tests/dotnet/ /src/tests/dotnet/
ARG DOTNET_TEST_CLASS=MyScoutee.Template.Tests
RUN --mount=type=cache,target=/root/.nuget/packages dotnet run --project /src/tests/dotnet/Cards.Tests.csproj -- --filter "FullyQualifiedName~$DOTNET_TEST_CLASS" --minimum-expected-tests 1

FROM source AS build
RUN --mount=type=cache,target=/root/.nuget/packages dotnet publish --no-restore -c Release -o /out/app/dotnet

COPY app/resources/ /out/resources/

FROM scratch AS artifact
COPY --from=build /out/ /server/

FROM mcr.microsoft.com/dotnet/aspnet:11.0 AS runtime
ARG MYSCOUTEE_API_UID=10001
ARG MYSCOUTEE_API_GID=10001
ARG TZ=Europe/Brussels
ENV HOME=/tmp TZ=${TZ}
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates wget imagemagick webp tzdata && \
    rm -rf /var/lib/apt/lists/* && \
    install -d -m 0700 -o "$MYSCOUTEE_API_UID" -g "$MYSCOUTEE_API_GID" /etc/myscoutee/configuration && \
    install -d -o "$MYSCOUTEE_API_UID" -g "$MYSCOUTEE_API_GID" /var/lib/myscoutee/update/staging /var/lib/myscoutee/update/requests /var/lib/myscoutee/update/jobs
WORKDIR /opt/myscoutee/app/dotnet
EXPOSE 8080
COPY --from=build /out/ /opt/myscoutee/
COPY --chmod=0555 docker/scripts/ensure_operator_configuration_master_key.sh /usr/local/bin/ensure-operator-configuration-key
USER ${MYSCOUTEE_API_UID}:${MYSCOUTEE_API_GID}
CMD ["/bin/sh", "-ec", "cd /opt/myscoutee/app/dotnet && umask 077 && /usr/local/bin/ensure-operator-configuration-key && exec dotnet MyScoutee.Template.dll"]
