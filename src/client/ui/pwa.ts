/** Tylko w wydaniu webowym: na serwerze deweloperskim i w aplikacji desktopowej worker przeszkadza. */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator) || !location.protocol.startsWith('http')) return;
  addEventListener('load', () => { navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => undefined); });
}
