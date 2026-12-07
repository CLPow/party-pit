import { configureNet } from '../../shared/net.js';

configureNet({ game: 'mahjong', prefix: 'mj/v1/', cid: 'mj' });

export * from '../../shared/net.js';
export * from '../../shared/pwa.js';
