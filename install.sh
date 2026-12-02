#!/usr/bin/env sh
set -eu

REPO="AchillesOrg/Swish"
INSTALL_DIR="${INSTALL_DIR:-$HOME/.local/bin}"
REPO_URL="https://hub.mandrusia.tech/$REPO.git"

if ! command -v aupl >/dev/null 2>&1; then
  echo "aupl not found; installing AUPL first..."
  curl -fsSL https://hub.mandrusia.tech/AchillesOrg/AUPL/raw/main/install.sh | INSTALL_DIR="$INSTALL_DIR" sh
  PATH="$INSTALL_DIR:$PATH"
fi

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

echo "Cloning $REPO..."
git clone --depth 1 "$REPO_URL" "$TMP_DIR/repo" >/dev/null 2>&1

echo "Compiling Swish with AUPL..."
mkdir -p "$INSTALL_DIR"
rm -f "$INSTALL_DIR/swish"
aupl "$TMP_DIR/repo/src/swish.aupl" "$INSTALL_DIR/swish"
chmod +x "$INSTALL_DIR/swish"

echo "Installed swish to $INSTALL_DIR/swish"
"$INSTALL_DIR/swish" --version
case ":${PATH}:" in
  *":$INSTALL_DIR:"*) ;;
  *)
    echo ""
    echo "Add $INSTALL_DIR to your PATH:"
    echo "  export PATH=\"$INSTALL_DIR:\$PATH\""
    ;;
esac
