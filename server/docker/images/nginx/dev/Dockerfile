ARG NGINX_BASE_IMAGE=ghcr.io/fssrepository/myscoutee-nginx:1.5.1@sha256:59731879d14774e4f113ef2591de9a963e7a67c3edceefb809464df77b534990
FROM ${NGINX_BASE_IMAGE}
COPY --from=nginx-config http/public-routes.map /etc/nginx/public-routes.map
COPY conf/mongodb/myscoutee_db/countryPartitions.json /etc/nginx/countryPartitions.json

ARG TZ=Europe/Brussels
ENV TZ=${TZ}


CMD ["bash", "-c", "/scripts/nginx-entrypoint.sh"]
