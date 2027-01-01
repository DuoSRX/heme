# Multi-arch production container for Heme CLI + heme-server (linux/amd64 & linux/arm64).
# Build: docker build --build-arg HEME_VERSION=v0.7.4 -t heme-server .
# Run:   docker run --rm -p 8080:8080 -v "$PWD/images:/images:ro" heme-server --root /images --host 0.0.0.0 --port 8080

FROM debian:bookworm-slim AS fetch
ARG HEME_VERSION=v0.7.4
ARG TARGETARCH
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl tar \
    && rm -rf /var/lib/apt/lists/*
RUN case "${TARGETARCH}" in \
      amd64) HEME_ARCH="linux-x86_64" ;; \
      arm64) HEME_ARCH="linux-arm64" ;; \
      *) echo "Unsupported TARGETARCH: ${TARGETARCH}" >&2; exit 1 ;; \
    esac \
    && mkdir -p /out \
    && curl -fsSL "https://github.com/DuoSRX/heme/releases/download/${HEME_VERSION}/heme-${HEME_VERSION}-${HEME_ARCH}.tar.gz" \
       | tar -xz --strip-components=1 -C /out "heme-${HEME_VERSION}-${HEME_ARCH}/heme" \
    && curl -fsSL "https://github.com/DuoSRX/heme/releases/download/${HEME_VERSION}/heme-server-${HEME_VERSION}-${HEME_ARCH}.tar.gz" \
       | tar -xz --strip-components=1 -C /out "heme-server-${HEME_VERSION}-${HEME_ARCH}/heme-server" \
    && chmod 0755 /out/heme /out/heme-server

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --uid 10001 --create-home heme
COPY --from=fetch /out/heme /usr/local/bin/heme
COPY --from=fetch /out/heme-server /usr/local/bin/heme-server
USER heme
WORKDIR /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=3s --retries=3 \
  CMD ["/bin/bash", "-c", "exec 3<>/dev/tcp/127.0.0.1/8080 && printf 'GET /health HTTP/1.1\r\nHost: localhost\r\n\r\n' >&3 && head -n1 <&3 | grep -q '200'"]
ENTRYPOINT ["/usr/local/bin/heme-server"]
CMD ["--root", "/data", "--host", "0.0.0.0", "--port", "8080"]
