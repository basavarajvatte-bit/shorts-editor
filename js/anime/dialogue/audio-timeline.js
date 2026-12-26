// audio-timeline.js - plays the timed dialogue lines along the story timeline.
// One timer per line, cancelled together; a second start() cancels the first,
// so tapping Play twice can never double the voices.

export function createAudioTimeline(options = {}) {
  const registry = options.registry;
  const getProfiles = options.getProfiles || (() => []);
  const onStatus = options.onStatus || (() => {});
  const timers = [];
  let playing = false;
  let generation = 0;

  const clearTimers = () => {
    while (timers.length) clearTimeout(timers.pop());
  };

  const profileFor = (name) => {
    const list = getProfiles();
    return list.find((p) => p.character === name) || { character: name, pitch: 1, rate: 1, language: 'en-IN' };
  };

  return {
    get playing() { return playing; },
    async start(plan, fromTime = 0) {
      if (!plan || !plan.scenes) return { ok: false, reason: 'No plan.' };
      this.stop();
      const provider = registry.pick();
      if (!provider) {
        onStatus('Voice unavailable on this device — no speech voices installed.');
        return { ok: false, reason: 'no voice provider available' };
      }
      const myGeneration = ++generation;
      playing = true;
      onStatus('Voice ready: ' + provider.name + '.');
      const now = Number(fromTime) || 0;
      let scheduled = 0;
      for (const scene of plan.scenes) {
        for (const line of scene.dialogue || []) {
          if (line.start === undefined || line.end <= now) continue;
          const delay = Math.max(0, (line.start - now) * 1000);
          const profile = profileFor(line.speaker);
          const timer = setTimeout(async () => {
            if (myGeneration !== generation) return;   // a newer play cancelled this one
            await provider.generateSpeech(line, profile);
          }, delay);
          timers.push(timer);
          scheduled += 1;
        }
      }
      const totalMs = Math.max(0, (plan.duration - now) * 1000);
      timers.push(setTimeout(() => {
        if (myGeneration === generation) { playing = false; onStatus('Playback finished.'); }
      }, totalMs));
      return { ok: true, scheduled, provider: provider.id };
    },
    stop() {
      generation += 1;
      clearTimers();
      playing = false;
      const provider = registry.pick();
      if (provider) provider.cancel();
      else for (const p of registry.list()) if (p.cancel) p.cancel();
    },
  };
}
