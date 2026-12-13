// audio.js — WebAudio synth SFX + looping sea-shanty arpeggio.

let ctx = null;
let master = null;
export let muted = false;

function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    return true;
  } catch (e) { return false; }
}

export function setMuted(m) {
  muted = m;
  if (master) master.gain.value = m ? 0 : 0.5;
}

function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
  if (muted || !ensure()) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(g); g.connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

function noise(dur, vol = 0.2, filterFreq = 1200, delay = 0) {
  if (muted || !ensure()) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, (ctx.sampleRate * dur) | 0);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = filterFreq;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(master);
  src.start(t0);
}

export const sfx = {
  click()    { tone(660, 0.06, 'triangle', 0.12); },
  select()   { tone(520, 0.07, 'triangle', 0.14); tone(780, 0.09, 'triangle', 0.12, null, 0.05); },
  step()     { noise(0.07, 0.08, 500); },
  sword()    { noise(0.16, 0.25, 2600); tone(220, 0.14, 'sawtooth', 0.08, 90); },
  bow()      { tone(900, 0.18, 'sine', 0.12, 300); noise(0.1, 0.1, 1800); },
  musket()   { noise(0.28, 0.4, 900); tone(120, 0.25, 'square', 0.15, 50); },
  lightning(){ noise(0.35, 0.35, 3400); tone(1400, 0.3, 'sawtooth', 0.1, 120); },
  heal()     { [523, 659, 784].forEach((f, i) => tone(f, 0.22, 'sine', 0.14, null, i * 0.09)); },
  hurt()     { tone(180, 0.16, 'square', 0.14, 90); },
  miss()     { noise(0.14, 0.12, 2000); },
  crit()     { tone(1046, 0.12, 'square', 0.16); tone(1568, 0.2, 'square', 0.14, null, 0.08); },
  shield()   { tone(440, 0.2, 'triangle', 0.14, 660); },
  hex()      { tone(311, 0.3, 'sawtooth', 0.1, 233); tone(220, 0.35, 'sawtooth', 0.09, 165, 0.1); },
  death()    { tone(392, 0.3, 'triangle', 0.16, 196); noise(0.3, 0.12, 400, 0.05); },
  endTurn()  { tone(392, 0.12, 'triangle', 0.14); tone(523, 0.16, 'triangle', 0.14, null, 0.1); },
  enemyTurn(){ tone(233, 0.16, 'triangle', 0.14); tone(196, 0.22, 'triangle', 0.14, null, 0.12); },
  victory()  { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.35, 'triangle', 0.18, null, i * 0.14)); },
  defeat()   { [392, 349, 311, 262].forEach((f, i) => tone(f, 0.4, 'triangle', 0.16, null, i * 0.18)); },
};

// Gentle looping background: slow plucked arpeggio over a sea-noise wash.
let musicTimer = null;
export function startMusic() {
  if (musicTimer || !ensure()) return;
  const scale = [262, 330, 392, 494, 587, 494, 392, 330];
  let step = 0;
  const tick = () => {
    if (!muted) {
      tone(scale[step % scale.length], 0.9, 'triangle', 0.045);
      if (step % 4 === 0) tone(131, 1.8, 'sine', 0.05);
      if (step % 8 === 4) noise(1.6, 0.02, 600); // wave wash
    }
    step++;
  };
  tick();
  musicTimer = setInterval(tick, 620);
}
