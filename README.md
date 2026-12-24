# Verso

[![Abrir](https://img.shields.io/badge/abrir-shovelcheco2.github.io%2Fverso-informational)](https://shovelcheco2.github.io/verso/)
[![Versão](https://img.shields.io/github/v/release/shovelcheco2/verso?label=vers%C3%A3o)](https://github.com/shovelcheco2/verso/releases/latest)
[![Licença](https://img.shields.io/badge/licen%C3%A7a-MIT-green)](LICENSE)
[![Android Auto](https://img.shields.io/badge/Android_Auto-como_instalar-3DDC84?logo=androidauto&logoColor=white)](#android-auto)

Letra sincronizada da música que está tocando no Spotify, numa janela que
pode ficar no canto da tela. Também controla a reprodução: fila, busca,
playlists e dispositivos.

Funciona no navegador e no carro, pelo Android Auto.

<p>
  <img src="docs/janela.png" alt="Verso numa janela estreita no canto da tela" height="360">
  <img src="docs/tela-cheia.png" alt="Verso em tela cheia" height="360">
</p>

- Letra sincronizada com a música que está tocando
- Janela estreita no canto da tela ou tela cheia
- Fila, busca, playlists e dispositivos do Spotify
- Letra no carro, pelo Android Auto, com qualquer app de música
- Letras das próximas músicas da fila salvas no celular, para trechos sem sinal
- Relógio com a capa do álbum no carro, para quando não houver letra ou você preferir

<p>
  <img src="docs/fila.png" alt="Fila com a playlist que está tocando" width="49%">
  <img src="docs/configurar.png" alt="Tela de configuração do primeiro acesso" width="49%">
</p>

| | Navegador | Android Auto |
| --- | --- | --- |
| Funciona com | Spotify | Qualquer app de música |
| Precisa de | Spotify Premium e um app no painel do Spotify | Android 11 ou mais novo (10, se instalar pelo computador) |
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

### No Linux

```bash
curl -fsSL https://raw.githubusercontent.com/shovelcheco2/verso/main/instalar.sh | bash
```

Cria um atalho no menu de aplicativos que abre o Verso em janela própria, na
posição e no tamanho em que você a deixou. Instala em `~/.local`, sem `sudo`,
e também está no [Shovelcheco Hub](https://github.com/shovelcheco2/shovelcheco-hub).

Precisa do Brave ou do Google Chrome e de Python 3. Testado com o Brave no
GNOME 50. O login fica num perfil separado do navegador.

Desinstalar: `./instalar.sh --remover`, ou
`curl -fsSL https://raw.githubusercontent.com/shovelcheco2/verso/main/instalar.sh | bash -s -- --remover`.
O login fica guardado em `~/.local/share/verso-perfil`.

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

## Android Auto

![Android Auto](https://img.shields.io/badge/Android_Auto-Android_11%2B-3DDC84?logo=androidauto&logoColor=white)

O app do Android existe para mostrar a letra na tela do carro. Funciona com
**qualquer app de música** (Spotify, YouTube Music, Deezer e outros) e não
precisa de login nem de Premium: ele lê o que está tocando pelo próprio
Android.

Com o Verso aberto, as letras das próximas 50 músicas da fila são baixadas
aos poucos, no Wi-Fi ou nos dados móveis, e continuam disponíveis sem
internet. Isso depende de o app de música informar a fila; o Spotify informa.
Ficam salvas até 5.000 letras, e as menos ouvidas recentemente saem primeiro.

O último botão da tela troca a letra por um relógio com a capa, e a escolha
fica salva. O relógio também aparece sozinho quando a música não tem letra, é
instrumental ou não há nada tocando.

O Android Auto só mostra apps instalados pela Play Store, e o Verso não está
na loja. Por isso a instalação tem alguns passos a mais: o APK precisa ser
instalado como se viesse da loja. É um contorno não oficial, e fica a
critério de cada um. Baixar o APK e instalar pelo navegador não funciona: o
app instala, mas não aparece no carro.

Faça os passos abaixo na ordem, todos no celular. O caminho exato dos menus
muda um pouco entre marcas. Se não achar uma opção, use a busca das
Configurações.

### 1. Ative as opções do desenvolvedor

1. Abra Configurações › **Sobre o telefone**.
2. Toque 7 vezes em **Número da versão**. Em Xiaomi, Redmi e Poco, toque em
   **Versão do HyperOS** (ou **Versão do MIUI**). Em Samsung, fica em
   Informações do software.
3. Confirme com o PIN ou a senha da tela de bloqueio.

As opções novas ficam em Configurações › Sistema › **Opções do
desenvolvedor**. Em Xiaomi, Redmi e Poco: Configurações › Configurações
adicionais › **Opções do desenvolvedor**.

### 2. Só em Xiaomi, Redmi e Poco

O HyperOS e o MIUI bloqueiam instalações feitas pelo Shizuku. No Obtainium,
o erro aparece como `failureIncompatible`. Para liberar:

1. Em Opções do desenvolvedor, ligue **Instalar via USB**. O sistema pede uma
   conta Xiaomi conectada no celular para liberar essa opção.
2. Se aparecer **Depuração USB (Configurações de segurança)**, ligue também.

### 3. Instale e ligue o Shizuku

O [Shizuku](https://github.com/RikkaApps/Shizuku) deixa o Obtainium instalar
apps como se fosse a Play Store. Precisa de Android 11 ou mais novo e de uma
rede Wi-Fi. Com root, pule este passo.

1. Instale o Shizuku pela
   [Play Store](https://play.google.com/store/apps/details?id=moe.shizuku.privileged.api)
   ou pelos [releases](https://github.com/RikkaApps/Shizuku/releases).
2. Conecte o celular a uma rede Wi-Fi.
3. Abra o Shizuku. Em **Iniciar via depuração sem fio**, toque em **Parear**.
   Uma notificação do Shizuku aparece.
4. Em Opções do desenvolvedor › **Depuração sem fio**, ligue a chave e toque
   em **Parear dispositivo com código de pareamento**.
5. Digite o código de 6 dígitos na notificação do Shizuku.
6. Volte ao Shizuku e toque em **Iniciar**. O topo deve mostrar que o Shizuku
   está em execução.

O Shizuku para quando o celular reinicia. Antes de instalar ou atualizar o
Verso, abra o Shizuku e toque em **Iniciar** de novo, com a Depuração sem
fio ligada. O pareamento é feito só uma vez.

### 4. Configure o Obtainium

1. Instale o [Obtainium](https://github.com/ImranR98/Obtainium).
2. Em **Configurações**, marque **Usar Shizuku ou Sui para instalação**.
3. Quando o Shizuku pedir permissão para o Obtainium, toque em
   **Permitir sempre**.
4. Se o Verso já estava instalado de outro jeito (pelo navegador, pelo
   gerenciador de arquivos ou sem a opção do passo 5), desinstale antes.

### 5. Adicione e instale o Verso

1. Abra **[este link](https://apps.obtainium.imranr.dev/redirect?r=obtainium://add/https://github.com/shovelcheco2/verso)**
   no celular, ou em **Adicionar app** cole
   `https://github.com/shovelcheco2/verso`.
2. Antes de confirmar, role até perto do fim da tela e marque **Definir
   Google Play como a fonte de instalação**.
3. Toque em **Adicionar** e depois em **Instalar**.

As atualizações pelo Obtainium mantêm a Google Play como fonte, desde que o
Shizuku esteja em execução.

### 6. Dê acesso às notificações

1. Abra o Verso no celular.
2. Quando ele pedir o **acesso a notificações**, toque para abrir a tela do
   Android e ative o Verso.

É assim que o Android deixa um app ver a música que está tocando. Nenhuma
notificação é lida. Se a opção aparecer bloqueada, vá em Configurações ›
Apps › Verso › ⋮ › **Permitir configurações restritas** e tente de novo.

### 7. Libere o Verso no Android Auto

1. Abra as configurações do Android Auto: Configurações › Apps ›
   **Android Auto** › Configurações adicionais no app. Em alguns celulares,
   fica em Configurações › Dispositivos conectados › Preferências de
   conexão › Android Auto.
2. Role até o fim e toque 10 vezes em **Versão**. Confirme a ativação do
   modo desenvolvedor.
3. Abra ⋮ › **Configurações do desenvolvedor** e marque **Fontes
   desconhecidas**.
4. Volte e abra **Personalizar launcher**. Confira se o Verso está marcado.

Na próxima conexão com o carro, o Verso aparece entre os apps.

### Pelo computador

Se preferir não usar o Shizuku, instale pelo computador com o
[adb](https://developer.android.com/tools/releases/platform-tools), com o
celular conectado e a **Depuração USB** ligada nas opções do desenvolvedor.
Em Xiaomi, Redmi e Poco, faça também o passo 2.

```bash
adb install -i com.android.vending Verso-<versão>.apk
```

Depois siga os passos 6 e 7. Nesse caso, as atualizações também precisam ser
feitas pelo computador, com o mesmo comando.

No carro, o Verso aparece como app de navegação: é o único tipo que pode
desenhar livremente na tela. Enquanto ele está aberto, o mapa sai da tela
principal.

## Privacidade

- As letras vêm do [LRCLIB](https://lrclib.net). Só título, artista, álbum e
  duração da música são enviados. No Android, isso inclui título e artista
  das próximas músicas da fila.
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
[Android Auto](#android-auto), principalmente do 5 ao 7. Se o Verso foi
instalado sem a opção **Definir Google Play como a fonte de instalação**,
desinstale e instale de novo pelo Obtainium com ela marcada. Depois de mudar
as configurações, desconecte e conecte o celular de novo.

**`failureIncompatible` ao instalar pelo Obtainium.** Em Xiaomi, Redmi e
Poco, ligue **Instalar via USB** nas opções do desenvolvedor (passo 2 de
[Android Auto](#android-auto)). Em qualquer marca, confira se o Shizuku está
em execução: ele para quando o celular reinicia.

**`INSTALL_FAILED_USER_RESTRICTED` ao instalar pelo adb.** Mesmo motivo: em
Xiaomi, Redmi e Poco, ligue **Instalar via USB**. Se o celular mostrar um
aviso pedindo confirmação, toque em **Instalar**.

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
