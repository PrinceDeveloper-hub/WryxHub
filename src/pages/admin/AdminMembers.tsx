import { useMemo, useState, type FormEvent } from "react";
import { Plus, Search, Trash2, UserRoundCheck, UserRoundX } from "lucide-react";
import {
  inviteMember,
  removeMember,
  setMemberRole,
  setMemberStatus,
  timeAgo,
  useAdminData,
  type MemberRole,
  type MemberStatus,
} from "@/lib/adminData";

const ROLES: MemberRole[] = ["Owner", "Admin", "Member", "Guest"];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function AdminMembers() {
  const { members } = useAdminData();
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<MemberRole | "all">("all");
  const [status, setStatus] = useState<MemberStatus | "all">("all");
  const [inviting, setInviting] = useState(false);
  const [inviteError, setInviteError] = useState("");
  const [notice, setNotice] = useState("");

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return members.filter((member) => {
      const matchesQuery =
        !needle ||
        member.name.toLowerCase().includes(needle) ||
        member.email.toLowerCase().includes(needle);
      const matchesRole = role === "all" || member.role === role;
      const matchesStatus = status === "all" || member.status === status;
      return matchesQuery && matchesRole && matchesStatus;
    });
  }, [members, query, role, status]);

  function handleInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const email = String(form.get("email") ?? "").trim();
    const nextRole = String(form.get("role") ?? "Member") as MemberRole;

    if (name.length < 2) {
      setInviteError("Add the person's name.");
      return;
    }
    if (!EMAIL.test(email)) {
      setInviteError("Enter a valid email address.");
      return;
    }
    if (members.some((member) => member.email === email.toLowerCase())) {
      setInviteError("That email is already in this workspace.");
      return;
    }

    inviteMember({ name, email, role: nextRole });
    setInviteError("");
    setInviting(false);
    setNotice(`Invite recorded for ${email}.`);
    event.currentTarget.reset();
  }

  return (
    <>
      <div className="ad-toolbar">
        <label className="ad-search">
          <Search size={15} strokeWidth={1.8} aria-hidden="true" />
          <span className="sr-only">Search members</span>
          <input
            type="search"
            value={query}
            placeholder="Search name or email"
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>

        <label className="ad-select-wrap">
          <span className="sr-only">Filter by role</span>
          <select
            value={role}
            onChange={(event) => setRole(event.target.value as MemberRole | "all")}
          >
            <option value="all">All roles</option>
            {ROLES.map((item) => (
              <option value={item} key={item}>
                {item}
              </option>
            ))}
          </select>
        </label>

        <label className="ad-select-wrap">
          <span className="sr-only">Filter by status</span>
          <select
            value={status}
            onChange={(event) =>
              setStatus(event.target.value as MemberStatus | "all")
            }
          >
            <option value="all">Any status</option>
            <option value="Active">Active</option>
            <option value="Invited">Invited</option>
            <option value="Suspended">Suspended</option>
          </select>
        </label>

        <button
          type="button"
          className="ad-btn ad-btn-solid ad-toolbar-cta"
          onClick={() => {
            setInviting((value) => !value);
            setInviteError("");
            setNotice("");
          }}
          aria-expanded={inviting}
        >
          <Plus size={15} strokeWidth={2} aria-hidden="true" />
          Invite member
        </button>
      </div>

      {notice && (
        <p className="ad-notice" role="status">
          {notice}
        </p>
      )}

      {inviting && (
        <form className="ad-card ad-invite" onSubmit={handleInvite} noValidate>
          <h2 className="ad-card-title">Invite someone</h2>
          <div className="ad-invite-grid">
            <label className="ad-field">
              <span>Name</span>
              <input name="name" placeholder="Alex Rivera" />
            </label>
            <label className="ad-field">
              <span>Email</span>
              <input name="email" type="email" placeholder="alex@company.com" />
            </label>
            <label className="ad-field">
              <span>Role</span>
              <select name="role" defaultValue="Member">
                {ROLES.filter((item) => item !== "Owner").map((item) => (
                  <option value={item} key={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {inviteError && (
            <p className="field-error" role="alert">
              {inviteError}
            </p>
          )}
          <div className="ad-invite-actions">
            <button type="submit" className="ad-btn ad-btn-solid">
              Save invite
            </button>
            <button
              type="button"
              className="ad-btn"
              onClick={() => {
                setInviting(false);
                setInviteError("");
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
                <th scope="col">Member</th>
                <th scope="col">Role</th>
                <th scope="col">Status</th>
                <th scope="col">Last seen</th>
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((member) => {
                const owner = member.role === "Owner";
                return (
                  <tr key={member.id}>
                    <td>
                      <span className="ad-person">
                        <span className="ad-avatar ad-avatar-sm" aria-hidden="true">
                          {initials(member.name)}
                        </span>
                        <span>
                          <span className="ad-person-name">{member.name}</span>
                          <span className="ad-person-mail">{member.email}</span>
                        </span>
                      </span>
                    </td>
                    <td>
                      <select
                        className="ad-select-inline"
                        value={member.role}
                        disabled={owner}
                        onChange={(event) =>
                          setMemberRole(
                            member.id,
                            event.target.value as MemberRole,
                          )
                        }
                        aria-label={`Role for ${member.name}`}
                      >
                        {ROLES.map((item) => (
                          <option value={item} key={item}>
                            {item}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <span
                        className="ad-state"
                        data-state={member.status.toLowerCase()}
                      >
                        {member.status}
                      </span>
                    </td>
                    <td className="ad-cell-muted">{timeAgo(member.lastSeen)}</td>
                    <td>
                      <span className="ad-row-actions">
                        {!owner && member.status !== "Suspended" && (
                          <button
                            type="button"
                            className="ad-btn ad-btn-quiet"
                            onClick={() =>
                              setMemberStatus(member.id, "Suspended")
                            }
                          >
                            <UserRoundX size={13} strokeWidth={1.8} aria-hidden="true" />
                            Suspend
                          </button>
                        )}
                        {!owner && member.status === "Suspended" && (
                          <button
                            type="button"
                            className="ad-btn ad-btn-quiet"
                            onClick={() => setMemberStatus(member.id, "Active")}
                          >
                            <UserRoundCheck size={13} strokeWidth={1.8} aria-hidden="true" />
                            Restore
                          </button>
                        )}
                        {!owner && (
                          <button
                            type="button"
                            className="ad-btn ad-btn-quiet ad-btn-danger"
                            onClick={() => removeMember(member.id)}
                            aria-label={`Remove ${member.name}`}
                          >
                            <Trash2 size={13} strokeWidth={1.8} aria-hidden="true" />
                          </button>
                        )}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {filtered.length === 0 && (
          <p className="ad-empty">No member matches those filters.</p>
        )}
      </div>

      <p className="ad-foot-note">
        Showing {filtered.length} of {members.length} members. Changes are saved
        to this browser immediately.
      </p>
    </>
  );
}

function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}
