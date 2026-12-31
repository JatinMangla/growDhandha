/**
 * The two light layers a `.fx-card` needs. Rendered as real elements because
 * `bracket-frame` already claims ::before and ::after on these cards.
 */
export function CardFx() {
  return (
    <>
      <span className="fx-sheen" aria-hidden="true" />
      <span className="fx-edge" aria-hidden="true" />
    </>
  );
}
