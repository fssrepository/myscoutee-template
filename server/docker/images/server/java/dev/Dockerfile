FROM eclipse-temurin:25.0.2_10-jdk

RUN apt-get update && \
    apt-get install -y --no-install-recommends imagemagick && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /workspace
CMD ["bash", "-lc", "/bin/sh /workspace/docker/scripts/ensure_operator_configuration_master_key.sh && exec bash /workspace/docker/scripts/start_server_dev.sh"]
