/**
 * เสียงส่วนใหญ่สร้างขึ้นด้วย Web Audio API
 * ยกเว้นไฟล์เสียงจริงใน public/sounds: เพลงพื้นหลัง (bgm_adventure.mp3),
 * เสียงแม่น้ำ (river_loop.mp3) และเสียงเครื่องสูบน้ำ (pump_loop.mp3)
 * ถ้าโหลดไฟล์ไม่ได้ จะใช้เสียงที่สร้างด้วยโค้ดแทน
 */
export type Sfx = 'step' | 'stepRun' | 'jump' | 'land' | 'pickup' | 'drop' | 'quest' | 'accept' | 'levelup' | 'click' | 'error' | 'success' | 'motor' | 'checkpoint' | 'ui';

export class AudioManager {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private music!: GainNode;
  private sfx!: GainNode;
  private waterGain!: GainNode;
  private humGain!: GainNode;
  private pumpGain!: GainNode;
  /** true เมื่อโหลดไฟล์เสียงปั๊มสำเร็จ (ใช้แทนเสียงสังเคราะห์) */
  private pumpLoaded = false;
  private riverGain!: GainNode;
  private riverLoaded = false;
  private bgmGain!: GainNode;
  private bgmLoaded = false;
  private noiseBuf!: AudioBuffer;
  private nextNote = 0;
  private step = 0;
  private birdTimer = 3;
  volumes = { master: 0.8, music: 0.5, sfx: 0.8, muted: false };
  musicOn = true;

  /** ต้องเรียกจากการกดปุ่มของผู้ใช้ (นโยบาย autoplay ของเบราว์เซอร์) */
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    this.music = ctx.createGain(); this.music.connect(this.master);
    this.sfx = ctx.createGain(); this.sfx.connect(this.master);
    this.applyVolumes();

    // noise buffer
    this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    let b = 0;
    for (let i = 0; i < d.length; i++) { b = 0.97 * b + 0.03 * (Math.random() * 2 - 1); d[i] = b * 4 + (Math.random() * 2 - 1) * 0.15; }

    // เสียงน้ำไหล (ambient)
    const water = ctx.createBufferSource();
    water.buffer = this.noiseBuf; water.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.3;
    const lfoG = ctx.createGain(); lfoG.gain.value = 250;
    lfo.connect(lfoG); lfoG.connect(lp.frequency); lfo.start();
    this.waterGain = ctx.createGain(); this.waterGain.gain.value = 0;
    water.connect(lp); lp.connect(this.waterGain); this.waterGain.connect(this.sfx);
    water.start();

    // เสียงเครื่องจักร
    this.humGain = ctx.createGain(); this.humGain.gain.value = 0;
    const humLp = ctx.createBiquadFilter(); humLp.type = 'lowpass'; humLp.frequency.value = 320;
    for (const [f, type, g] of [[55, 'sawtooth', 0.5], [110, 'square', 0.15], [167, 'triangle', 0.2]] as [number, OscillatorType, number][]) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = f;
      const og = ctx.createGain(); og.gain.value = g;
      o.connect(og); og.connect(humLp); o.start();
    }
    humLp.connect(this.humGain); this.humGain.connect(this.sfx);

    // เสียงเครื่องสูบน้ำจริง (วนลูป) ดังขึ้นเมื่อเดินเข้าใกล้สถานีสูบน้ำ
    this.pumpGain = ctx.createGain(); this.pumpGain.gain.value = 0;
    this.pumpGain.connect(this.sfx);
    void this.loadLoop(ctx, 'pump_loop.mp3', this.pumpGain).then((ok) => { this.pumpLoaded = ok; });

    // เสียงแม่น้ำจริง (วนลูป) ดังขึ้นเบา ๆ เมื่อเข้าใกล้แม่น้ำ
    this.riverGain = ctx.createGain(); this.riverGain.gain.value = 0;
    this.riverGain.connect(this.sfx);
    void this.loadLoop(ctx, 'river_loop.mp3', this.riverGain).then((ok) => { this.riverLoaded = ok; });

    // เพลงพื้นหลัง เปิดคลอเบา ๆ ผ่านช่องเพลง (ตัวปรับระดับเพลงใช้ได้ตามเดิม)
    this.bgmGain = ctx.createGain(); this.bgmGain.gain.value = 0.55;
    this.bgmGain.connect(this.music);
    void this.loadLoop(ctx, 'bgm_adventure.mp3', this.bgmGain, false).then((ok) => { this.bgmLoaded = ok; });
    this.nextNote = ctx.currentTime + 0.5;
  }

  /** โหลดไฟล์เสียงจาก public/sounds แล้วเล่นวนลูปเข้า gain ที่กำหนด คืนค่า true เมื่อสำเร็จ */
  private async loadLoop(ctx: AudioContext, file: string, dest: GainNode, trimSilence = true): Promise<boolean> {
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}sounds/${file}`);
      if (!res.ok) return false;
      const buf = await ctx.decodeAudioData(await res.arrayBuffer());
      // ตัดช่วงเงียบที่ตัวเข้ารหัส mp3 เติมไว้หัว-ท้ายไฟล์ เพื่อให้วนลูปได้ไม่มีรอยต่อ
      const d = buf.getChannelData(0);
      let a = 0, b = d.length - 1;
      if (trimSilence) {
        while (a < b && Math.abs(d[a]) < 1e-4) a++;
        while (b > a && Math.abs(d[b]) < 1e-4) b--;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      src.loopStart = a / buf.sampleRate; src.loopEnd = (b + 1) / buf.sampleRate;
      src.connect(dest);
      src.start(0, src.loopStart);
      return true;
    } catch {
      // โหลดไม่ได้ ใช้เสียงที่สร้างด้วยโค้ดแทน
      return false;
    }
  }

  /** ปิดเสียงเกมชั่วคราว (เช่น ตอนเล่นคัตซีน) */
  ducked = false;
  setDucked(on: boolean) { this.ducked = on; this.applyVolumes(); }

  applyVolumes() {
    if (!this.ctx) return;
    const m = this.volumes.muted || this.ducked ? 0 : this.volumes.master;
    this.master.gain.setTargetAtTime(m, this.ctx.currentTime, 0.05);
    this.music.gain.setTargetAtTime(this.volumes.music * 0.35, this.ctx.currentTime, 0.05);
    this.sfx.gain.setTargetAtTime(this.volumes.sfx, this.ctx.currentTime, 0.05);
  }

  private env(g: GainNode, t: number, a: number, peak: number, dcy: number) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dcy);
  }
  private tone(freq: number, t: number, dur: number, type: OscillatorType = 'sine', vol = 0.3, dest?: AudioNode, slideTo?: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = ctx.createGain();
    this.env(g, t, 0.01, vol, dur);
    o.connect(g); g.connect(dest ?? this.sfx);
    o.start(t); o.stop(t + dur + 0.05);
  }
  private noise(t: number, dur: number, freq: number, vol: number, q = 1) {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource(); s.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); this.env(g, t, 0.005, vol, dur);
    s.connect(f); f.connect(g); g.connect(this.sfx);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  play(name: Sfx) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    switch (name) {
      case 'step': this.noise(t, 0.08, 500 + Math.random() * 200, 0.25, 0.8); break;
      case 'stepRun': this.noise(t, 0.07, 700 + Math.random() * 200, 0.32, 0.8); break;
      case 'jump': this.tone(300, t, 0.18, 'sine', 0.18, undefined, 520); break;
      case 'land': this.noise(t, 0.12, 300, 0.35); break;
      case 'pickup': this.tone(660, t, 0.1, 'triangle', 0.25); this.tone(990, t + 0.08, 0.16, 'triangle', 0.25); break;
      case 'drop': [880, 1175, 1568].forEach((f, i) => this.tone(f, t + i * 0.07, 0.25, 'sine', 0.22)); break;
      case 'accept': this.tone(523, t, 0.12, 'triangle', 0.25); this.tone(784, t + 0.1, 0.2, 'triangle', 0.25); break;
      case 'quest': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, t + i * 0.12, 0.35, 'triangle', 0.28)); this.tone(1047, t + 0.5, 0.6, 'sine', 0.2); break;
      case 'levelup': [392, 523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, t + i * 0.08, 0.3, 'square', 0.08)); break;
      case 'click': case 'ui': this.tone(900, t, 0.05, 'sine', 0.15); break;
      case 'error': this.tone(180, t, 0.25, 'square', 0.12, undefined, 140); break;
      case 'success': [659, 880, 1175].forEach((f, i) => this.tone(f, t + i * 0.1, 0.3, 'triangle', 0.25)); break;
      case 'motor': this.tone(60, t, 1.2, 'sawtooth', 0.2, undefined, 140); break;
      case 'checkpoint': this.tone(784, t, 0.15, 'sine', 0.22); this.tone(1175, t + 0.12, 0.3, 'sine', 0.22); break;
    }
  }

  /** อัปเดตเสียงแวดล้อมตามตำแหน่ง */
  update(dt: number, waterNear: number, machineNear: number, natureNear: number, paused: boolean) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    // เสียงแม่น้ำ: ได้ยินเฉพาะตอนเข้าใกล้ เบาลงตามระยะ
    const river = paused ? 0 : waterNear * waterNear;
    this.riverGain.gain.setTargetAtTime(this.riverLoaded ? river * 0.5 : 0, t, 0.4);
    this.waterGain.gain.setTargetAtTime(this.riverLoaded || paused ? 0 : 0.05 + waterNear * 0.4, t, 0.3);
    const machine = paused ? 0 : machineNear;
    // เสียงลดลงตามระยะแบบโค้ง (ใกล้ = ดังชัด ไกล = ค่อย ๆ จางหาย)
    this.pumpGain.gain.setTargetAtTime(this.pumpLoaded ? machine * machine * 0.9 : 0, t, 0.4);
    this.humGain.gain.setTargetAtTime(this.pumpLoaded ? 0 : machine * 0.25, t, 0.3);
    if (!paused && natureNear > 0.2) {
      this.birdTimer -= dt;
      if (this.birdTimer <= 0) {
        this.birdTimer = 2 + Math.random() * 5;
        const base = 2200 + Math.random() * 1500;
        const n = 2 + Math.floor(Math.random() * 3);
        for (let i = 0; i < n; i++) this.tone(base, t + i * 0.13, 0.09, 'sine', 0.06 * natureNear, undefined, base * 1.35);
      }
    }
    this.scheduleMusic();
  }

  /** เพลงพื้นหลังผ่อนคลาย สร้างจากโน้ตเพนทาโทนิก */
  private scheduleMusic() {
    const ctx = this.ctx!;
    if (this.bgmLoaded || this.volumes.music <= 0.001) { this.nextNote = ctx.currentTime + 0.2; return; }
    const chords = [[261.6, 329.6, 392.0], [220.0, 261.6, 329.6], [174.6, 220.0, 261.6], [196.0, 246.9, 293.7]];
    const scale = [523.3, 587.3, 659.3, 784.0, 880.0, 1046.5];
    while (this.nextNote < ctx.currentTime + 0.3) {
      const t = this.nextNote;
      const beat = this.step % 16;
      const chord = chords[Math.floor(this.step / 16) % chords.length];
      if (beat === 0) chord.forEach((f) => this.tone(f, t, 3.6, 'sine', 0.09, this.music));
      if (beat % 4 === 0) this.tone(chord[0] / 2, t, 0.9, 'triangle', 0.12, this.music);
      if (Math.random() < 0.45) this.tone(scale[Math.floor(Math.random() * scale.length)], t, 0.6, 'triangle', 0.07, this.music);
      this.step++;
      this.nextNote += 0.25;
    }
  }
}
