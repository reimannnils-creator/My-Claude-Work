// STUB – wird vom UI-Agenten ersetzt. API siehe ARCHITECTURE.md
export function createUI(root, ctx) {
  root.innerHTML = '<button id="stub-start" style="pointer-events:auto;position:absolute;left:50%;top:70%;transform:translateX(-50%);font-size:28px">START</button>';
  root.querySelector('#stub-start').onclick = () => { ctx.audio.unlock(); ctx.game.startRun({}); root.innerHTML = ''; };
  return { update() {} };
}
