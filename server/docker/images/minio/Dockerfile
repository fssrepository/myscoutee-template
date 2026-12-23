# syntax=docker/dockerfile:1.14

ARG MINIO_BASE_IMAGE=ghcr.io/fssrepository/myscoutee-minio-base:RELEASE.2025-09-07T16-13-09Z@sha256:52dfd5c0bbd38d3219f2058c7af216d9f9a27a994b7b5baad09bbd38866015ff

FROM ${MINIO_BASE_IMAGE}

COPY --chmod=u=rwX,go=rX docker/conf/minio /seed
COPY --chmod=u=rwX,go=rX docker/scripts/bootstrap_minio_seed.sh /scripts/bootstrap_minio_seed.sh
COPY --chmod=u=rwX,go=rX docker/scripts/start_minio_with_seed.sh /scripts/start_minio_with_seed.sh

ENTRYPOINT ["/bin/sh", "/scripts/start_minio_with_seed.sh"]
CMD ["server", "/data", "--console-address", ":9001"]
