import {ClipboardList,HandHelping,UserCheck} from 'lucide-react';
import type {BoardView} from '@/lib/volunteer-board';
import styles from './volunteer-board.module.css';

const options=[
  {id:'all',label:'All duties',Icon:ClipboardList},
  {id:'open',label:'Needs volunteers',Icon:HandHelping},
  {id:'mine',label:'My duties',Icon:UserCheck},
] as const;
export function VolunteerBoardFilters({view,counts,onChange}:{view:BoardView;counts:Record<BoardView,number>;onChange:(v:BoardView)=>void}){
  return <section aria-label="Volunteer board filters" className={styles.panel}>
    <header className={styles.header}><span aria-hidden="true" className={styles.stripe}/><h2>Duty board</h2></header>
    <div role="group" aria-label="Show duties" className={styles.controls}>{options.map(({id,label,Icon})=>
      <button type="button" key={id} aria-pressed={view===id} aria-controls="volunteer-board-results" className={styles.control} onClick={()=>onChange(id)}>
        <Icon size={18} aria-hidden="true"/>{id==='open'?<><span className={styles.fullLabel}>{label}</span><span className={styles.shortLabel}>Open duties</span></>:<span>{label}</span>}<span className={styles.count}>{counts[id]}</span>
      </button>)}</div>
    <p className={styles.summary} role="status">{view==='open'?'Duties with space for volunteers today or later.':view==='mine'?'Your signups and duties assigned to you.':'All squad duties and volunteer opportunities.'} {counts[view]} {counts[view]===1?'result':'results'}.</p>
  </section>;
}
