/**
 * Five bars rising and falling, in the slot where the other notes put an icon.
 *
 * The processing note used to be a static info mark and a line of text, which
 * is the one place in the app where nothing moves for several seconds — OCR on
 * a photographed receipt is the longest wait here — and a still screen during
 * a long job reads as a hung one.
 *
 * Adapted from the «Level Bars» loader in UI Moments (guanmo-ai/ui-moments,
 * MIT). It is decorative: the sentence beside it carries the meaning, so screen
 * readers are told to skip it.
 */
export function LevelBars() {
  return (
    <span className="level-bars" aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
      <i />
    </span>
  )
}
