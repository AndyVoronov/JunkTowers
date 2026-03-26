/**
 * Platform abstraction layer for JunkTowers.
 * Wraps Yandex Games SDK, web, and future platform SDKs.
 */

export interface PlatformAPI {
  readonly name: string;
  init(): Promise<void>;
  gameReady(): void;
  gameplayStart(): void;
  gameplayStop(): void;
  showInterstitial(onClose?: () => void): Promise<boolean>;
  showRewarded(onRewarded?: () => void, onClose?: () => void): Promise<boolean>;
  saveData(key: string, data: string): Promise<void>;
  loadData(key: string): Promise<string | null>;
}

// ── Web (desktop) ──

class WebPlatform implements PlatformAPI {
  readonly name = 'web';
  async init() {}
  gameReady() {}
  gameplayStart() {}
  gameplayStop() {}
  async showInterstitial(onClose?: () => void): Promise<boolean> { onClose?.(); return false; }
  async showRewarded(onRewarded?: () => void, onClose?: () => void): Promise<boolean> { onRewarded?.(); onClose?.(); return false; }
  async saveData(key: string, data: string): Promise<void> { try { localStorage.setItem(key, data); } catch {} }
  async loadData(key: string): Promise<string | null> { try { return localStorage.getItem(key); } catch { return null; } }
}

// ── Yandex Games ──

class YandexPlatform implements PlatformAPI {
  readonly name = 'yandex';
  private ysdk: any = null;

  async init(): Promise<void> {
    try {
      this.ysdk = await (window as any).YaGames.init();
      console.log('[Yandex] SDK initialized');

      // Pause / Resume events
      this.ysdk.on('game_api_pause', () => {
        const game = (window as any).__PHASER_GAME__;
        if (game?.scene?.scenes) {
          const active = game.scene.scenes.find((s: any) => s.scene?.key === 'GameScene' && s.gameActive);
          if (active) active.togglePause?.();
        }
      });

      this.ysdk.on('game_api_resume', () => {
        const game = (window as any).__PHASER_GAME__;
        if (game?.scene?.scenes) {
          const active = game.scene.scenes.find((s: any) => s.scene?.key === 'GameScene' && s.paused);
          if (active) active.togglePause?.();
        }
      });
    } catch (e) {
      console.warn('[Yandex] SDK init failed:', e);
    }
  }

  gameReady(): void {
    if (!this.ysdk) return;
    try { this.ysdk.features.LoadingAPI.ready(); } catch {}
  }

  gameplayStart(): void {
    if (!this.ysdk) return;
    try { this.ysdk.features.GameplayAPI.start(); } catch {}
  }

  gameplayStop(): void {
    if (!this.ysdk) return;
    try { this.ysdk.features.GameplayAPI.stop(); } catch {}
  }

  async showInterstitial(onClose?: () => void): Promise<boolean> {
    if (!this.ysdk) return false;
    try {
      this.gameplayStop();
      await this.ysdk.adv.showFullscreenAdv({
        callbacks: {
          onClose: () => { this.gameplayStart(); onClose?.(); },
          onOpen: () => {},
          onError: () => { this.gameplayStart(); },
        },
      });
      return true;
    } catch { this.gameplayStart(); return false; }
  }

  async showRewarded(onRewarded?: () => void, onClose?: () => void): Promise<boolean> {
    if (!this.ysdk) return false;
    try {
      this.gameplayStop();
      await this.ysdk.adv.showRewardedVideo({
        callbacks: {
          onRewarded: () => { this.gameplayStart(); onRewarded?.(); },
          onClose: () => { this.gameplayStart(); onClose?.(); },
          onError: () => { this.gameplayStart(); },
        },
      });
      return true;
    } catch { this.gameplayStart(); return false; }
  }

  async saveData(key: string, data: string): Promise<void> {
    try { localStorage.setItem(key, data); } catch {}
  }

  async loadData(key: string): Promise<string | null> {
    try { return localStorage.getItem(key); } catch { return null; } 
  }
}

// ── Detector ──

function detectPlatform(): PlatformAPI {
  if (typeof window !== 'undefined') {
    const href = window.location.href;
    if (href.includes('yandex.') || href.includes('games.s3.yandex.net')) return new YandexPlatform();
    const params = new URLSearchParams(href.split('?')[1] || '');
    if (params.get('platform') === 'yandex') return new YandexPlatform();
  }
  return new WebPlatform();
}

export const platform: PlatformAPI = detectPlatform();
