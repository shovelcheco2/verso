#!/usr/bin/env bash
set -euo pipefail

APP_ID="io.github.shovelcheco2.Verso"
RAW="https://github.com/shovelcheco2/verso/archive/refs/heads/main.tar.gz"
DATA="${XDG_DATA_HOME:-$HOME/.local/share}"
BIN="$HOME/.local/bin"

atualizar_menu() {
  # um icon-theme.cache mais novo que a pasta esconde o ícone recém-instalado
  touch "$DATA/icons/hicolor" 2>/dev/null || true
  update-desktop-database "$DATA/applications" 2>/dev/null || true
}

if [[ "${1:-}" == "--remover" ]]; then
  rm -rf "$DATA/verso"
  rm -f "$BIN/verso" "$DATA/applications/$APP_ID.desktop" \
        "$DATA/icons/hicolor/scalable/apps/$APP_ID.svg"
  atualizar_menu
  echo "Verso removido. O login continua guardado no perfil do navegador."
  exit 0
fi

if [[ ! -x /usr/bin/python3 ]]; then
  echo "Falta o Python 3." >&2
  exit 1
fi
if ! command -v brave-browser google-chrome google-chrome-stable >/dev/null; then
  echo "Falta um navegador: instale o Brave ou o Google Chrome." >&2
  exit 1
fi

SRC="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" 2>/dev/null && pwd || true)"
if [[ ! -f "$SRC/linux/verso.py" ]]; then
  SRC="$(mktemp -d)"
  trap 'rm -rf "$SRC"' EXIT
  curl -fsSL "$RAW" | tar -xz -C "$SRC" --strip-components=1
fi

install -Dm755 "$SRC/linux/verso.py" "$DATA/verso/verso.py"
mkdir -p "$BIN" "$DATA/applications"
ln -sfn "$DATA/verso/verso.py" "$BIN/verso"
sed "s|^Exec=.*|Exec=\"$BIN/verso\"|" "$SRC/linux/$APP_ID.desktop" > "$DATA/applications/$APP_ID.desktop"
install -Dm644 "$SRC/public/icon.svg" "$DATA/icons/hicolor/scalable/apps/$APP_ID.svg"
atualizar_menu

echo "Verso instalado. Abra pelo menu de aplicativos."
