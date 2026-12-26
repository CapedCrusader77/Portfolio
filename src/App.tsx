import { Component, Suspense, lazy, useEffect, useState, type ReactNode } from "react";
import { About, Process, Stack } from "./components/About";
import Contact from "./components/Contact";
import Lab from "./components/Lab";
import Nav from "./components/Nav";
import Terminal from "./components/Terminal";
import Work from "./components/Work";
import { current, jobs, spray } from "./lib/paint";

// three.js is most of this site's weight, so the words never wait for it
const Machine = lazy(() => import("./components/Machine"));

function PaintPots() {
  const [at, setAt] = useState(() => jobs.indexOf(current()));
  useEffect(() => {
    const on = (e: Event) => setAt((e as CustomEvent<number>).detail);
    window.addEventListener("paint", on);
    return () => window.removeEventListener("paint", on);
  }, []);
  return (
    <div className="pots" role="group" aria-label="Paint the car">
      <span>{jobs[at].name}</span>
      {jobs.map((j, i) => (
        <button key={j.name} type="button" className="pot" aria-label={j.name} aria-pressed={i === at} onClick={() => spray(i)}>
          <i style={{ background: j.chip }} />
        </button>
      ))}
    </div>
  );
}

function Intro() {
  return (
    <>
      <h1>
        <span className="sr">Gokul A. </span>I build robots that move and AI that actually makes sense.
      </h1>
      <div className="machine__side">
        <p>AI, cybersecurity and robotics. Studying at VIT Chennai and IIT Madras. Scroll to take the car apart, drag to spin it.</p>
        <PaintPots />
      </div>
    </>
  );
}

/** if the 3D scene can't load, the introduction still stands on its own */
class Guard extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export default function App() {
  const waiting = (
    <section id="top" className="machine">
      <div className="machine__stage">
        <div className="machine__intro">
          <Intro />
        </div>
      </div>
    </section>
  );
  return (
    <>
      <Nav />
      <main>
        <Guard fallback={waiting}>
          <Suspense fallback={waiting}>
            <Machine intro={<Intro />} />
          </Suspense>
        </Guard>
        <About />
        <Work />
        <Stack />
        <Process />
        <Lab />
        <Terminal />
      </main>
      <Contact />
    </>
  );
}
