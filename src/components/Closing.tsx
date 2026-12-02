import { motion } from "framer-motion";
import { DemoButton } from "@/components/DemoButton";

const EASE: [number, number, number, number] = [0.22, 0.7, 0.2, 1];

const rise = (delay: number) => ({
  initial: { opacity: 0, y: 20 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-12% 0px" },
  transition: { duration: 0.9, ease: EASE, delay },
});

export function Closing() {
  return (
    <section id="closing" className="closing">
      <div className="closing-body">
        <motion.p className="eyebrow eyebrow-dark" {...rise(0)}>
          Get started
        </motion.p>

        <motion.h2 className="closing-h2" {...rise(0.06)}>
          Start a room
          <br />
          in ten seconds
        </motion.h2>

        <motion.p className="closing-p" {...rise(0.12)}>
          Join a live session or create a space for your team. No downloads, no
          dial-in codes, no second app to keep open.
        </motion.p>

        <motion.div className="closing-cta" {...rise(0.18)}>
          <DemoButton
            size="lg"
            tone="light"
            label="Create your space"
            to="/create"
          />
          <span className="closing-note">
            Free while in beta. Bring your team, not a credit card.
          </span>
        </motion.div>
      </div>

    </section>
  );
}
