export const RELAY_URL = 'https://party-pit-relay.landlords.workers.dev';
const override = (() => { try { return new URLSearchParams(window.location.search).get('relay'); } catch { return null; } })();
export const RELAY_BASE = override || RELAY_URL;
