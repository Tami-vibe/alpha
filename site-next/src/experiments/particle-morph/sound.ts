import { randomSource } from './samplers';
import { smoothRange } from './warp';

// Generate the bed and air sweep on demand. No audio assets or unattended playback.
function createSound() {
  const context = new AudioContext();
  const gain = context.createGain(), pan = context.createStereoPanner();
  gain.gain.value = 0;
  pan.connect(gain).connect(context.destination);
  const bass = context.createOscillator();
  bass.connect(pan);
  const noise = context.createBufferSource(), filter = context.createBiquadFilter();
  const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const random = randomSource(71), channel = buffer.getChannelData(0);
  for (let i = 0; i < channel.length; i++) channel[i] = random() * 2 - 1;
  noise.buffer = buffer;
  noise.loop = true;
  filter.type = 'bandpass';
  filter.Q.value = .72;
  noise.connect(filter).connect(pan);
  bass.start(); noise.start();
  return { context, gain, pan, bass, filter };
}

export function mountFlightSound(stage: HTMLElement) {
  if (!window.AudioContext) return;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'pm-sound';
  button.setAttribute('aria-label', 'Scroll sound');
  button.setAttribute('aria-pressed', 'false');
  button.textContent = 'Sound off';
  stage.append(button);

  let audio: ReturnType<typeof createSound> | undefined;
  let timer = 0, enabled = false, previous = 0, visible = false;
  function suspend() {
    clearTimeout(timer);
    if (!audio) return;
    const { context, gain } = audio;
    gain.gain.cancelScheduledValues(context.currentTime);
    gain.gain.value = 0;
    void context.suspend();
  }
  function update(progress: number) {
    const direction = Math.sign(progress - previous);
    previous = progress;
    if (!enabled || !audio || !visible || document.hidden) return;
    const { context, gain, pan, bass, filter } = audio;
    if (context.state === 'suspended') void context.resume();
    const now = context.currentTime;
    const lift = smoothRange(.8, 1.47, progress) * (1 - smoothRange(1.47, 1.75, progress));
    const flight = smoothRange(1.11, 1.47, progress) * (1 - smoothRange(1.47, 1.71, progress));
    bass.frequency.setTargetAtTime(43 + lift * 50, now, .07);
    filter.frequency.setTargetAtTime(200 + flight * 3200, now, .08);
    pan.pan.setTargetAtTime(direction * flight * Math.sin((progress - 1.42) * 11) * .65, now, .08);
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(.026 + lift * .046, now, .06);
    gain.gain.setTargetAtTime(0, now + .12, .17);
    clearTimeout(timer);
    timer = window.setTimeout(suspend, 1150);
  }
  function toggle() {
    audio ??= createSound();
    enabled = !enabled;
    button.setAttribute('aria-pressed', String(enabled));
    button.textContent = enabled ? 'Sound on' : 'Sound off';
    if (enabled) update(previous);
    else suspend();
  }
  const visibility = () => { if (document.hidden) suspend(); };
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (!visible) suspend();
  });
  observer.observe(stage);
  document.addEventListener('visibilitychange', visibility);
  button.addEventListener('click', toggle);
  return {
    update,
    dispose() {
      observer.disconnect();
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', visibility);
      button.removeEventListener('click', toggle);
      button.remove();
      if (audio) void audio.context.close();
    }
  };
}
