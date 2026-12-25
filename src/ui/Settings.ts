import type { QualityPreset } from '../config/world.config';
import type { WeatherMode } from '../world/atmosphere/WeatherSystem';

export interface SettingsCallbacks {
  onQualityChange: (preset: QualityPreset) => void;
  onWeatherChange: (weather: WeatherMode) => void;
  onTimeOfDayChange: (hours: number) => void;
  onFovChange: (fov: number) => void;
  onSensitivityChange: (mult: number) => void;
  onAudioToggle: (enabled: boolean) => void;
  onAutoLockToggle: (enabled: boolean) => void;
  onToggleDebugPanel?: () => void;
  onMusicMuteToggle?: (muted: boolean) => void;
}

/**
 * Interactive V2 Graphics, Weather, Time of Day, Camera & Audio Settings Drawer.
 */
export class SettingsPanel {
  private readonly modalEl: HTMLElement;
  private readonly callbacks: SettingsCallbacks;
  private open = false;

  constructor(modalEl: HTMLElement, callbacks: SettingsCallbacks) {
    this.modalEl = modalEl;
    this.callbacks = callbacks;
    this.render();
  }

  public toggle(): void {
    this.open = !this.open;
    this.modalEl.classList.toggle('hidden', !this.open);
  }

  public close(): void {
    this.open = false;
    this.modalEl.classList.add('hidden');
  }

  private render(): void {
    this.modalEl.innerHTML = `
      <div class="settings-card">
        <div class="settings-head">
          <h3>VEYRA V8.0 — Game, Audio &amp; Graphics Settings</h3>
          <button id="settings-close" class="btn-icon" aria-label="Close">✕</button>
        </div>

        <div class="setting-row">
          <label>Graphics Preset (GTX 1650 Baseline: Medium)</label>
          <div class="preset-group">
            <button class="preset-btn" data-preset="low">Low</button>
            <button class="preset-btn active" data-preset="medium">Medium</button>
            <button class="preset-btn" data-preset="high">High</button>
          </div>
        </div>

        <div class="setting-row">
          <label>Weather & Regional Atmosphere</label>
          <div class="preset-group">
            <button class="weather-btn active" data-weather="regional">Regional Auto</button>
            <button class="weather-btn" data-weather="clear">Clear</button>
            <button class="weather-btn" data-weather="mist">Mist</button>
            <button class="weather-btn" data-weather="rain">Rain</button>
          </div>
        </div>

        <div class="setting-row">
          <label>Time of Day: <strong id="tod-val">16:48 (Golden Hour)</strong></label>
          <input id="tod-slider" type="range" min="0" max="24" step="0.25" value="16.8" />
          <div class="preset-group">
            <button class="tod-quick" data-h="6.5">Dawn</button>
            <button class="tod-quick" data-h="12.0">Noon</button>
            <button class="tod-quick" data-h="17.5">Golden</button>
            <button class="tod-quick" data-h="22.0">Night</button>
          </div>
        </div>

        <div class="setting-row">
          <label>Field of View: <strong id="fov-val">74°</strong></label>
          <input id="fov-slider" type="range" min="60" max="100" step="1" value="74" />
        </div>

        <div class="setting-row">
          <label>Mouse Look Sensitivity: <strong id="sens-val">1.0×</strong></label>
          <input id="sens-slider" type="range" min="0.4" max="2.2" step="0.1" value="1.0" />
        </div>

        <div class="setting-row setting-toggle">
          <label for="autolock-toggle"><strong>Auto-Lock Aim (Enemy Body Only)</strong> — Locks onto torso, never head</label>
          <input id="autolock-toggle" type="checkbox" />
        </div>

        <div class="setting-row setting-toggle">
          <label for="audio-toggle">Procedural Regional Ambience (Wind / Surf)</label>
          <input id="audio-toggle" type="checkbox" />
        </div>

        <div class="setting-row" style="border-top:1px solid rgba(148,163,184,0.2);padding-top:10px;margin-top:8px;">
          <label style="color:#94a3b8;font-size:11px;">Developer &amp; Diagnostics (Hidden from Main HUD)</label>
          <button id="settings-toggle-debug" class="preset-btn" style="width:100%;margin-top:4px;">Toggle FPS / Telemetry &amp; GPU Benchmark</button>
        </div>
      </div>
    `;

    this.modalEl.querySelector('#settings-close')?.addEventListener('click', () => this.close());

    this.modalEl.querySelectorAll('.preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = (btn as HTMLButtonElement).dataset.preset as QualityPreset;
        this.modalEl.querySelectorAll('.preset-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.callbacks.onQualityChange(preset);
      });
    });

    this.modalEl.querySelectorAll('.weather-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const weather = (btn as HTMLButtonElement).dataset.weather as WeatherMode;
        this.modalEl.querySelectorAll('.weather-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.callbacks.onWeatherChange(weather);
      });
    });

    const todSlider = this.modalEl.querySelector('#tod-slider') as HTMLInputElement;
    const todVal = this.modalEl.querySelector('#tod-val') as HTMLElement;
    const updateTod = (h: number) => {
      const hh = Math.floor(h) % 24;
      const mm = Math.round((h - Math.floor(h)) * 60) % 60;
      todVal.textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
      this.callbacks.onTimeOfDayChange(h);
    };
    todSlider.addEventListener('input', () => updateTod(parseFloat(todSlider.value)));
    this.modalEl.querySelectorAll('.tod-quick').forEach((btn) => {
      btn.addEventListener('click', () => {
        const h = parseFloat((btn as HTMLButtonElement).dataset.h || '12');
        todSlider.value = String(h);
        updateTod(h);
      });
    });

    const fovSlider = this.modalEl.querySelector('#fov-slider') as HTMLInputElement;
    const fovVal = this.modalEl.querySelector('#fov-val') as HTMLElement;
    fovSlider.addEventListener('input', () => {
      const v = parseInt(fovSlider.value, 10);
      fovVal.textContent = `${v}°`;
      this.callbacks.onFovChange(v);
    });

    const sensSlider = this.modalEl.querySelector('#sens-slider') as HTMLInputElement;
    const sensVal = this.modalEl.querySelector('#sens-val') as HTMLElement;
    sensSlider.addEventListener('input', () => {
      const v = parseFloat(sensSlider.value);
      sensVal.textContent = `${v.toFixed(1)}×`;
      this.callbacks.onSensitivityChange(v);
    });

    const autoLockToggle = this.modalEl.querySelector('#autolock-toggle') as HTMLInputElement;
    autoLockToggle.addEventListener('change', () => {
      this.callbacks.onAutoLockToggle(autoLockToggle.checked);
    });

    const audioToggle = this.modalEl.querySelector('#audio-toggle') as HTMLInputElement;
    audioToggle.addEventListener('change', () => {
      this.callbacks.onAudioToggle(audioToggle.checked);
    });

    this.modalEl.querySelector('#settings-toggle-debug')?.addEventListener('click', () => {
      this.callbacks.onToggleDebugPanel?.();
    });
  }
}
