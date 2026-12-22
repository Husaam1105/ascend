import { getPref } from './prefs';

let ctx: AudioContext | undefined;
export const soundOn = () => getPref('sound') !== 'off';
export const canNotify = () => typeof Notification !== 'undefined';
export const notifyOn = () => canNotify() && Notification.permission === 'granted' && getPref('notify') === 'on';

/** Browsers only allow sound after a click, so the context is opened when a timer starts. */
export function primeSound() {
  if (!soundOn() || typeof AudioContext === 'undefined') return;
  try { ctx ??= new AudioContext(); void ctx.resume(); } catch { /* sound is optional */ }
}
export function chime() {
  if (!soundOn() || ctx?.state !== 'running') return;
  [523.25, 659.25].forEach((hz, i) => {
    const at = ctx!.currentTime + i * 0.28, osc = ctx!.createOscillator(), gain = ctx!.createGain();
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(0, at); gain.gain.linearRampToValueAtTime(0.18, at + 0.02); gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.9);
    osc.connect(gain).connect(ctx!.destination); osc.start(at); osc.stop(at + 1);
  });
}
export function notify(title: string, body: string) {
  if (!notifyOn() || !document.hidden) return;
  try { new Notification(title, { body, tag: 'ascend-timer' }); } catch { /* some mobile browsers refuse this */ }
}
