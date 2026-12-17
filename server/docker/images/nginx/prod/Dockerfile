# syntax=docker/dockerfile:1.14

ARG NGINX_BASE_IMAGE=ghcr.io/fssrepository/myscoutee-nginx:1.5.1@sha256:59731879d14774e4f113ef2591de9a963e7a67c3edceefb809464df77b534990
FROM ${NGINX_BASE_IMAGE}
ARG MYSCOUTEE_VERSION=1.5.2
LABEL io.myscoutee.service="nginx" \
      io.myscoutee.package-version="${MYSCOUTEE_VERSION}"
COPY --chmod=u=rwX,go=rX --from=nginx-config http/public-routes.map /etc/nginx/public-routes.map
COPY --chmod=u=rwX,go=rX conf/mongodb/myscoutee_db/countryPartitions.json /etc/nginx/countryPartitions.json


COPY --chmod=u=rwX,go=rX --from=nginx-config nginx.conf /etc/nginx/nginx.conf
# The installed container DNS name survives the Compose service rename in partial updates.
RUN sed -i 's/server server:8080 resolve;/server myscoutee-template:8080 resolve;/' /etc/nginx/nginx.conf && \
    grep -Fq 'server myscoutee-template:8080 resolve;' /etc/nginx/nginx.conf
COPY --chmod=u=rwX,go=rX --from=nginx-config http/spring.conf /etc/nginx/myscoutee-templates/spring.conf
COPY --chmod=u=rwX,go=rX --from=nginx-config http/routing.conf /etc/nginx/conf.d/routing.conf
COPY --chmod=u=rwX,go=rX --from=nginx-config http/runtime-status.conf /etc/nginx/conf.d/runtime-status.conf
COPY --chmod=u=rwX,go=rX --from=nginx-config http/update-status.prod.conf /etc/nginx/conf.d/update-status.prod.conf
RUN printf '\ninclude /etc/nginx/conf.d/update-status.prod.conf;\n' >> /etc/nginx/conf.d/routing.conf
COPY --chmod=u=rwX,go=rX --from=nginx-config http/http-transport-policy.prod.conf /etc/nginx/conf.d/http-transport-policy.conf
COPY --chmod=u=rwX,go=rX --from=nginx-config http/https-response-policy.prod.conf /etc/nginx/conf.d/https-response-policy.conf
COPY --chmod=u=rwX,go=rX --from=nginx-config stream/mongodb.conf /etc/nginx/stream_conf.d/mongodb.conf
# Keep directories traversable even when BuildKit applies a file mode to the whole tree.
COPY --chmod=0644 --from=frontend-prod . /usr/share/nginx/html
RUN find /usr/share/nginx/html -type d -exec chmod 0755 {} + && \
    su -s /bin/sh nginx -c 'tar -cf /dev/null -C /usr/share/nginx/html .'

CMD ["/scripts/nginx-production-entrypoint.sh"]
