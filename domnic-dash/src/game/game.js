// STUB – wird vom Gameplay-Agenten ersetzt. API siehe ARCHITECTURE.md
import { bus } from '../core/events.js';
export function createGame(ctx) {
  const { pipeline, art, save } = ctx;
  const ball = art.createBall(save.data.equippedSkin);
  ball.object3d.position.set(0, 0.55, 0);
  pipeline.scene.add(ball.object3d);
  const game = {
    state: 'menu',
    startRun() { game.state = 'run'; bus.emit('game:state', { state: 'run' }); },
    pause() {}, resume() {}, revive() {}, declineRevive() {}, quitToMenu() { game.state = 'menu'; bus.emit('game:state', { state: 'menu' }); },
    setSkin(id) { ball.setSkin(id); },
    setMenuView() {},
    update(dt) { ball.update(dt, { speed: game.state === 'run' ? 24 : 0 }); pipeline.camera.lookAt(0, 1, -10); },
    debug: {},
  };
  return game;
}
