import { Link } from "react-router-dom";
import { ArrowRight, CircleDot, ShieldAlert, Users2, Video, XCircle } from "lucide-react";
import {
  endRoom,
  setReportState,
  timeAgo,
  useAdminData,
} from "@/lib/adminData";

export default function AdminOverview() {
  const { members, rooms, reports, activity, settings } = useAdminData();

  const active = members.filter((member) => member.status === "Active").length;
  const invited = members.filter((member) => member.status === "Invited").length;
  const suspended = members.filter(
    (member) => member.status === "Suspended",
  ).length;
  const live = rooms.filter((room) => room.state === "Live");
  const scheduled = rooms.filter((room) => room.state === "Scheduled").length;
  const reviewing = reports.filter((report) => report.state === "Reviewing");
  const open = reports.filter((report) => report.state === "Open");
  const queue = [...reports]
    .filter((report) => report.state !== "Resolved")
    .sort((a, b) => severityRank(a.severity) - severityRank(b.severity))
    .slice(0, 3);

  return (
    <>
      <section className="ad-stats" aria-label="Workspace totals">
        <article className="ad-stat">
          <span className="ad-stat-k">
            <Users2 size={14} strokeWidth={1.8} aria-hidden="true" /> Members
          </span>
          <strong className="ad-stat-v">{members.length}</strong>
          <span className="ad-stat-sub">
            {active} active · {invited} invited · {suspended} suspended
          </span>
        </article>
        <article className="ad-stat">
          <span className="ad-stat-k">
            <Video size={14} strokeWidth={1.8} aria-hidden="true" /> Live rooms
          </span>
          <strong className="ad-stat-v">{live.length}</strong>
          <span className="ad-stat-sub">
            {live.reduce((total, room) => total + room.people, 0)} people talking ·{" "}
            {scheduled} scheduled
          </span>
        </article>
        <article className="ad-stat">
          <span className="ad-stat-k">
            <ShieldAlert size={14} strokeWidth={1.8} aria-hidden="true" /> Open reports
          </span>
          <strong className="ad-stat-v">{open.length + reviewing.length}</strong>
          <span className="ad-stat-sub">
            {open.length} new · {reviewing.length} in review
          </span>
        </article>
        <article className="ad-stat">
          <span className="ad-stat-k">
            <CircleDot size={14} strokeWidth={1.8} aria-hidden="true" /> Party limit
          </span>
          <strong className="ad-stat-v">{settings.partyLimit}</strong>
          <span className="ad-stat-sub">
            {settings.allowGuests ? "Guests allowed" : "Members only"} ·{" "}
            {settings.retentionDays}d retention
          </span>
        </article>
      </section>

      <div className="ad-grid">
        <section className="ad-card" aria-labelledby="ad-live-title">
          <header className="ad-card-head">
            <h2 className="ad-card-title" id="ad-live-title">
              Live now
            </h2>
            <Link to="/admin/rooms" className="ad-card-link">
              All rooms <ArrowRight size={13} strokeWidth={1.9} />
            </Link>
          </header>

          {live.length === 0 ? (
            <p className="ad-empty">No room is open right now.</p>
          ) : (
            <ul className="ad-list">
              {live.map((room) => (
                <li className="ad-row" key={room.id}>
                  <span className="ad-dot" aria-hidden="true" />
                  <span className="ad-row-main">
                    <span className="ad-row-name">{room.name}</span>
                    <span className="ad-row-meta">
                      {room.host} · {room.people} here · {timeAgo(room.opened)}
                    </span>
                  </span>
                  <button
                    type="button"
                    className="ad-btn ad-btn-quiet"
                    onClick={() => endRoom(room.id)}
                  >
                    <XCircle size={13} strokeWidth={1.8} aria-hidden="true" />
                    End
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="ad-card" aria-labelledby="ad-queue-title">
          <header className="ad-card-head">
            <h2 className="ad-card-title" id="ad-queue-title">
              Needs review
            </h2>
            <Link to="/admin/moderation" className="ad-card-link">
              Queue <ArrowRight size={13} strokeWidth={1.9} />
            </Link>
          </header>

          {queue.length === 0 ? (
            <p className="ad-empty">The queue is clear.</p>
          ) : (
            <ul className="ad-list">
              {queue.map((report) => (
                <li className="ad-row ad-row-wrap" key={report.id}>
                  <span
                    className="ad-pill"
                    data-sev={report.severity.toLowerCase()}
                  >
                    {report.severity}
                  </span>
                  <span className="ad-row-main">
                    <span className="ad-row-name">{report.subject}</span>
                    <span className="ad-row-meta">
                      {report.reporter} · {timeAgo(report.opened)}
                    </span>
                  </span>
                  <button
                    type="button"
                    className="ad-btn ad-btn-quiet"
                    onClick={() => setReportState(report.id, "Resolved")}
                  >
                    Resolve
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="ad-card" aria-labelledby="ad-activity-title">
        <header className="ad-card-head">
          <h2 className="ad-card-title" id="ad-activity-title">
            Recent activity
          </h2>
          <span className="ad-card-hint">Stored on this device</span>
        </header>

        <ul className="ad-feed">
          {activity.slice(0, 8).map((entry) => (
            <li key={entry.id}>
              <span className="ad-feed-dot" aria-hidden="true" />
              <span className="ad-feed-text">
                <strong>{entry.actor}</strong> {entry.action.toLowerCase()}{" "}
                <span className="ad-feed-target">{entry.target}</span>
              </span>
              <span className="ad-feed-time">{timeAgo(entry.at)}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function severityRank(severity: "High" | "Medium" | "Low") {
  return severity === "High" ? 0 : severity === "Medium" ? 1 : 2;
}
