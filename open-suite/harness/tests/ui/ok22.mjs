export const ok = {
    html: { html: '<h1>x</h1>' }, svg: { svg: '<svg viewBox="0 0 10 10"><rect width="5" height="5"/></svg>' }, markdown: { markdown: '# x' }, code: { language: 'js', filename: 'a.js', code: 'x' }, csv: { rows: [['a', 'b'], [1, 2]] }, json: { json: '{"a":1}' }, text: { text: 'x' },
    flow: { nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], edges: [{ from: 'a', to: 'b' }] }, calendar: { events: [{ title: 'T', start: '2026-12-24T18:00' }] }, contact: { contacts: [{ name: 'Lea' }] },
    doc: { blocks: [{ type: 'paragraph', text: 'x' }] }, sheet: { sheets: [{ name: 'A', cells: { A1: 'x' } }] }, slides: { slides: [{ elements: [{ type: 'text', x: 0, y: 0, w: 100, h: 50, text: 'x' }] }] },
    form: { title: 'F', questions: [{ type: 'short', title: 'Name' }] }, site: { name: 'S', pages: [{ title: 'Start', sections: [{ type: 'hero', title: 'x' }] }] }, board: { items: [{ type: 'note', x: 0, y: 0, text: 'x' }] },
    note: { sections: [{ name: 'A', pages: [{ title: 'T', body: 'x' }] }] }, graph: { type: 'column', rows: [['', 'S'], ['a', 1]] }, pic: { width: 100, height: 100, shapes: [{ type: 'rect', x: 0, y: 0, w: 10, h: 10, fill: '#fff' }] },
    vid: { scenes: [{ duration: 2, elements: [{ type: 'text', text: 'x' }] }] }, sound: { bpm: 100, tracks: [{ name: 'a', wave: 'sine', notes: [['C4', 0, 1]] }] }, icon: { icons: [{ name: 'a', paths: [{ d: 'M0 0L10 10' }] }] },
};
