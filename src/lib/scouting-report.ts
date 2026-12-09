import { addSquadBranding, addSquadFooter } from './pdf-utils';
import { shareNativeFile } from './native-documents';
import { jsPDF } from 'jspdf';

type Row = { section: string; record: string; field: string; value: string };
export type ScoutingSection = { section: string; record?: string; fields: Record<string, unknown> };

export function scoutingRows(sections: ScoutingSection[]): Row[] {
  const rows: Row[] = [];
  for (const section of sections) {
    const append = (key: string, value: unknown) => {
      if (value == null || value === '') return;
      if (Array.isArray(value)) {
        value.forEach((item, i) => append(key + ' ' + (i + 1), item));
      } else if (typeof value === 'object') {
        if ('toDate' in value && typeof value.toDate === 'function') append(key, value.toDate().toISOString());
        else if (value instanceof Date) append(key, value.toISOString());
        else for (const [field, child] of Object.entries(value)) append(key + ' / ' + field, child);
      } else {
        const label = key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ');
        rows.push({ section: section.section, record: section.record || '', field: label[0].toUpperCase() + label.slice(1), value: String(value) });
      }
    };
    for (const [key, value] of Object.entries(section.fields)) {
      if (!['id', 'playerId', 'userId', 'evaluatorId', 'teamId', 'ownerUserId', 'updatedBy', 'createdBy'].includes(key)) append(key, value);
    }
  }
  return rows;
}

export function scoutingCsv(team: string, athlete: string, rows: Row[]) {
  const quote = (s: string) => '"' + (/^\s*[=+@-]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? "'" + s : s).replaceAll('"','""') + '"';
  return '\uFEFF' + [['Team','Athlete','Section','Season or record','Field','Value'], ...rows.map(r => [team, athlete, r.section, r.record, r.field, r.value])].map(row => row.map(quote).join(',')).join('\r\n');
}

export function scoutingPdf(team: string, athlete: string, rows: Row[]) {
  const doc = new jsPDF();
  const title = 'Athlete scouting report';
  const header = () => addSquadBranding(doc, title, team + '  /  ' + athlete);
  header();
  let y = 56;
  const space = (height: number) => {
    if (y + height <= 270) return;
    doc.addPage(); header(); y = 56;
  };
  let previous = '';
  for (const row of rows) {
    const group = [row.section, row.record].filter(Boolean).join('  /  ');
    if (group !== previous) {
      space(21); y += 3;
      doc.setFont('helvetica','bold'); doc.setFontSize(11); doc.setTextColor(170, 25, 35);
      for (const line of doc.splitTextToSize(group, 168)) { space(6); doc.text(line, 20, y); y += 5; }
      doc.setDrawColor(212, 212, 212); doc.line(20, y, 190, y); y += 6; previous = group;
    }
    doc.setFontSize(9); doc.setFont('helvetica','normal');
    const labels = doc.splitTextToSize(row.field, 52);
    const values = doc.splitTextToSize(row.value, 111);
    for (let i = 0; i < Math.max(labels.length, values.length); i++) {
      space(5); doc.setFontSize(9); doc.setFont('helvetica','normal'); doc.setTextColor(80,80,80);
      if (labels[i]) doc.text(labels[i], 20, y);
      doc.setTextColor(25,25,25); if (values[i]) doc.text(values[i], 78, y); y += 4.6;
    }
    y += 2;
  }
  for (let i = 1; i <= doc.getNumberOfPages(); i++) { doc.setPage(i); addSquadFooter(doc, team + ' / Athlete scouting report'); }
  return doc;
}

export function downloadScoutingReport(format: 'pdf' | 'csv', team: string, athlete: string, sections: ScoutingSection[]) {
  const rows = scoutingRows(sections);
  const filename = [team, athlete, 'Scouting report'].join(' - ').replace(/[/\\:*?"<>|]/g, '-');
  if (format === 'pdf') {
    const pdf = scoutingPdf(team, athlete, rows);
    if (!shareNativeFile(filename + '.pdf', new Uint8Array(pdf.output('arraybuffer')))) pdf.save(filename + '.pdf');
    return;
  }
  const csv = scoutingCsv(team, athlete, rows);
  if (shareNativeFile(filename + '.csv', csv)) return;
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = filename + '.csv'; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
