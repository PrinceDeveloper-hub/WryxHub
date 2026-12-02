import { Link } from "react-router-dom";
import { PublicPage } from "@/components/PublicPage";
import { DemoButton } from "@/components/DemoButton";

const PILLARS = [
  {
    key: "Connect",
    body: "Messages, threads, mentions and files live in one continuous stream per room.",
  },
  {
    key: "Live",
    body: "Audio, video and screen sharing start inside the conversation you are already in.",
  },
  {
    key: "Spaces",
    body: "Communities with their own rooms, collections, roles and moderation.",
  },
  {
    key: "Hal",
    body: "The assistant reads the room, writes the record and finds what you missed.",
  },
];

const CAPABILITIES = [
  {
    title: "Conversation that keeps its shape",
    body: "Every room has one timeline. Replies open beside it, files stay attached to the message that brought them, and mentions reach the person without a second notification system.",
    points: ["Threads", "Pins", "Search", "Presence"],
  },
  {
    title: "Communities with real structure",
    body: "Group rooms into collections the community curates, give people roles with weight, and moderate with a history you can actually read.",
    points: ["Collections", "Roles", "Discovery", "Moderation"],
  },
  {
    title: "Meetings that stay in the room",
    body: "Go live from any conversation. The stage opens beside the thread, and when the call ends the summary, decisions and actions land back in it.",
    points: ["Instant rooms", "Scheduling", "Screen share", "Recording"],
  },
  {
    title: "Intelligence with receipts",
    body: "Hal cites the messages and transcript lines behind every summary, so a decision is never a black box and a task never arrives without an owner.",
    points: ["Summaries", "Decisions", "Action items", "Translation"],
  },
];

export default function Product() {
  return (
    <PublicPage>
      <section className="page-hero">
        <p className="eyebrow">Product</p>
        <h1 className="page-h1">
          One space for the talk,
          <br />
          the decision and the follow-up
        </h1>
        <p className="page-lead">
          WryxHub puts messages, live sessions, communities and an assistant on
          one timeline. Not four products stitched together — one place your
          team already knows how to use.
        </p>
        <div className="page-actions">
          <Link className="cta-link" to="/join">
            Join WryxHub
          </Link>
          <Link className="cta-link ghost" to="/create">
            Create account
          </Link>
        </div>
      </section>

      <section className="page-sec" id="capabilities">
        <div className="page-sec-head">
          <div>
            <p className="eyebrow">Four experiences, one surface</p>
            <h2 className="sec-h2">Built around the conversation</h2>
          </div>
          <p className="sec-intro">
            You never leave a room to start a call, open a community or ask for a
            summary. The context travels with you, which is the whole point.
          </p>
        </div>

        <ul className="pillars">
          {PILLARS.map((pillar) => (
            <li className="pillar" key={pillar.key}>
              <span className="pillar-k">{pillar.key}</span>
              <p>{pillar.body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="page-sec" id="live">
        <div className="page-sec-head">
          <div>
            <p className="eyebrow">Capabilities</p>
            <h2 className="sec-h2">What you can do without switching apps</h2>
          </div>
          <p className="sec-intro">
            Each capability is part of the room, not a destination. Start where
            the conversation is and stay there.
          </p>
        </div>

        <div className="cap-rows">
          {CAPABILITIES.map((capability, index) => (
            <article className="cap-row" key={capability.title}>
              <span className="cap-num">
                {String(index + 1).padStart(2, "0")}
              </span>
              <div>
                <h3>{capability.title}</h3>
                <p>{capability.body}</p>
                <ul className="cap-tags">
                  {capability.points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="page-sec" id="how">
        <div className="page-sec-head">
          <div>
            <p className="eyebrow">How it works</p>
            <h2 className="sec-h2">Three moves, no setup ritual</h2>
          </div>
          <p className="sec-intro">
            No dial-in codes, no separate meeting app, no exporting a transcript
            into a document nobody opens.
          </p>
        </div>

        <ol className="steps">
          <li className="step">
            <span className="step-n">01</span>
            <div>
              <h3>Create a space</h3>
              <p>Give your team a home and open the first room.</p>
            </div>
          </li>
          <li className="step">
            <span className="step-n">02</span>
            <div>
              <h3>Talk, type or go live</h3>
              <p>Join the conversation in whichever form suits it.</p>
            </div>
          </li>
          <li className="step">
            <span className="step-n">03</span>
            <div>
              <h3>Leave with the record</h3>
              <p>Summary, decisions and owners stay in the room.</p>
            </div>
          </li>
        </ol>
      </section>

      <section className="page-sec" id="intelligence">
        <div className="cta-band">
          <div>
            <p className="eyebrow eyebrow-dark">WryxHub Intelligence</p>
            <h2 className="band-h2">Hal keeps the record while you talk</h2>
            <p className="band-p">
              Transcripts, summaries, decisions and action items are written as
              the session happens, then filed where the conversation lives.
            </p>
          </div>
          <div className="band-actions">
            <DemoButton size="lg" tone="light" label="Create your space" to="/create" />
          </div>
        </div>
      </section>
    </PublicPage>
  );
}
