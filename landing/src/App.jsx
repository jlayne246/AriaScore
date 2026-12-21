import React from "react";
import { createRoot } from "react-dom/client";
import { Archive, BookOpen, Bookmark, Library, ListMusic, Music2, PenLine, Search, SlidersHorizontal } from "lucide-react";
import logo from "./assets/logo.png";
import home from "./assets/preview-home.webp";
import library from "./assets/preview-library.webp";
import reader from "./assets/preview-reader.webp";
import setlists from "./assets/preview-setlists.webp";
import annotation from "./assets/preview-annotation.webp";
import keyboard from "./assets/preview-keyboard.webp";
import metronome from "./assets/preview-metronome.webp";
import backup from "./assets/preview-backup.webp";
import landscape from "./assets/preview-landscape.webp";
import "./styles.css";

const contactEmail = "layneinteractive@gmail.com";
const betaEmail = `mailto:${contactEmail}?subject=${encodeURIComponent("AriaScore beta testing")}&body=${encodeURIComponent("Hello Layne Interactive,\n\nI would like to join the AriaScore Android beta.\n\nGoogle Play account email: \nAndroid device (optional): \n\nThank you!")}`;
const betaLink = "https://play.google.com/apps/testing/com.jlayne246.ariascore";

function Feature({ icon, title, children }) {
  return (
    <article className="feature">
      <div className="featureIcon">{icon}</div>
      <h3>{title}</h3>
      <p>{children}</p>
    </article>
  );
}

function Shot({ image, title, description }) {
  return (
    <article className="shotCard">
      <div className="shotFrame">
        <img src={image} alt={title} loading="lazy" decoding="async" />
      </div>
      <div className="shotText">
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
    </article>
  );
}

function App() {
  return (
    <main>
      <nav className="nav">
        <a className="brand" href="#">
          <img src={logo} alt="" />
          <span>AriaScore</span>
        </a>
        <div className="navLinks">
          <a href="#features">Features</a>
          <a href="#screenshots">Screenshots</a>
          <a href="#beta">Beta testing</a>
          <a href={`mailto:${contactEmail}`}>Contact</a>
        </div>
      </nav>

      <section className="hero">
        <div className="heroCopy">
          <p className="eyebrow">Now in closed beta on Android</p>
          <h1>Digital sheet music for practice and performance.</h1>
          <p className="lead">
            AriaScore gives musicians a clean tablet-first library for scores,
            setlists, annotations, bookmarks, and built-in musical tools for live performance.
          </p>
          <div className="actions">
            <a className="primary" href="#beta">Join the beta</a>
            <a className="secondary" href="#screenshots">View screenshots</a>
          </div>
        </div>
        <div className="heroShot">
          <img src={home} alt="AriaScore home screen" />
        </div>
      </section>

      <section id="features" className="features">
        <div className="sectionTitle">
          <p className="eyebrow">Built around real musician workflows</p>
          <h2>Everything you need before the first note.</h2>
        </div>
        <div className="featureGrid">
          <Feature icon={<Library size={24} />} title="Library">Organize your scores with titles, composers, arrangers, genres, document types, and page counts.</Feature>
          <Feature icon={<ListMusic size={24} />} title="Setlists">Prepare service music, recital orders, rehearsal packs, and repeatable performance lists.</Feature>
          <Feature icon={<BookOpen size={24} />} title="Reader">Open scores in a clean performance view with page controls designed for tablet use.</Feature>
          <Feature icon={<Bookmark size={24} />} title="Bookmarks">Mark important pages and return to them quickly during practice or performance.</Feature>
          <Feature icon={<Search size={24} />} title="Search">Find repertoire quickly as your digital library grows.</Feature>
          <Feature icon={<SlidersHorizontal size={24} />} title="Filters">Narrow your library by category and keep large collections manageable.</Feature>
          <Feature icon={<PenLine size={24} />} title="Annotations">Mark up scores using pens, highlighters, and annotation layers.</Feature>
          <Feature icon={<Music2 size={24} />} title="Musical tools">Access a metronome and pitch keyboard while reading your music.</Feature>
          <Feature icon={<Archive size={24} />} title="Backups">Save and restore portable copies of your library and performance materials.</Feature>
        </div>
      </section>

      <section id="screenshots" className="screenshots">
        <div className="sectionTitle">
          <p className="eyebrow">From the current preview build</p>
          <h2>Minimal interface. Maximum focus on the score.</h2>
        </div>
        <div className="shotGrid">
          <Shot image={home} title="Start from your recent music" description="Open your library, manage sets, or add new scores from a simple home screen." />
          <Shot image={library} title="Browse and search your library" description="Browse, search and filter your scores, with clear device and cloud availability." />
          <Shot image={reader} title="Perform from a full-page reader" description="Read the score clearly, turn pages quickly, jump around, annotate, and access bookmarks." />
          <Shot image={setlists} title="Prepare your performances" description="Arrange your performance order, add notes, and open an entire programme in the reader." />
          <Shot image={annotation} title="Make the score your own" description="Mark important passages with pens and highlights, and organise annotations in layers." />
          <Shot image={metronome} title="Keep your tempo" description="Set tempo, beat units, accents and subdivisions without leaving the reader." />
          <Shot image={keyboard} title="Find your starting note" description="Open the pitch keyboard beside the score." />
          <Shot image={backup} title="Keep your music safe" description="Export and restore portable library backups." />
        </div>
      </section>

      <section className="deviceSection">
        <div className="deviceCopy">
          <p className="eyebrow">Tablet-first by design</p>
          <h2>Built for rehearsals, services, lessons, and performance.</h2>
          <p>
            AriaScore is designed for musicians who need their music ready at the stand:
            fast to open, easy to organize, and calm to use when it matters.
          </p>
        </div>
        <div className="deviceRow">
          <img src={landscape} alt="Two-page view of Bach’s Prelude in C major in AriaScore’s landscape reader" loading="lazy" decoding="async" />
        </div>
      </section>

      <section className="closing" id="beta">
        <img src={logo} alt="" />
        <h2>Help shape AriaScore.</h2>
        <p>Join the free Android closed beta on your phone or tablet. Try AriaScore with your own music and share feedback before the public release.</p>
        <p>Email Layne Interactive with the address associated with your Google Play account. Once invited, join the test using that same account and remain enrolled for at least 14 consecutive days.</p>
        <div className="actions betaActions">
          <a className="primary" href={betaEmail}>Request beta access</a>
          <a className="secondary" href={betaLink}>Already invited? Join on Google Play</a>
        </div>
        <p className="betaContact">Questions or feedback? <a href={`mailto:${contactEmail}`}>{contactEmail}</a></p>
      </section>

      <footer>
        <span>© {new Date().getFullYear()} AriaScore</span>
        <a href="/privacy.html">Privacy Policy</a>
        <a href="/terms.html">Terms of Service</a>
        <span>Developed by Layne Interactive</span>
      </footer>
    </main>
  );
}

createRoot(document.getElementById("root")).render(<App />);
