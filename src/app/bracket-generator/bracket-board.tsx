import type { Round } from '@/lib/printable-bracket';
import styles from './bracket.module.css';

const spacing = 112;
const column = 216;
const card = 174;

export function BracketBoard({rounds}: {rounds: Round[]}) {
  const rows = rounds.reduce((max, round) => Math.max(max, round.games.length), 1);
  const height = rows * spacing;
  const width = rounds.length * column - (column - card);
  const coords = new Map<number, {x: number; y: number}>();
  const lines: string[] = [];
  const games = rounds.flatMap((round, col) => round.games.map((game, row) => {
    const x = col * column;
    const y = (row + 0.5) * height / round.games.length;
    for (const [side, label] of game.sides.entries()) {
      const match = /^(?:Winner|Loser) of G(\d+)$/.exec(label);
      const from = match && coords.get(Number(match[1]));
      if (!from) continue;
      const start = from.x + card;
      const bend = x - (column - card) / 2;
      lines.push('M '+start+' '+from.y+' H '+bend+' V '+(y + (side ? 23 : -3))+' H '+x);
    }
    coords.set(game.number, {x, y});
    return <div className={styles.game} key={game.number} style={{left:x,top:y-42,width:card}}>
      <strong>Game {game.number}</strong>
      {game.sides.map((name, i) => <div key={i}><span title={name}>{name}</span><b aria-label="Score">___</b></div>)}
    </div>;
  }));
  return <div className={styles.board} tabIndex={0} aria-label="Tournament bracket, scroll across for later rounds">
    <div className={styles.canvas} style={{width}}>
      <div className={styles.headings} style={{gridTemplateColumns:'repeat('+rounds.length+', '+card+'px)'}}>
        {rounds.map(r=><h3 key={r.title}>{r.title}</h3>)}
      </div>
      <div style={{height,position:'relative'}}>
        <svg aria-hidden="true" width={width} height={height} className={styles.lines}>{lines.map((d,i)=><path key={i} d={d} />)}</svg>
        {games}
      </div>
    </div>
  </div>;
}
