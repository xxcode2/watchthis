/**
 * Animated 3D background (item 10, Des 2026).
 *
 * One fixed layer behind all content: a slowly drifting perspective
 * grid (trading-terminal feel) plus two soft green glow orbs. CSS only
 * — no library, no canvas. Transform/opacity only, slow ambient motion.
 * pointer-events-none and aria-hidden so it never interferes with the
 * page; content cards stay solid above it. Reduced motion: the grid
 * and orbs go fully static (see globals.css).
 */
export function Background3D() {
  return (
    <div aria-hidden="true" className="bg3d">
      <div className="bg3d-orb bg3d-orb-a" />
      <div className="bg3d-orb bg3d-orb-b" />
      <div className="bg3d-grid-viewport">
        <div className="bg3d-grid-plane">
          <div className="bg3d-grid-mover" />
        </div>
      </div>
    </div>
  );
}
