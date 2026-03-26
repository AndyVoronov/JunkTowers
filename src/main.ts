import Phaser from 'phaser';
import { MenuScene } from './scenes/MenuScene';
import { GameScene } from './scenes/GameScene';
import { platform } from './platform';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.WEBGL,
  parent: document.body,
  width: 1280,
  height: 720,
  backgroundColor: '#1a0a02',
  pixelArt: false,
  scale: {
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  render: {
    preserveDrawingBuffer: true,
    antialias: true,
  },
  scene: [MenuScene, GameScene],
};

const game = new Phaser.Game(config);

(window as unknown as Record<string, unknown>).__PHASER_GAME__ = game;

// ── Platform SDK init ──
platform.init().then(() => {
  platform.gameReady();
}).catch(() => {
  platform.gameReady();
});
