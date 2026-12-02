import { motion } from "framer-motion";

const EASE: [number, number, number, number] = [0.22, 0.7, 0.2, 1];

const FEATURES = [
  {
    title: "Live rooms",
    body: "Start audio or video from any conversation, so everyone joins with the context already in front of them.",
  },
  {
    title: "Scheduled meetings",
    body: "Plan ahead or start instantly. Invites, waiting rooms and host controls are part of the room, not an add-on.",
  },
  {
    title: "Screen sharing",
    body: "Share a window or a tab while the conversation stays visible beside it, so nobody loses the thread.",
  },
  {
    title: "Transcripts",
    body: "Every session is transcribed with speakers and timestamps, ready to search the moment the call ends.",
  },
  {
    title: "Summaries and actions",
    body: "Hal turns a long call into decisions, owners and dates, then drops the recap back into the room.",
  },
  {
    title: "Unified search",
    body: "Find a message, a file or a decision from last month in one search across every room you belong to.",
  },
];

export function Features() {
  return (
    <section id="features" className="features">
      <div className="feat-head">
        <div>
          <p className="eyebrow">What WryxHub does</p>
          <h2 className="feat-h2">One place for the whole conversation</h2>
        </div>
        <p className="feat-intro">
          Chat, calls, notes and decisions share one timeline, so the context of
          a meeting never gets lost between tools — and nobody has to remember
          where the outcome was written down.
        </p>
      </div>

      <ul className="feat-grid">
        {FEATURES.map((feature, i) => (
          <li className="feat" key={feature.title}>
            <motion.div
              className="feat-in"
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-10% 0px" }}
              transition={{ duration: 0.8, ease: EASE, delay: i * 0.05 }}
            >
              <span className="feat-num">
                {String(i + 1).padStart(2, "0")}
              </span>
              <h3>{feature.title}</h3>
              <p>{feature.body}</p>
            </motion.div>
          </li>
        ))}
      </ul>
    </section>
  );
}
