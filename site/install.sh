#!/bin/sh
# Heme installer — downloads a self-contained prebuilt `heme` binary from GitHub Releases.
# Usage:
#   curl -fsSL https://xavier-perez.com/heme/install.sh | sh
#   curl -fsSL https://xavier-perez.com/heme/install.sh | sh -s -- --version v0.1.0 --dir ~/.local/bin

set -eu

REPO="DuoSRX/heme"
VERSION="${HEME_VERSION:-}"
INSTALL_DIR="${HEME_INSTALL_DIR:-$HOME/.local/bin}"

usage() {
    cat <<'EOF'
Install Heme (self-contained single-binary CLI & HTTP image server)

Usage:
  install.sh [--version TAG] [--dir DIR]

Options:
  --version TAG   Release tag to install (e.g. v0.1.0). Defaults to latest release.
  --dir DIR       Destination directory (default: ~/.local/bin, or $HEME_INSTALL_DIR).
  -h, --help      Show this help message.
EOF
}

while [ "$#" -gt 0 ]; do
    case "$1" in
        --version)
            [ "$#" -ge 2 ] || { echo "heme install: --version requires an argument" >&2; exit 2; }
            VERSION="$2"
            shift 2
            ;;
        --dir)
            [ "$#" -ge 2 ] || { echo "heme install: --dir requires an argument" >&2; exit 2; }
            INSTALL_DIR="$2"
            shift 2
            ;;
        -h|--help)
            usage
            exit 0
            ;;
        *)
            echo "heme install: unknown option '$1' (see --help)" >&2
            exit 2
            ;;
    esac
done

need_cmd() {
    if ! command -v "$1" >/dev/null 2>&1; then
        echo "heme install: required command '$1' not found" >&2
        exit 1
    fi
}

need_cmd curl
need_cmd tar
need_cmd uname

OS_RAW="$(uname -s)"
ARCH_RAW="$(uname -m)"

case "$OS_RAW" in
    Darwin) OS="macos" ;;
    Linux)  OS="linux" ;;
    *)
        echo "heme install: unsupported OS '$OS_RAW'. See https://github.com/$REPO/releases" >&2
        exit 1
        ;;
esac

case "$ARCH_RAW" in
    arm64|aarch64) ARCH="arm64" ;;
    x86_64|amd64)  ARCH="x86_64" ;;
    *)
        echo "heme install: unsupported architecture '$ARCH_RAW'. See https://github.com/$REPO/releases" >&2
        exit 1
        ;;
esac

TARGET="${OS}-${ARCH}"
case "$TARGET" in
    macos-arm64|linux-x86_64|linux-arm64) ;;
    *)
        echo "heme install: no prebuilt archive for '$TARGET' yet. Build from source or see https://github.com/$REPO/releases" >&2
        exit 1
        ;;
esac

if [ -z "$VERSION" ]; then
    # Resolve latest tag via GitHub redirect to avoid unauthenticated API rate limits.
    LATEST_URL="$(curl -fsSLI -o /dev/null -w '%{url_effective}' "https://github.com/$REPO/releases/latest")"
    VERSION="${LATEST_URL##*/}"
    if [ -z "$VERSION" ] || [ "$VERSION" = "latest" ] || [ "$VERSION" = "releases" ]; then
        echo "heme install: failed to resolve latest release tag; pass --version TAG explicitly" >&2
        exit 1
    fi
fi

case "$VERSION" in
    v*) ;;
    *)  VERSION="v$VERSION" ;;
esac

ARCHIVE="heme-${VERSION}-${TARGET}.tar.gz"
BASE_URL="https://github.com/$REPO/releases/download/${VERSION}"

TMP_DIR="$(mktemp -d 2>/dev/null || mktemp -d -t heme-install)"
trap 'rm -rf "$TMP_DIR"' EXIT INT TERM

echo "Downloading ${ARCHIVE} (${VERSION})..."
if ! curl -fsSL "${BASE_URL}/${ARCHIVE}" -o "${TMP_DIR}/${ARCHIVE}"; then
    echo "heme install: failed to download ${BASE_URL}/${ARCHIVE}" >&2
    echo "Check available targets at https://github.com/$REPO/releases/tag/${VERSION}" >&2
    exit 1
fi

if curl -fsSL "${BASE_URL}/SHA256SUMS.txt" -o "${TMP_DIR}/SHA256SUMS.txt"; then
    EXPECTED="$(awk -v file="$ARCHIVE" '$2 == file { print $1 }' "${TMP_DIR}/SHA256SUMS.txt")"
    if [ -n "$EXPECTED" ]; then
        if command -v sha256sum >/dev/null 2>&1; then
            ACTUAL="$(sha256sum "${TMP_DIR}/${ARCHIVE}" | awk '{ print $1 }')"
        elif command -v shasum >/dev/null 2>&1; then
            ACTUAL="$(shasum -a 256 "${TMP_DIR}/${ARCHIVE}" | awk '{ print $1 }')"
        else
            ACTUAL=""
        fi
        if [ -n "$ACTUAL" ]; then
            if [ "$ACTUAL" != "$EXPECTED" ]; then
                echo "heme install: SHA-256 mismatch for ${ARCHIVE}" >&2
                echo "  expected: $EXPECTED" >&2
                echo "  actual:   $ACTUAL" >&2
                exit 1
            fi
            echo "Verified SHA-256 checksum."
        fi
    fi
fi

tar -xzf "${TMP_DIR}/${ARCHIVE}" -C "$TMP_DIR"
BIN_SRC="${TMP_DIR}/heme-${VERSION}-${TARGET}/heme"
if [ ! -f "$BIN_SRC" ]; then
    echo "heme install: expected binary not found in archive" >&2
    exit 1
fi

mkdir -p "$INSTALL_DIR"
cp "$BIN_SRC" "${INSTALL_DIR}/heme.tmp.$$"
chmod 755 "${INSTALL_DIR}/heme.tmp.$$"
mv -f "${INSTALL_DIR}/heme.tmp.$$" "${INSTALL_DIR}/heme"

echo "Installed $("${INSTALL_DIR}/heme" --version) to ${INSTALL_DIR}/heme"

case ":${PATH:-}:" in
    *":${INSTALL_DIR}:"*) ;;
    *)
        echo ""
        echo "Add ${INSTALL_DIR} to your PATH to run 'heme' from anywhere:"
        echo "  export PATH=\"${INSTALL_DIR}:\$PATH\""
        ;;
esac
