import { useEffect, useState } from "react";
import { links } from "../data/site";

/** the lettering on the LED wall */
const WALL_INK = "#efeeea";

/** the opening scene is pale behind the finished robot and at the far end of the lens, and dark everywhere else */
const light = (screens: number) => (screens > 4.28 && screens < 5) || screens > 6.3;

export default function Nav() {
  const [open, setOpen] = useState(false);
  const [hide, setHide] = useState(false);
  const [ink, setInk] = useState<string>(WALL_INK);
  // takes the text colour of whatever it's lying on
  useEffect(() => {
    let raf = 0;
    const look = () => {
      raf = 0;
      const on = document.elementsFromPoint(window.innerWidth / 2, 36).find((e) => e.matches(".shot, main > section, footer"));
      if (!on) return;
      const b = on.getBoundingClientRect();
      const done = -b.top / Math.max(1, b.height - window.innerHeight);
      setInk(on.classList.contains("machine") ? (light(done * 6.7) ? "#070707" : WALL_INK) : getComputedStyle(on).color);
    };
    const ask = () => (raf ||= requestAnimationFrame(look));
    ask();
    window.addEventListener("scroll", ask, { passive: true });
    window.addEventListener("resize", ask);
    // a section changed its own colours without the page being scrolled
    window.addEventListener("ink", ask);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("ink", ask);
      window.removeEventListener("scroll", ask);
      window.removeEventListener("resize", ask);
    };
  }, []);
  // steps out of the way on the way down, comes back on the way up
  useEffect(() => {
    let last = window.scrollY;
    const on = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 6) return;
      setHide(y > last && y > 200);
      last = y;
    };
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", key);
    document.documentElement.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", key);
      document.documentElement.style.overflow = "";
    };
  }, [open]);
  return (
    <>
      <header className="nav" style={{ color: open ? "#fff" : ink }} data-hide={(hide && !open) || undefined}>
        <a href="#top" className="nav__name">
          Gokul A
        </a>
        <nav aria-label="Sections">
          {links.map(([t, h]) => (
            <a key={h} href={h}>
              {t}
            </a>
          ))}
        </nav>
        <button type="button" className="nav__menu" aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}>
          {open ? "Close" : "Menu"}
        </button>
      </header>
      <div id="menu" className="menu" data-open={open || undefined} inert={!open}>
        {links.map(([t, h]) => (
          <a key={h} href={h} onClick={() => setOpen(false)}>
            {t}
          </a>
        ))}
      </div>
    </>
  );
}
