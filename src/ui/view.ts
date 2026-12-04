import type { LyricsResult } from '../lyrics/types';
import type { NowPlaying } from '../spotify/types';
import { applyCoverTheme } from './theme';
import { isClientId, REDIRECT_URI } from '../config';

// Texto de terceiros (títulos, letras) só via textContent, nunca innerHTML.
function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const SHORTCUTS: Array<[string, string]> = [
  ['Espaço', 'tocar / pausar'],
  ['N / P', 'próxima / anterior'],
  ['← →', 'voltar / avançar 5 s'],
  ['L', 'biblioteca'],
  ['/', 'buscar'],
  ['D', 'dispositivos'],
  ['Q', 'fila'],
  ['↑ ↓ e Enter', 'navegar na biblioteca'],
  ['Shift+Enter', 'adicionar à fila'],
  ['[ ]', 'ajustar sincronia da letra (100 ms)'],
  ['0', 'zerar ajuste da letra'],
  ['F', 'tela cheia'],
  ['W', 'manter tela acesa enquanto toca'],
  ['?', 'esta ajuda'],
];

type Mode = 'synced' | 'plain' | 'status';

export class View {
  private readonly player = el('div', 'player');
  private readonly cover = el('img', 'cover');
  private readonly titleLink = el('a', 'title');
  private readonly artist = el('div', 'artist');
  private readonly pausedChip = el('span', 'chip', 'Pausado');
  private readonly plainChip = el('span', 'chip', 'Letra sem sincronia');
  private readonly stage = el('main', 'stage');
  private readonly lyrics = el('div', 'lyrics');
  private readonly status = el('div', 'status');
  private readonly statusTitle = el('div', 'status-title');
  private readonly statusSub = el('div', 'status-sub');
  private readonly statusAction = el('button', 'pill-btn status-action');
  private statusRun: (() => void) | null = null;
  private readonly toastEl = el('div', 'toast');
  private readonly warning = el('div', 'warning');
  private readonly help = el('div', 'help');

  private lines: HTMLElement[] = [];
  private activeIdx = -2;
  private mode: Mode = 'status';
  private toastTimer = 0;
  private trackShown = false;

  constructor(private readonly root: HTMLElement) {
    this.buildPlayer();
    new ResizeObserver(() => this.recenter(false)).observe(this.stage);
    document.fonts?.ready.then(() => this.recenter(false));
  }


  showSetup(onSave: (clientId: string) => void, current = ''): void {
    const wrap = el('section', 'login setup');
    wrap.append(
      el('h1', 'setup-title', 'Configurar o Spotify'),
      el(
        'p',
        'login-text',
        'Cada pessoa usa um app próprio no painel do Spotify. Leva uns dois minutos e exige Spotify Premium.',
      ),
    );

    const steps = el('ol', 'setup-steps');
    const dashboard = el('a', undefined, 'painel de desenvolvedor do Spotify');
    dashboard.href = 'https://developer.spotify.com/dashboard';
    dashboard.target = '_blank';
    dashboard.rel = 'noopener noreferrer';
    const step1 = el('li');
    step1.append('Abra o ', dashboard, ' e clique em ', el('b', undefined, 'Create app'), '.');

    const step2 = el('li');
    const copyRow = el('div', 'copy-row');
    const copy = el('button', 'text-btn', 'Copiar');
    copy.type = 'button';
    copy.addEventListener('click', () => {
      void navigator.clipboard.writeText(REDIRECT_URI).then(() => (copy.textContent = 'Copiado'));
    });
    copyRow.append(el('code', undefined, REDIRECT_URI), copy);
    step2.append('Em ', el('b', undefined, 'Redirect URIs'), ', cole este endereço:', copyRow);

    const step3 = el('li');
    step3.append('Marque ', el('b', undefined, 'Web API'), ' e ', el('b', undefined, 'Web Playback SDK'), ' e salve.');

    const step4 = el('li');
    step4.append('No app criado, abra ', el('b', undefined, 'Settings'), ' e copie o ', el('b', undefined, 'Client ID'), '.');
    steps.append(step1, step2, step3, step4);

    const form = el('form', 'setup-form');
    const input = el('input', 'setup-input');
    input.placeholder = 'Client ID';
    input.setAttribute('aria-label', 'Client ID');
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.maxLength = 32;
    input.value = current;
    const save = el('button', 'login-button', 'Continuar');
    save.type = 'submit';
    const sync = () => (save.disabled = !isClientId(input.value.trim()));
    input.addEventListener('input', sync);
    sync();
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const id = input.value.trim();
      if (isClientId(id)) onSave(id);
    });
    form.append(input, save);

    wrap.append(steps, form, el('p', 'login-note', 'O Client ID fica salvo só neste navegador.'));
    this.root.replaceChildren(wrap);
    applyCoverTheme(null);
    input.focus();
  }

  showFatal(title: string, detail: string): void {
    this.screen(title, detail);
  }

  showLogin(onLogin: () => void, error?: string): void {
    const wrap = el('section', 'login');
    wrap.append(
      el('h1', 'login-title', 'Verso'),
      el('p', 'login-text', 'Seu Spotify com a letra em primeiro plano.'),
    );
    const button = el('button', 'login-button', 'Conectar Spotify');
    button.type = 'button';
    button.addEventListener('click', () => {
      button.disabled = true;
      onLogin();
    });
    wrap.append(button);
    if (error) wrap.append(el('p', 'login-error', error));
    wrap.append(el('p', 'login-note', 'O app toca e controla suas músicas e lê suas playlists. Nada é alterado na sua biblioteca.'));
    this.root.replaceChildren(wrap);
    applyCoverTheme(null);
    button.focus();
  }

  showPlayer(): void {
    this.root.replaceChildren(this.player);
  }

  private screen(title: string, detail: string): void {
    const wrap = el('section', 'login');
    wrap.append(el('h1', 'login-title', title), el('p', 'login-text', detail));
    this.root.replaceChildren(wrap);
  }


  private buildPlayer(): void {
    const meta = el('header', 'meta');
    const titles = el('div', 'titles');
    this.titleLink.target = '_blank';
    this.titleLink.rel = 'noopener noreferrer';
    this.cover.alt = '';
    this.cover.referrerPolicy = 'no-referrer';
    this.cover.hidden = true;
    this.pausedChip.hidden = true;
    this.plainChip.hidden = true;
    titles.append(this.titleLink, this.artist);
    meta.append(this.cover, titles, this.plainChip, this.pausedChip);

    this.statusAction.type = 'button';
    this.statusAction.addEventListener('click', () => this.statusRun?.());
    this.status.append(this.statusTitle, this.statusSub, this.statusAction);
    this.stage.append(this.lyrics, this.status);
    this.stage.setAttribute('aria-live', 'off');
    this.lyrics.setAttribute('role', 'list');

    const credit = el('div', 'credit', 'Letras: LRCLIB · música: Spotify');
    this.toastEl.setAttribute('role', 'status');
    this.warning.hidden = true;
    this.help.hidden = true;
    this.buildHelp();

    this.player.append(meta, this.stage, credit, this.toastEl, this.warning, this.help);
  }

  private buildHelp(): void {
    const panel = el('div', 'help-panel');
    panel.append(el('h2', 'help-title', 'Atalhos'));
    const list = el('dl', 'help-list');
    for (const [key, desc] of SHORTCUTS) list.append(el('dt', '', key), el('dd', '', desc));
    panel.append(list, el('p', 'help-foot', 'Esc ou ? para fechar'));
    this.help.append(panel);
  }

  setTrack(np: NowPlaying): void {
    this.trackShown = true;
    this.titleLink.textContent = np.title || 'Sem título';
    if (np.externalUrl) this.titleLink.href = np.externalUrl;
    else this.titleLink.removeAttribute('href');
    this.artist.textContent = np.artists.join(', ');
    if (np.imageUrl) {
      if (this.cover.src !== np.imageUrl) this.cover.src = np.imageUrl;
      this.cover.hidden = false;
    } else {
      this.cover.hidden = true;
      this.cover.removeAttribute('src');
    }
    applyCoverTheme(np.imageUrl);
    document.title = np.title ? `${np.title} — Verso` : 'Verso';
  }

  clearTrack(): void {
    if (!this.trackShown) return;
    this.trackShown = false;
    this.titleLink.textContent = '';
    this.titleLink.removeAttribute('href');
    this.artist.textContent = '';
    this.cover.hidden = true;
    this.cover.removeAttribute('src');
    this.pausedChip.hidden = true;
    applyCoverTheme(null);
    document.title = 'Verso';
  }

  mount(...nodes: HTMLElement[]): void {
    this.player.append(...nodes);
  }

  showStatus(title: string, sub = '', loading = false, action?: { label: string; run: () => void }): void {
    this.mode = 'status';
    this.player.classList.remove('plain');
    this.plainChip.hidden = true;
    this.lines = [];
    this.lyrics.replaceChildren();
    this.lyrics.style.transform = '';
    this.statusTitle.textContent = title;
    this.statusSub.textContent = sub;
    this.status.classList.toggle('loading', loading);
    this.statusAction.textContent = action?.label ?? '';
    this.statusAction.hidden = !action;
    this.statusRun = action?.run ?? null;
    this.status.hidden = false;
  }

  showLoading(): void {
    this.showStatus('Buscando letra…', '', true);
  }

  setLyrics(result: LyricsResult, np: NowPlaying): void {
    switch (result.kind) {
      case 'synced': {
        this.mode = 'synced';
        this.player.classList.remove('plain');
        this.plainChip.hidden = true;
        this.status.hidden = true;
        this.lines = result.lines.map((line) => {
          const p = el('p', 'line', line.text || '♪');
          p.setAttribute('role', 'listitem');
          if (!line.text) p.classList.add('gap');
          return p;
        });
        this.lyrics.replaceChildren(...this.lines);
        this.activeIdx = -2;
        this.setActiveLine(-1, false);
        this.stage.scrollTop = 0;
        return;
      }
      case 'plain': {
        this.mode = 'plain';
        this.player.classList.add('plain');
        this.plainChip.hidden = false;
        this.status.hidden = true;
        this.lyrics.style.transform = '';
        this.lines = result.text.split(/\r?\n/).map((t) => el('p', 'line', t.trim() || ' '));
        this.lyrics.replaceChildren(...this.lines);
        this.stage.scrollTop = 0;
        return;
      }
      case 'instrumental':
        this.showStatus('Instrumental', np.title);
        return;
      case 'none':
        this.showStatus('Letra não encontrada', [np.title, np.artists[0]].filter(Boolean).join(' — '));
        return;
    }
  }

  setActiveLine(idx: number, animate = true): void {
    if (this.mode !== 'synced' || idx === this.activeIdx) return;
    this.activeIdx = idx;
    for (let i = 0; i < this.lines.length; i++) {
      const dist = idx < 0 ? i + 1 : Math.abs(i - idx);
      this.lines[i].dataset.dist = String(Math.min(dist, 4));
      this.lines[i].classList.toggle('past', i < idx);
    }
    this.recenter(animate);
  }

  private recenter(animate: boolean): void {
    if (this.mode !== 'synced' || this.lines.length === 0) return;
    const target = this.lines[Math.max(this.activeIdx, 0)];
    const y = this.stage.clientHeight * 0.42 - (target.offsetTop + target.offsetHeight / 2);
    this.lyrics.classList.toggle('instant', !animate);
    this.lyrics.style.transform = `translate3d(0, ${Math.round(y)}px, 0)`;
  }

  setPaused(paused: boolean): void {
    this.player.classList.toggle('paused', paused);
    this.pausedChip.hidden = !paused || !this.trackShown;
  }

  setWarning(text: string | null): void {
    this.warning.textContent = text ?? '';
    this.warning.hidden = !text;
  }

  toast(text: string): void {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('show'), 1400);
  }

  toggleHelp(force?: boolean): void {
    this.help.hidden = force === undefined ? !this.help.hidden : !force;
  }
}
