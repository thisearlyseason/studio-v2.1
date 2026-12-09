import { formatActivityTime, type ClockFormat } from './format-activity-time';
import { jsPDF } from 'jspdf';
import { addDays, addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, parseISO, startOfWeek } from 'date-fns';
import type { ScheduleLine } from './schedule-print-data';

export type PrintLayout = 'calendar' | 'agenda';
export type PrintOptions = { clockMode?: ClockFormat; layout: PrintLayout; first: string; last: string; allGames: boolean; scope: string };
type Logo = Uint8Array;
const dateKey = (day: Date) => format(day, 'yyyy-MM-dd');
const monthName = (month: string) => format(parseISO(month + '-01'), 'MMMM yyyy');

function timeOf(value: string) {
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?$/i.exec(value.trim());
  if (!match) return { label: value || 'Time TBD', order: 1440 };
  const hour = match[3] ? Number(match[1]) % 12 + (match[3].toLowerCase() === 'pm' ? 12 : 0) : Number(match[1]);
  return { label: (hour % 12 || 12) + ':' + match[2] + (hour >= 12 ? ' PM' : ' AM'), order: hour * 60 + Number(match[2]) };
}

export function buildSchedulePdf(source: ScheduleLine[], options: PrintOptions, logos: [Logo, Logo]) {
  const grid = options.layout === 'calendar';
  const rows = source.filter(row => !options.allGames || row.game)
    .sort((a, b) => timeOf(a.time).order - timeOf(b.time).order || a.title.localeCompare(b.title));
  const months: string[] = [];
  if (options.allGames) {
    for (const row of rows) {
      for (let m = row.start.slice(0, 7); m <= row.end.slice(0, 7); m = format(addMonths(parseISO(m + '-01'), 1), 'yyyy-MM')) {
        if (!months.includes(m)) months.push(m);
      }
    }
    months.sort();
  } else {
    for (let m = options.first; m <= options.last; m = format(addMonths(parseISO(m + '-01'), 1), 'yyyy-MM')) months.push(m);
  }
  const pdf = new jsPDF({ unit: 'pt', format: 'letter', orientation: grid ? 'landscape' : 'portrait', compress: true });
  pdf.setProperties({ title: options.scope + ' schedule', author: 'The Squad · Gameday Sports' });
  let pages = 0;
  const pad = 24;
  function page(month: string, scale = 1) {
    const width = (grid ? 792 : 612) * scale, height = (grid ? 612 : 792) * scale;
    pdf.addPage([width, height], grid ? 'landscape' : 'portrait');
    if (!pages) pdf.deletePage(1);
    pages++;
    pdf.addImage(logos[0], 'PNG', pad, 15, 61, 32);
    pdf.addImage(logos[1], 'PNG', width - pad - 88, 17, 88, 28.4);
    pdf.setTextColor(30, 40, 53); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(19);
    pdf.text(month ? monthName(month) : 'Game agenda', pad + 78, 30);
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10);
    const subtitle = pdf.splitTextToSize(options.scope + '  /  ' + (grid ? 'Monthly calendar' : 'Agenda'), width - 250);
    pdf.text(subtitle, pad + 78, 45);
    const top = Math.max(60, 51 + (subtitle.length - 1) * 12);
    pdf.setDrawColor(190, 40, 55); pdf.line(pad, top - 3, width - pad, top - 3);
    pdf.setTextColor(70); pdf.setFontSize(8);
    pdf.text(String(pages), width - pad, height - 11, { align: 'right' });
    return { width, height, top };
  }
  function entryLines(row: ScheduleLine, width: number) {
    const labels = row.athletes.map(athlete => ({
      text: [athlete.name, row.squad].filter(Boolean).join(' / '),
      style: 'bold', color: athlete.color,
    }));
    const details = [(row.time ? formatActivityTime(row.time, options.clockMode) : 'Time TBD') + '  ' + row.title,
      row.opponent && 'vs ' + row.opponent, row.location || 'Location TBD',
      labels.length ? '' : row.squad,
    ].filter(Boolean).map(text => ({ text, style: 'normal', color: '#212B38' }));
    return [...labels, ...details].flatMap(part => {
      pdf.setFont('helvetica', part.style);
      return (pdf.splitTextToSize(part.text, width) as string[]).map(text => ({ ...part, text }));
    });
  }
  for (const month of months) {
    const start = parseISO(month + '-01'), end = endOfMonth(start);
    const monthRows = rows.filter(row => row.start <= dateKey(end) && row.end >= dateKey(start));
    const on = (day: string) => monthRows.filter(row => row.start <= day && day <= row.end);
    if (grid) {
      const days = eachDayOfInterval({ start: startOfWeek(start), end: endOfWeek(end) });
      let scale = 1;
      // Give busier weeks more height. Increase the single landscape sheet for exceptionally dense months.
      function measure() {
        const col = (792 * scale - pad * 2) / 7;
        pdf.setFontSize(9); pdf.setFont('helvetica', 'normal');
        const cells = days.map(day => format(day, 'yyyy-MM') === month ? on(dateKey(day)).map(row =>
          entryLines(row, col - 10)) : []);
        const heights = Array.from({ length: days.length / 7 }, (_, week) =>
          Math.max(40, ...cells.slice(week * 7, week * 7 + 7).map(events => 22 + events.reduce((n, lines) => n + lines.length * 10.5 + 4, 0))));
        return { cells, heights, col, total: heights.reduce((a, b) => a + b, 0) };
      }
      let fit = measure();
      while (fit.total > 612 * scale - 110) { scale += 0.25; fit = measure(); }
      const { width, height, top } = page(month, scale);
      let y = top + 17;
      pdf.setFont('helvetica', 'bold');pdf.setFontSize(9);pdf.setTextColor(46, 57, 70);
      ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].forEach((name, i) => pdf.text(name, pad + i * fit.col + 5, top + 10));
      const extra = (height - 22 - y - fit.total) / fit.heights.length;
      fit.heights.forEach((min, w) => {
        const h = min + extra;
        for (let col = 0; col < 7; col++) {
          const idx = w * 7 + col, x = pad + col * fit.col, day = days[idx];
          const current = format(day,'yyyy-MM') === month;
          pdf.setFillColor(current ? "#ffffff" : "#f4f4f4"); pdf.setDrawColor(191, 199, 207); pdf.rect(x, y, fit.col, h, 'FD');
          if (!current) continue;
          pdf.setFont('helvetica','bold'); pdf.setFontSize(11); pdf.setTextColor(33,43,56); pdf.text(String(day.getDate()), x + 5, y + 13);
          let lineY = y + 26;
          pdf.setFont('helvetica','normal'); pdf.setFontSize(9);
          for (const lines of fit.cells[idx]) {
            pdf.setDrawColor(176,51,64);pdf.line(x+3,lineY-6,x+3,lineY+1);
            for (const line of lines) { pdf.setFont('helvetica', line.style); pdf.setTextColor(line.color); pdf.text(line.text,x+6,lineY); lineY += 10.5; }
            lineY += 4;
          }
        }
        y += h;
      });
      continue;
    }
    let frame = page(month), y = frame.top + 12;
    function dayHeading(label: string) {
      pdf.setFillColor(237,240,243);pdf.rect(pad,y-9,frame.width-pad*2,18,'F');
      pdf.setFont('helvetica','bold');pdf.setFontSize(11);pdf.setTextColor(32,43,58);pdf.text(label,pad+6,y+4);y+=25;
    }
    if (!monthRows.length) { pdf.setFontSize(11);pdf.text('No scheduled events this month.',pad,y+10); }
    for (let day = start; day <= end; day = addDays(day, 1)) {
      const events = on(dateKey(day));
      if (!events.length) continue;
      const label = format(day,'EEEE, MMMM d');
      if (y + 70 > frame.height - pad) {frame=page(month); y=frame.top+12;}
      dayHeading(label);
      for (const row of events) {
        pdf.setFont('helvetica','normal');pdf.setFontSize(11);
        const lines = entryLines(row, frame.width-pad*2-14);
        if (y + Math.min(lines.length * 14,100) > frame.height-pad) {frame=page(month);y=frame.top+12;dayHeading(label+' (continued)');}
        for (const line of lines) {
          if (y > frame.height-pad) {frame=page(month);y=frame.top+12;dayHeading(label+' (continued)');}
          pdf.setFont('helvetica',line.style);pdf.setFontSize(11);pdf.setTextColor(line.color);pdf.text(line.text,pad+6,y);y+=14;
        }
        y+=7;
      }
    }
  }
  if (!months.length) { const {top}=page('');pdf.setFontSize(12);pdf.text('No games scheduled.',pad,top+22); }
  return pdf;
}
