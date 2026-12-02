import { useMemo, useState, type FormEvent } from "react";
import { Plus, Radio } from "lucide-react";
import {
  createRoom,
  endRoom,
  timeAgo,
  useAdminData,
  type RoomKind,
  type RoomState,
} from "@/lib/adminData";

const KINDS: RoomKind[] = ["Room", "Party", "Forum"];
const FILTERS: Array<RoomState | "All"> = ["All", "Live", "Scheduled", "Ended"];

export default function AdminRooms() {
  const { rooms } = useAdminData();
  const [filter, setFilter] = useState<RoomState | "All">("All");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const visible = useMemo(
    () => rooms.filter((room) => filter === "All" || room.state === filter),
    [rooms, filter],
  );

  const counts = {
    Live: rooms.filter((room) => room.state === "Live").length,
    Scheduled: rooms.filter((room) => room.state === "Scheduled").length,
    Ended: rooms.filter((room) => room.state === "Ended").length,
  };

  function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const topic = String(form.get("topic") ?? "").trim();
    const kind = String(form.get("kind") ?? "Room") as RoomKind;

    if (name.length < 2) {
      setError("Give the room a name.");
      return;
    }

    createRoom({ name, kind, topic });
    event.currentTarget.reset();
    setCreating(false);
    setError("");
    setNotice(`${name} is open.`);
    setFilter("All");
  }

  return (
    <>
      <div className="ad-toolbar">
        <div className="ad-tabs" role="group" aria-label="Filter rooms by state">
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
                  {counts[item as RoomState]}
                </span>
              )}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="ad-btn ad-btn-solid ad-toolbar-cta"
          onClick={() => {
            setCreating((value) => !value);
            setError("");
            setNotice("");
          }}
          aria-expanded={creating}
        >
          <Plus size={15} strokeWidth={2} aria-hidden="true" />
          Open a room
        </button>
      </div>

      {notice && (
        <p className="ad-notice" role="status">
          {notice}
        </p>
      )}

      {creating && (
        <form className="ad-card ad-invite" onSubmit={handleCreate} noValidate>
          <h2 className="ad-card-title">Open a room</h2>
          <div className="ad-invite-grid">
            <label className="ad-field">
              <span>Name</span>
              <input name="name" placeholder="Pricing review" />
            </label>
            <label className="ad-field">
              <span>Kind</span>
              <select name="kind" defaultValue="Room">
                {KINDS.map((item) => (
                  <option value={item} key={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
            <label className="ad-field ad-field-wide">
              <span>Topic</span>
              <input name="topic" placeholder="What this room is for" />
            </label>
          </div>
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
          <div className="ad-invite-actions">
            <button type="submit" className="ad-btn ad-btn-solid">
              Open room
            </button>
            <button
              type="button"
              className="ad-btn"
              onClick={() => {
                setCreating(false);
                setError("");
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="ad-card ad-table-card">
        <div className="ad-table-wrap">
          <table className="ad-table">
            <thead>
              <tr>
                <th scope="col">Room</th>
                <th scope="col">Kind</th>
                <th scope="col">Host</th>
                <th scope="col">People</th>
                <th scope="col">State</th>
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((room) => (
                <tr key={room.id}>
                  <td>
                    <span className="ad-person">
                      <span className="ad-room-ico" aria-hidden="true">
                        <Radio size={14} strokeWidth={1.8} />
                      </span>
                      <span>
                        <span className="ad-person-name">{room.name}</span>
                        <span className="ad-person-mail">{room.topic}</span>
                      </span>
                    </span>
                  </td>
                  <td className="ad-cell-muted">{room.kind}</td>
                  <td className="ad-cell-muted">{room.host}</td>
                  <td className="ad-cell-muted">
                    {room.state === "Ended" ? "—" : room.people}
                  </td>
                  <td>
                    <span
                      className="ad-state"
                      data-state={room.state.toLowerCase()}
                    >
                      {room.state}
                    </span>
                    <span className="ad-cell-sub">
                      {room.state === "Scheduled"
                        ? `Starts ${timeAgo(room.opened)}`
                        : room.state === "Live"
                          ? timeAgo(room.opened)
                          : "Closed"}
                    </span>
                  </td>
                  <td>
                    <span className="ad-row-actions">
                      {room.state !== "Ended" && (
                        <button
                          type="button"
                          className="ad-btn ad-btn-quiet"
                          onClick={() => endRoom(room.id)}
                        >
                          End
                        </button>
                      )}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {visible.length === 0 && (
          <p className="ad-empty">Nothing in this state yet.</p>
        )}
      </div>

      <p className="ad-foot-note">
        {counts.Live} live · {counts.Scheduled} scheduled · {counts.Ended} ended.
        Rooms you open and close are saved to this browser.
      </p>
    </>
  );
}
