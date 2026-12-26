import { useState } from "react";
import { EMAIL, GITHUB, LINKEDIN, links } from "../data/site";
import { useIstTime } from "./ui";

export default function Contact() {
  const [copied, setCopied] = useState<"" | "yes" | "no">("");
  const { label } = useIstTime();
  const copy = async () => {
    let ok = true;
    try {
      await navigator.clipboard.writeText(EMAIL);
    } catch {
      ok = false;
    }
    setCopied(ok ? "yes" : "no");
    window.setTimeout(() => setCopied(""), 1800);
  };
  return (
    <footer id="contact" className="contact">
      <img className="contact__pic" src="/art/robot.webp" alt="The robot, standing on wet concrete with one hand raised." loading="lazy" decoding="async" />
      <div className="contact__text">
        <h2>
          Got something worth building?
        </h2>
        <a className="contact__mail" href={`mailto:${EMAIL}`}>
          {EMAIL}
        </a>
        <div className="contact__row">
          <a className="btn" href={`mailto:${EMAIL}`}>
            Write to me
          </a>
          <button type="button" className="btn btn--line" onClick={copy} aria-live="polite">
            {copied === "yes" ? "Copied" : copied === "no" ? "Couldn't copy" : "Copy the address"}
          </button>
          <a className="btn btn--line" href={GITHUB} target="_blank" rel="noreferrer">
            GitHub
          </a>
          <a className="btn btn--line" href={LINKEDIN} target="_blank" rel="noreferrer">
            LinkedIn
          </a>
        </div>
      </div>
      <div className="contact__foot">
        <p>Chennai, {label} IST</p>
        <nav aria-label="Page index">
          {links.slice(0, -1).map(([t, h]) => (
            <a key={h} href={h}>
              {t}
            </a>
          ))}
          <a href="#top">Back to the car</a>
        </nav>
      </div>
    </footer>
  );
}
