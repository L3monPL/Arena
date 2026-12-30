const WINDOW = 90;
/** Już kilka pominiętych klatek na sekundę widać jako szarpanie ruchu. */
const TOLERATED = 0.06;
/** Poniżej ok. 48 fps; 50 Hz jeszcze mieści się w normie. */
const SLOW = 0.021;
const MIN = 0.7;

export interface Governor { readonly scale: number; sample(dt: number): boolean; reset(): void }

/**
 * Obniża rozdzielczość sceny, gdy karta regularnie gubi klatki. Nie podnosi jej sam, żeby obraz nie falował.
 * Potrzebuje dwóch złych okien z rzędu: jednorazowe zacięcie nie może trwale pogorszyć obrazu.
 */
export function createGovernor(): Governor {
  let scale = 1, n = 0, missed = 0, strikes = 0;
  return {
    get scale() { return scale; },
    sample(dt) {
      // main.ts ucina dt do 0,1 s: taka wartość to uśpiona karta albo jednorazowe zacięcie
      if (dt <= 0 || dt >= 0.1) return false;
      if (dt > SLOW) missed++;
      if (++n < WINDOW) return false;
      strikes = missed > WINDOW * TOLERATED ? strikes + 1 : 0;
      n = 0; missed = 0;
      if (strikes < 2 || scale <= MIN) return false;
      strikes = 0;
      scale = Math.max(MIN, scale * 0.92);
      return true;
    },
    reset() { scale = 1; n = 0; missed = 0; strikes = 0; },
  };
}
