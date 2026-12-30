# Dust Arena: architektura

Kosmiczna strzelanka „ostatni żywy” w Three.js. Zasady gry: [ROYALE.md](ROYALE.md). Kamera z góry pod kątem jak w LoL-u, WASD i mysz.

## Zasada główna
Jedna symulacja (`src/shared/sim`) działa na serwerze (online) i w przeglądarce (offline z botami).
Klient wysyła tylko `InputCmd`, dostaje `Snapshot` i `GameEvent`. Klient nigdy nie decyduje o obrażeniach.

## Kontrakty (zmienia je tylko integrator)
- `src/shared/types.ts`: układ współrzędnych, stan, zdarzenia, mapa
- `src/shared/config.ts`: balans; `src/shared/mapPlanet.ts`: mapa; `src/shared/movement.ts`: ruch i kolizje; `src/shared/drop.ts`: prom i opadanie
- `src/shared/protocol.ts`: komunikaty WebSocket
- `src/client/contracts.ts`: interfejsy modułów klienta; `src/client/main.ts`: pętla gry

## Własność katalogów
| Agent | Pliki |
|---|---|
| Symulacja | `src/shared/sim/`, `tests/sim*.test.ts` |
| Sieć i desktop | `src/server/`, `src/client/net/`, `desktop/`, `tests/net*.test.ts` |
| Świat | `src/client/render/` |
| Postacie i efekty | `src/client/entities/` |
| Interfejs | `src/client/ui/`, `src/client/input/`, `src/client/audio/`, `public/` |

## Kierunek wizualny
Stylizowany, „ręcznie malowany” wygląd MOBA na nocnej obcej planecie: czytelne sylwetki, lekko przerysowane proporcje,
podłoże spokojniejsze od postaci. Wszystko proceduralnie w kodzie, bez pobieranych zasobów i bez cudzych znaków. Paleta jest w
[ROYALE.md](ROYALE.md).

## Uruchamianie
Node z `.nvmrc`. `npm run dev` (klient, 127.0.0.1:5180), `npm run server` (serwer gry, 8787), `npm test`, `npm run typecheck`.
