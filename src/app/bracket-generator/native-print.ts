import { jsPDF } from 'jspdf';
import { shareNativeFile } from '@/lib/native-documents';
import { formats, eliminationRounds, robinRound, type Format } from '@/lib/printable-bracket';

export async function printNativeBracket(names: string[], format: Format, landscape: boolean) {
  const pdf = new jsPDF({unit: 'pt', format: 'letter', orientation: landscape ? 'landscape' : 'portrait', compress: true});
  const response = await fetch('/logo-dark.png');
  if (!response.ok) throw new Error('The print logo could not load. Please try again.');
  const logo = new Uint8Array(await response.arrayBuffer());
  const image = pdf.getImageProperties(logo);
  const width = pdf.internal.pageSize.getWidth();
  const bottom = pdf.internal.pageSize.getHeight() - 32;
  let y = 0;
  function header() {
    pdf.addImage(logo, 'PNG', 32, 16, 80, 80 * image.height / image.width);
    pdf.setFont('helvetica', 'bold').setFontSize(15);
    pdf.text(formats[format] + ' · ' + names.length + ' teams', 125, 42);
    y = 80;
  }
  function space(height: number) {
    if (y + height > bottom) { pdf.addPage(); header(); }
  }
  header();
  const rounds = format === 'robin' ? [] : eliminationRounds(names, format === 'double');
  const count = format === 'robin' ? names.length - 1 + names.length % 2 : rounds.length;
  for (let i = 0; i < count; i++) {
    const round = rounds[i] ?? robinRound(names, i);
    space(80);
    pdf.setFont('helvetica', 'bold').setFontSize(12).text(round.title, 32, y);
    y += 20;
    for (const game of round.games) {
      pdf.setFont('helvetica','normal').setFontSize(10);
      const labels: string[][] = game.sides.map(side => pdf.splitTextToSize(side, width - 155));
      space(labels.reduce((height, lines) => height + lines.length * 13, 16));
      pdf.setFont('helvetica','normal').setFontSize(10).text('G' + game.number, 32, y);
      for (const lines of labels) {
        for (const line of lines) { space(13); pdf.setFont('helvetica','normal').setFontSize(10).text(line, 72, y); y += 13; }
        pdf.line(width - 65, y - 10, width - 32, y - 10);
      }
      y += 12;
    }
    y += 8;
  }
  shareNativeFile('The-Squad-bracket.pdf', new Uint8Array(pdf.output('arraybuffer')));
}
