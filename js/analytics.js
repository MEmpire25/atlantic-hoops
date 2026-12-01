// Cookieless visit counting (Cloudflare Web Analytics).
// The beacon is added only on the live host, so local tests, dev copies and file
// previews never make an outside request. The token is public by design.
const LIVE_HOSTNAME = 'atlantichoops.app';
const BEACON_URL = 'https://static.cloudflareinsights.com/beacon.min.js';
const BEACON_TOKEN = '23b00f561b5c41fb93241311e9b806f5';

function addBeacon() {
  const beacon = document.createElement('script');
  beacon.type = 'module'; // module scripts are deferred, so the beacon never blocks rendering
  beacon.src = BEACON_URL;
  // spa is false because opening a player card changes the address (?player=)
  // and that must not count as a new page view.
  beacon.dataset.cfBeacon = JSON.stringify({ token: BEACON_TOKEN, spa: false });
  document.head.appendChild(beacon);
}

if (location.hostname === LIVE_HOSTNAME) {
  addBeacon();
}
