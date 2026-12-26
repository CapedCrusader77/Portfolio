import { useRef, type ReactNode } from "react";
import MapRoom from "./lab/MapRoom";
import Breach from "./lab/Breach";
import Learn from "./lab/Learn";
import Limit from "./lab/Limit";
import { Backlash, Balance, Clock, Reach } from "./lab/benches";
import { Flex, clamp, useScrollFrame } from "./ui";

const benches: [string, string, ReactNode][] = [
  ["Learn", "A neural network, training right now. Tap to add an example and watch it change its mind.", <Learn />],
  ["Breach", "Amber packets are attacks. The firewall can't read a request, so some slip past it. Turn on the IDS.", <Breach />],
  ["Mapping", "The rover has never seen this floor. Tap a room to send it there.", <MapRoom />],
  ["Reach", "Three joints, one target. Move over it, press to grip.", <Reach />],
  ["Balance", "It pushes the cart to stay under the weight. Try to knock it over.", <Balance />],
  ["Pass or fail", "1,000 simulated gearboxes from MotionProof. Drag the line to set how much error you'd accept.", <Limit />],
  ["Backlash", "Turn the brass gear back and forth. The steel one waits for the gap to close.", <Backlash />],
  ["Local time", "Where I am, in case you're about to write.", <Clock />],
];

/** eight working benches on one long table that slides sideways as the page scrolls */
export default function Lab() {
  const ref = useRef<HTMLElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  useScrollFrame(ref, (b, vh) => {
    const r = rail.current;
    if (!r) return;
    const pinned = getComputedStyle(r.parentElement!).position === "sticky";
    const over = r.scrollWidth - document.documentElement.clientWidth;
    r.style.transform = pinned ? `translate3d(${-clamp(-b.top / (b.height - vh)) * over}px,0,0)` : "";
  });
  // bring a bench into view when the keyboard lands on it
  const seek = (e: React.FocusEvent) => {
    const s = ref.current!;
    const r = rail.current!;
    if (getComputedStyle(r.parentElement!).position !== "sticky" || !(e.target as HTMLElement).matches(":focus-visible")) return;
    const card = (e.target as HTMLElement).closest<HTMLElement>(".bench")!;
    r.parentElement!.scrollLeft = 0;
    const over = r.scrollWidth - document.documentElement.clientWidth;
    window.scrollTo({ top: s.offsetTop + clamp((card.offsetLeft - 60) / over) * (s.offsetHeight - window.innerHeight) });
  };
  return (
    <section id="lab" className="lab" ref={ref}>
      <div className="lab__pin">
        <div className="lab__rail" ref={rail} onFocus={seek}>
          <div className="lab__head">
            <Flex>Please touch</Flex>
            <p>AI, security and robotics on one long table. Everything here is computed live, and most of it reacts to you.</p>
          </div>
          {benches.map(([t, d, el]) => (
            <article key={t} className="bench" data-cursor="Try it">
              <h3>{t}</h3>
              <p>{d}</p>
              {el}
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
