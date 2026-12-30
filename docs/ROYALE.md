# Zasady gry: „Ostatni żywy”

Jedyny tryb. Jedno życie, zwężająca się burza jonowa, wygrywa ostatni żywy. Działa offline (z botami) i online.
Liczby są w `MATCH` i `DROP` w `src/shared/config.ts`, typy w `src/shared/types.ts`.

## Przebieg meczu
1. `waiting`: gracze schodzą się, a mapę zasłania ekran oczekiwania (`ui/loading.ts`): odliczanie, lista graczy i wskazówki. Klient nie wysyła
   wtedy ruchu. Symulacja nie pozwala też strzelać ani zbierać łupu.
   Offline trwa 3 s, online 15 s. W pokoju z wolnymi miejscami boty uzupełniają skład od razu, a człowiek zajmuje miejsce bota.
2. `playing`: wszyscy zaczynają w promie (patrz „Desant”) z pełnym życiem, blasterem i 3 nanopakietami.
   Nikt nowy nie wchodzi, boty nie są uzupełniane. Nie ma odrodzeń. Łup i skrzynie nie odnawiają się,
   a rzeczy upuszczone po śmierci leżą do końca meczu.
3. `ended`: znany zwycięzca, 12 s przerwy, potem ten sam pokój wraca do `waiting` z kompletem graczy.

## Desant
- Prom (`Snapshot.ship`) leci prosto przez mapę od brzegu do brzegu na wysokości `DROP.shipY`, w losowym kierunku, blisko środka.
  Od początku widać trasę i pierwsze koło burzy, więc gracz wybiera miejsce świadomie.
- `PlayerView.air`: `ship` (w promie) → `fall` (opada) → `ground`. Skok to zbocze `dash` (Spacja), gdy `doorsOpen(ship)`.
  Na końcu trasy prom wyrzuca wszystkich, którzy zostali.
- Opadanie liczy `stepAir` w `src/shared/drop.ts`, wspólne dla serwera i predykcji. WASD steruje lotem. Trzymane `jet` (Spacja) to ciąg
  jetpacka: wolniejsze opadanie i szybszy lot w bok kosztem paliwa (`fuel`). Tuż nad ziemią jetpack hamuje sam.
- Na dachu nie da się stać: gracz zsuwa się do najbliższej krawędzi i ląduje obok.
- W powietrzu nikt nie strzela, nie obrywa i nie zbiera łupu (`onGround` w `sim/world.ts`). Po lądowaniu przez `landShield` s działa tarcza.
- Zdarzenia: `jump`, `land`. Burza rusza dopiero po odlocie promu.

## Burza
- Koło startowe ma środek w (0, 0) i obejmuje całą mapę; podczas lotu promu licznik stoi. Każdy etap to postój (`wait`), potem zwężanie (`shrink`).
- Następne koło jest znane od początku postoju i zawsze mieści się w bieżącym. Jego środek jest losowy (z `w.rng`)
  i leży na mapie w miejscu, w którym da się stać. Ostatnie koło ma promień 0, więc mecz zawsze się kończy.
- Poza kołem gracz traci `dps` życia na sekundę, z pominięciem pancerza i tarczy. Śmierć w burzy: `kill` z `weapon: 'storm'`
  i `by: null`. Zdarzenia: `stormHit` (co sekundę), `zone` (początek postoju i początek zwężania).

## Ekwipunek i bańka
- Slot 1 to zawsze blaster, sloty 2-4 mieszczą trzy znalezione, różne bronie. Wolny slot bierze broń sam, a przy komplecie `E` podmienia
  trzymaną (z blasterem w ręku: tę ze slotu 2). Amunicja trafia do trzymanej broni, a gdy ta ma komplet, do najbardziej pustej. Po śmierci wypadają wszystkie.
- Bańka (`InputCmd.bubble`, klawisz C) chroni przez `BUBBLE.time` s albo do pierwszego trafienia: pocisku lub cięcia. Potem odnawia się
  przez `BUBBLE.cooldown` s. Pęknięcie zgłasza `deflect`. Każdy pocisk rozpraszacza to osobne trafienie. Przed burzą bańka nie chroni.
- Fala uderzeniowa (`InputCmd.wave`, prawy przycisk myszy, `sim/wave.ts`) nie zadaje obrażeń. Odpycha wrogów w stożku `WAVE.arc` do `WAVE.range` m, o ile
  nie zasłania ich ściana, i przerywa im leczenie. Odepchnięcie to wymuszony unik, więc klient przewiduje je bez zmian w predykcji.
  Przez `WAVE.time` s pociski nadlatujące z przodu zawracają (`reflect`) i należą już do odbijającego. Odnawia się przez `WAVE.cooldown` s,
  zdradza gracza w krzakach i zdejmuje mu tarczę. Tarcza po lądowaniu chroni cel przed odepchnięciem.

## Poziomy botów
- Poziom (`BOT_LEVELS` w `shared/config.ts`) to zakres, z którego każdy bot losuje umiejętność: celność, refleks, uniki, bańkę i odwagę.
  Zdrowie i obrażenia są zawsze takie same. `normal` to boty sprzed wprowadzenia poziomów.
- Z botami poziom wybiera gracz w menu. Online ustala go serwer zmienną `BOT_LEVEL` (`easy`, `normal`, `hard`, `expert`), bo pokój jest wspólny.

## Miejsca
- Odpadając, gracz dostaje `place` = liczba żywych po jego śmierci + 1. Zwycięzca ma 1. Wyjście z meczu też jest odpadnięciem.
- Gdy ostatni gracze giną w tym samym ticku, wygrywa ten z większą liczbą zabójstw, a przy remisie ten, kto później stracił życie
  w kolejności rozliczania. Mecz zawsze ma zwycięzcę, jeśli ktoś w nim został.

## Punkty i poziomy profilu

Kod: `src/client/progress.ts` (zasady) i `src/client/ui/profile.ts` (zapis, rozliczenie).

| Za co | Punkty |
|---|---|
| każdy rywal, który odpadł wcześniej | 10 |
| wygrana | dodatkowo 5 za każdego rywala |
| zabójstwo | 25 |

Suma jest mnożona: łatwy ×0,6, normalny ×1, trudny ×1,25, ekspert ×1,5, online ×1,25.

- W pełnym meczu (12 graczy) wygrana bez zabójstw daje 165. Tyle samo daje 5 zabójstw i 8. miejsce.
- Mniej rywali to mniej punktów za miejsce i wygraną, więc krótkie mecze nie są skrótem.
- Rozliczenie jest po odpadnięciu albo na końcu meczu. Kto wyjdzie żywy lub dołączy w trakcie, nie dostaje nic.
- Awans z poziomu L na L+1 kosztuje 100 + 25 × (L − 1). Jest 25 poziomów (razem 9300 punktów), każdy odblokowuje przedmiot z listy `MAIN`, a poziomy 2, 6, 10, 14, 18 i 24 dodatkowo falę uderzeniową.
- Wygląd wybrany, zanim powstał profil, zostaje odblokowany.
- Profil jest zapisany tylko w przeglądarce lub aplikacji gracza. Serwer nie sprawdza odblokowań.

## Po odpadnięciu
- Gracz widzi swoje miejsce i dwie możliwości: „Nowa gra” (od razu nowy mecz z tymi samymi opcjami) i oglądanie pozostałych.
- Odpadły widzi wszystkich, także w krzakach. Kamera idzie za oglądanym (`RenderView.focusId`), a wybiera go interfejs (`GameUI.watchId`).
  Domyślnie jest to zabójca, a gdy oglądany zginie, jego zabójca albo inny żywy. Oglądanie trwa do końca meczu.
- Online „Nowa gra” trafia do pokoju, który właśnie zbiera graczy; jeśli takiego nie ma, serwer tworzy nowy.

## Wygląd: obca planeta
- **Kierunek:** stylizowana, czytelna, nocna obca planeta: turkusowy i fioletowy grunt, świecące
  kryształy i rośliny, białe moduły bazy z akcentami światła, na niebie wielka planeta i gwiazdy. Paleta: grunt #3b3560 i #5a4a86,
  skała #2a2747, turkus #35e0ff, magenta #ff4fc8, biel kadłuba #dfe6f2, akcent #ff8a3c, burza #7a3cff z błyskami #b9f3ff.
  Podłoże ma być ciemniejsze i spokojniejsze od postaci, a pociski i miecze to najjaśniejsze elementy sceny.
- **Postacie:** astronauci i kosmiczni łowcy w 8 zestawach kolorów, rozróżnialni z góry. Gracz wybiera swoją w menu (`ui/picker.ts`), serwer
  dostaje ją w `join.skin`. Różnią się tylko wyglądem. Boty nie biorą postaci ludzi, a dwóch ludzi może wybrać tę samą.
- **Efekty do wyboru:** smuga strzału, kolor i efekt miecza oraz fala uderzeniowa, w menu w zakładce „Personalizacja” (`ui/picker.ts`). Idą w `join.style` jako cztery numery (`shared/style.ts`)
  i widzą je wszyscy gracze. To tylko wygląd: wiązka zostaje w kolorze broni, żeby dało się ją rozpoznać, a pole cięcia jest to samo.
  Fale (`fx/waveShaders.ts`) różnią się tylko obrazem: zasięg, kąt i czas dojścia czoła są takie same.
  Boty mają wygląd podstawowy.
- Własny projekt, bez cudzych znaków, nazw i postaci ze znanych filmów i gier.
- **Burza** to burza jonowa (fiolet, wyładowania).

| Id | Nazwa |
|---|---|
| `blaster` | Blaster |
| `scatter` | Rozpraszacz plazmy |
| `rifle` | Karabin laserowy |
| `lance` | Lanca jonowa |
| `rotary` | Laser obrotowy |
| `saber` | Miecz świetlny |
| `medkit` / `ammo` / `armor` / `stim` | Nanopakiet / Ogniwa / Tarcza energetyczna / Stymulant |

### Miecz świetlny
Zajmuje slot 1 jak każda znaleziona broń. Nie ma amunicji ani przeładowania. Zamach (`swing`) trafia każdego w zasięgu `range` i w stożku
`melee.arc`, o ile nie zasłania go ściana; niszczy też skrzynie. Trafienie jest jedno na cel w zamachu. Przez `SABER.time` od początku
zamachu miecz niszczy cudze pociski nadlatujące z przodu (`deflect`). Trzymanie ognia powtarza zamachy. Zamach zdradza gracza w krzakach
tak jak strzał.
