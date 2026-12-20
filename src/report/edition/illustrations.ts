/**
 * Self-contained monochrome & spot-accent broadsheet editorial illustrations
 * rendered purely via inline SVG (zero external network or asset fetches).
 */

/** Wide hero woodcut-style plate showing night-desk verification watch and printing press gears. */
export function renderNightWatchIllustration(
  caughtCount: number,
  beforeRate: number,
  afterRate: number,
): string {
  return `<figure class="editorial-figure editorial-hero-figure">
  <svg viewBox="0 0 640 310" class="editorial-svg" role="img" aria-label="Illustrated night desk verifying tests while main branch sleeps">
    <defs>
      <pattern id="halftone-dots" width="8" height="8" patternUnits="userSpaceOnUse">
        <circle cx="2" cy="2" r="1.2" fill="currentColor" opacity="0.22" />
        <circle cx="6" cy="6" r="1.2" fill="currentColor" opacity="0.16" />
      </pattern>
      <pattern id="woodcut-lines" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-25)">
        <line x1="0" y1="0" x2="0" y2="6" stroke="currentColor" stroke-width="1.1" opacity="0.2" />
      </pattern>
    </defs>
    <rect x="2" y="2" width="636" height="306" fill="url(#halftone-dots)" stroke="currentColor" stroke-width="2" />
    <rect x="10" y="10" width="620" height="290" fill="none" stroke="currentColor" stroke-width="1" />

    <!-- Night sky & crescent moon -->
    <rect x="22" y="22" width="596" height="170" fill="url(#woodcut-lines)" stroke="currentColor" stroke-width="1.2" />
    <circle cx="105" cy="78" r="28" fill="var(--accent)" opacity="0.88" />
    <circle cx="118" cy="70" r="24" fill="var(--paper)" />
    <circle cx="210" cy="48" r="2.2" fill="currentColor" />
    <circle cx="290" cy="62" r="1.8" fill="currentColor" />
    <circle cx="515" cy="54" r="2.4" fill="currentColor" />
    <circle cx="562" cy="84" r="1.7" fill="currentColor" />

    <!-- Printing press / desk silhouette -->
    <rect x="46" y="192" width="548" height="16" fill="var(--charcoal)" />
    <rect x="180" y="108" width="280" height="84" fill="var(--paper-card)" stroke="currentColor" stroke-width="2.2" />
    <line x1="196" y1="128" x2="345" y2="128" stroke="currentColor" stroke-width="3" />
    <line x1="196" y1="144" x2="320" y2="144" stroke="currentColor" stroke-width="1.6" />
    <line x1="196" y1="158" x2="340" y2="158" stroke="currentColor" stroke-width="1.6" />
    <line x1="196" y1="172" x2="295" y2="172" stroke="currentColor" stroke-width="1.6" />

    <!-- Magnifying lens & stamp seal on sheet -->
    <circle cx="404" cy="146" r="24" fill="var(--paper)" stroke="currentColor" stroke-width="2.8" />
    <line x1="421" y1="163" x2="444" y2="184" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" />
    <path d="M394 146 l7 7 l14 -15" fill="none" stroke="var(--accent)" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" />

    <!-- Press roller gears -->
    <circle cx="110" cy="148" r="32" fill="var(--paper)" stroke="currentColor" stroke-width="2.4" />
    <circle cx="110" cy="148" r="12" fill="var(--charcoal)" />
    <circle cx="528" cy="148" r="28" fill="var(--paper)" stroke="currentColor" stroke-width="2.4" />
    <circle cx="528" cy="148" r="10" fill="var(--accent)" />

    <!-- Bottom editorial caption strip inside plate -->
    <rect x="22" y="218" width="596" height="68" fill="var(--paper-card)" stroke="currentColor" stroke-width="1.4" />
    <text x="42" y="245" font-family="Georgia, serif" font-weight="700" font-size="14" fill="currentColor">NIGHT DESK DISPATCH PLATE NO. 1</text>
    <text x="42" y="268" font-family="Arial, sans-serif" font-size="13" fill="currentColor">${caughtCount} weak spots sealed overnight · Bug-catch rate moved ${beforeRate}% → ${afterRate}% · Main branch untouched</text>
  </svg>
  <figcaption class="editorial-caption">Illustration: Isolated test bench verifying new checks while your main app stays locked.</figcaption>
</figure>`;
}

/** Portrait woodcut-style Safety Lock plate matching News1 center column slot. */
export function renderSafetyLockIllustration(): string {
  return `<figure class="editorial-figure">
  <svg viewBox="0 0 260 220" class="editorial-svg" role="img" aria-label="Safety lock illustration protecting production code">
    <defs>
      <pattern id="vault-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="6" stroke="currentColor" stroke-width="1" opacity="0.22" />
      </pattern>
    </defs>
    <rect x="2" y="2" width="256" height="216" fill="url(#vault-hatch)" stroke="currentColor" stroke-width="2" />
    <rect x="18" y="18" width="224" height="184" fill="var(--paper-card)" stroke="currentColor" stroke-width="1.4" />
    <path d="M98 92 V70 a32 32 0 0 1 64 0 V92" fill="none" stroke="currentColor" stroke-width="5" />
    <rect x="82" y="90" width="96" height="72" rx="4" fill="var(--charcoal)" stroke="currentColor" stroke-width="2" />
    <circle cx="130" cy="120" r="9" fill="var(--paper)" />
    <rect x="126" y="124" width="8" height="18" fill="var(--paper)" />
    <text x="130" y="186" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="12" fill="var(--accent)">TESTS ONLY · CODE LOCKED</text>
  </svg>
  <figcaption class="editorial-caption">Every overnight commit touches test files only; app code cannot change.</figcaption>
</figure>`;
}

/** Inspection press plate for News2 left & right columns. */
export function renderInspectionIllustration(passed: boolean): string {
  const stampLabel = passed ? "INSPECTION PASSED" : "REVIEW REQUIRED";
  const accentColor = passed ? "var(--ok-ink)" : "var(--accent)";

  return `<figure class="editorial-figure">
  <svg viewBox="0 0 320 175" class="editorial-svg" role="img" aria-label="Morning inspection stamp graphic">
    <rect x="2" y="2" width="316" height="171" fill="var(--paper-alt)" stroke="currentColor" stroke-width="2" />
    <line x1="20" y1="36" x2="210" y2="36" stroke="currentColor" stroke-width="2.5" />
    <line x1="20" y1="54" x2="180" y2="54" stroke="currentColor" stroke-width="1.4" />
    <line x1="20" y1="70" x2="205" y2="70" stroke="currentColor" stroke-width="1.4" />
    <line x1="20" y1="86" x2="160" y2="86" stroke="currentColor" stroke-width="1.4" />
    <g transform="translate(215 92) rotate(-10)">
      <rect x="-78" y="-22" width="156" height="44" fill="var(--paper)" stroke="${accentColor}" stroke-width="3" />
      <text x="0" y="5" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="12.5" fill="${accentColor}">${stampLabel}</text>
    </g>
    <text x="20" y="150" font-family="Arial, sans-serif" font-size="11.5" fill="currentColor">Verified against independent quality checks</text>
  </svg>
</figure>`;
}
