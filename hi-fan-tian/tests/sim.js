import * as X from '../js/box.js';

const runs = Number(process.argv[2] || 6);
const only = process.argv[3] || '';
let seed = 777;
const rng = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
Math.random = rng;
let fails = 0;
const sizes = [2, 3, 6, 9, 12, 16, 24, 32, 40];
const report = [];

for (const gid of X.GAME_ORDER) {
  if (only && gid !== only) continue;
  const G = X.GAMES[gid];
  for (const n of sizes) {
    if (n < G.min) continue;
    for (const mode of X.MODES) {
      let totalMin = 0;
      const wins = {};
      for (let r = 0; r < runs; r++) {
        const B = X.newBox('b0');
        B.mode = mode;
        B.lang = r % 2 ? 'en' : 'zh';
        for (let i = 0; i < n; i++) X.addPlayer(B, { id: 'b' + i, name: 'Bot ' + i, bot: true });
        if (mode === 'hybrid') B.players.forEach((p, i) => { p.where = i % 2 ? 'here' : 'away'; });
        B.pickedGame = gid;
        if (gid === 'undercover') B.gset.undercover.blanks = r % 3;
        if (gid === 'undercover' && mode === 'offline' && r % 2) B.gset.undercover.pointVote = true;
        if (gid === 'wolf') B.gset.wolf.sheriff = r % 2 === 1;
        if (gid === 'wolf') B.gset.wolf.win = r % 3 === 2 ? 'all' : 'side';
        if (gid === 'wolf') B.gset.wolf.phoneVote = r % 4 === 3;
        let t = 1e9;
        const t0 = t;
        const err = X.startGame(B, t, rng);
        if (err) { console.log('start failed', gid, n, mode, err); fails++; continue; }
        let steps = 0;
        let leftOne = false;
        while (B.phase === 'play' && steps++ < 200000) {
          t += 250;
          if (gid === 'undercover' && B.g.phase === 'point') X.act(B, 'b0', { a: 'point', ids: [B.g.alive[Math.floor(rng() * B.g.alive.length)]] }, t, rng);
          if (gid === 'draw' && B.g.phase === 'draw') X.GAMES.draw.botInk(B, B.g, t, rng);
          if (gid === 'meld' && B.g.phase === 'groups' && B.g.groups.length > 1 && rng() < 0.01) X.act(B, 'b0', { a: 'merge', from: B.g.groups[1].key, into: B.g.groups[0].key }, t, rng);
          if (!leftOne && n > 8 && steps === 400 && r === 0) { X.removePlayer(B, 'b' + (n - 1), t); leftOne = true; }
          X.tick(B, t, rng);
          JSON.stringify(X.publicView(B));
          for (const p of B.players) JSON.stringify(X.privateView(B, p.id));
        }
        if (B.phase !== 'done') { console.log('stalled', gid, n, mode, B.g?.phase, steps); fails++; continue; }
        const res = B.result;
        if (!res || !res.pts) { console.log('no result', gid, n, mode); fails++; continue; }
        const key = res.win || (res.winners && res.winners.length ? 'some' : 'none');
        wins[key] = (wins[key] || 0) + 1;
        totalMin += (t - t0) / 60000;
        if (gid === 'undercover' || gid === 'bomb') {
          if (B.penalty && res.losers.length) {
            const pe = X.startPenalty(B, t, rng);
            if (pe) { console.log('penalty failed', pe); fails++; continue; }
            let k = 0;
            while (B.phase === 'play' && k++ < 20000) { t += 250; X.tick(B, t, rng); }
            if (B.phase !== 'done') { console.log('penalty stalled', B.g?.phase); fails++; }
          }
        }
      }
      report.push(`${gid.padEnd(10)} n=${String(n).padStart(2)} ${mode.padEnd(7)} avg ${(totalMin / runs).toFixed(1)} min  ${JSON.stringify(wins)}`);
    }
  }
}
console.log(report.join('\n'));
console.log(`fails ${fails}`);
process.exit(fails ? 1 : 0);
