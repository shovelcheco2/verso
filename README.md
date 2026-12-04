# Verso

[![Abrir](https://img.shields.io/badge/abrir-shovelcheco2.github.io%2Fverso-informational)](https://shovelcheco2.github.io/verso/)
[![Versão](https://img.shields.io/github/v/release/shovelcheco2/verso?label=vers%C3%A3o)](https://github.com/shovelcheco2/verso/releases/latest)
[![Licença](https://img.shields.io/badge/licen%C3%A7a-MIT-green)](LICENSE)

Letra sincronizada da música que está tocando no Spotify, numa janela que
pode ficar no canto da tela. Também controla a reprodução: fila, busca,
playlists e dispositivos.

Funciona no navegador e no Android, inclusive no Android Auto.

<p>
  <img src="docs/janela.png" alt="Verso numa janela estreita no canto da tela" height="360">
  <img src="docs/tela-cheia.png" alt="Verso em tela cheia" height="360">
</p>

<p>
  <img src="docs/fila.png" alt="Fila com a playlist que está tocando" width="49%">
  <img src="docs/configurar.png" alt="Tela de configuração do primeiro acesso" width="49%">
</p>

| | Navegador | Android |
| --- | --- | --- |
| Funciona com | Spotify | Qualquer app de música |
| Precisa de | Spotify Premium e um app no painel do Spotify | Android 10 ou mais novo |
| Controle | Fila, busca, playlists, dispositivos, volume | Tocar, pausar, próxima, anterior |

## Navegador

Abra **https://shovelcheco2.github.io/verso/** no Chrome, Edge ou Firefox.

### Primeiro acesso

O Spotify só libera a API para apps cadastrados, e cada app aceita poucas
contas. Por isso cada pessoa cria o seu, uma vez só:

1. Abra o [painel de desenvolvedor do Spotify](https://developer.spotify.com/dashboard)
   e clique em **Create app**.
2. Preencha nome e descrição como quiser. Em **Redirect URIs**, cole o
   endereço que o Verso mostra (`https://shovelcheco2.github.io/verso/`).
3. Marque **Web API** e **Web Playback SDK** e salve.
4. No app criado, abra **Settings**, copie o **Client ID** e cole no Verso.

O Client ID e o login ficam guardados só no seu navegador.

### Como app

No Chrome ou no Edge, use **Instalar Verso** no menu do navegador (ou o
ícone na barra de endereço). Ele ganha janela própria e ícone no menu de
aplicativos.

### Uso

A música pode tocar no próprio Verso ou em qualquer aparelho com Spotify
(celular, computador, caixa de som). A letra acompanha o que estiver tocando.

- **Fila** (`Q` ou botão no canto inferior direito): clique numa música para
  pular direto para ela. No topo aparece a playlist ou o álbum que está
  tocando, com a lista completa.
- **Biblioteca** (`L`): playlists, músicas curtidas e busca. Clicar numa
  música toca a playlist ou o álbum a partir dela. O botão à direita de
  cada música adiciona à fila.
- **Dispositivos** (`D`): escolhe onde a música toca.
- **Sincronia**: se a letra estiver adiantada ou atrasada, `[` e `]` ajustam
  em 100 ms. O ajuste fica salvo por música.

O Spotify só deixa apps listarem as músicas de playlists suas ou
colaborativas. Playlists de outras pessoas tocam normalmente, mas a lista de
músicas não aparece.

| Atalho          | Ação                              |
| --------------- | --------------------------------- |
| `Espaço`        | Tocar / pausar                    |
| `N` / `P`       | Próxima / anterior                |
| `←` / `→`       | Voltar / avançar 5 s              |
| `L`             | Biblioteca                        |
| `/`             | Buscar                            |
| `Q`             | Fila                              |
| `D`             | Dispositivos                      |
| `↑` `↓` `Enter` | Navegar na biblioteca             |
| `Shift+Enter`   | Adicionar à fila                  |
| `[` / `]`       | Atrasar / adiantar a letra        |
| `0`             | Zerar o ajuste da letra           |
| `F`             | Tela cheia                        |
| `W`             | Manter a tela acesa enquanto toca |
| `?`             | Atalhos                           |

## Android

O jeito recomendado é o [Obtainium](https://github.com/ImranR98/Obtainium),
que instala o APK direto dos releases deste repositório e avisa quando sai
versão nova:

1. Instale o Obtainium.
2. Abra **[este link](https://apps.obtainium.imranr.dev/redirect?r=obtainium://add/https://github.com/shovelcheco2/verso)**
   no celular, ou em **Adicionar app** cole
   `https://github.com/shovelcheco2/verso` e toque no **+**.
3. Toque em **Instalar**.

Se preferir, baixe o `Verso-<versão>.apk` em
[Releases](https://github.com/shovelcheco2/verso/releases/latest) e instale
manualmente.

O app do Android funciona com **qualquer app de música** (Spotify, YouTube
Music, Deezer e outros). Não precisa de login nem de Premium: ele lê o que
está tocando pelo próprio Android.

Na primeira vez, ele pede o **acesso a notificações**. É assim que o Android
deixa um app ver a música que está tocando. Nenhuma notificação é lida. Se a
opção aparecer bloqueada (acontece quando o APK é instalado pelo navegador ou
pelo gerenciador de arquivos), vá em Configurações › Apps › Verso › ⋮ ›
**Permitir configurações restritas** e tente de novo.

### Android Auto

O Android Auto só mostra apps instalados pela Play Store, e o Verso não está
na loja. Para ele aparecer no carro, é preciso instalar o APK como se viesse
da loja. É um contorno não oficial, e fica a critério de cada um:

- **Pelo celular, com o Obtainium.** Instale e ative o
  [Shizuku](https://github.com/RikkaApps/Shizuku) (no Android 11 ou mais
  novo, ele liga pela depuração sem fio, sem computador). No Obtainium, em
  Configurações, marque **Usar Shizuku ou Sui para instalação**. Ao adicionar
  o Verso, marque **Definir Google Play como a fonte de instalação**, perto
  do fim da tela. Com root, o Shizuku não é necessário. Se o Verso já estava instalado, desinstale e instale de novo
  pelo Obtainium.
- **Pelo computador**, com o celular conectado e a depuração USB ligada:
  ```bash
  adb install -i com.android.vending Verso-<versão>.apk
  ```

Depois, nas configurações do Android Auto, toque 10 vezes em **Versão** para
liberar o modo desenvolvedor, abra ⋮ › **Configurações do desenvolvedor** e
marque **Fontes desconhecidas**.

No carro, o Verso aparece como app de navegação: é o único tipo que pode
desenhar livremente na tela. Enquanto ele está aberto, o mapa sai da tela
principal.

## Privacidade

- As letras vêm do [LRCLIB](https://lrclib.net). Só título, artista, álbum e
  duração da música são enviados.
- No navegador, o Verso fala apenas com o Spotify e o LRCLIB. Não há
  servidor próprio.
- O Verso controla a reprodução, mas só lê a sua biblioteca: não altera
  playlists nem curtidas.
- Para revogar o acesso: [spotify.com/account/apps](https://www.spotify.com/account/apps/).

## Problemas comuns

**"INVALID_CLIENT: Invalid redirect URI" ao conectar.** O endereço em
Redirect URIs, no painel do Spotify, precisa ser idêntico ao que o Verso
mostra, com a barra no final.

**"Nenhum dispositivo ativo".** Abra o Spotify em algum aparelho, ou escolha
um em Dispositivos (`D`). Para tocar no próprio Verso, clique uma vez na
página antes: o navegador só libera o áudio depois de uma interação.

**"Isso exige Spotify Premium".** O Spotify só permite controlar a reprodução
pela API com Premium.

**A letra não aparece.** Nem toda música tem letra sincronizada no LRCLIB.
Quando só existe a letra sem sincronia, ela aparece inteira, sem acompanhar
a música.

**No Android, o Verso não aparece no carro.** Confira os passos de
[Android Auto](#android-auto). Depois de mudar as configurações, desconecte e
conecte o celular de novo.

## Rodar localmente

Precisa de Node.js 20 ou mais novo.

```bash
git clone https://github.com/shovelcheco2/verso.git
cd verso
npm ci
npm run build
npm run preview
```

Abra `http://127.0.0.1:5173/` e cadastre esse endereço como Redirect URI no
seu app do Spotify. O Spotify não aceita `localhost`, só `127.0.0.1`.

## Desenvolvimento

TypeScript e Vite, sem framework. O app do Android é Kotlin, em `android/`.
Desenvolvido com auxílio de ferramentas de IA.

```bash
npm run dev    # servidor com recarga automática
npm test
```

Cada envio para a branch `main` publica o site no GitHub Pages. Uma tag
`v*` gera o APK assinado e cria um rascunho de release.

O Verso não é afiliado ao Spotify.

## Licença

[MIT](LICENSE)
