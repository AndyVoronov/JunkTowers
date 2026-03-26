import Phaser from 'phaser';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super({ key: 'MenuScene' });
  }

  create(): void {
    const W = this.scale.width;
    const H = this.scale.height;
    const cx = W / 2;

    // Background — dark orky atmosphere
    const bg = this.add.graphics();
    bg.fillStyle(0x1a0a02, 1);
    bg.fillRect(0, 0, W, H);

    // Subtle grid lines (metal floor)
    bg.lineStyle(1, 0x2a1a0a, 0.3);
    for (let x = 0; x < W; x += 40) {
      bg.lineBetween(x, 0, x, H);
    }
    for (let y = 0; y < H; y += 40) {
      bg.lineBetween(0, y, W, y);
    }

    // Title
    this.add.text(cx, 140, 'JUNK TOWERS', {
      fontFamily: 'monospace',
      fontSize: '48px',
      color: '#ff6633',
      fontStyle: 'bold',
      letterSpacing: 8,
    }).setOrigin(0.5).setDepth(2);

    // Subtitle
    this.add.text(cx, 195, 'БАШНИ ИЗ МУСОРА', {
      fontFamily: 'monospace',
      fontSize: '16px',
      color: '#aa8855',
      letterSpacing: 6,
    }).setOrigin(0.5).setDepth(2);

    // Tagline
    this.add.text(cx, 230, 'Лови обломки. Строй башни. Кричи WAAAGH!', {
      fontFamily: 'monospace',
      fontSize: '13px',
      color: '#665533',
    }).setOrigin(0.5).setDepth(2);

    // ── Buttons ──
    const buttons = [
      { label: 'WAAAGH!', y: 320, action: () => this.scene.start('GameScene') },
      { label: 'КАК ИГРАТЬ', y: 385, action: () => { /* tutorial */ } },
    ];

    for (const btn of buttons) {
      const bw = 260;
      const bh = 48;
      const bx = cx - bw / 2;
      const by = btn.y;

      const btnBg = this.add.graphics().setDepth(3);
      this.drawButton(btnBg, bx, by, bw, bh, false);

      const txt = this.add.text(cx, by + bh / 2, btn.label, {
        fontFamily: 'monospace',
        fontSize: '16px',
        color: '#ddaa77',
        letterSpacing: 4,
      }).setOrigin(0.5).setDepth(4);

      const zone = this.add.zone(cx, by + bh / 2, bw, bh)
        .setInteractive({ useHandCursor: true })
        .setDepth(5);

      zone.on('pointerover', () => {
        this.drawButton(btnBg, bx, by, bw, bh, true);
        txt.setColor('#ff8844');
      });
      zone.on('pointerout', () => {
        this.drawButton(btnBg, bx, by, bw, bh, false);
        txt.setColor('#ddaa77');
      });
      zone.on('pointerdown', btn.action);
    }

    // Controls info
    const ctrlY = 480;
    this.add.text(cx, ctrlY, 'УПРАВЛЕНИЕ', {
      fontFamily: 'monospace', fontSize: '11px', color: '#443322', letterSpacing: 4,
    }).setOrigin(0.5).setDepth(2);

    const controls = [
      'WASD / Стрелки — двигать орка',
      'Авто-ловля деталей при касании',
      'Клик — поставить башню',
      'Пробел — WAAAGH!',
    ];
    controls.forEach((line, i) => {
      this.add.text(cx, ctrlY + 22 + i * 18, line, {
        fontFamily: 'monospace', fontSize: '12px', color: '#554433',
      }).setOrigin(0.5).setDepth(2);
    });

    // Version
    this.add.text(cx, H - 20, 'v0.1.0 — Ork Mekboy Industries', {
      fontFamily: 'monospace', fontSize: '10px', color: '#332211',
    }).setOrigin(0.5).setDepth(2);
  }

  private drawButton(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, hover: boolean): void {
    g.clear();
    g.fillStyle(hover ? 0x3a1a08 : 0x2a1206, 0.9);
    g.fillRoundedRect(x, y, w, h, 8);
    g.lineStyle(hover ? 2 : 1, hover ? 0xff6633 : 0x553311, hover ? 0.8 : 0.5);
    g.strokeRoundedRect(x, y, w, h, 8);
    // Top highlight
    if (hover) {
      g.fillStyle(0xff6633, 0.1);
      g.fillRect(x + 2, y + 2, w - 4, 1);
    }
  }
}
