import type { Section } from './machine';

export const ambiences = {
  rain: 'Evening rain',
  cafe: 'Coffee shop',
  city: 'Night city',
  fire: 'Fireplace',
  vinyl: 'Vinyl crackle',
};
export type Ambience = keyof typeof ambiences;
export type SpeakerSide = 'left' | 'right';
export const initialVolume = .35;
export const level = (value: number) => Math.max(0, Math.min(1, Math.round(value * 100) / 100));

export function wheelVolume(volume: number, delta: number) {
  return level(volume - Math.sign(delta) * .05);
}

// Use energy in the actual bass bins rather than an oscillator. Short attack and
// longer release retain the shape of each kick at typical display frame rates.
export function bassEnvelope(db: Float32Array, hzPerBin: number, previous: number, dt: number) {
  let power = 0;
  for (let i = Math.max(1, Math.round(32 / hzPerBin)); i * hzPerBin <= 155 && i < db.length; ++i) {
    power += 10 ** (db[i] / 10);
  }
  // Compress the range between the quiet acoustic tracks and heavier mixes.
  const energy = Math.max(0, Math.sqrt(power) - .00018);
  const target = energy / (energy + .0065);
  const tau = target > previous ? .015 : .085;
  return previous + (target - previous) * (1 - Math.exp(-dt / tau));
}

// Measured on the supplied recordings. Seconds excluded at each end keep
// the recorded fades out of the splice. Trims are in dB, before user gain.
export const loopSettings = {
  rain:  { head: 3.2, tail: 3.6, fade: 2.2, db: -7.5 },
  cafe:  { head: 8.2, tail: 1.7, fade: 1.85, db: .8 },
  city:  { head: 1.1, tail: .6, fade: 1.6, db: 6 },
  fire:  { head: .3, tail: .4, fade: 1.8, db: 6.5 },
  vinyl: { head: .75, tail: .27, fade: 1.2, db: 6 },
} as const;
export const recordTrim: Record<Section,number> = { WORK: -.6, ABOUT: -5.7, SKILLS: -8.1, JOURNEY: 0, CONTACT: -3.5 };
const gain = (db: number) => 10 ** (db / 20);

// The loop starts after the incoming overlap. Its last sample leads directly
// into the next sample of the head, on both channels at the same instant.
export function joinLoop(buffer: AudioBuffer, name: Ambience) {
  const { head, tail, fade: seconds } = loopSettings[name];
  // Leave at least half the recording playable even after a shorter file swap.
  const scale = Math.min(buffer.sampleRate, buffer.length / (2 * (head + tail + seconds)));
  const fade = Math.floor(seconds * scale);
  const pad = Math.floor(head * scale);
  const end = buffer.length - Math.floor(tail * scale) - fade;
  for (let side = 0; side < buffer.numberOfChannels; side++) {
    const data = buffer.getChannelData(side);
    for (let i = 0; i < fade; i++) {
      const angle = i * Math.PI / (2 * fade);
      data[end+i] = data[end+i] * Math.cos(angle) + data[pad+i] * Math.sin(angle);
    }
  }
  return { start: (pad + fade) / buffer.sampleRate, end: (end + fade) / buffer.sampleRate };
}

function makeBus() {
  const context = new AudioContext();
  const output = context.createGain();
  output.channelCountMode = 'explicit';
  output.channelCount = 2;
  // Leave headroom when several ambiences and a loud record coincide.
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -2;
  limiter.knee.value = 2;
  limiter.ratio.value = 16;
  limiter.attack.value = .003;
  limiter.release.value = .12;
  output.connect(limiter).connect(context.destination);
  const music = context.createGain();
  music.connect(output);
  // The tape deck reads the two music channels before room ambience is mixed in.
  const tape = context.createChannelSplitter(2);
  music.connect(tape);
  const ambience = context.createGain();
  ambience.connect(output);
  const split = context.createChannelSplitter(2);
  limiter.connect(split);
  const channels = [0, 1].map(side => {
    const analyser = context.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = .18;
    split.connect(analyser, side);
    const meter = context.createAnalyser();
    meter.fftSize=1024;
    tape.connect(meter,side);
    return { meter, waveform:new Float32Array(meter.fftSize), analyser, spectrum: new Float32Array(analyser.frequencyBinCount),
      pressure: new Float32Array(Math.round(context.sampleRate * .006)), bass: 0 };
  });
  return { context, output, channels, music, ambience };
}

type Layer = { level: number; controller: AbortController; gain: GainNode; source?: AudioBufferSourceNode };

// One graph per portfolio. No context, audio fetch or playback before a gesture.
export class SpeakerMix {
  private bus?: ReturnType<typeof makeBus>;
  private media?: MediaElementAudioSourceNode;
  private layers = new Map<Ambience, Layer>();
  volume = initialVolume;

  private connect() {
    if (!this.bus) {
      this.bus = makeBus();
      this.bus.output.gain.value = this.volume;
    }
    return this.bus;
  }

  setVolume(value: number, player: HTMLAudioElement | null) {
    this.volume = level(value);
    if (this.bus) this.bus.output.gain.setTargetAtTime(this.volume, this.bus.context.currentTime, .012);
    if (player && !this.media) player.volume = this.volume;
  }

  prepareMusic(player: HTMLAudioElement, section: Section) {
    // Leave ordinary media playback available when Web Audio isn't supported.
    try {
      const { context, music } = this.connect();
      music.gain.value = gain(recordTrim[section]);
      if (context.state !== 'running') void context.resume().catch(() => {});
      if (this.media?.mediaElement !== player) {
        this.media?.disconnect();
        this.media = context.createMediaElementSource(player);
        this.media.connect(music);
      }
      player.volume = 1;
    } catch {
      player.volume = this.volume;
    }
  }

  private balanceLayers() {
    if (!this.bus) return;
    const { ambience, context } = this.bus;
    let power = 0;
    for (const layer of this.layers.values()) {
      if (layer.source) power += Math.min(1, (layer.level / .45) ** 2);
    }
    ambience.gain.setTargetAtTime(1 / Math.sqrt(Math.max(1, power)), context.currentTime, .12);
  }

  async setLayer(name: Ambience, value: number) {
    const existing = this.layers.get(name);
    if (!value && !existing) return;
    const { context, ambience } = this.connect();
    const adjusted = value * gain(loopSettings[name].db);
    if (existing) {
      existing.level = value;
      existing.gain.gain.setTargetAtTime(adjusted, context.currentTime, .045);
      if (!value) {
        this.layers.delete(name);
        existing.controller.abort();
        existing.source?.stop(context.currentTime + .28);
      }
      this.balanceLayers();
      return;
    }
    const layer: Layer = { level: value, controller: new AbortController(), gain: context.createGain() };
    layer.gain.gain.value = adjusted;
    this.layers.set(name, layer);
    const { signal } = layer.controller;
    try {
      const [, response] = await Promise.all([
        context.resume(), fetch('/audio/ambience/' + name + '.mp3', { signal }),
      ]);
      if (!response.ok) throw new Error('Missing ambient track');
      // The five-minute fireplace would otherwise decode to over 100 MB at
      // 48 kHz. Keep long beds at 24 kHz and let Web Audio resample playback.
      const decoder = name === 'city' || name === 'vinyl' || typeof OfflineAudioContext === 'undefined'
        ? context : new OfflineAudioContext(2, 1, 24000);
      const buffer = await decoder.decodeAudioData(await response.arrayBuffer());
      if (signal.aborted) return;
      const loop = joinLoop(buffer, name);
      const source = context.createBufferSource();
      layer.source = source;
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = loop.start;
      source.loopEnd = loop.end;
      const fade = context.createGain();
      fade.gain.value = 0;
      fade.gain.setTargetAtTime(1, context.currentTime, .08);
      source.connect(fade).connect(layer.gain).connect(ambience);
      this.balanceLayers();
      source.onended = () => { source.disconnect(); fade.disconnect(); layer.gain.disconnect(); };
      source.start(0, loop.start);
      return true;
    } catch (error) {
      if (signal.aborted) return;
      this.layers.delete(name);
      throw error;
    }
  }

  // A short wood creak as weight settles on the chair. Trigger on the
  // fifth press, through the same master gain as the music and ambience.
  chairSound() {
    if (!this.volume) return;
    try {
      const {context,output}=this.connect();
      void context.resume().catch(()=>{});
      const buffer=context.createBuffer(1,Math.ceil(context.sampleRate*.82),context.sampleRate);
      const data=buffer.getChannelData(0);
      let phase=0,noise=0;
      for(let i=0;i<data.length;i++) {
        const t=i/context.sampleRate;
        noise=noise*.92+(Math.random()-.5)*.08;
        const strain=Math.exp(-((t-.22)**2)/.009)+.64*Math.exp(-((t-.51)**2)/.016);
        const pitch=155-60*t+11*Math.sin(24*t)+35*noise;
        phase+=2*Math.PI*pitch/context.sampleRate;
        const grain=.56+.44*Math.sin(phase*.19);
        data[i]=strain*grain*(.036*Math.sin(phase)+.012*Math.sin(2.03*phase)+.12*noise);
      }
      const source=context.createBufferSource();
      source.buffer=buffer;
      source.connect(output);
      source.onended=()=>source.disconnect();
      source.start(context.currentTime+.32);
    } catch { /* The camera also works without Web Audio. */ }
  }

  // Graphite scraping over paper. A short noise burst follows pointer
  // speed and pressure and fades by itself when the hand stops moving.
  pencilSound() {
    const { context, output } = this.connect();
    void context.resume().catch(() => {});
    const buffer = context.createBuffer(1,context.sampleRate,context.sampleRate);
    const samples = buffer.getChannelData(0);
    for(let i=0; i<samples.length; i++) samples[i] = Math.random()*2-1;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.5;
    const level = context.createGain();
    level.gain.value = 0;
    source.connect(filter).connect(level).connect(output);
    source.start();
    return {
      move(speed: number, pressure: number) {
        const t = context.currentTime;
        const energy = Math.min(1,speed/850);
        filter.frequency.setTargetAtTime(1550+energy*2800,t,.015);
        level.gain.cancelScheduledValues(t);
        level.gain.setTargetAtTime(.115 * pressure * Math.sqrt(energy),t,.008);
        level.gain.setTargetAtTime(0,t+.042,.018);
      },
      stop() {
        const t = context.currentTime;
        level.gain.cancelScheduledValues(t);
        level.gain.setTargetAtTime(0,t,.009);
        source.stop(t+.06);
        source.onended=()=>{ source.disconnect(); filter.disconnect(); level.disconnect(); };
      },
    };
  }

  stopLayers() {
    for (const name of this.layers.keys()) void this.setLayer(name, 0);
  }

  sampleBass(side: number, dt: number, active: boolean) {
    if (!this.bus) return 0;
    const channel = this.bus.channels[side];
    if (!active || !this.volume || this.bus.context.state !== 'running') {
      channel.bass = 0;
    } else {
      const { analyser, spectrum, pressure } = channel;
      analyser.getFloatFrequencyData(spectrum);
      channel.bass = bassEnvelope(spectrum, this.bus.context.sampleRate / analyser.fftSize, channel.bass, dt);
      // Sample a short pressure average as well as the slower envelope. A
      // sustained bass note still moves the cone even at constant loudness.
      analyser.getFloatTimeDomainData(pressure);
      let mean = 0;
      for (let i = 0; i < pressure.length; i++) mean += pressure[i];
      return channel.bass * (.65 + .35 * Math.tanh(90 * mean / pressure.length));
    }
    return 0;
  }

  tapeLevel(side:number) {
    if(!this.bus || this.bus.context.state!=='running')return 0;
    const {meter,waveform}=this.bus.channels[side];
    meter.getFloatTimeDomainData(waveform);
    let power=0;
    for(const sample of waveform)power+=sample*sample;
    // Map the music's average power into the 30 illuminated bars on the fascia.
    return Math.min(30,Math.max(0,Math.round(30+10*Math.log10(power/waveform.length)*.65)));
  }

  // Full-spectrum RMS for the two small meters, only read while the panel is open.
  meter(side: number, samples: Float32Array<ArrayBuffer>) {
    if (!this.bus || !this.volume || this.bus.context.state !== 'running') return 0;
    this.bus.channels[side].analyser.getFloatTimeDomainData(samples);
    let sum = 0;
    for (const sample of samples) sum += sample * sample;
    return Math.max(0, Math.min(1, 1 + 10 * Math.log10(sum / samples.length) / 60));
  }

  dispose() {
    this.stopLayers();
    this.media?.disconnect();
    this.media = undefined;
    if (this.bus) void this.bus.context.close();
    this.bus = undefined;
  }
}
