import { jsPDF } from 'jspdf';
import { opposingTeamName, sheetRows, statsFilename, type Sheet } from './team-game-stats';
import { shareNativeFile } from './native-documents';

export async function downloadGamePdf(game: Sheet, team: string) {
  return downloadGamesPdf([game], team);
}

export async function downloadGamesPdf(games: Sheet[], team: string) {
  if (!games.length) throw new Error('No tracked games to export.');
  const doc = new jsPDF({orientation: 'landscape', unit: 'mm', format: 'letter'});
  const icon = new Image();
  icon.src = '/app-icon-192-v5.png';
  await icon.decode();
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const left = 13;
  const usable = width - 2 * left;
  let y = 0;
  const font = (size: number, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
  };
  games.forEach((game, index) => {
    if (index) doc.addPage();
    const opponent = opposingTeamName(game.opponent);
    const startPage = () => {
      doc.setFillColor('#13181d'); doc.rect(0, 0, width, 26, 'F');
      doc.addImage(icon, 'PNG', left, 4, 18, 18);
      doc.setTextColor('#ffffff'); font(17, true); doc.text('THE SQUAD', left + 22, 13);
      font(9); doc.text('GAME STATS REPORT', left + 22, 19);
      doc.text([game.sport, game.date].filter(Boolean).join('  /  '), width-left, 16, {align:'right'});
      doc.setFillColor('#c83a2b'); doc.rect(0, 26, width, 1, 'F');
      doc.setTextColor('#13181d'); y = 35;
    };
    startPage();
    const sides = game.isHome === false ? [true, false] : [false, true];
    const sideName = (away: boolean) => away ? opponent : team;
    const venue = (other: boolean) => game.isHome === undefined ? '' : other !== game.isHome ? 'Home' : 'Away';
    font(14,true);
    const labels = sides.map(other => doc.splitTextToSize(sideName(other), usable / 2 - 40) as string[]);
    const boxHeight = Math.max(25, 15 + 6 * Math.max(...labels.map(lines => lines.length)));
    sides.forEach((other,i) => {
      const x = left + i * usable / 2;
      doc.setFillColor('#eef1f3'); doc.rect(x,y,usable/2-1,boxHeight,'F');
      doc.setTextColor('#8c3026'); font(9,true); doc.text([game.finished ? 'FINAL' : 'IN PROGRESS',venue(other)].filter(Boolean).join('  /  '),x+4,y+7);
      doc.setTextColor('#13181d'); font(14,true); doc.text(labels[i],x+4,y+15);
      font(23,true); doc.text(String(other ? game.opponentScore : game.score),x+usable/2-6,y+16,{align:'right'});
    });
    y += boxHeight + 10;
    const rows = sheetRows(game);
    for (const other of sides) {
      const stats = game.counters.filter(c => !other || !c.custom);
      const players = rows.filter(r => r.opponent === other);
      if (!stats.length || !players.length) continue;
      // Repeat player names on each band so even a wide sport preset stays readable.
      for (let offset = 0; offset < stats.length; offset += 7) {
        const band = stats.slice(offset,offset+7);
        const nameWidth = 64;
        const cell = (usable-nameWidth)/band.length;
        font(10,true);
        const headers = band.map(c => doc.splitTextToSize(c.name,cell-4) as string[]);
        const headerHeight = 5 + Math.max(...headers.map(lines=>lines.length))*4.3;
        font(13,true);
        const title = doc.splitTextToSize([sideName(other),venue(other)].filter(Boolean).join('  /  '),usable) as string[];
        const titleHeight = title.length*5.5+2;
        const tableHead = () => {
          doc.setTextColor('#13181d'); font(13,true); doc.text(title,left,y+1); y+=titleHeight;
          doc.setFillColor('#29363d'); doc.rect(left,y,usable,headerHeight,'F');
          doc.setTextColor('#ffffff'); font(10,true); doc.text('Player',left+3,y+5);
          headers.forEach((lines,i)=>doc.text(lines,left+nameWidth+(i+0.5)*cell,y+5,{align:'center'}));
          y+=headerHeight;
        };
        if(y+titleHeight+headerHeight+12>height-13){doc.addPage();startPage();}
        tableHead();
        for(const [i,row] of players.entries()){
          font(10,row.team);
          const name = row.team ? 'Team total' : [row.jersey && '#'+row.jersey,other ? 'Opponent player' : row.name].filter(Boolean).join('  ');
          const lines = doc.splitTextToSize(name,nameWidth-6) as string[];
          const rowHeight = Math.max(8,4+lines.length*4.3);
          if(y+rowHeight>height-13){doc.addPage();startPage();tableHead();}
          doc.setFillColor(row.team?'#e7edf0':i%2?'#f5f6f7':'#ffffff');
          doc.rect(left,y,usable,rowHeight,'F'); doc.setTextColor('#13181d'); font(10,row.team);
          doc.text(lines,left+3,y+5.5);
          band.forEach((c,j)=>doc.text(row.team || c.scope==='player' ? String(row.values[c.id] || 0) : '—',left+nameWidth+(j+0.5)*cell,y+5.5,{align:'center'}));
          y+=rowHeight;
        }
        y+=9;
      }
    }
  });
  const pages=doc.getNumberOfPages();
  for(let page=1;page<=pages;page++){
    doc.setPage(page); font(8); doc.setTextColor('#53636d');
    doc.text('thesquad.pro',left,height-6); doc.text(page+' / '+pages,width-left,height-6,{align:'right'});
  }
  const filename=statsFilename(team, games.length === 1 ? games[0].date : games[0].date + '-to-' + games[games.length-1].date, games.length === 1 ? opposingTeamName(games[0].opponent) : '').replace(/\.csv$/,'-report.pdf');
  if(!shareNativeFile(filename,new Uint8Array(doc.output('arraybuffer')))) doc.save(filename);
}
