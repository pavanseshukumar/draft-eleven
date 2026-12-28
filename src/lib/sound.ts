"use client";

import { useEffect, useRef } from "react";
import type { Match } from "@/domain/match/match";
import { soundBetween, type MatchSound } from "@/domain/match/sounds";
import { deviceStore } from "@/persistence/device-store";

export type Sound = MatchSound | "turn" | "tick" | "react";

/** On unless it has been switched off on this device. */
export const mutedStore = deviceStore<boolean>("draft-xi:muted");

interface Note {
  /** In hertz. Slides to `to` when given. Without a frequency it is a burst of noise. */
  hz?: number;
  to?: number;
  wave?: OscillatorType;
  /** Seconds after the sound starts. */
  at?: number;
  seconds: number;
  /** 0 to 1. */
  level: number;
}

const KNOCK = (at: number): Note[] => [
  { at, seconds: 0.05, level: 0.5 },
  { at, hz: 220, to: 90, seconds: 0.14, level: 0.9 },
];

/** Made here rather than played from files: nothing to download, and nothing to license. */
const SOUNDS: Record<Sound, Note[]> = {
  start: [{ hz: 392, seconds: 0.14, level: 0.4 }, { hz: 523, at: 0.12, seconds: 0.14, level: 0.4 }, { hz: 659, at: 0.24, seconds: 0.26, level: 0.45 }],
  finish: [{ hz: 523, seconds: 0.16, level: 0.4 }, { hz: 659, at: 0.14, seconds: 0.16, level: 0.4 }, { hz: 784, at: 0.28, seconds: 0.16, level: 0.4 }, { hz: 1047, at: 0.42, seconds: 0.6, level: 0.5 }],
  // After the sound of the move that ended the turn before.
  turn: [{ hz: 659, at: 0.25, seconds: 0.16, level: 0.5 }, { hz: 988, at: 0.4, seconds: 0.34, level: 0.5 }],
  pick: [{ hz: 330, to: 495, seconds: 0.12, level: 0.5 }],
  flip: [{ seconds: 0.09, level: 0.35 }, { hz: 440, to: 587, at: 0.05, seconds: 0.12, level: 0.35 }],
  right: [{ hz: 784, seconds: 0.12, level: 0.45 }, { hz: 1175, at: 0.11, seconds: 0.32, level: 0.45 }],
  wrong: [{ hz: 233, wave: "triangle", seconds: 0.16, level: 0.6 }, { hz: 175, wave: "triangle", at: 0.17, seconds: 0.3, level: 0.6 }],
  clue: [{ hz: 587, to: 698, seconds: 0.09, level: 0.3 }],
  buzz: [{ hz: 185, wave: "square", seconds: 0.38, level: 0.35 }, { hz: 139, wave: "square", seconds: 0.38, level: 0.25 }],
  bid: [{ hz: 698, seconds: 0.07, level: 0.4 }, { hz: 880, at: 0.06, seconds: 0.09, level: 0.4 }],
  hammer: [...KNOCK(0), ...KNOCK(0.16)],
  tick: [{ hz: 1200, wave: "triangle", seconds: 0.045, level: 0.4 }],
  react: [{ hz: 520, to: 940, seconds: 0.08, level: 0.3 }],
};
const VOLUME = 0.4;

let audio: { context: AudioContext; out: AudioNode; noise: AudioBuffer } | null = null;

/** Browsers stay silent until the page has been tapped, and iPhones again after a call or another app. */
function unlock() {
  if (mutedStore.get()) return;
  if (!audio) {
    if (typeof AudioContext === "undefined") return;
    const context = new AudioContext();
    const out = context.createGain();
    out.gain.value = VOLUME;
    out.connect(context.destination);
    const noise = context.createBuffer(1, context.sampleRate * 0.1, context.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    audio = { context, out, noise };
  }
  if (audio.context.state !== "running") audio.context.resume().catch(() => {});
}

/** Readies the sound at every tap. Costs nothing once it is running. */
export function useSoundUnlock() {
  useEffect(() => {
    const events = ["pointerup", "click", "keydown"] as const;
    for (const e of events) window.addEventListener(e, unlock, { capture: true, passive: true });
    return () => {
      for (const e of events) window.removeEventListener(e, unlock, { capture: true });
    };
  }, []);
}

/** Does nothing when sounds are off or the browser does not allow them yet. A late sound is worse than none. */
export function play(sound: Sound) {
  if (!audio || audio.context.state !== "running" || mutedStore.get()) return;
  const { context, out, noise } = audio;
  for (const { hz, to, wave = "sine", at = 0, seconds, level } of SOUNDS[sound]) {
    const start = context.currentTime + at;
    const end = start + seconds;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(level, start + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, end);
    let source: AudioScheduledSourceNode;
    if (hz === undefined) source = new AudioBufferSourceNode(context, { buffer: noise });
    else {
      const tone = new OscillatorNode(context, { type: wave, frequency: hz });
      if (to !== undefined) {
        tone.frequency.setValueAtTime(hz, start);
        tone.frequency.exponentialRampToValueAtTime(to, end);
      }
      source = tone;
    }
    source.connect(gain).connect(out);
    source.start(start);
    source.stop(end);
  }
}

/** Plays what happens in a match as it changes. `undefined` while it is loading. */
export function useMatchSounds(match: Match | null | undefined) {
  const before = useRef(match);
  useEffect(() => {
    const sound = before.current !== undefined && match !== undefined ? soundBetween(before.current, match) : null;
    before.current = match;
    if (sound) play(sound);
  }, [match]);
}

/** Counts down the last `from` seconds before `deadline`, in server time. Null when there is nothing to count. */
export function useTicks(deadline: number | null, from: number, clockOffset: number) {
  useEffect(() => {
    if (deadline === null) return;
    const timers = Array.from({ length: from }, (_, i) => deadline - (i + 1) * 1000 - Date.now() - clockOffset)
      .filter((wait) => wait > 0)
      .map((wait) => setTimeout(() => play("tick"), wait));
    return () => timers.forEach(clearTimeout);
  }, [deadline, from, clockOffset]);
}
