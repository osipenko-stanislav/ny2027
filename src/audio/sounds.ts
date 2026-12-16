// Adapted from beUI lib/sounds at 67697be8d8e5a2a167d5bc83fd0e5170cefc2c92 (MIT, public/beui-license.txt).
import { defineSound } from './engine'

/** An ultra-soft acoustic puff, for subtle hover hints, tooltips and micro-badges. */
export const whisperSound = defineSound({
  name: "Whisper",
  duration: 0.08,
  vary: 0.03,
  room: 0.06,
  build: (v) => {
    v.noise({ filter: "lowpass", freq: 1100, attack: 0.008, decay: 0.05, gain: 0.25 });
    v.strike({ freq: 480, material: "plastic", decay: 0.025, gain: 0.2 });
  },
});

/** A resonant brass bell chime with rich natural partials, for alarms, timers and reminders. */
export const bellSound = defineSound({
  name: "Bell",
  duration: 0.5,
  room: 0.32,
  build: (v) => {
    v.click({ freq: 3800, q: 1.4, decay: 0.003, gain: 0.18 });
    v.strike({ freq: 659.25, material: "bell", bend: 1.003, decay: 0.45, gain: 0.5 });
    v.tone({ freq: 1318.5, decay: 0.3, gain: 0.25 });
    v.tone({ freq: 1977.75, decay: 0.18, gain: 0.12 });
  },
});

/** A bright crystalline sparkle chime, for starring repositories and bookmarks. */
export const starSound = defineSound({
  name: "Star",
  duration: 0.4,
  room: 0.28,
  build: (v) => {
    v.click({ freq: 5200, q: 2, decay: 0.003, gain: 0.25 });
    v.strike({ freq: 1760, material: "bell", decay: 0.35, gain: 0.5 });
    v.strike({ freq: 2637, material: "bell", at: 0.03, decay: 0.32, gain: 0.4 });
    v.tone({ freq: 3520, at: 0.03, decay: 0.2, gain: 0.2 });
  },
});

/** A fingertip on glass: a crisp contact, a small glass ring and a soft knock under it. */
export const tapSound = defineSound({
  name: "Tap",
  duration: 0.08,
  vary: 0.04,
  room: 0.1,
  build: (v) => {
    v.click({ freq: 3600, q: 1.6, decay: 0.004, gain: 0.55 });
    v.strike({ freq: 2150, material: "glass", decay: 0.04, gain: 0.32 });
    v.strike({ freq: 210, material: "wood", bend: 1.25, decay: 0.03, gain: 0.45 });
  },
});

/** A keystroke: the key's click, its spring, and a soft thock as it bottoms out. */
export const typeSound = defineSound({
  name: "Type",
  duration: 0.05,
  vary: 0.08,
  room: 0.06,
  build: (v) => {
    v.click({ freq: 3200, q: 1.2, decay: 0.007, gain: 0.55 });
    v.click({ freq: 6200, q: 3, at: 0.005, decay: 0.002, gain: 0.12 });
    v.strike({ freq: 330, material: "wood", bend: 1.2, at: 0.004, decay: 0.025, gain: 0.35 });
  },
});

/** A soft rising whoosh that lands with a light glass touch, for menus, popovers and dialogs opening. */
export const openSound = defineSound({
  name: "Open",
  duration: 0.2,
  room: 0.2,
  build: (v) => {
    v.noise({ freq: 600, to: 2600, q: 1.2, attack: 0.035, decay: 0.11, gain: 0.75 });
    v.noise({ freq: 4500, to: 6000, q: 1, attack: 0.03, decay: 0.07, gain: 0.05 });
    v.strike({ freq: 1320, material: "glass", at: 0.05, decay: 0.07, gain: 0.12 });
  },
});

/** The open whoosh falling and a little quicker, settling with a soft low tap, for things closing. */
export const closeSound = defineSound({
  name: "Close",
  duration: 0.16,
  room: 0.18,
  build: (v) => {
    v.noise({ freq: 2600, to: 700, q: 1.2, attack: 0.012, decay: 0.09, gain: 0.7 });
    v.click({ freq: 1400, q: 1.2, at: 0.05, decay: 0.006, gain: 0.2 });
    v.strike({ freq: 260, material: "wood", bend: 1.2, at: 0.05, decay: 0.045, gain: 0.3 });
  },
});

/** A crisp detent, like a dial clicking into a notch, for tabs, segmented controls and menu choices. */
export const selectSound = defineSound({
  name: "Select",
  duration: 0.05,
  room: 0.08,
  build: (v) => {
    v.click({ freq: 4500, q: 2.5, decay: 0.003, gain: 0.45 });
    v.strike({ freq: 1700, material: "metal", decay: 0.028, gain: 0.3 });
    v.strike({ freq: 520, material: "wood", bend: 1.15, decay: 0.012, gain: 0.25 });
  },
});

/** A soft upward glass flourish, for revealing hidden content, passwords and secret keys. */
export const revealSound = defineSound({
  name: "Reveal",
  duration: 0.22,
  room: 0.2,
  build: (v) => {
    v.click({ freq: 4200, q: 1.8, decay: 0.003, gain: 0.25 });
    v.tone({ freq: 587.3, to: 1174.6, glide: 0.08, attack: 0.01, decay: 0.14, gain: 0.45 });
    v.strike({ freq: 1760, material: "glass", at: 0.06, decay: 0.14, gain: 0.4 });
  },
});

/** A three-note ascending arpeggio on tuned bells, for milestones and completions. */
export const chimeSound = defineSound({
  name: "Chime",
  duration: 0.4,
  room: 0.3,
  build: (v) => {
    for (const [at, freq] of [
      [0.0, 880],
      [0.035, 1108.7],
      [0.07, 1318.5],
    ] as const) {
      v.click({ freq: 4500, q: 1.2, at, decay: 0.003, gain: 0.15 });
      v.strike({ freq, material: "bell", at, decay: 0.32, gain: 0.4 });
    }
  },
});

/** Two soft mallet notes on a wooden bar, rising a fifth, for a saved or completed action. */
export const successSound = defineSound({
  name: "Success",
  duration: 0.5,
  room: 0.25,
  build: (v) => {
    v.click({ freq: 2500, q: 1, decay: 0.004, gain: 0.18 });
    v.strike({ freq: 1047, material: "mallet", decay: 0.28, gain: 0.5 });
    v.click({ freq: 2500, q: 1, at: 0.085, decay: 0.004, gain: 0.18 });
    v.strike({ freq: 1568, material: "mallet", at: 0.085, decay: 0.38, gain: 0.5 });
  },
});

/** Two dull wooden knocks falling, with a soft beat in each, for a failed action. */
export const errorSound = defineSound({
  name: "Error",
  duration: 0.35,
  room: 0.15,
  build: (v) => {
    for (const [at, freq, decay] of [
      [0, 330, 0.12],
      [0.1, 262, 0.2],
    ] as const) {
      v.click({ freq: 1200, q: 1, at, decay: 0.006, gain: 0.28 });
      v.strike({ freq, material: "wood", bend: 1.08, at, decay, gain: 0.5 });
      // A second body a hair flat beats against the first: the old buzz, softened.
      v.tone({ freq: freq * 1.012, at, decay: decay * 0.8, gain: 0.18 });
      v.tone({ freq: freq / 2, bend: 1.2, at, decay: decay * 0.5, gain: 0.22 });
    }
  },
});

/** Two quick rising metal clicks, like a mechanical tumbler releasing, for unlocking. */
export const unlockSound = defineSound({
  name: "Unlock",
  duration: 0.14,
  room: 0.12,
  build: (v) => {
    v.click({ freq: 2200, q: 1.6, at: 0.01, decay: 0.004, gain: 0.4 });
    v.strike({ freq: 1800, material: "metal", at: 0.01, decay: 0.025, gain: 0.35 });
    v.click({ freq: 3600, q: 2, at: 0.032, decay: 0.004, gain: 0.5 });
    v.strike({ freq: 2400, material: "metal", at: 0.032, decay: 0.035, gain: 0.45 });
  },
});

// Bencho free sounds, adapted for our voice engine (MIT, public/bencho-license.txt).
export const crinkleSound = defineSound({
  name: 'Crinkle', duration: 0.12, vary: 0.08, room: 0,
  build(v) {
    v.noise({ freq: 3400, at: 0, q: 2, attack: .001, decay: .022, gain: .05 })
    v.noise({ freq: 2600, at: .034, q: 2, attack: .001, decay: .018, gain: .04 })
    v.noise({ freq: 4200, at: .061, q: 2, attack: .001, decay: .016, gain: .035 })
    v.noise({ freq: 3000, at: .092, q: 2, attack: .001, decay: .024, gain: .045 })
  },
})

export const glintSound = defineSound({
  name: 'Glint', duration: .03, room: .08,
  build(v) {
    v.tone({ freq: 2270, to: 2080, glide: .01, attack: .001, decay: .03, gain: .04 })
    v.tone({ freq: 3370, to: 3100, attack: .001, decay: .026, gain: .032 })
    v.noise({ freq: 4200, q: 1.2, attack: .001, decay: .018, gain: .04 })
    v.tone({ freq: 520, to: 420, attack: .001, decay: .03, gain: .0096 })
  },
})

// A small hinge click followed by the ring of the lenses.
export const glassesSound = defineSound({
  name: 'Glasses', duration: .24, room: .1, vary: .025,
  build(v) {
    v.strike({ material: 'metal', freq: 2650, decay: .038, gain: .14 })
    v.strike({ material: 'glass', freq: 1580, at: .018, decay: .22, gain: .22 })
  },
})
