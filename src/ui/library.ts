import { DEVICE_NAME } from '../config';
import { ApiError } from '../spotify/api';
import { albumTracks, contextItem, likedTracks, myPlaylists, playlistTracks, search } from '../spotify/library';
import { playerApi } from '../spotify/player-api';
import type { Device, MediaItem, Page } from '../spotify/types';
import { formatTime } from './controls';
import { icon, iconButton } from './icons';

export type LibraryTab = 'playlists' | 'liked' | 'search' | 'queue' | 'devices';

export interface LibraryHandlers {
  playContext(contextUri: string, offsetUri?: string): void;
  playUris(uris: string[], index: number): void;
  playLiked(uri: string, fallback: string[]): void;
  enqueue(item: MediaItem): void;
  skipTo(item: MediaItem, steps: number): void;
  transfer(deviceId: string): void;
  currentUri(): string | null;
  currentContextUri(): string | null;
  localDeviceId(): string | null;
  logout(): void;
  changeClientId(): void;
}

const TABS: Array<[LibraryTab, string]> = [
  ['playlists', 'Playlists'],
  ['liked', 'Curtidas'],
  ['search', 'Buscar'],
  ['queue', 'Fila'],
  ['devices', 'Dispositivos'],
];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function errorText(error: unknown): string {
  if (error instanceof ApiError && error.status === 403) return 'O Spotify não liberou este conteúdo para o app.';
  if (error instanceof ApiError && error.status === 404) return 'Não encontrado no Spotify.';
  return 'Não foi possível carregar. Verifique a conexão.';
}

export class Library {
  readonly el = el('aside', 'drawer');
  private readonly body = el('div', 'drawer-body');
  private readonly tabButtons = new Map<LibraryTab, HTMLButtonElement>();
  private tab: LibraryTab = 'playlists';
  private browseTab: LibraryTab = 'playlists';
  private ticket = 0;
  private query = '';
  private searchTimer = 0;

  constructor(private readonly h: LibraryHandlers) {
    this.el.setAttribute('aria-label', 'Biblioteca');
    this.el.inert = true;

    const head = el('div', 'drawer-head');
    const nav = el('nav', 'tabs');
    for (const [id, label] of TABS) {
      const b = el('button', 'tab', label);
      b.type = 'button';
      b.addEventListener('click', () => this.open(id));
      this.tabButtons.set(id, b);
      nav.append(b);
    }
    head.append(nav, iconButton('close', 'Fechar (Esc)', () => this.close()));

    const foot = el('div', 'drawer-foot');
    const logout = el('button', 'text-btn', 'Desconectar do Spotify');
    logout.type = 'button';
    logout.addEventListener('click', () => h.logout());
    const clientId = el('button', 'text-btn', 'Trocar Client ID');
    clientId.type = 'button';
    clientId.addEventListener('click', () => h.changeClientId());
    foot.append(logout, clientId);

    this.el.append(head, this.body, foot);
  }

  get isOpen(): boolean {
    return this.el.classList.contains('open');
  }

  get currentTab(): LibraryTab {
    return this.tab;
  }

  open(tab?: LibraryTab): void {
    tab ??= this.browseTab;
    if (tab === 'playlists' || tab === 'liked' || tab === 'search') this.browseTab = tab;
    const changed = tab !== this.tab;
    if (tab) this.tab = tab;
    const wasOpen = this.isOpen;
    this.el.classList.add('open');
    this.el.inert = false;
    if (!wasOpen || changed || this.tab === 'queue' || this.tab === 'devices' || this.body.childElementCount === 0) {
      this.renderTab();
    }
    if (this.tab === 'search') this.body.querySelector<HTMLInputElement>('input')?.focus();
  }

  close(): void {
    this.el.classList.remove('open');
    this.el.inert = true;
  }

  toggle(tab?: LibraryTab): void {
    if (this.isOpen && (tab ?? this.browseTab) === this.tab) this.close();
    else this.open(tab);
  }

  refreshQueue(): void {
    if (this.isOpen && this.tab === 'queue' && this.body.querySelector('.collection-head') === null) this.renderTab();
  }

  handleKey(e: KeyboardEvent): boolean {
    if (!this.isOpen) return false;
    const active = document.activeElement;
    if (active instanceof HTMLInputElement && active.type === 'range') return false;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const items = [...this.body.querySelectorAll<HTMLElement>('.search-input, button.row:not(:disabled)')];
      if (items.length === 0) return false;
      const at = active instanceof HTMLElement ? items.indexOf(active) : -1;
      const to = at === -1 ? 0 : Math.max(0, Math.min(items.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)));
      items[to].focus({ preventScroll: true });
      items[to].scrollIntoView({ block: 'nearest' });
      return true;
    }
    return false;
  }

  markCurrent(): void {
    const uri = this.h.currentUri();
    for (const row of this.body.querySelectorAll<HTMLElement>('[data-uri]')) {
      row.classList.toggle('current', row.dataset.uri === uri);
    }
  }


  private renderTab(): void {
    for (const [id, b] of this.tabButtons) {
      b.classList.toggle('active', id === this.tab);
      b.setAttribute('aria-current', String(id === this.tab));
    }
    const ticket = ++this.ticket;
    this.body.scrollTop = 0;
    switch (this.tab) {
      case 'playlists':
        this.body.replaceChildren();
        void this.paged(this.body, (next) => myPlaylists(next), (item) => this.showCollection(item), ticket);
        break;
      case 'liked':
        this.body.replaceChildren();
        void this.paged(
          this.body,
          (next) => likedTracks(next),
          (item, index, all) => this.h.playLiked(item.uri, all.slice(index, index + 200).map((t) => t.uri)),
          ticket,
        );
        break;
      case 'search':
        this.renderSearch(ticket);
        break;
      case 'queue':
        void this.renderQueue(ticket);
        break;
      case 'devices':
        void this.renderDevices(ticket);
        break;
    }
  }

  private row(item: MediaItem, onClick?: () => void): HTMLElement {
    const node = this.rowButton(item, onClick);
    if (!onClick || (item.kind !== 'track' && item.kind !== 'episode')) return node;
    node.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || !e.shiftKey) return;
      e.preventDefault();
      e.stopPropagation();
      this.h.enqueue(item);
    });
    const line = el('div', 'row-line');
    line.append(node, iconButton('queue', 'Adicionar à fila (Shift+Enter)', () => this.h.enqueue(item), 'icon-btn queue-btn'));
    return line;
  }

  private rowButton(item: MediaItem, onClick?: () => void): HTMLElement {
    const node = el(onClick ? 'button' : 'div', 'row');
    if (node instanceof HTMLButtonElement) node.type = 'button';
    node.dataset.uri = item.uri;
    const art = el('img', 'row-art');
    art.alt = '';
    art.loading = 'lazy';
    art.referrerPolicy = 'no-referrer';
    if (item.imageUrl) art.src = item.imageUrl;
    else art.classList.add('empty');
    if (item.kind === 'playlist' || item.kind === 'album') node.classList.add('collection');
    const texts = el('div', 'row-texts');
    texts.append(el('div', 'row-title', item.title), el('div', 'row-sub', item.subtitle));
    node.append(art, texts);
    if (item.durationMs !== null) node.append(el('span', 'row-time', formatTime(item.durationMs)));
    if (onClick) node.addEventListener('click', onClick);
    if (item.uri === this.h.currentUri()) node.classList.add('current');
    return node;
  }

  private message(text: string, className = 'drawer-msg'): HTMLElement {
    return el('p', className, text);
  }

  private async paged(
    container: HTMLElement,
    load: (next?: string) => Promise<Page<MediaItem>>,
    onPick: (item: MediaItem, index: number, all: MediaItem[]) => void,
    ticket: number,
    emptyText = 'Nada por aqui.',
    describeError: (error: unknown) => string = errorText,
  ): Promise<void> {
    const list = el('div', 'rows');
    const more = el('button', 'text-btn more', 'Carregar mais');
    more.type = 'button';
    more.hidden = true;
    const status = this.message('Carregando…');
    container.append(list, status, more);
    const all: MediaItem[] = [];
    let next: string | null = null;

    const loadPage = async (url?: string) => {
      more.disabled = true;
      try {
        const page = await load(url);
        if (ticket !== this.ticket) return;
        for (const item of page.items) {
          const index = all.length;
          all.push(item);
          list.append(this.row(item, () => onPick(item, index, all)));
        }
        next = page.next;
        status.hidden = all.length > 0;
        status.textContent = emptyText;
      } catch (error) {
        if (ticket !== this.ticket) return;
        status.hidden = false;
        status.textContent = describeError(error);
      } finally {
        more.disabled = false;
        more.hidden = !next;
      }
    };
    more.addEventListener('click', () => {
      if (next) void loadPage(next);
    });
    await loadPage();
  }

  private showCollection(item: MediaItem): void {
    const ticket = ++this.ticket;
    this.body.scrollTop = 0;
    const head = el('div', 'collection-head');
    head.append(iconButton('back', 'Voltar', () => this.renderTab()));
    const art = el('img', 'collection-art');
    art.alt = '';
    art.referrerPolicy = 'no-referrer';
    if (item.imageUrl) art.src = item.imageUrl;
    const texts = el('div', 'collection-texts');
    texts.append(el('div', 'collection-title', item.title), el('div', 'row-sub', item.subtitle));
    const play = el('button', 'pill-btn');
    play.type = 'button';
    play.append(icon('play'), document.createTextNode('Tocar'));
    play.addEventListener('click', () => this.h.playContext(item.uri));
    head.append(art, texts, play);
    this.body.replaceChildren(head);

    const load =
      item.kind === 'album'
        ? (next?: string) => albumTracks(item, next)
        : (next?: string) => playlistTracks(item.id, next);
    void this.paged(this.body, load, (track) => this.h.playContext(item.uri, track.uri), ticket, 'Sem faixas.', (error) =>
      item.kind === 'playlist' && error instanceof ApiError && error.status === 403
        ? 'O Spotify só deixa o app listar as músicas de playlists suas ou colaborativas. Tocar funciona normalmente.'
        : errorText(error),
    ).then(() => {
      if (ticket === this.ticket) this.body.querySelector('.row.current')?.scrollIntoView({ block: 'center' });
    });
  }

  private renderSearch(ticket: number): void {
    const input = el('input', 'search-input');
    input.type = 'search';
    input.placeholder = 'Músicas, álbuns ou playlists';
    input.setAttribute('aria-label', 'Buscar no Spotify');
    input.value = this.query;
    input.autocomplete = 'off';
    input.spellcheck = false;
    const results = el('div', 'search-results');
    this.body.replaceChildren(input, results);

    const run = async () => {
      const q = input.value.trim();
      this.query = q;
      const myTicket = ++this.ticket;
      if (!q) {
        results.replaceChildren();
        return;
      }
      results.replaceChildren(this.message('Buscando…'));
      try {
        const r = await search(q);
        if (myTicket !== this.ticket) return;
        const sections: HTMLElement[] = [];
        const section = (title: string, items: MediaItem[], pick: (item: MediaItem) => void) => {
          if (items.length === 0) return;
          const box = el('section', 'result-section');
          box.append(el('h3', 'section-title', title));
          for (const item of items) box.append(this.row(item, () => pick(item)));
          sections.push(box);
        };
        section('Músicas', r.tracks, (t) =>
          t.albumUri ? this.h.playContext(t.albumUri, t.uri) : this.h.playUris([t.uri], 0),
        );
        section('Álbuns', r.albums, (a) => this.showCollection(a));
        section('Playlists', r.playlists, (p) => this.showCollection(p));
        results.replaceChildren(...(sections.length ? sections : [this.message('Nada encontrado.')]));
      } catch (error) {
        if (myTicket === this.ticket) results.replaceChildren(this.message(errorText(error)));
      }
    };

    input.addEventListener('input', () => {
      clearTimeout(this.searchTimer);
      this.searchTimer = window.setTimeout(() => void run(), 350);
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        clearTimeout(this.searchTimer);
        void run();
      }
    });
    if (this.query && ticket === this.ticket) void run();
  }

  private async renderQueue(ticket: number): Promise<void> {
    this.body.replaceChildren(this.message('Carregando…'));
    try {
      const q = await playerApi.queue();
      if (ticket !== this.ticket) return;
      const out: HTMLElement[] = [];
      const source = await this.sourceRow();
      if (ticket !== this.ticket) return;
      if (source) out.push(el('h3', 'section-title', 'Tocando de'), source);
      if (q.current) out.push(el('h3', 'section-title', 'Tocando agora'), this.rowButton(q.current));
      if (q.next.length) {
        out.push(el('h3', 'section-title', 'A seguir'));
        q.next.forEach((item, i) => out.push(this.rowButton(item, () => this.h.skipTo(item, i + 1))));
      }
      this.body.replaceChildren(...(out.length ? out : [this.message('A fila está vazia.')]));
    } catch (error) {
      if (ticket === this.ticket) this.body.replaceChildren(this.message(errorText(error)));
    }
  }

  private async sourceRow(): Promise<HTMLElement | null> {
    const uri = this.h.currentContextUri();
    if (!uri) return null;
    if (uri.endsWith(':collection')) {
      const liked: MediaItem = {
        kind: 'playlist',
        id: '',
        uri,
        title: 'Músicas curtidas',
        subtitle: 'Ver todas',
        imageUrl: null,
        durationMs: null,
      };
      return this.rowButton(liked, () => this.open('liked'));
    }
    const item = await contextItem(uri).catch(() => null);
    return item ? this.rowButton(item, () => this.showCollection(item)) : null;
  }

  private async renderDevices(ticket: number): Promise<void> {
    this.body.replaceChildren(this.message('Procurando dispositivos…'));
    try {
      const devices = await playerApi.devices();
      if (ticket !== this.ticket) return;
      const local = this.h.localDeviceId();
      devices.sort((a, b) => Number(b.id === local) - Number(a.id === local));
      const rows = devices.map((d) => this.deviceRow(d, d.id !== null && d.id === local));
      if (local && !devices.some((d) => d.id === local)) {
        rows.unshift(
          this.deviceRow(
            { id: local, name: DEVICE_NAME, type: 'Computer', volume: null, isActive: false, isRestricted: false },
            true,
          ),
        );
      }
      this.body.replaceChildren(
        ...(rows.length ? rows : [this.message('Nenhum dispositivo. Abra o Spotify em algum aparelho.')]),
        this.message('O áudio toca no dispositivo escolhido; a letra continua aqui.', 'drawer-note'),
      );
    } catch (error) {
      if (ticket === this.ticket) this.body.replaceChildren(this.message(errorText(error)));
    }
  }

  private deviceRow(d: Device, isLocal: boolean): HTMLElement {
    const node = el('button', 'row device');
    node.type = 'button';
    node.classList.toggle('current', d.isActive);
    node.disabled = !d.id || d.isRestricted;
    const art = el('span', 'row-art device-art');
    art.append(icon('devices'));
    const texts = el('div', 'row-texts');
    texts.append(
      el('div', 'row-title', isLocal ? `Este computador (${DEVICE_NAME})` : d.name),
      el('div', 'row-sub', d.isActive ? 'Tocando aqui' : d.type || 'Dispositivo'),
    );
    node.append(art, texts);
    node.addEventListener('click', () => {
      if (d.id) this.h.transfer(d.id);
    });
    return node;
  }
}
