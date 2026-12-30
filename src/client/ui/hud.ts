import type { RenderView } from '../contracts';
import { BUBBLE, PLAYER, WAVE, WEAPONS } from '../../shared/config';
import type { WeaponId } from '../../shared/types';
import { barCell, cell, classCell, el, flasher, showCell, textCell } from './dom';
import { icon, weaponIcon, type IconName } from './icons';
import { S } from './strings';

const MAX_PIPS = 10;

function slotView(parent: HTMLElement, key: string) {
  const root = el('div', 'da-slot', parent);
  el('kbd', '', root, key);
  const pic = el('div', 'da-slot-pic', root);
  const name = el('span', 'da-slot-name', root);
  const ammo = el('span', 'da-slot-ammo', root);
  const setWeapon = cell<WeaponId | null>((w) => {
    pic.replaceChildren(...(w ? [weaponIcon(w)] : []));
    name.textContent = w ? S.weapons[w].short : S.hud.emptySlot;
  });
  return { setWeapon, ammo: textCell(ammo), active: classCell(root, 'on'), vacant: classCell(root, 'vacant'), dry: classCell(root, 'dry') };
}

function beltItem(parent: HTMLElement, ic: IconName, key: string, label: string) {
  const root = el('div', 'da-item', parent);
  root.title = label;
  root.append(icon(ic));
  const num = el('b', '', root);
  el('kbd', '', root, key);
  return { root, num: textCell(num), off: classCell(root, 'off') };
}

export function createHud(root: HTMLElement) {
  const ping = el('div', 'da-ping', root);
  const setPing = textCell(ping);
  const showPing = showCell(ping);
  const badPing = classCell(ping, 'bad');

  // Panel z życiem i bronią
  const deck = el('div', 'da-deck', root);
  const belt = el('div', 'da-belt', deck);
  const med = beltItem(belt, 'medkit', 'Q', S.items.medkit);
  const dash = beltItem(belt, 'dash', 'Spacja', S.controls.dash);
  const bubble = beltItem(belt, 'bubble', 'C', S.controls.bubble);
  const wave = beltItem(belt, 'wave', 'PPM', S.controls.wave);
  const cooldown = (root: HTMLElement): ((left: number, all: number) => void) => {
    const fill = el('i', 'da-cd', root), set = cell<number>((v) => { fill.style.transform = `scaleY(${v})`; });
    return (left, all) => set(Math.round(Math.min(1, left / all) * 50) / 50);
  };
  const setDash = cooldown(dash.root), setBubble = cooldown(bubble.root), setWave = cooldown(wave.root);

  const vit = el('div', 'da-vitals', deck);
  const arm = el('div', 'da-armor', vit);
  const armFill = barCell(el('i', '', arm));
  const hp = el('div', 'da-hp', vit);
  const lagEl = el('i', 'lag', hp);
  const lagFill = barCell(lagEl);
  const hpFill = barCell(el('i', 'fill', hp));
  const healFill = barCell(el('i', 'heal', hp));
  const hpNum = textCell(el('b', '', hp));
  const low = classCell(vit, 'low');
  const buff = el('div', 'da-buffs', vit);
  const stim = el('span', 'da-buff', buff);
  stim.append(icon('stim'), S.items.stim);
  const shield = el('span', 'da-buff', buff);
  shield.append(icon('shield'), S.hud.shielded);
  const showStim = showCell(stim);
  const showShield = showCell(shield);

  const guns = el('div', 'da-guns', deck);
  const slots = (['1', '2', '3', '4'] as const).map((k) => slotView(guns, k));
  const mag = el('div', 'da-mag', deck);
  const magNum = el('div', 'da-mag-num', mag);
  const magB = textCell(el('b', '', magNum));
  const resB = textCell(el('span', '', magNum));
  const pips = el('div', 'da-pips', mag);
  const pip = Array.from({ length: MAX_PIPS }, () => el('i', '', pips));
  const setPips = cell<string>((v) => {
    const [n, of] = v.split('/').map(Number) as [number, number];
    pip.forEach((p, i) => { p.className = i >= of ? 'none' : i < n ? '' : 'used'; });
  });
  const relBar = el('div', 'da-relbar', mag);
  const relFill = barCell(el('i', '', relBar));
  const reloading = classCell(mag, 'reloading');
  const magDry = classCell(mag, 'dry');
  // Miejsce po liczniku zostaje, żeby panel nie zmieniała szerokości przy wyjęciu miecza
  const melee = classCell(mag, 'melee');

  // Podpowiedź i leczenie
  const prompt = el('div', 'da-prompt', root);
  el('kbd', '', prompt, 'E');
  const promptText = textCell(el('span', '', prompt));
  const showPrompt = showCell(prompt);
  const heal = el('div', 'da-heal', root);
  el('span', '', heal, S.hud.healing);
  const healBar = barCell(el('i', '', el('div', '', heal)));
  const showHeal = showCell(heal);

  const vignette = el('div', 'da-vignette', root);
  const setVig = cell<number>((v) => { vignette.style.opacity = String(v); });
  const flash = flasher(el('div', 'da-hurtflash', root), [{ opacity: 0.85 }, { opacity: 0 }], 380);
  const dead = classCell(root, 'is-dead');

  let lag = 1;

  return {
    hurt: flash,
    reset(): void { lag = 1; },
    update(view: RenderView, dt: number, pingMs: number, online: boolean, out: boolean): void {
      showPing(online);
      if (online) { setPing(S.hud.ping(Math.round(pingMs))); badPing(pingMs > 140); }
      const me = view.players.find((p) => p.id === view.selfId);
      const self = view.self;
      dead(!out && (!self || me?.alive === false));
      if (me) {
        const f = me.alive ? me.hp / PLAYER.maxHp : 0;
        // Blady ślad pokazuje, ile zabrało ostatnie trafienie
        lag = f >= lag ? f : Math.max(f, lag - dt * 0.55);
        hpFill(f);
        lagFill(lag);
        hpNum(Math.ceil(Math.max(0, me.hp)));
        armFill(me.armor / PLAYER.maxArmor);
        low(f <= 0.3);
        setVig(me.alive && f < 0.4 ? Math.round((0.4 - f) * 25) / 10 : 0);
        dash.off(me.dashCd > 0);
        setDash(me.dashCd, PLAYER.dashCooldown);
        showStim(me.boosted);
        showShield(me.shielded && me.alive);
      }
      if (!self) return;
      med.num(self.medkits);
      med.off(self.medkits === 0);
      bubble.off(self.bubbleCd > 0);
      setBubble(self.bubbleCd, BUBBLE.cooldown);
      wave.off(self.waveCd > 0);
      setWave(self.waveCd, WAVE.cooldown);
      slots.forEach((v, i) => {
        const s = self.slots[i];
        v.setWeapon(s?.weapon ?? null);
        v.vacant(!s);
        v.active(i === self.activeSlot);
        v.ammo(s && !WEAPONS[s.weapon].melee ? `${s.mag} / ${s.reserve < 0 || !Number.isFinite(s.reserve) ? '∞' : s.reserve}` : '');
        v.dry(!!s && s.mag === 0 && s.reserve === 0);
      });
      const cur = self.slots[self.activeSlot];
      if (cur) {
        melee(!!WEAPONS[cur.weapon].melee);
        const max = WEAPONS[cur.weapon].mag;
        magB(cur.mag);
        resB(cur.reserve < 0 || !Number.isFinite(cur.reserve) ? '∞' : cur.reserve);
        // Laser obrotowy ma 60 ładunków: jedna kreska odpowiada wtedy kilku
        setPips(max > MAX_PIPS ? `${Math.ceil((cur.mag / max) * MAX_PIPS)}/${MAX_PIPS}` : `${cur.mag}/${max}`);
        magDry(cur.mag === 0);
      }
      reloading(self.reloadProgress > 0);
      relFill(self.reloadProgress);
      const healing = self.healProgress > 0;
      showHeal(healing);
      healBar(self.healProgress);
      healFill(healing && me ? Math.min(1, (me.hp + PLAYER.medkitHeal) / PLAYER.maxHp) : 0);
      const loot = self.nearbyLoot === null ? undefined : view.loot.find((l) => l.id === self.nearbyLoot);
      showPrompt(!!loot && !healing);
      if (loot?.weapon) promptText(S.hud.pickup(S.weapons[loot.weapon].pick));
    },
  };
}
