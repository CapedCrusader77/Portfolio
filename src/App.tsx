import { Component, Suspense, lazy, type ReactNode } from "react";
import { About, Process, Stack, Strip } from "./components/About";
import Contact from "./components/Contact";
import Cursor from "./components/Cursor";
import Lab from "./components/Lab";
import Nav from "./components/Nav";
import Poster from "./components/Poster";
import Swarm from "./components/Swarm";
import Terminal from "./components/Terminal";
import Work from "./components/Work";

// three.js is most of this site's weight, so the words never wait for it
// (but it starts downloading alongside them)
const scene = import("./components/Machine");
scene.catch(() => {});
const Machine = lazy(() => scene);

function Intro() {
  return (
    <>
      <h1>
        <span className="sr">Gokul A. </span>I build robots that move and AI that actually makes sense.
      </h1>
      <div className="machine__side">
        <p>AI, cybersecurity and robotics. Studying at VIT Chennai and IIT Madras. Scroll to take the car apart, drag to spin it, hold to floor it.</p>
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
        <Poster />
        <div className="machine__intro">
          <Intro />
        </div>
      </div>
    </section>
  );
  return (
    <>
      <Cursor />
      <Nav />
      <main>
        <Guard fallback={waiting}>
          <Suspense fallback={waiting}>
            <Machine intro={<Intro />} />
          </Suspense>
        </Guard>
        <About />
        <Swarm />
        <Work />
        <Stack />
        <Process />
        <Strip />
        <Lab />
        <Terminal />
      </main>
      <Contact />
    </>
  );
}
