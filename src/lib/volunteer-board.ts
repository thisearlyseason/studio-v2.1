export type BoardView='all'|'open'|'mine';
type BoardDuty={date:string; endDate?:string; spots:number; closed?:boolean; signups?:Record<string,{userId?:string}>};
export function myBoardDuty(task:BoardDuty,ids:ReadonlySet<string>){
  return Object.entries(task.signups || {}).some(([key,value])=>ids.has(key) || (!!value?.userId && ids.has(value.userId)));
}
export function boardViews<T extends BoardDuty>(tasks:T[],ids:ReadonlySet<string>,today:string){
  return {
    all:tasks,
    open:tasks.filter(t=>!t.closed && (t.endDate || t.date)>=today && Object.keys(t.signups || {}).length<t.spots),
    mine:tasks.filter(t=>myBoardDuty(t,ids)),
  };
}
