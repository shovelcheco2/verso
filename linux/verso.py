#!/usr/bin/python3
import json
import os
import shutil
import sys
from fractions import Fraction
from math import ceil, floor
from pathlib import Path

VERSION = "1.1.2"
URL = "https://shovelcheco2.github.io/verso/"
APP = "io.github.shovelcheco2.Verso"
ESCALA = Fraction(9, 10)
NAVEGADORES = ("brave-browser", "google-chrome", "google-chrome-stable")


def pasta_perfil():
    dados = Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local/share")
    # atalhos criados antes do instalador guardavam o login aqui
    antigo = dados / "brave-apps/verso"
    return antigo if antigo.is_dir() else dados / "verso-perfil"


# O navegador arredonda para fora ao converter entre a escala e os pixels da tela;
# sem desfazer isso, a janela cresce um pouco a cada abertura.
def inicio(valor):
    return ceil(ceil(valor * ESCALA) / ESCALA)


def fim(valor):
    return floor(floor(valor * ESCALA) / ESCALA)


def posicao_salva(perfil):
    try:
        no = json.loads((perfil / "Default/Preferences").read_text())["browser"]["app_window_placement"]
        # o navegador separa a chave nos pontos do endereço
        for parte in "shovelcheco2.github.io_/verso/".split("."):
            no = no[parte]
        x, y = inicio(no["left"]), inicio(no["top"])
        largura, altura = fim(no["right"]) - x, fim(no["bottom"]) - y
    except (OSError, ValueError, KeyError, TypeError):
        return []
    if largura <= 0 or altura <= 0:
        return []
    opcoes = [f"--window-position={x},{y}", f"--window-size={largura},{altura}"]
    return opcoes + ["--start-maximized"] if no.get("maximized") else opcoes


def main():
    navegador = next(filter(None, map(shutil.which, NAVEGADORES)), None)
    if not navegador:
        sys.exit("O Verso precisa do Brave ou do Google Chrome.")
    perfil = pasta_perfil()
    # no Wayland o navegador não pode escolher onde a janela abre; pelo XWayland pode
    plataforma = ["--ozone-platform=x11"] if os.environ.get("DISPLAY") else []
    os.execv(navegador, [
        navegador, *plataforma, f"--class={APP}", f"--force-device-scale-factor={float(ESCALA)}",
        f"--user-data-dir={perfil}", "--no-first-run", "--no-default-browser-check",
        *posicao_salva(perfil), f"--app={URL}",
    ])


if __name__ == "__main__":
    main()
