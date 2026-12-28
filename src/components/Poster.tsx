/** the opening scene's own first frame, on screen until the live one fades in over it */
export default function Poster() {
  return (
    <picture className="machine__poster">
      <source media="(max-width: 859.98px)" srcSet="/opening-phone.webp" />
      <img src="/opening.webp" alt="" />
    </picture>
  );
}
