import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Calendar, Video } from "lucide-react";

/**
 * The three meeting routes exist but no meeting room is wired up yet. This page
 * replaces the bare `<div>Instant Meeting</div>` routes, which had no layout,
 * no way back and no message about the state of the feature.
 */
export default function MeetingPlaceholder({ mode }: { mode: "new" | "instant" | "detail" }) {
  const { meetingId } = useParams<{ meetingId: string }>();

  const heading =
    mode === "instant" ? "Instant meeting" : mode === "new" ? "New meeting" : "Meeting details";

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-2xl space-y-5">
        <Link
          to="/app/meetings"
          className="inline-flex items-center gap-2 text-sm text-app-text2 transition-colors hover:text-app-text"
        >
          <ArrowLeft size={16} />
          Back to meetings
        </Link>

        <section className="app-panel p-6">
          <div className="flex items-start gap-4">
            <span className="grid h-11 w-11 flex-shrink-0 place-items-center rounded-xl border border-app-cyan/35 bg-app-cyan/10 text-app-cyantext">
              <Video size={20} />
            </span>
            <div className="min-w-0">
              <h1 className="text-xl font-semibold text-app-text">{heading}</h1>
              {mode === "detail" && meetingId ? (
                <p className="mt-1 text-sm text-app-text2">
                  Meeting <span className="font-medium text-app-text">{meetingId}</span>
                </p>
              ) : null}
              <p className="mt-3 text-sm text-app-text2">
                Call rooms are not connected in this build. The schedule and the
                calendar still work, but voice, video and screen sharing do not start
                yet.
              </p>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <Link
              to="/app/meetings"
              className="inline-flex items-center gap-2 rounded-xl bg-app-accent px-3.5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-app-accent/90"
            >
              See the schedule
            </Link>
            <Link
              to="/app/calendar"
              className="inline-flex items-center gap-2 rounded-xl border border-app-line px-3.5 py-2 text-[13px] font-medium text-app-text2 transition-colors hover:border-app-accent/50 hover:text-app-text"
            >
              <Calendar size={15} />
              Open calendar
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
