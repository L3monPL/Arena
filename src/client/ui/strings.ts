/** Wszystkie teksty interfejsu w jednym miejscu; pełne nazwy broni są w shared/config. */
const plural = (n: number, one: string, few: string, many: string): string => {
  if (n === 1) return one;
  const d = n % 10;
  const h = n % 100;
  return d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many;
};

export const S = {
  title: 'Dust Arena',
  menu: {
    nick: 'Twój nick',
    defaultNick: 'Astronauta',
    bots: 'Gra z botami',
    online: 'Gra online',
    botCount: 'Liczba botów', level: 'Poziom trudności',
    levels: { easy: 'Łatwy', normal: 'Normalny', hard: 'Trudny', expert: 'Ekspert' },
    pitch: 'Wyskocz z promu, steruj jetpackiem i ląduj tam, gdzie chcesz. Znajdź broń, zanim zrobią to inni, i uciekaj przed burzą. Wygrywa ostatni żywy.',
    server: 'Adres serwera',
    playBots: 'Graj z botami',
    playOnline: 'Graj online',
    connecting: 'Łączenie…',
    badServer: 'Adres serwera musi zaczynać się od ws:// lub wss://.',
    needWss: 'Ta strona działa przez HTTPS, więc adres serwera musi zaczynać się od wss://.',
    panels: ['Gra', 'Personalizacja', 'Ustawienia', 'Sterowanie'],
  },
  /** Kolejność jak w entities/character/space/skins.ts. */
  skins: ['Komandor', 'Zwiadowczyni', 'Widmo', 'Kapitan', 'Tropicielka', 'Górnik', 'Magnatka', 'Łowca nagród'],
  /** Kolejność jak w shared/style.ts; barwy mieczy w entities/weapons/bladeColor.ts. */
  style: {
    preview: 'Podgląd postaci', back: 'Wróć',
    tabs: ['Postać', 'Smuga', 'Kolor miecza', 'Efekt miecza', 'Fala'],
    kinds: ['Postać', 'Smuga strzału', 'Kolor miecza świetlnego', 'Efekt miecza świetlnego', 'Fala uderzeniowa'],
    trail: ['Bez smugi', 'Kometa', 'Piorun', 'Iskry', 'Tęcza', 'Spirala'],
    color: ['Kolor postaci', 'Niebieski', 'Turkusowy', 'Zielony', 'Żółty', 'Pomarańczowy', 'Czerwony', 'Różowy', 'Fioletowy', 'Biały', 'Tęczowy'],
    blade: ['Klasyczne ostrze', 'Niestabilne', 'Pulsujące', 'Ogniste', 'Ciemny rdzeń', 'Iskrzące'],
    wave: ['Podmuch', 'Lodowe kolce', 'Tsunami', 'Gromy', 'Drop basu', 'Pęknięcie lawy', 'Czarna dziura'],
  },
  /** Opisy wariantów w tej samej kolejności co nazwy; kolory miecza mają jeden wspólny opis. */
  about: {
    skins: [
      'Dowodzi od pierwszego skoku. Hełm z grzebieniem i granatowy płaszcz widać z daleka.',
      'Zna każdy krater na mapie i zawsze jest o krok przed burzą.',
      'Nikt nie wie, skąd przybywa. W fioletowej mgle widać tylko poświatę.',
      'Złota zbroja, czerwona peleryna i odznaka, na którą trzeba zapracować.',
      'Czyta ślady w pyle i nie gubi tropu nawet po lądowaniu.',
      'Całe życie pod powierzchnią. Hełm z lampą, pełne butle i twarda ręka.',
      'Kolonia należy do niej. Arena najwyraźniej też.',
      'Bierze zlecenia, których nie chce nikt inny.',
    ],
    trail: [
      'Sama wiązka, bez niczego za sobą.', 'Długi ogon, który gaśnie za pociskiem.', 'Łamane wyładowanie na całej drodze strzału.',
      'Rój iskier, które rozlatują się i opadają.', 'Sześć barw w jednym strzale.', 'Dwie wstęgi oplatające tor lotu.',
    ],
    ownColor: 'Kolor przypisany do wybranej postaci.', color: 'Barwi ostrze, łuk zamachu i iskry. Pasuje do każdego efektu.', rainbow: 'Ostrze bez przerwy zmienia barwę.',
    blade: [
      'Czyste, równe światło.', 'Poszarpane ostrze, które trzaska i sypie iskrami.', 'Fale energii płyną od rękojeści do czubka.',
      'Płomienie liżą ostrze, a zamach zostawia ogień.', 'Czarny środek w jasnej obwódce.', 'Błyski skaczą po całej długości ostrza.',
    ],
    wave: [
      'Sprężone powietrze i trochę kurzu.', 'Ziemia zamarza, a z lodu wyrastają kryształy.', 'Ściana wody zwala się na wszystkich przed Tobą.',
      'Pioruny biją z nieba i pełzną po ziemi.', 'Podłoga zmienia się w korektor dźwięku na pełnej głośności.', 'Grunt pęka, a ze szczelin bucha ogień.',
      'Zagina światło, wciąga iskry i znika.',
    ],
  },
  rank: {
    level: (l: number) => `Poziom ${l}`, points: (n: number) => `${n} pkt`, progress: (a: number, b: number) => `${a} / ${b} pkt`,
    next: (item: string) => `Następna nagroda: ${item}`, max: 'Wszystko odblokowane',
    gain: (n: number) => `+${n} pkt`,
    why: (place: number, kill: number, win: number, rate: number, name: string) =>
      `Za miejsce ${place}, za zabójstwa ${kill}${win ? `, za wygraną ${win}` : ''}${rate === 1 ? '' : `, ${name.toLowerCase()} ×${String(rate).replace('.', ',')}`}`,
    up: (l: number, items: string[]) => `Awans na poziom ${l}! Odblokowano: ${items.join(', ')}`,
    short: (l: number) => `Poz. ${l}`, locked: (name: string, l: number) => `${name}, od poziomu ${l}`,
    missing: (l: number, n: number) => `Odblokujesz na poziomie ${l}. Brakuje ${n} pkt.`,
  },
  settings: {
    title: 'Ustawienia',
    quality: 'Jakość grafiki',
    volume: 'Głośność',
    q: { low: 'Niska', medium: 'Średnia', high: 'Wysoka' },
  },
  controls: {
    move: 'Ruch', aim: 'Celowanie', aimFire: 'Celowanie i strzał', fire: 'Strzał', reload: 'Przeładowanie', interact: 'Podniesienie broni',
    heal: 'Leczenie (trzymaj)', dash: 'Unik', bubble: 'Bańka ochronna', wave: 'Fala uderzeniowa', jump: 'Skok z promu, unik', jet: 'Jetpack w locie (trzymaj)', map: 'Duża mapa', swap: 'Zmiana broni', scores: 'Wyniki', pause: 'Pauza',
  },
  /** Ściąga dla każdego urządzenia; kolejność jak na ekranie. */
  keys: {
    mouse: [
      ['W A S D', 'move'], ['Spacja', 'jump'], ['Spacja', 'jet'], ['LPM', 'fire'], ['PPM / G', 'wave'], ['R', 'reload'], ['E', 'interact'],
      ['Q', 'heal'], ['C', 'bubble'], ['1–4 / kółko', 'swap'], ['M', 'map'], ['Tab', 'scores'], ['Esc', 'pause'],
    ],
    pad: [
      ['Lewa gałka', 'move'], ['A / LT', 'jump'], ['A / LT', 'jet'], ['Prawa gałka', 'aim'], ['RT', 'fire'], ['RB', 'wave'], ['X', 'reload'], ['B', 'interact'],
      ['LB', 'heal'], ['Wciśnij prawą gałkę', 'bubble'], ['Y / krzyżak w bok', 'swap'], ['Krzyżak w górę', 'map'], ['Back', 'scores'], ['Start', 'pause'],
    ],
    touch: [['Lewa gałka', 'move'], ['Prawa gałka', 'aimFire'], ['Przycisk uniku', 'jump'], ['Przycisk uniku', 'jet'], ['Dotknięcie mapy', 'map']],
  } as const,
  hud: {
    pickup: (w: string) => `podnieś ${w}`,
    healing: 'Leczenie', emptySlot: 'Pusty slot',
    shielded: 'Nietykalność', ping: (ms: number) => `${ms} ms`,
    killed: (n: string) => `Eliminacja: ${n}`,
  },
  items: { medkit: 'Nanopakiety', stim: 'Stymulant' },
  /** short: na slot, obok liczby nabojów; pick: biernik po „podnieś”. */
  weapons: {
    blaster: { short: 'Blaster', pick: 'blaster' },
    scatter: { short: 'Rozpraszacz', pick: 'rozpraszacz plazmy' },
    rifle: { short: 'Karabin', pick: 'karabin laserowy' },
    lance: { short: 'Lanca', pick: 'lancę jonową' },
    rotary: { short: 'Obrotowy', pick: 'laser obrotowy' },
    saber: { short: 'Miecz świetlny', pick: 'miecz świetlny' },
  },
  royale: {
    storm: 'Burza jonowa', alive: 'Żywi', kills: 'Zabójstwa',
    stormWaits: (t: string) => `Burza rusza za ${t}`, stormMoves: (t: string) => `Burza idzie ${t}`, stormAll: 'Burza jest wszędzie',
    stormLater: 'Burza rusza po desancie',
    inStorm: 'Jesteś w burzy, wracaj do koła', nextCircle: 'Biegnij do następnego koła', metres: (m: number) => `${m} m`,
    zoneNew: 'Nowe koło na mapie', zoneLast: 'Ostatnie koło na mapie', zoneMoves: 'Burza rusza',
  },
  loading: {
    joining: 'Dołączanie do gry', alone: 'Czekamy na graczy',
    startsIn: (s: number) => s > 0 ? `Start za ${s}` : 'Start',
    players: (n: number) => `${n} ${plural(n, 'gracz', 'gracze', 'graczy')} w pokoju`,
    tips: [
      'W promie otwiera się duża mapa. Wybierz na niej lądowisko, zanim prom je minie.',
      'Trzymaj jetpack, żeby dolecieć dalej. Krąg na mapie pokazuje, dokąd starczy paliwa.',
      'Bańka zatrzyma jedno trafienie. Włącz ją tuż przed strzałem, bo znika po pół sekundy.',
      'Blaster masz zawsze przy sobie, a obok niego mieszczą się trzy znalezione bronie.',
      'Fala uderzeniowa odpycha wrogów przed Tobą i zawraca ich pociski. Odnawia się po 8 sekundach.',
      'Bańka nie chroni przed burzą. Gdy koło się zwęża, ruszaj do niego od razu.',
      'W krzakach przeciwnicy Cię nie widzą, dopóki się nie zdradzisz.',
      'Pokonany gracz zostawia wszystkie znalezione bronie.',
    ],
  },
  drop: {
    key: 'Spacja', fuel: 'Paliwo jetpacka',
    doors: (s: number) => `Drzwi otworzą się za ${s}`,
    choose: 'Wybierz na mapie miejsce lądowania',
    jump: { mouse: 'skocz', pad: 'skocz', touch: 'Dotknij „Skocz”' },
    left: (s: number) => `Koniec trasy za ${s} ${plural(s, 'sekundę', 'sekundy', 'sekund')}`,
    fly: {
      mouse: 'WASD steruje, trzymaj Spację, aby lecieć dalej',
      pad: 'Lewa gałka steruje, trzymaj A, aby lecieć dalej',
      touch: 'Steruj gałką, trzymaj „Jetpack”, aby lecieć dalej',
    },
    /** Podpisy przycisku uniku w powietrzu. */
    button: { ship: 'Skocz', fall: 'Jetpack' },
  },
  map: { route: 'Trasa promu', reach: 'Zasięg lotu', circle: 'Pierwsze koło' },
  out: {
    self: 'Własna głupota',
    place: (p: number, n: number) => `Miejsce ${p} z ${n}`, cause: 'Sprawca Twojej śmierci',
    kills: (n: number) => `Twoje zabójstwa: ${n}`,
    restart: 'Nowa gra', watch: 'Oglądaj dalej', menu: 'Menu', watching: 'Oglądasz:', prev: 'Poprzedni gracz', next: 'Następny gracz',
  },
  scores: { title: 'Wyniki', player: 'Gracz', kills: 'Zabójstwa', bot: 'bot', out: 'poza grą' },
  end: {
    win: 'Wygrywasz', winner: (n: string) => `Wygrywa ${n}`, draw: 'Remis', place: (p: number, n: number) => `Twoje miejsce: ${p} z ${n}`,
    next: (s: number) => `Następny mecz w tym pokoju za ${s} ${plural(s, 'sekundę', 'sekundy', 'sekund')}`,
  },
  pause: { title: 'Pauza', note: 'Gra toczy się dalej.', resume: 'Wróć do gry', settings: 'Ustawienia', restart: 'Nowa gra', leave: 'Opuść grę', back: 'Wstecz' },
  rotate: 'Obróć telefon poziomo',
};
