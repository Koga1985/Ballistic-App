// Draws the range card table as a PNG, black on white, so it can be texted,
// printed from any app or kept in the phone's photos.

/**
 * @param {HTMLTableElement} table the range card table on screen
 * @param {{ title: string, lines: string[] }} head text above the table
 * @returns {Promise<Blob>}
 */
export function tableToPng(table, head) {
  const headers = [...table.querySelectorAll('thead tr:last-child th')].map((th) => th.innerText.replace(/\s+/g, ' ').trim());
  const rows = [...table.querySelectorAll('tbody tr')].map((tr) => ({
    cells: [...tr.children].map((td) => td.innerText.replace(/\s+/g, ' ').trim()),
    sub: tr.classList.contains('sub'),
    trans: tr.classList.contains('trans'),
    beyond: tr.classList.contains('beyond'),
  }));
  // Leave out columns that are empty in every row (such as "Your DOPE").
  const keep = headers.map((_, i) => rows.some((r) => r.cells[i] && r.cells[i] !== '–'));
  const cols = headers.filter((_, i) => keep[i]);
  const data = rows.map((r) => ({ ...r, cells: r.cells.filter((_, i) => keep[i]) }));

  const scale = 2;
  const pad = 24;
  const rowH = 30;
  const font = '15px system-ui, sans-serif';
  const bold = '600 15px system-ui, sans-serif';
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  g.font = bold;
  const widths = cols.map((h, i) => Math.max(g.measureText(h).width, ...data.map((r) => g.measureText(r.cells[i] || '').width)) + 22);
  const tableW = widths.reduce((a, b) => a + b, 0);
  g.font = '700 20px system-ui, sans-serif';
  const titleW = g.measureText(head.title).width;
  g.font = font;
  const lineW = Math.max(0, ...head.lines.map((l) => g.measureText(l).width));
  const w = Math.ceil(Math.max(tableW, titleW, lineW) + pad * 2);
  const top = pad + 28 + head.lines.length * 20 + 14;
  const h = Math.ceil(top + rowH * (data.length + 1) + pad + 20);
  c.width = w * scale;
  c.height = h * scale;
  g.scale(scale, scale);

  g.fillStyle = '#fff';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#000';
  g.textBaseline = 'middle';
  g.font = '700 20px system-ui, sans-serif';
  g.fillText(head.title, pad, pad + 10);
  g.font = font;
  g.fillStyle = '#333';
  head.lines.forEach((l, i) => g.fillText(l, pad, pad + 34 + i * 20));

  let y = top;
  g.fillStyle = '#e8e8e8';
  g.fillRect(pad, y, tableW, rowH);
  g.fillStyle = '#000';
  g.font = bold;
  let x = pad;
  cols.forEach((col, i) => {
    g.fillText(col, x + 10, y + rowH / 2);
    x += widths[i];
  });
  data.forEach((r, ri) => {
    y += rowH;
    if (r.sub || r.trans) {
      g.fillStyle = r.sub ? '#fde2df' : '#fdf0d5';
      g.fillRect(pad, y, tableW, rowH);
    } else if (ri % 2) {
      g.fillStyle = '#f6f6f6';
      g.fillRect(pad, y, tableW, rowH);
    }
    g.fillStyle = r.beyond ? '#999' : '#000';
    x = pad;
    r.cells.forEach((cell, i) => {
      g.font = i === 1 ? bold : font;
      g.fillText(cell, x + 10, y + rowH / 2);
      x += widths[i];
    });
    if (r.beyond) {
      g.strokeStyle = '#999';
      g.beginPath();
      g.moveTo(pad, y + rowH / 2);
      g.lineTo(pad + tableW, y + rowH / 2);
      g.stroke();
    }
  });
  g.strokeStyle = '#bbb';
  g.strokeRect(pad + 0.5, top + 0.5, tableW, rowH * (data.length + 1));
  g.font = '12px system-ui, sans-serif';
  g.fillStyle = '#666';
  const legend = [
    data.some((r) => r.trans) && 'shaded yellow: transonic',
    data.some((r) => r.sub) && 'shaded red: subsonic',
    data.some((r) => r.beyond) && 'struck through: past your ethical limit',
  ]
    .filter(Boolean)
    .join(' · ');
  g.fillText(legend || `Made ${new Date().toLocaleDateString()}`, pad, h - pad + 4);
  return new Promise((resolve) => c.toBlob(resolve, 'image/png'));
}
