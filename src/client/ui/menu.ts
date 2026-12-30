import type { Settings, StartOptions } from '../contracts';
import { DEFAULT_SERVER_PORT, isBotLevel, LEVEL_NAMES, type BotLevel } from '../../shared/config';
import { el } from './dom';
import { createPicker } from './picker';
import { rankBar, type Profile } from './profile';
import { load, save, settingsForm } from './settings';
import { S } from './strings';
import { wordmark } from './wordmark';

const MAX_NICK = 16;
const BOTS = 11;
const BOTS_KEY = 'bots';

export function defaultServer(loc: Location = location): string {
  const web = loc.protocol === 'http:' || loc.protocol === 'https:';
  if (!web || loc.port === '5180') return `ws://localhost:${DEFAULT_SERVER_PORT}`;
  return `${loc.protocol === 'https:' ? 'wss' : 'ws'}://${loc.host}`;
}

export function createMenu(root: HTMLElement, settings: Settings, profile: Profile, changed: () => void, start: (o: StartOptions) => void) {
  const box = el('div', 'da-menu', root);
  const head = el('div', 'da-head', box);
  const h1 = el('h1', '', head);
  h1.append(wordmark());
  el('p', 'da-pitch', head, S.menu.pitch);

  const top = el('div', 'da-corner', box);
  const nav = el('div', 'da-seg da-nav', top);
  nav.setAttribute('role', 'radiogroup');
  const rank = rankBar(top, profile);
  const form = el('form', 'da-card', box);
  form.noValidate = true;
  const error = el('p', 'da-error', form);
  error.setAttribute('role', 'alert');
  error.hidden = true;

  const nickRow = el('label', 'da-field', form);
  el('span', 'da-label', nickRow, S.menu.nick);
  const nick = el('input', '', nickRow);
  nick.type = 'text';
  nick.maxLength = MAX_NICK;
  nick.autocomplete = 'off';
  nick.spellcheck = false;
  nick.placeholder = S.menu.defaultNick;
  nick.value = (load('nick') ?? '').slice(0, MAX_NICK);

  let mode: StartOptions['mode'] = load('mode') === 'online' ? 'online' : 'offline';
  const seg = el('div', 'da-seg', form);
  seg.setAttribute('role', 'radiogroup');
  const modes = (['offline', 'online'] as const).map((m) => {
    const l = el('label', '', seg);
    const i = el('input', '', l);
    i.type = 'radio';
    i.name = 'da-mode';
    i.checked = m === mode;
    i.addEventListener('change', () => { mode = m; save('mode', m); apply(); });
    el('span', '', l, m === 'offline' ? S.menu.bots : S.menu.online);
    return i;
  });

  const botsRow = el('label', 'da-field', form);
  el('span', 'da-label', botsRow, S.menu.botCount);
  const botsWrap = el('span', 'da-range', botsRow);
  const bots = el('input', '', botsWrap);
  bots.type = 'range';
  bots.min = '1';
  bots.max = String(BOTS);
  const botsOut = el('output', '', botsWrap);
  const saved = Number(load(BOTS_KEY));
  bots.value = botsOut.textContent = String(saved >= 1 && saved <= BOTS ? saved : BOTS);
  bots.addEventListener('input', () => { botsOut.textContent = bots.value; save(BOTS_KEY, bots.value); });

  const levelRow = el('div', 'da-field', form);
  el('span', 'da-label', levelRow, S.menu.level);
  const levelSeg = el('div', 'da-seg', levelRow);
  levelSeg.setAttribute('role', 'radiogroup');
  levelSeg.setAttribute('aria-label', S.menu.level);
  const savedLevel = load('level');
  let level: BotLevel = isBotLevel(savedLevel) ? savedLevel : 'normal';
  for (const v of LEVEL_NAMES) {
    const l = el('label', '', levelSeg);
    const i = el('input', '', l);
    i.type = 'radio';
    i.name = 'da-level';
    i.checked = v === level;
    i.addEventListener('change', () => { level = v; save('level', v); });
    el('span', '', l, S.menu.levels[v]);
  }

  const srvRow = el('label', 'da-field', form);
  el('span', 'da-label', srvRow, S.menu.server);
  const server = el('input', '', srvRow);
  server.type = 'url';
  server.autocomplete = 'off';
  server.spellcheck = false;
  server.value = load('server') || defaultServer();

  const play = el('button', 'da-play', form);
  play.type = 'submit';

  const setup = el('section', 'da-card', box);
  el('h2', '', setup, S.menu.panels[2]);
  const sf = settingsForm(settings, changed);
  setup.append(sf.root);

  const help = el('section', 'da-card da-help', box);
  el('h2', '', help, S.menu.panels[3]);
  const picker = createPicker(box, profile, () => open(0));
  const tabs = S.menu.panels.map((text, k) => {
    const l = el('label', '', nav), i = el('input', '', l);
    i.type = 'radio';
    i.name = 'da-panel';
    i.addEventListener('change', () => open(k));
    el('span', '', l, text);
    return i;
  });
  function open(k: number): void {
    [form, picker.panel, setup, help].forEach((p, i) => { p.hidden = i !== k; });
    box.dataset.panel = k === 1 ? 'look' : 'play';
    tabs[k]!.checked = true;
    picker.open(k === 1);
  }
  for (const device of ['mouse', 'pad', 'touch'] as const) {
    const dl = el('dl', device, help);
    for (const [key, what] of S.keys[device]) {
      const row = el('div', '', dl);
      el('dt', '', row, key);
      el('dd', '', row, S.controls[what]);
    }
  }

  open(0);
  addEventListener('keydown', (e) => { if (e.code === 'Escape' && !box.hidden && form.hidden) open(0); });

  const fail = (msg?: string): void => {
    error.hidden = !msg;
    error.textContent = msg ?? '';
  };
  const connecting = (): void => {
    play.disabled = true;
    play.textContent = S.menu.connecting;
  };
  const apply = (): void => {
    botsRow.hidden = levelRow.hidden = mode !== 'offline';
    srvRow.hidden = mode !== 'online';
    play.disabled = false;
    play.textContent = mode === 'offline' ? S.menu.playBots : S.menu.playOnline;
  };
  apply();

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (play.disabled) return;
    fail();
    const name = nick.value.trim().slice(0, MAX_NICK) || S.menu.defaultNick;
    save('nick', nick.value.trim());
    const url = server.value.trim();
    if (mode === 'online') {
      if (!/^wss?:\/\/[^\s/]+/i.test(url)) return fail(S.menu.badServer);
      const local = /^ws:\/\/(localhost|127\.0\.0\.1|\[::1\])([:/]|$)/i.test(url);
      if (location.protocol === 'https:' && /^ws:/i.test(url) && !local) return fail(S.menu.needWss);
      // Adresu domyślnego nie zapisujemy, żeby po przeniesieniu gry nie wskazywał starego hosta
      save('server', url === defaultServer() ? '' : url);
      connecting();
    }
    save('skin', String(picker.skin));
    start({ mode, name, skin: picker.skin, style: picker.style, bots: Number(bots.value), level, serverUrl: url });
  });

  return {
    show(message?: string): void {
      // Komunikat o błędzie jest w formularzu, więc nie może zostać pod drugą zakładką
      if (message) open(0);
      box.hidden = false;
      modes.forEach((r, i) => { r.checked = (i === 0) === (mode === 'offline'); });
      apply();
      fail(message);
      sf.refresh();
      rank();
      picker.run(true);
    },
    connecting,
    hide(): void { box.hidden = true; picker.run(false); },
  };
}
