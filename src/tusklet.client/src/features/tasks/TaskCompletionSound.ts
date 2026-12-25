const chime = [
  { frequency: 523.25, offset: 0, duration: 0.48 },
  { frequency: 659.25, offset: 0.085, duration: 0.72 },
];
const attackDuration = 0.018;
const peakGain = 0.055;
const fadeFloor = peakGain * 0.001;

export default class TaskCompletionSound {
  private context?: AudioContext;
  private ready?: Promise<void>;

  prepare() {
    if (typeof AudioContext !== "function") {
      return;
    }
    try {
      const context = (this.context ??= new AudioContext());
      if (context.state !== "running") {
        this.ready = context.resume().catch(() => undefined);
      }
    } catch {
      this.context = undefined;
    }
  }

  async play() {
    const context = this.context;
    await this.ready;
    if (context !== this.context || context?.state !== "running") {
      return;
    }

    const onset = context.currentTime;
    for (const { frequency, offset, duration } of chime) {
      const start = onset + offset;
      const end = start + duration;
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      oscillator.frequency.setValueAtTime(frequency, start);
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(peakGain, start + attackDuration);
      envelope.gain.exponentialRampToValueAtTime(fadeFloor, end);
      oscillator.connect(envelope).connect(context.destination);
      oscillator.onended = () => {
        oscillator.disconnect();
        envelope.disconnect();
      };
      oscillator.start(start);
      oscillator.stop(end);
    }
  }

  close() {
    void this.context?.close().catch(() => undefined);
    this.context = undefined;
    this.ready = undefined;
  }
}
