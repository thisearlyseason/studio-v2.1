import {formatActivityTime,type ClockFormat} from './format-activity-time';
export const arrivalOptions=[15,30,45,60] as const;
export function arrivalTime(event:{startTime?:unknown;arrivalMinutes?:unknown},mode:ClockFormat='12'){
  const n=event.arrivalMinutes;
  if(typeof event.startTime!=='string' || typeof n!=='number' || !arrivalOptions.some(v=>v===n)) return '';
  const clock=formatActivityTime(event.startTime,'24');
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(clock)) return '';
  const [h,m]=clock.split(':').map(Number), total=h*60+m-n, local=(total+1440)%1440;
  return formatActivityTime(String(Math.floor(local/60)).padStart(2,'0')+':'+String(local%60).padStart(2,'0'),mode)+(total<0?' (previous day)':'');
}
