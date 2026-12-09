import { formattedDrillSections } from './drill-format';
import type { GoalLine } from './practice-goal';
import { jsPDF } from 'jspdf';
import { addSquadFooter } from './pdf-utils';
import { coachingNotes, drillSections, seasonPractice } from './season-practice';
import type { PracticeReaderDrill } from '@/components/practice/PracticeMedia';
import type { PracticeTemplate } from '@/components/providers/team-provider';

export function practicePlanPdf(plan: PracticeTemplate, drills: PracticeReaderDrill[], team: string) {
  return buildPracticePdf(plan, drills, team, false);
}

export function practiceDrillPdf(drill: PracticeReaderDrill, team: string) {
  return buildPracticePdf({ id: drill.id, title: drill.title || 'Drill', description: '', drillIds: [drill.id] }, [drill], team, true);
}

function buildPracticePdf(plan: Pick<PracticeTemplate, 'id' | 'title' | 'description' | 'drillIds' | 'formattedGoal'>, drills: PracticeReaderDrill[], team: string, singleDrill: boolean) {
  const pdf = new jsPDF({ format: 'letter', unit: 'mm', compress: true });
  const width = pdf.internal.pageSize.getWidth();
  const margin = 15;
  const full = width - 2 * margin;
  const bottom = pdf.internal.pageSize.getHeight() - 22;
  const ids = plan.drillIds || [];
  const season = seasonPractice(plan.id, plan.description || '', ids);
  let y = 0;
  let x = margin;
  let column = full;
  function header() {
    pdf.setFillColor(15, 23, 42);
    pdf.rect(0, 0, width, 18, 'F');
    pdf.setFillColor(201, 35, 54);
    pdf.rect(0, 18, width, 1.3, 'F');
    pdf.setTextColor(255);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10);
    pdf.text(team, margin, 11, { maxWidth: full - 55 });
    const brand = season || (singleDrill && plan.id.startsWith('bn-drill-')) ? 'BASELINE NORTH' : 'THE SQUAD';
    pdf.text(brand + (singleDrill ? '   /   DRILL' : '   /   PRACTICE'), width-margin, 11, {align:'right'});
    y = 30;
  }
  function paragraph(value: string, size = 11, bold = false) {
    const style = () => {
      pdf.setFont('helvetica', bold ? 'bold' : 'normal');
      pdf.setFontSize(size);
      pdf.setTextColor(25, 35, 50);
    };
    style();
    const lines: string[] = pdf.splitTextToSize(value.replace(/[ʼ’]/g, "'").replace(/‑/g, '-'), column);
    for (const line of lines) {
      if (y > bottom) { pdf.addPage(); header(); style(); }
      pdf.text(line, x, y);
      y += size * 0.43;
    }
    y += 2;
  }
  function section(title: string, value: string) {
    if (!value) return;
    if (y > bottom - 15) { pdf.addPage(); header(); }
    paragraph(title, 10, true);
    paragraph(value);
  }
  function formattedSection(title: string, fallback: string, lines?: GoalLine[]) {
    if (!lines?.length) { section(title, fallback); return; }
    paragraph(title, 10, true);
    for (const line of lines) {
      const left = x + (line.bullet ? 5 : 0);
      let cursor = left;
      if (y > bottom) { pdf.addPage(); header(); }
      if (line.bullet) { pdf.setFillColor(25,35,50); pdf.circle(x + 1, y - 1, 0.7, 'F'); }
      for (const run of line.runs) {
        const style = run.bold ? (run.italic ? 'bolditalic' : 'bold') : (run.italic ? 'italic' : 'normal');
        for (const word of run.text.match(/\s+|\S+/g) || []) {
          pdf.setFont('helvetica', style);
          pdf.setFontSize(11);
          const widthAvailable = x + column - left;
          const chunks: string[] = pdf.getTextWidth(word) > widthAvailable ? pdf.splitTextToSize(word, widthAvailable) : [word];
          for (const chunk of chunks) {
            const length = pdf.getTextWidth(chunk);
            if (cursor + length > x + column) { cursor = left; y += 5; }
            if (y > bottom) { pdf.addPage(); header(); pdf.setFont('helvetica', style); pdf.setFontSize(11); }
            if (cursor === left && !chunk.trim()) continue;
            pdf.setTextColor(25,35,50);
            pdf.text(chunk,cursor,y);
            if (run.underline) { pdf.setDrawColor(25,35,50); pdf.setLineWidth(0.2); pdf.line(cursor,y+0.6,cursor+length,y+0.6); }
            cursor += length;
          }
        }
      }
      y += 5;
    }
    y += 2;
  }
  if (!singleDrill) {
    header();
    paragraph(plan.title, 22, true);
    if (season) {
      paragraph(`${season.theme}   /   ${season.minutes} minutes   /   ${ids.length} drills`, 12);
      formattedSection('Practice objective', season.objective, plan.formattedGoal);
      section('Session cue', season.cue);
      paragraph('Practice timeline', 16, true);
      for (const block of season.blocks) paragraph(`${block.start}–${block.end} min     ${block.title}`, 11);
    } else {
      formattedSection('Practice objective', plan.description || '', plan.formattedGoal);
      paragraph('Drill sequence', 16, true);
      ids.forEach((id,i) => paragraph(`${i+1}.  ${drills.find(d => d.id === id)?.title || 'Unavailable drill'}`));
    }
  }
  ids.forEach((id,i) => {
    if (!singleDrill) pdf.addPage();
    header(); x = margin; column = full;
    const drill = drills.find(d => d.id === id);
    const block = season?.blocks[i];
    if (singleDrill) paragraph([drill?.category, drill?.estimatedTime].filter(Boolean).join('   /   '), 10);
    else paragraph(`DRILL ${i+1} OF ${ids.length}   /   ${block ? block.minutes+' min' : drill?.estimatedTime || ''}`, 10);
    paragraph(drill?.title || block?.title || 'Unavailable drill', 18, true);
    if (!drill) { paragraph('This drill is unavailable in the team playbook.'); return; }
    if (block) paragraph(block.cue, 11);
    const start = y + 1;
    const parts = drillSections(drill.description || '');
    const rich = formattedDrillSections(drill.formattedInstructions);
    column = 65;
    if (drill.coverImageUrl && /^data:image\/(png|jpeg);base64,/i.test(drill.coverImageUrl)) {
      const image = pdf.getImageProperties(drill.coverImageUrl);
      const scale = Math.min(column/image.width, 66/image.height);
      pdf.addImage(drill.coverImageUrl, image.fileType, x, y, image.width*scale, image.height*scale, id);
      y += image.height*scale + 7;
    } else if (/^https:\/\//i.test(drill.coverImageUrl || '')) {
      pdf.textWithLink('Open drill diagram', x,y,{url:drill.coverImageUrl!}); y += 9;
    }
    if (parts) { formattedSection('Equipment', parts.equipment, rich?.equipment); formattedSection('Set up', parts.setup, rich?.setup); }
    const video = drill.videoUrl || drill.url;
    if (video && /^https:\/\//i.test(video)) pdf.textWithLink('Open drill video', x,y,{url:video});
    x = margin + 73; column = full - 73; y = start;
    if (parts) {
      if (rich) formattedSection('Run the drill', '', rich.steps);
      else {
      paragraph('Run the drill', 14, true);
      parts.steps.forEach((step,n) => paragraph(`${n+1}.  ${step}`,10));
      }
      formattedSection('What to watch', parts.points.join('\n'), rich?.points);
      section('Coach the next rep', coachingNotes[id.replace(/^bn-drill-/, '')] || '');
      formattedSection('Progression', parts.progression, rich?.progression);
    } else formattedSection('Instructions', drill.description || 'No written instructions.', drill.formattedInstructions);
  });
  for (let page=1; page<=pdf.getNumberOfPages();page++) {
    pdf.setPage(page);
    addSquadFooter(pdf, team + '  /  ' + plan.title);
  }
  return pdf;
}
