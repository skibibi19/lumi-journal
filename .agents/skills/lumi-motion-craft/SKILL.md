---
name: lumi-motion-craft
description: >-
  Tactile mechanical key-switch & analog instrument motion system for Lumi.
  Replaces mushy floaty fades with crisp physical key travel, LED VU-meter
  sequencers, blinking hardware status dots, and snappy spring detents.
---

# Lumi Motion Skill — Mechanical Instrument Choreography

Motion should feel like pressing an **OP-1 synthesizer key switch**, winding a **35mm film camera**, or watching a **hardware LED meter lock into place**.

## 1. Signature Primitives
- **`HardwarePress`:** Offset solid-shadow key switch. On press: translates `(+2.5px, +2.5px)` collapsing the hard shadow, then snaps back crisply (`speed: 70, bounciness: 3`).
- **`LiveBlink`:** Hard-step hardware LED indicator (`● REC`, terminal block cursor `█`) pulsing cleanly every ~900ms.
- **`VuMeter`:** 20-segment vertical/horizontal LED bar array that lights up sequentially in crisp mechanical ticks on load or date change.
- **`FilmSnap`:** Fast asymmetrical wipe + subtle crisp detent (`duration: 210ms`, `Easing.out(Easing.poly(4))`) on tab transitions.
- **`LayoutAnimation`:** Crisp spring damping (`0.84`, `200ms`) for filter/list switches.

## 2. Guardrails
- Always pair mechanical actions (shutter, preset add, favorite, delete) with crisp `expo-haptics`.
- Keep all `transform` / `opacity` loops on `useNativeDriver: true`.
- Preserve instant clarity and snappy responsiveness over slow decorative fades.
