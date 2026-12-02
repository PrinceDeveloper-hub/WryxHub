import { useState } from "react";
import { Check, Eye, RotateCcw } from "lucide-react";
import {
  setReportState,
  timeAgo,
  useAdminData,
  type ReportState,
} from "@/lib/adminData";

const FILTERS: Array<ReportState | "All"> = [
  "All",
  "Open",
  "Reviewing",
  "Resolved",
];

export default function AdminModeration() {
  const { reports } = useAdminData();
  const [filter, setFilter] = useState<ReportState | "All">("All");

  const visible = reports.filter(
    (report) => filter === "All" || report.state === filter,
  );

  const count = (state: ReportState) =>
    reports.filter((report) => report.state === state).length;

  return (
    <>
      <div className="ad-toolbar">
        <div className="ad-tabs" role="group" aria-label="Filter reports">
          {FILTERS.map((item) => (
            <button
              key={item}
              type="button"
              className={`ad-tab${filter === item ? " on" : ""}`}
              aria-pressed={filter === item}
              onClick={() => setFilter(item)}
            >
              {item}
              {item !== "All" && (
                <span className="ad-tab-count">
                  {count(item as ReportState)}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      <ul className="ad-reports">
        {visible.map((report) => (
          <li className="ad-card ad-report" key={report.id}>
            <div className="ad-report-top">
              <span className="ad-pill" data-sev={report.severity.toLowerCase()}>
                {report.severity}
              </span>
              <span className="ad-state" data-state={report.state.toLowerCase()}>
                {report.state}
              </span>
              <span className="ad-report-time">{timeAgo(report.opened)}</span>
            </div>

            <h2 className="ad-report-title">{report.subject}</h2>
            <p className="ad-report-body">{report.reason}</p>
            <p className="ad-report-meta">Raised by {report.reporter}</p>

            <div className="ad-report-actions">
              {report.state === "Open" && (
                <button
                  type="button"
                  className="ad-btn"
                  onClick={() => setReportState(report.id, "Reviewing")}
                >
                  <Eye size={13} strokeWidth={1.8} aria-hidden="true" />
                  Start review
                </button>
              )}
              {report.state !== "Resolved" && (
                <button
                  type="button"
                  className="ad-btn ad-btn-solid"
                  onClick={() => setReportState(report.id, "Resolved")}
                >
                  <Check size={13} strokeWidth={2} aria-hidden="true" />
                  Resolve
                </button>
              )}
              {report.state === "Resolved" && (
                <button
                  type="button"
                  className="ad-btn"
                  onClick={() => setReportState(report.id, "Open")}
                >
                  <RotateCcw size={13} strokeWidth={1.8} aria-hidden="true" />
                  Reopen
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>

      {visible.length === 0 && (
        <p className="ad-card ad-empty">No report in this state.</p>
      )}

      <p className="ad-foot-note">
        {count("Open")} open · {count("Reviewing")} in review ·{" "}
        {count("Resolved")} resolved. Every action here is recorded in the
        activity feed.
      </p>
    </>
  );
}
