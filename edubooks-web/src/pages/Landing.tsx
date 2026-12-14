import { useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import Header from "../components/Header";
import HeroScene from "../components/HeroScene";
import { submitEnquiry } from "../api";
import Icon, { type IconName } from "../components/Icon";
import { useLandingMotion, useTilt } from "../motion";

const STEPS: [IconName, string, string][] = [
  ["database", "Select from Our Database", "Choose from a vast pool of questions"],
  ["filter", "Apply Filters", "Chapter-wise, concept-wise, class-wise, difficulty-wise"],
  ["book", "Generate Your Book", "Create a customized question book"],
  ["print", "Print & Distribute", "Get high-quality, print-ready material"],
];

const BENEFITS: [IconName, string][] = [
  ["target", "Focused Practice for Better Results"],
  ["chart", "Aligned with Your Curriculum"],
  ["compass", "Build the Right Mindset for Exams"],
  ["check", "High-Quality Questions"],
  ["clock", "Save Time & Effort"],
];

export default function Landing() {
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [statusMsg, setStatusMsg] = useState("");
  const root = useRef<HTMLElement>(null);
  useLandingMotion(root);
  useTilt(".benefit", 8);

  async function handleEnquiry(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    setStatus("sending");
    setStatusMsg("");
    try {
      await submitEnquiry({
        name: String(data.get("name") ?? ""),
        phone: String(data.get("phone") ?? ""),
        institution: String(data.get("inst") ?? ""),
        message: String(data.get("msg") ?? ""),
      });
      form.reset();
      setStatus("sent");
      setStatusMsg("Thank you. Our team will contact you shortly.");
    } catch (err) {
      setStatus("error");
      setStatusMsg(err instanceof Error ? err.message : "Could not send your enquiry. Please try again.");
    }
  }

  return (
    <>
      <Header
        menu
        right={
          <>
            <a href="#how">How it works</a>
            <a href="#benefits">Benefits</a>
            <a href="#contact">Contact</a>
            <Link to="/login" className="btn btn-gold btn-small">
              Login
            </Link>
          </>
        }
      />

      <main ref={root}>
        {/* HERO */}
        <section className="hero container">
          <div className="floor" aria-hidden="true" />
          <div className="hero-copy">
            <span className="badge">New Update for Educational Institutions</span>
            <h1>
              <span className="gold-text">Manchester</span>
              <span>EduBooks</span>
            </h1>
            <h2>
              Create Your <em>Own Question Book</em>
              <br />
              from Our Extensive Database!
            </h2>
            <p>
              Design a high-quality study book tailored to your institution's needs, with chapter-wise,
              concept-wise and difficulty-wise questions, all in one place.
            </p>
            <div className="hero-cta">
              <Link to="/login" className="btn btn-gold">
                Login to start building
              </Link>
              <a href="#contact" className="btn btn-ghost">
                Request a demo
              </a>
            </div>
          </div>

          <div className="hero-art">
            <HeroScene />
          </div>
        </section>

        {/* HOW IT WORKS */}
        <section id="how" className="container">
          <div className="sec-title">
            <h2 className="gold-text">How It Works?</h2>
            <div className="divider" />
          </div>
          <ol className="steps">
            {STEPS.map(([icon, title, desc], i) => (
              <li className="step" key={title}>
                <div className="num">
                  <Icon name={icon} size={26} />
                </div>
                <span className="step-label">Step {i + 1}</span>
                <h3>{title}</h3>
                <p>{desc}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* BENEFITS */}
        <section id="benefits" className="container benefits-wrap">
          <div className="sec-title">
            <h2 className="gold-text">Key Benefits</h2>
            <div className="divider" />
          </div>
          <ul className="benefits">
            {BENEFITS.map(([icon, title]) => (
              <li className="benefit" key={title}>
                <Icon name={icon} size={28} />
                <h4>{title}</h4>
              </li>
            ))}
          </ul>
        </section>

        <div className="container">
          <p className="motto">Empower Your Students with the Best Study Resources!</p>
        </div>

        {/* CONTACT */}
        <section id="contact" className="container">
          <div className="sec-title">
            <h2 className="gold-text">Enquiries &amp; Demonstrations</h2>
            <div className="divider" />
          </div>
          <div className="enquiry">
            <div>
              <p className="muted">
                Your institution. Your selection. Your own question bank. Let your teachers decide what students
                should practise!
              </p>
              <div className="contact-line">
                <Icon name="mail" /> <a href="mailto:hello@manchestertechnologies.in">hello@manchestertechnologies.in</a>
              </div>
              <div className="contact-line">
                <Icon name="phone" /> <a href="tel:+919036351517">9036351517</a>
              </div>
            </div>
            <form className="panel" onSubmit={handleEnquiry}>
              <div className="row2">
                <div className="field">
                  <label htmlFor="e-name">Your name</label>
                  <input id="e-name" name="name" required />
                </div>
                <div className="field">
                  <label htmlFor="e-phone">Phone</label>
                  <input id="e-phone" name="phone" type="tel" required />
                </div>
              </div>
              <div className="field">
                <label htmlFor="e-inst">Institution</label>
                <input id="e-inst" name="inst" required />
              </div>
              <div className="field">
                <label htmlFor="e-msg">Message</label>
                <textarea id="e-msg" name="msg" rows={4} placeholder="Tell us what you need" />
              </div>
              <button className="btn btn-gold" type="submit" disabled={status === "sending"}>
                {status === "sending" ? "Sending…" : "Send enquiry"}
              </button>
              {statusMsg && (
                <div className={`notice ${status === "error" ? "notice-error" : ""}`} role="status">
                  {statusMsg}
                </div>
              )}
            </form>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container foot">
          <div>
            <strong>Manchester Technologies</strong> · Innovate. Develop. Dominate.
          </div>
          <div>hello@manchestertechnologies.in · 9036351517</div>
          <div>Partner with Manchester Technologies for a Smarter Learning Experience.</div>
        </div>
      </footer>
    </>
  );
}
