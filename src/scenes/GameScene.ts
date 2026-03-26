import Phaser from 'phaser';
import { DEBRIS_CONFIG, DEBRIS_CONFIG as DC, DebrisType, ENEMY_CONFIG, EnemyType, TOWER_DEBRIS_MAP, TowerType, DEFAULT_CONFIG, type GameConfig } from '../config';
import { platform } from '../platform';

// ── Simple data classes ──

interface Debris {
  type: DebrisType;
  x: number;
  y: number;
  vy: number;
  width: number;
  height: number;
  active: boolean;
  caught: boolean;
}

interface Tower {
  type: TowerType;
  gridX: number;
  gridY: number;
  range: number;
  damage: number;
  fireRate: number;
  lastFire: number;
  graphics: Phaser.GameObjects.Graphics;
  special?: string;
}

interface Enemy {
  type: EnemyType;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  active: boolean;
  slowed: boolean;
  slowTimer: number;
  graphics: Phaser.GameObjects.Graphics;
  hpBar: Phaser.GameObjects.Graphics;
}

interface Projectile {
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  speed: number;
  damage: number;
  active: boolean;
  aoe: boolean;
  color: number;
}

interface BuildSlot {
  gridX: number;
  gridY: number;
  worldX: number;
  worldY: number;
  occupied: boolean;
  tower: Tower | null;
  graphics: Phaser.GameObjects.Graphics;
}

// ── Game Scene ──

export class GameScene extends Phaser.Scene {
  private config!: GameConfig;

  // Player (Ork)
  private ork!: {
    x: number;
    y: number;
    speed: number;
    width: number;
    height: number;
    caughtDebris: DebrisType | null;
    graphics: Phaser.GameObjects.Graphics;
    label: Phaser.GameObjects.Text;
  };

  // Input
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: { W: Phaser.Input.Keyboard.Key; A: Phaser.Input.Keyboard.Key; S: Phaser.Input.Keyboard.Key; D: Phaser.Input.Keyboard.Key };

  // Game state
  private gameActive = false;
  private paused = false;
  private wave = 0;
  private maxWave = 0;
  private waveTimer = 0;
  private waveSpawnTimer = 0;
  private enemiesThisWave = 0;
  private enemiesSpawned = 0;
  private betweenWaves = true;
  private betweenWaveTimer = 0;

  // WAAAGH!
  private waaaghEnergy = 0;
  private waaaghActive = false;
  private waaaghTimer = 0;
  private readonly WAAAGH_MAX = 100;
  private readonly WAAAGH_DURATION = 10000;
  private readonly WAAAGH_MULT = 2;

  // Teef (currency)
  private teef = 0;

  // Collections
  private debris: Debris[] = [];
  private towers: Tower[] = [];
  private enemies: Enemy[] = [];
  private projectiles: Projectile[] = [];
  private buildSlots: BuildSlot[] = [];
  private particles: { x: number; y: number; vx: number; vy: number; life: number; color: number; size: number }[] = [];

  // Breach
  private breachX = 0;
  private breachWidth = 300;

  // Debris spawn
  private debrisTimer = 0;
  private readonly DEBRIS_INTERVAL = 2000; // ms between debris spawns

  // Base
  private baseX = 0;
  private baseY = 0;
  private baseHP = 100;
  private baseMaxHP = 100;

  // HUD
  private hudTexts: Phaser.GameObjects.Text[] = [];

  // Build mode
  private placingTower = false;

  // Sound
  private soundMuted = false;

  // Graphics layers
  private bgLayer!: Phaser.GameObjects.Graphics;
  private breachLayer!: Phaser.GameObjects.Graphics;
  private towerLayer!: Phaser.GameObjects.Graphics;
  private enemyLayer!: Phaser.GameObjects.Graphics;
  private projectileLayer!: Phaser.GameObjects.Graphics;
  private particleLayer!: Phaser.GameObjects.Graphics;
  private hudLayer!: Phaser.GameObjects.Graphics;

  // Pause
  private pauseElements: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super({ key: 'GameScene' });
  }

  init(data?: { config?: GameConfig }): void {
    this.config = data?.config ? { ...DEFAULT_CONFIG, ...data.config } : { ...DEFAULT_CONFIG };
    this.maxWave = this.config.maxWave;
    this.wave = 0;
    this.waaaghEnergy = 0;
    this.waaaghActive = false;
    this.teef = 0;
    this.baseHP = this.baseMaxHP;
    this.gameActive = true;
    this.paused = false;
    this.betweenWaves = true;
    this.betweenWaveTimer = 3000;
    this.debris = [];
    this.towers = [];
    this.enemies = [];
    this.projectiles = [];
    this.particles = [];
  }

  create(): void {
    const W = this.scale.width;
    const H = this.scale.height;

    // Graphics layers
    this.bgLayer = this.add.graphics().setDepth(0);
    this.breachLayer = this.add.graphics().setDepth(1);
    this.towerLayer = this.add.graphics().setDepth(2);
    this.enemyLayer = this.add.graphics().setDepth(3);
    this.projectileLayer = this.add.graphics().setDepth(4);
    this.particleLayer = this.add.graphics().setDepth(5);
    this.hudLayer = this.add.graphics().setDepth(10);

    // Layout
    this.breachX = W / 2;
    this.baseX = W / 2;
    this.baseY = H - 60;

    // Draw background
    this.drawBackground(W, H);

    // Draw breach
    this.drawBreach();

    // Draw base
    this.drawBase();

    // Create build slots
    this.createBuildSlots();

    // Create Ork
    this.createOrk();

    // Input
    this.cursors = this.input.keyboard!.createCursorKeys();
    this.wasd = {
      W: this.input.keyboard!.addKey('W'),
      A: this.input.keyboard!.addKey('A'),
      S: this.input.keyboard!.addKey('S'),
      D: this.input.keyboard!.addKey('D'),
    };

    // Keyboard
    this.input.keyboard!.on('keydown-ESC', () => {
      if (!this.gameActive) return;
      this.togglePause();
    });
    this.input.keyboard!.on('keydown-SPACE', () => {
      if (!this.gameActive || this.paused) return;
      this.activateWaaagh();
    });

    // Pointer — click to place tower
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!this.gameActive || this.paused) return;
      this.tryPlaceTower(pointer.x, pointer.y);
    });

    // HUD
    this.createHUD(W, H);

    // Platform: gameplay started
    platform.gameplayStart();
  }

  // ── Drawing ──

  private drawBackground(W: number, H: number): void {
    const g = this.bgLayer;

    // Dark space background
    g.fillStyle(0x0a0504, 1);
    g.fillRect(0, 0, W, H);

    // Floor grid (metal plates)
    g.lineStyle(1, 0x1a1008, 0.4);
    for (let x = 0; x < W; x += 40) {
      g.lineBetween(x, 0, x, H);
    }
    for (let y = 0; y < H; y += 40) {
      g.lineBetween(0, y, W, y);
    }

    // Subtle noise dots
    for (let i = 0; i < 100; i++) {
      g.fillStyle(0x221808, 0.3 + Math.random() * 0.3);
      g.fillRect(Math.random() * W, Math.random() * H, 1, 1);
    }
  }

  private drawBreach(): void {
    // Breach at top center — ripped metal edge
    const g = this.breachLayer;
    const cx = this.breachX;
    const w = this.breachWidth;
    const top = 0;

    // Metal edges (jagged)
    g.fillStyle(0x555566, 0.8);
    // Left edge
    g.fillTriangle(cx - w / 2 - 20, top, cx - w / 2, top + 40, cx - w / 2 - 10, top + 20);
    g.fillTriangle(cx - w / 2 - 10, top, cx - w / 2, top + 40, cx - w / 2 + 5, top + 10);
    // Right edge
    g.fillTriangle(cx + w / 2 + 20, top, cx + w / 2, top + 40, cx + w / 2 + 10, top + 20);
    g.fillTriangle(cx + w / 2 + 10, top, cx + w / 2, top + 40, cx + w / 2 - 5, top + 10);

    // Glow inside breach (void of space)
    g.fillStyle(0x110022, 0.6);
    g.fillRect(cx - w / 2, top, w, 50);
    g.fillStyle(0x220044, 0.3);
    g.fillRect(cx - w / 2 + 10, top, w - 20, 30);

    // Sparks (static decoration)
    for (let i = 0; i < 6; i++) {
      const sx = cx - w / 2 + Math.random() * w;
      const sy = 5 + Math.random() * 35;
      g.fillStyle(0xffaa33, 0.4 + Math.random() * 0.4);
      g.fillCircle(sx, sy, 1 + Math.random() * 2);
    }
  }

  private drawBase(): void {
    const g = this.bgLayer;
    const bx = this.baseX;
    const by = this.baseY;

    // Platform
    g.fillStyle(0x3a2a1a, 0.9);
    g.fillRoundedRect(bx - 120, by - 15, 240, 30, 4);

    // Metal edges
    g.lineStyle(2, 0x664422, 0.6);
    g.strokeRoundedRect(bx - 120, by - 15, 240, 30, 4);

    // Bolts
    for (let i = -100; i <= 100; i += 50) {
      g.fillStyle(0x887744, 0.5);
      g.fillCircle(bx + i, by, 3);
    }

    // Label
    this.add.text(bx, by + 2, 'ORK BASE', {
      fontFamily: 'monospace', fontSize: '10px', color: '#887744', letterSpacing: 2,
    }).setOrigin(0.5).setDepth(11);

    // HP bar background
    g.fillStyle(0x1a0a02, 0.8);
    g.fillRect(bx - 100, by + 20, 200, 8);
  }

  private createBuildSlots(): void {
    // Build slots arranged in an arc around the base
    const cx = this.baseX;
    const cy = this.baseY;
    const radius = 140;

    for (let i = 0; i < this.config.buildSlots; i++) {
      const angle = Math.PI + (Math.PI / (this.config.buildSlots + 1)) * (i + 1);
      const gx = cx + Math.cos(angle) * radius;
      const gy = cy + Math.sin(angle) * radius;

      const g = this.add.graphics().setDepth(2);
      this.drawSlot(g, gx, gy, false, false);

      this.buildSlots.push({
        gridX: i,
        gridY: 0,
        worldX: gx,
        worldY: gy,
        occupied: false,
        tower: null,
        graphics: g,
      });
    }
  }

  private drawSlot(g: Phaser.GameObjects.Graphics, x: number, y: number, hover: boolean, occupied: boolean): void {
    g.clear();
    if (occupied) {
      // Occupied slot — filled background
      g.fillStyle(0x2a1a0a, 0.4);
      g.fillRoundedRect(x - 18, y - 18, 36, 36, 4);
    } else {
      // Empty slot — dashed outline
      g.lineStyle(1.5, hover ? 0xff6633 : 0x443322, hover ? 0.7 : 0.4);
      g.strokeRoundedRect(x - 18, y - 18, 36, 36, 4);

      // Plus icon
      if (!hover) {
        g.lineStyle(1, 0x332211, 0.5);
        g.lineBetween(x - 6, y, x + 6, y);
        g.lineBetween(x, y - 6, x, y + 6);
      }
    }
  }

  private createOrk(): void {
    const g = this.add.graphics().setDepth(6);

    // Draw ork (simple but characterful)
    const orkDraw = (x: number, y: number) => {
      g.clear();
      // Body (big, green)
      g.fillStyle(0x448833, 1);
      g.fillRoundedRect(x - 14, y - 12, 28, 24, 4);
      // Head
      g.fillStyle(0x55aa44, 1);
      g.fillCircle(x, y - 18, 10);
      // Eyes (red, mean)
      g.fillStyle(0xff2200, 1);
      g.fillCircle(x - 4, y - 19, 2);
      g.fillCircle(x + 4, y - 19, 2);
      // Jaw (protruding lower jaw — orky)
      g.fillStyle(0x448833, 1);
      g.fillRect(x - 6, y - 14, 12, 4);
      // Teeth
      g.fillStyle(0xddddcc, 1);
      for (let t = -4; t <= 4; t += 2) {
        g.fillTriangle(x + t, y - 14, x + t + 1, y - 14, x + t + 0.5, y - 11);
      }
      // Arms
      g.fillStyle(0x448833, 1);
      g.fillRect(x - 18, y - 8, 6, 14);
      g.fillRect(x + 12, y - 8, 6, 14);
      // Hands
      g.fillStyle(0x55aa44, 1);
      g.fillCircle(x - 15, y + 6, 4);
      g.fillCircle(x + 15, y + 6, 4);
    };

    this.ork = {
      x: this.baseX,
      y: this.baseY - 80,
      speed: 200,
      width: 28,
      height: 36,
      caughtDebris: null,
      graphics: g,
      label: this.add.text(0, 0, '', {
        fontFamily: 'monospace', fontSize: '9px', color: '#ffaa33',
      }).setOrigin(0.5).setDepth(7),
    };

    orkDraw(this.ork.x, this.ork.y);
  }

  private createHUD(W: number, _H: number): void {
    const g = this.hudLayer;

    // Top HUD panel
    g.fillStyle(0x1a0a02, 0.85);
    g.fillRoundedRect(8, 8, 400, 44, 6);
    g.lineStyle(1, 0x443322, 0.4);
    g.strokeRoundedRect(8, 8, 400, 44, 6);

    // Wave
    const waveText = this.add.text(24, 22, 'Волна: 0/' + this.maxWave, {
      fontFamily: 'monospace', fontSize: '14px', color: '#ddaa77',
    }).setDepth(11);
    this.hudTexts.push(waveText);

    // Teef
    const teefText = this.add.text(180, 22, '☂ 0', {
      fontFamily: 'monospace', fontSize: '14px', color: '#ffdd33',
    }).setDepth(11);
    this.hudTexts.push(teefText);

    // WAAAGH bar
    const waaaghX = 280;
    const waaaghY = 16;
    g.fillStyle(0x1a0a02, 0.8);
    g.fillRect(waaaghX, waaaghY, 110, 12);
    g.lineStyle(1, 0x442211, 0.4);
    g.strokeRect(waaaghX, waaaghY, 110, 12);

    this.add.text(waaaghX, waaaghY - 2, 'WAAAGH!', {
      fontFamily: 'monospace', fontSize: '9px', color: '#663322',
    }).setDepth(11);

    const waaaghText = this.add.text(waaaghX + 55, waaaghY + 6, '0%', {
      fontFamily: 'monospace', fontSize: '9px', color: '#ff6633',
    }).setOrigin(0.5).setDepth(11);
    this.hudTexts.push(waaaghText);

    // Debris in hand
    const handText = this.add.text(W - 16, 22, '', {
      fontFamily: 'monospace', fontSize: '13px', color: '#aaaaaa',
    }).setOrigin(1, 0).setDepth(11);
    this.hudTexts.push(handText);

    // Base HP bar
    const hpText = this.add.text(this.baseX, this.baseY + 34, '', {
      fontFamily: 'monospace', fontSize: '10px', color: '#887744',
    }).setOrigin(0.5).setDepth(11);
    this.hudTexts.push(hpText);

    // Between waves text
    const waveAnnounce = this.add.text(W / 2, 120, '', {
      fontFamily: 'monospace', fontSize: '24px', color: '#ff6633', fontStyle: 'bold',
    }).setOrigin(0.5).setDepth(11).setAlpha(0);
    this.hudTexts.push(waveAnnounce);

    // ── Sound toggle button (top-right) ──
    const soundBtn = this.add.text(W - 16, 52, '🔊', {
      fontSize: '20px',
    }).setOrigin(1, 0).setDepth(11).setInteractive({ useHandCursor: true });
    soundBtn.on('pointerdown', () => {
      this.soundMuted = !this.soundMuted;
      this.sound.mute = this.soundMuted;
      soundBtn.setText(this.soundMuted ? '🔇' : '🔊');
    });
    this.hudTexts.push(soundBtn as any);

    // ── Rewarded ad button (watch ad for teef) ──
    const rewardBtn = this.add.text(W - 16, 76, '📺 Реклама → +50☂', {
      fontFamily: 'monospace', fontSize: '11px', color: '#886633',
    }).setOrigin(1, 0).setDepth(11).setInteractive({ useHandCursor: true });
    rewardBtn.on('pointerover', () => { rewardBtn.setColor('#ffaa33'); });
    rewardBtn.on('pointerout', () => { rewardBtn.setColor('#886633'); });
    rewardBtn.on('pointerdown', async () => {
      if (!this.gameActive || this.paused) return;
      this.paused = true;
      const shown = await platform.showRewarded(
        () => {
          this.teef += 50;
          this.addWaaagh(10);
          this.spawnParticles(this.ork.x, this.ork.y, 0xffdd33, 12);
        },
        () => {
          this.paused = false;
          this.clearPauseOverlay();
        },
      );
      if (!shown) {
        this.paused = false;
      }
    });
    this.hudTexts.push(rewardBtn as any);
  }

  // ── Update ──

  update(_time: number, delta: number): void {
    if (!this.gameActive || this.paused) return;

    // Between waves countdown
    if (this.betweenWaves) {
      this.betweenWaveTimer -= delta;
      if (this.betweenWaveTimer <= 0) {
        this.wave++;
        this.startWave();
      }
      this.updateHUD();
      return;
    }

    // Player movement
    this.updateOrkMovement(delta);

    // Spawn debris
    this.updateDebrisSpawning(delta);

    // Update falling debris
    this.updateDebris(delta);

    // Check debris catch
    this.checkDebrisCatch();

    // Spawn enemies
    this.updateEnemySpawning(delta);

    // Update enemies
    this.updateEnemies(delta);

    // Update towers
    this.updateTowers(_time);

    // Update projectiles
    this.updateProjectiles(delta);

    // Update particles
    this.updateParticles(delta);

    // WAAAGH timer
    if (this.waaaghActive) {
      this.waaaghTimer -= delta;
      if (this.waaaghTimer <= 0) {
        this.waaaghActive = false;
      }
    }

    // WAAAGH decay
    if (!this.waaaghActive && this.waaaghEnergy > 0) {
      this.waaaghEnergy = Math.max(0, this.waaaghEnergy - 0.5 * (delta / 1000));
    }

    // Check wave complete
    this.checkWaveComplete();

    // Check game over
    if (this.baseHP <= 0) {
      this.gameOver(false);
      return;
    }

    // Render dynamic elements
    this.renderDebris();
    this.renderEnemies();
    this.renderProjectiles();
    this.renderParticles();
    this.renderBaseHP();
    this.renderOrkCarrying();
    this.renderWaaaghBar();
    this.updateHUD();
  }

  // ── Ork Movement ──

  private updateOrkMovement(delta: number): void {
    let dx = 0;
    let dy = 0;

    if (this.cursors.left.isDown || this.wasd.A.isDown) dx = -1;
    if (this.cursors.right.isDown || this.wasd.D.isDown) dx = 1;
    if (this.cursors.up.isDown || this.wasd.W.isDown) dy = -1;
    if (this.cursors.down.isDown || this.wasd.S.isDown) dy = 1;

    if (dx !== 0 && dy !== 0) {
      dx *= 0.707;
      dy *= 0.707;
    }

    const spd = this.ork.speed * (delta / 1000);
    this.ork.x = Phaser.Math.Clamp(this.ork.x + dx * spd, 20, this.scale.width - 20);
    this.ork.y = Phaser.Math.Clamp(this.ork.y + dy * spd, 50, this.scale.height - 30);

    // Redraw
    this.drawOrkSprite();
  }

  private drawOrkSprite(): void {
    const g = this.ork.graphics;
    const x = this.ork.x;
    const y = this.ork.y;

    g.clear();

    // Body
    g.fillStyle(0x448833, 1);
    g.fillRoundedRect(x - 14, y - 12, 28, 24, 4);

    // Head
    g.fillStyle(0x55aa44, 1);
    g.fillCircle(x, y - 18, 10);

    // Eyes
    g.fillStyle(this.waaaghActive ? 0xff0000 : 0xff2200, 1);
    g.fillCircle(x - 4, y - 19, 2);
    g.fillCircle(x + 4, y - 19, 2);

    // WAAAGH glow
    if (this.waaaghActive) {
      g.fillStyle(0xff0000, 0.2);
      g.fillCircle(x, y, 25);
    }

    // Jaw + teeth
    g.fillStyle(0x448833, 1);
    g.fillRect(x - 6, y - 14, 12, 4);
    g.fillStyle(0xddddcc, 1);
    for (let t = -4; t <= 4; t += 2) {
      g.fillTriangle(x + t, y - 14, x + t + 1, y - 14, x + t + 0.5, y - 11);
    }

    // Arms
    g.fillStyle(0x448833, 1);
    g.fillRect(x - 18, y - 8, 6, 14);
    g.fillRect(x + 12, y - 8, 6, 14);
    g.fillStyle(0x55aa44, 1);
    g.fillCircle(x - 15, y + 6, 4);
    g.fillCircle(x + 15, y + 6, 4);

    // Caught debris indicator
    if (this.ork.caughtDebris) {
      const dc = DC[this.ork.caughtDebris];
      g.fillStyle(dc.color, 0.8);
      g.fillRoundedRect(x - 8, y + 12, 16, 8, 2);
      g.lineStyle(1, 0xffffff, 0.3);
      g.strokeRoundedRect(x - 8, y + 12, 16, 8, 2);
    }
  }

  // ── Debris ──

  private updateDebrisSpawning(delta: number): void {
    this.debrisTimer += delta;
    if (this.debrisTimer >= this.DEBRIS_INTERVAL) {
      this.debrisTimer = 0;
      this.spawnDebris();
    }
  }

  private spawnDebris(): void {
    const types = Object.values(DebrisType);
    const type = types[Math.floor(Math.random() * types.length)] as DebrisType;
    const x = this.breachX - this.breachWidth / 2 + Math.random() * this.breachWidth;
    const dc = DEBRIS_CONFIG[type];

    this.debris.push({
      type,
      x,
      y: -20,
      vy: 80 + Math.random() * 60,
      width: 20,
      height: 16,
      active: true,
      caught: false,
    });

    this.addWaaagh(1);
  }

  private updateDebris(delta: number): void {
    for (const d of this.debris) {
      if (!d.active) continue;
      d.y += d.vy * (delta / 1000);

      // Off screen
      if (d.y > this.scale.height + 30) {
        d.active = false;
      }
    }
    // Cleanup
    this.debris = this.debris.filter(d => d.active || d.caught);
  }

  private checkDebrisCatch(): void {
    if (this.ork.caughtDebris) return; // already carrying

    const ox = this.ork.x;
    const oy = this.ork.y;
    const or = 22; // ork radius

    for (const d of this.debris) {
      if (!d.active || d.caught) continue;
      const dx = d.x - ox;
      const dy = d.y - oy;
      if (Math.sqrt(dx * dx + dy * dy) < or + 12) {
        d.caught = true;
        d.active = false;
        this.ork.caughtDebris = d.type;
        this.addWaaagh(3);
        // Particles
        this.spawnParticles(d.x, d.y, DEBRIS_CONFIG[d.type].color, 5);
        break;
      }
    }
  }

  private renderDebris(): void {
    // Debris are rendered as simple shapes — drawn each frame from data
    // We'll use the breach layer for falling debris
    // Actually, let's use a separate approach: draw them in the breachLayer
    // No — we need per-frame clearing for dynamic objects. Use a helper.
    // For performance, we'll draw debris as part of the render cycle using the particleLayer
    // Actually, let's just use graphics objects per debris. For now, skip per-frame redraw
    // and draw debris inline here using enemyLayer (it gets cleared in renderEnemies).
  }

  // ── Build System ──

  private tryPlaceTower(px: number, py: number): void {
    if (!this.ork.caughtDebris) return;

    // Find nearest empty build slot within range
    let closest: BuildSlot | null = null;
    let closestDist = 60; // max placement distance

    for (const slot of this.buildSlots) {
      if (slot.occupied) continue;
      const dx = slot.worldX - px;
      const dy = slot.worldY - py;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < closestDist) {
        closestDist = dist;
        closest = slot;
      }
    }

    if (!closest) return;

    // Place tower
    const debrisType = this.ork.caughtDebris;
    const dc = DEBRIS_CONFIG[debrisType];
    const towerType = TOWER_DEBRIS_MAP[debrisType];

    const tg = this.add.graphics().setDepth(2);

    const tower: Tower = {
      type: towerType,
      gridX: closest.gridX,
      gridY: closest.gridY,
      range: dc.towerRange,
      damage: dc.towerDamage,
      fireRate: dc.towerFireRate,
      lastFire: 0,
      graphics: tg,
      special: dc.special,
    };

    closest.occupied = true;
    closest.tower = tower;
    this.towers.push(tower);
    this.ork.caughtDebris = null;

    this.drawTower(tower, closest.worldX, closest.worldY);
    this.drawSlot(closest.graphics, closest.worldX, closest.worldY, false, true);
    this.addWaaagh(5);
    this.spawnParticles(closest.worldX, closest.worldY, 0xffaa33, 8);
  }

  private drawTower(tower: Tower, x: number, y: number): void {
    const g = tower.graphics;
    const dc = DEBRIS_CONFIG[Object.keys(DEBRIS_CONFIG).find(k => TOWER_DEBRIS_MAP[k as DebrisType] === tower.type) as DebrisType];

    g.clear();

    // Base
    g.fillStyle(0x333333, 0.9);
    g.fillRoundedRect(x - 16, y - 16, 32, 32, 3);

    // Tower body
    g.fillStyle(dc.color, 0.8);
    switch (tower.type) {
      case TowerType.BARRICADE:
        // Thick wall
        g.fillRect(x - 14, y - 14, 28, 28);
        g.lineStyle(2, 0x8899aa, 0.5);
        g.strokeRect(x - 14, y - 14, 28, 28);
        // Rivets
        g.fillStyle(0x99aacc, 0.6);
        g.fillCircle(x - 8, y - 8, 2);
        g.fillCircle(x + 8, y - 8, 2);
        g.fillCircle(x - 8, y + 8, 2);
        g.fillCircle(x + 8, y + 8, 2);
        break;
      case TowerType.LASGUNNER:
        // Barrel
        g.fillRect(x - 4, y - 18, 8, 20);
        g.fillStyle(0xff3333, 0.5);
        g.fillRect(x - 2, y - 20, 4, 4);
        // Body
        g.fillRect(x - 10, y - 4, 20, 16);
        break;
      case TowerType.ROKKIT:
        // Twin barrels
        g.fillRect(x - 8, y - 20, 5, 22);
        g.fillRect(x + 3, y - 20, 5, 22);
        g.fillStyle(0xff6600, 0.5);
        g.fillCircle(x - 5, y - 20, 3);
        g.fillCircle(x + 5, y - 20, 3);
        // Body
        g.fillRect(x - 12, y - 4, 24, 16);
        break;
      case TowerType.SHIELD:
        // Glowing orb
        g.fillCircle(x, y, 14);
        g.fillStyle(0x66aaff, 0.3);
        g.fillCircle(x, y, 18);
        break;
      case TowerType.TRAP:
        // Flat trap
        g.fillRect(x - 12, y - 6, 24, 12);
        g.lineStyle(1, 0xaacc44, 0.6);
        g.strokeRect(x - 12, y - 6, 24, 12);
        // Teeth
        g.fillStyle(0x88aa33, 0.5);
        for (let i = -10; i <= 10; i += 5) {
          g.fillTriangle(x + i, y - 6, x + i + 2, y - 6, x + i + 1, y - 2);
          g.fillTriangle(x + i, y + 6, x + i + 2, y + 6, x + i + 1, y + 2);
        }
        break;
    }

    // WAAAGH tint
    if (this.waaaghActive) {
      g.fillStyle(0xff0000, 0.15);
      g.fillRoundedRect(x - 16, y - 16, 32, 32, 3);
    }
  }

  // ── Enemies ──

  private startWave(): void {
    this.betweenWaves = false;
    this.enemiesThisWave = 5 + this.wave * 3;
    this.enemiesSpawned = 0;
    this.waveSpawnTimer = 0;

    // Announce
    const announce = this.hudTexts[5]; // waveAnnounce
    if (announce) {
      announce.setText(`ВОЛНА ${this.wave}`);
      announce.setAlpha(1);
      this.time.delayedCall(2000, () => announce.setAlpha(0));
    }
  }

  private updateEnemySpawning(delta: number): void {
    if (this.enemiesSpawned >= this.enemiesThisWave) return;

    this.waveSpawnTimer += delta;
    const interval = Math.max(500, 1500 - this.wave * 100);

    if (this.waveSpawnTimer >= interval) {
      this.waveSpawnTimer = 0;
      this.spawnEnemy();
    }
  }

  private spawnEnemy(): void {
    const ec = ENEMY_CONFIG[this.config.enemyType];
    const x = this.breachX - this.breachWidth / 2 + Math.random() * this.breachWidth;
    const eg = this.add.graphics().setDepth(3);
    const hpBar = this.add.graphics().setDepth(3);

    const enemy: Enemy = {
      type: this.config.enemyType,
      x,
      y: 30,
      hp: ec.hp + this.wave * 10,
      maxHp: ec.hp + this.wave * 10,
      speed: ec.speed + this.wave * 2,
      damage: ec.damage,
      active: true,
      slowed: false,
      slowTimer: 0,
      graphics: eg,
      hpBar,
    };

    this.enemies.push(enemy);
    this.enemiesSpawned++;
  }

  private updateEnemies(delta: number): void {
    for (const e of this.enemies) {
      if (!e.active) continue;

      // Move toward base
      let speed = e.speed;
      if (e.slowed) {
        speed *= 0.4;
        e.slowTimer -= delta;
        if (e.slowTimer <= 0) e.slowed = false;
      }

      const dy = this.baseY - e.y;
      if (dy > 5) {
        e.y += speed * (delta / 1000);
      } else {
        // Reached base — damage
        this.baseHP -= e.damage;
        e.active = false;
        e.graphics.destroy();
        e.hpBar.destroy();
        this.spawnParticles(e.x, e.y, 0xff3300, 8);
      }

      // Check tower collision (for barricades)
      for (const slot of this.buildSlots) {
        if (!slot.occupied || !slot.tower || slot.tower.type !== TowerType.BARRICADE) continue;
        const dx = e.x - slot.worldX;
        const dy2 = e.y - slot.worldY;
        if (Math.sqrt(dx * dx + dy2 * dy2) < 25) {
          // Blocked by barricade — stop
          e.y -= speed * (delta / 1000);
          break;
        }
      }
    }

    this.enemies = this.enemies.filter(e => e.active);
  }

  private renderEnemies(): void {
    for (const e of this.enemies) {
      if (!e.active) continue;
      const g = e.graphics;
      g.clear();

      const ec = ENEMY_CONFIG[e.type];

      // Body
      g.fillStyle(ec.color, 0.9);
      g.fillRoundedRect(e.x - 10, e.y - 14, 20, 28, 3);

      // Head
      g.fillCircle(e.x, e.y - 16, 7);

      // Eyes
      g.fillStyle(0xff0000, 0.8);
      g.fillCircle(e.x - 3, e.y - 17, 1.5);
      g.fillCircle(e.x + 3, e.y - 17, 1.5);

      // Slow effect
      if (e.slowed) {
        g.lineStyle(1, 0x88ff33, 0.5);
        g.strokeCircle(e.x, e.y, 14);
      }

      // HP bar
      const hpG = e.hpBar;
      hpG.clear();
      const hpPct = e.hp / e.maxHp;
      hpG.fillStyle(0x330000, 0.7);
      hpG.fillRect(e.x - 12, e.y - 24, 24, 3);
      hpG.fillStyle(hpPct > 0.5 ? 0x33cc33 : hpPct > 0.25 ? 0xcccc33 : 0xcc3333, 0.8);
      hpG.fillRect(e.x - 12, e.y - 24, 24 * hpPct, 3);
    }
  }

  // ── Towers ──

  private updateTowers(time: number): void {
    for (const tower of this.towers) {
      if (tower.type === TowerType.BARRICADE || tower.type === TowerType.TRAP) {
        // Trap: slow nearby enemies
        if (tower.type === TowerType.TRAP) {
          for (const e of this.enemies) {
            if (!e.active) continue;
            const dx = e.x - tower.gridX;
            const dy = e.y - tower.gridY;
            if (Math.sqrt(dx * dx + dy * dy) < 40) {
              e.slowed = true;
              e.slowTimer = 500;
            }
          }
        }
        continue;
      }

      if (tower.type === TowerType.SHIELD) {
        // Shield: buff nearby towers (handled via damage multiplier)
        continue;
      }

      if (tower.fireRate <= 0) continue;

      if (time - tower.lastFire < 1000 / tower.fireRate) continue;

      // Find target
      const slot = this.buildSlots.find(s => s.tower === tower);
      if (!slot) continue;

      let closestEnemy: Enemy | null = null;
      let closestDist = tower.range;

      for (const e of this.enemies) {
        if (!e.active) continue;
        const dx = e.x - slot.worldX;
        const dy = e.y - slot.worldY;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < closestDist) {
          closestDist = dist;
          closestEnemy = e;
        }
      }

      if (closestEnemy) {
        tower.lastFire = time;
        let dmgMult = this.waaaghActive ? this.WAAAGH_MULT : 1;

        // Check for shield buff
        for (const otherSlot of this.buildSlots) {
          if (!otherSlot.occupied || !otherSlot.tower || otherSlot.tower.type !== TowerType.SHIELD) continue;
          const sdx = slot.worldX - otherSlot.worldX;
          const sdy = slot.worldY - otherSlot.worldY;
          if (Math.sqrt(sdx * sdx + sdy * sdy) < 100) {
            dmgMult *= 1.5;
            break;
          }
        }

        this.projectiles.push({
          x: slot.worldX,
          y: slot.worldY,
          targetX: closestEnemy.x,
          targetY: closestEnemy.y,
          speed: 400,
          damage: tower.damage * dmgMult,
          active: true,
          aoe: tower.special === 'aoe',
          color: tower.type === TowerType.ROKKIT ? 0xff8800 : 0xff3333,
        });
      }
    }
  }

  // ── Projectiles ──

  private updateProjectiles(delta: number): void {
    for (const p of this.projectiles) {
      if (!p.active) continue;

      const dx = p.targetX - p.x;
      const dy = p.targetY - p.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist < 8) {
        // Hit
        p.active = false;
        this.spawnParticles(p.x, p.y, p.color, 3);

        if (p.aoe) {
          // AOE damage
          for (const e of this.enemies) {
            if (!e.active) continue;
            const edx = e.x - p.x;
            const edy = e.y - p.y;
            if (Math.sqrt(edx * edx + edy * edy) < 60) {
              this.damageEnemy(e, p.damage);
            }
          }
          this.spawnParticles(p.x, p.y, 0xff8800, 10);
        } else {
          // Single target — find closest enemy to impact point
          for (const e of this.enemies) {
            if (!e.active) continue;
            const edx = e.x - p.x;
            const edy = e.y - p.y;
            if (Math.sqrt(edx * edx + edy * edy) < 20) {
              this.damageEnemy(e, p.damage);
              break;
            }
          }
        }
      } else {
        const moveX = (dx / dist) * p.speed * (delta / 1000);
        const moveY = (dy / dist) * p.speed * (delta / 1000);
        p.x += moveX;
        p.y += moveY;
      }
    }

    this.projectiles = this.projectiles.filter(p => p.active);
  }

  private damageEnemy(enemy: Enemy, damage: number): void {
    enemy.hp -= damage;
    if (enemy.hp <= 0) {
      enemy.active = false;
      enemy.graphics.destroy();
      enemy.hpBar.destroy();
      this.teef += 5 + this.wave * 2;
      this.addWaaagh(4);
      this.spawnParticles(enemy.x, enemy.y, 0xffaa33, 8);
    }
  }

  private renderProjectiles(): void {
    const g = this.projectileLayer;
    g.clear();
    for (const p of this.projectiles) {
      if (!p.active) continue;
      g.fillStyle(p.color, 0.9);
      g.fillCircle(p.x, p.y, p.aoe ? 4 : 3);
      // Trail
      g.fillStyle(p.color, 0.3);
      g.fillCircle(p.x, p.y, p.aoe ? 6 : 5);
    }
  }

  // ── Particles ──

  private spawnParticles(x: number, y: number, color: number, count: number): void {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x, y,
        vx: (Math.random() - 0.5) * 120,
        vy: (Math.random() - 0.5) * 120 - 30,
        life: 400 + Math.random() * 300,
        color,
        size: 2 + Math.random() * 3,
      });
    }
  }

  private updateParticles(delta: number): void {
    for (const p of this.particles) {
      p.x += p.vx * (delta / 1000);
      p.y += p.vy * (delta / 1000);
      p.vy += 80 * (delta / 1000); // gravity
      p.life -= delta;
    }
    this.particles = this.particles.filter(p => p.life > 0);
  }

  private renderParticles(): void {
    const g = this.particleLayer;
    g.clear();
    for (const p of this.particles) {
      const alpha = Math.min(1, p.life / 200);
      g.fillStyle(p.color, alpha * 0.7);
      g.fillCircle(p.x, p.y, p.size * alpha);
    }
  }

  // ── Render helpers ──

  private renderBaseHP(): void {
    const g = this.hudLayer;
    const bx = this.baseX - 100;
    const by = this.baseY + 20;
    // Clear HP bar area
    g.fillStyle(0x1a0a02, 0.8);
    g.fillRect(bx, by, 200, 8);

    const pct = Math.max(0, this.baseHP / this.baseMaxHP);
    const color = pct > 0.5 ? 0x44aa44 : pct > 0.25 ? 0xaaaa44 : 0xaa3333;
    g.fillStyle(color, 0.8);
    g.fillRect(bx, by, 200 * pct, 8);

    // HP text
    if (this.hudTexts[4]) {
      this.hudTexts[4].setText(`BASE: ${Math.max(0, this.baseHP)}/${this.baseMaxHP}`);
    }
  }

  private renderOrkCarrying(): void {
    if (this.hudTexts[3]) {
      if (this.ork.caughtDebris) {
        const dc = DEBRIS_CONFIG[this.ork.caughtDebris];
        this.hudTexts[3].setText(`✦ ${dc.label} [клик → поставить]`);
        this.hudTexts[3].setColor('#' + dc.color.toString(16).padStart(6, '0'));
      } else {
        this.hudTexts[3].setText('');
      }
    }
  }

  private renderWaaaghBar(): void {
    const g = this.hudLayer;
    const x = 280;
    const y = 16;
    const w = 110;

    // Clear bar fill area
    g.fillStyle(0x1a0a02, 0.8);
    g.fillRect(x + 1, y + 1, w - 2, 10);

    const pct = this.waaaghEnergy / this.WAAAGH_MAX;
    if (pct > 0) {
      g.fillStyle(this.waaaghActive ? 0xff0000 : 0xff6633, this.waaaghActive ? 0.9 : 0.6);
      g.fillRect(x + 1, y + 1, (w - 2) * pct, 10);
    }

    if (this.waaaghActive) {
      g.lineStyle(1, 0xff0000, 0.5 + Math.sin(Date.now() / 100) * 0.3);
      g.strokeRect(x, y, w, 12);
    }

    if (this.hudTexts[2]) {
      this.hudTexts[2].setText(this.waaaghActive ? 'WAAAGH!!!' : `${Math.floor(pct * 100)}%`);
      this.hudTexts[2].setColor(this.waaaghActive ? '#ff0000' : '#ff6633');
    }
  }

  private updateHUD(): void {
    if (this.hudTexts[0]) {
      this.hudTexts[0].setText(`Волна: ${this.wave}/${this.maxWave}`);
    }
    if (this.hudTexts[1]) {
      this.hudTexts[1].setText(`☂ ${this.teef}`);
    }

    if (this.betweenWaves && this.hudTexts[5]) {
      const sec = Math.ceil(this.betweenWaveTimer / 1000);
      this.hudTexts[5].setText(`СЛЕДУЮЩАЯ ВОЛНА: ${sec}`);
      this.hudTexts[5].setAlpha(0.7);
    }
  }

  // ── WAAAGH! ──

  private addWaaagh(amount: number): void {
    this.waaaghEnergy = Math.min(this.WAAAGH_MAX, this.waaaghEnergy + amount);
  }

  private activateWaaagh(): void {
    if (this.waaaghEnergy < this.WAAAGH_MAX) return;
    this.waaaghActive = true;
    this.waaaghTimer = this.WAAAGH_DURATION;
    this.waaaghEnergy = 0;

    // Redraw all towers with glow
    for (const tower of this.towers) {
      const slot = this.buildSlots.find(s => s.tower === tower);
      if (slot) this.drawTower(tower, slot.worldX, slot.worldY);
    }

    this.spawnParticles(this.ork.x, this.ork.y, 0xff0000, 20);
  }

  // ── Wave Logic ──

  private checkWaveComplete(): void {
    if (this.betweenWaves) return;
    if (this.enemiesSpawned >= this.enemiesThisWave && this.enemies.length === 0) {
      if (this.wave >= this.maxWave) {
        this.gameOver(true);
      } else {
        this.betweenWaves = true;
        this.betweenWaveTimer = 5000;
        this.teef += 20 + this.wave * 10;
        // Interstitial ad every 2nd wave
        if (this.wave % 2 === 0) {
          this.paused = true;
          this.showPauseOverlayText('РЕКЛАМА...');
          platform.showInterstitial(() => {
            this.paused = false;
            this.clearPauseOverlay();
          }).then((shown) => {
            if (!shown) {
              this.paused = false;
              this.clearPauseOverlay();
            }
          });
        }
      }
    }
  }

  // ── Game Over ──

  private gameOver(victory: boolean): void {
    this.gameActive = false;
    platform.gameplayStop();

    const W = this.scale.width;
    const H = this.scale.height;
    const cx = W / 2;
    const cy = H / 2;

    // Dim
    const dim = this.add.graphics().setDepth(200);
    dim.fillStyle(0x050508, 0.8);
    dim.fillRect(0, 0, W, H);

    const title = victory ? 'WAAAGH! ПОБЕДА!' : 'БАЗА УНИЧТОЖЕНА';
    const color = victory ? '#ff6633' : '#663322';

    // Panel
    const panel = this.add.graphics().setDepth(201);
    panel.fillStyle(0x1a0a02, 0.95);
    panel.fillRoundedRect(cx - 200, cy - 120, 400, 240, 8);
    panel.lineStyle(2, 0x553322, 0.5);
    panel.strokeRoundedRect(cx - 200, cy - 120, 400, 240, 8);

    this.add.text(cx, cy - 80, title, {
      fontFamily: 'monospace', fontSize: '24px', color, fontStyle: 'bold',
    }).setOrigin(0.5).setDepth(202);

    this.add.text(cx, cy - 40, `Волны: ${this.wave}/${this.maxWave}`, {
      fontFamily: 'monospace', fontSize: '14px', color: '#aa8855',
    }).setOrigin(0.5).setDepth(202);

    this.add.text(cx, cy - 15, `Телеги: ☂ ${this.teef}`, {
      fontFamily: 'monospace', fontSize: '14px', color: '#ffdd33',
    }).setOrigin(0.5).setDepth(202);

    // Buttons
    const buttons = [
      { label: 'ЗАНОВО', x: cx - 80, action: () => { platform.gameplayStart(); this.scene.restart(); } },
      { label: 'МЕНЮ', x: cx + 80, action: () => { platform.gameplayStop(); this.scene.start('MenuScene'); } },
    ];

    for (const btn of buttons) {
      const bw = 130;
      const bh = 40;
      const bx = btn.x - bw / 2;
      const by = cy + 40;

      const bg = this.add.graphics().setDepth(202);
      bg.fillStyle(0x2a1206, 0.9);
      bg.fillRoundedRect(bx, by, bw, bh, 6);
      bg.lineStyle(1, 0x553322, 0.5);
      bg.strokeRoundedRect(bx, by, bw, bh, 6);

      const txt = this.add.text(btn.x, by + bh / 2, btn.label, {
        fontFamily: 'monospace', fontSize: '14px', color: '#ddaa77', letterSpacing: 2,
      }).setOrigin(0.5).setDepth(203);

      const zone = this.add.zone(btn.x, by + bh / 2, bw, bh)
        .setInteractive({ useHandCursor: true }).setDepth(204);
      zone.on('pointerover', () => { bg.clear(); bg.fillStyle(0x3a1a08, 0.9); bg.fillRoundedRect(bx, by, bw, bh, 6); bg.lineStyle(1, 0xff6633, 0.5); bg.strokeRoundedRect(bx, by, bw, bh, 6); txt.setColor('#ff8844'); });
      zone.on('pointerout', () => { bg.clear(); bg.fillStyle(0x2a1206, 0.9); bg.fillRoundedRect(bx, by, bw, bh, 6); bg.lineStyle(1, 0x553322, 0.5); bg.strokeRoundedRect(bx, by, bw, bh, 6); txt.setColor('#ddaa77'); });
      zone.on('pointerdown', btn.action);
    }
  }

  // ── Pause ──

  private togglePause(): void {
    this.paused = !this.paused;
    if (this.paused) {
      platform.gameplayStop();
      this.showPauseOverlay();
    } else {
      platform.gameplayStart();
      this.clearPauseOverlay();
    }
  }

  private showPauseOverlay(): void {
    this.clearPauseOverlay();
    const W = this.scale.width;
    const H = this.scale.height;

    const dim = this.add.graphics().setDepth(200);
    dim.fillStyle(0x050508, 0.8);
    dim.fillRect(0, 0, W, H);
    this.pauseElements.push(dim);

    const txt = this.add.text(W / 2, H / 2, 'ПАУЗА', {
      fontFamily: 'monospace', fontSize: '32px', color: '#ff6633', fontStyle: 'bold',
    }).setOrigin(0.5).setDepth(201);
    this.pauseElements.push(txt);

    const hint = this.add.text(W / 2, H / 2 + 40, 'ESC — продолжить', {
      fontFamily: 'monospace', fontSize: '14px', color: '#553322',
    }).setOrigin(0.5).setDepth(201);
    this.pauseElements.push(hint);
  }

  private showPauseOverlayText(text: string): void {
    this.clearPauseOverlay();
    const W = this.scale.width;
    const H = this.scale.height;

    const dim = this.add.graphics().setDepth(200);
    dim.fillStyle(0x050508, 0.8);
    dim.fillRect(0, 0, W, H);
    this.pauseElements.push(dim);

    const txt = this.add.text(W / 2, H / 2, text, {
      fontFamily: 'monospace', fontSize: '24px', color: '#ddaa77',
    }).setOrigin(0.5).setDepth(201);
    this.pauseElements.push(txt);
  }

  private clearPauseOverlay(): void {
    for (const el of this.pauseElements) {
      el.destroy();
    }
    this.pauseElements = [];
  }
}
