import { useEffect, useState, type FormEvent } from "react";
import { RotateCcw, Save } from "lucide-react";
import {
  resetWorkspace,
  updateSettings,
  useAdminData,
  type Settings,
} from "@/lib/adminData";

export default function AdminSettings() {
  const { settings } = useAdminData();
  const [draft, setDraft] = useState<Settings>(settings);
  const [saved, setSaved] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  function patch(next: Partial<Settings>) {
    setDraft((current) => ({ ...current, ...next }));
    setSaved(false);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    updateSettings({
      ...draft,
      workspace: draft.workspace.trim() || "WryxHub HQ",
      domain: draft.domain.trim().toLowerCase(),
      partyLimit: clamp(2, 500, draft.partyLimit),
      retentionDays: clamp(1, 365, draft.retentionDays),
    });
    setSaved(true);
  }

  function handleReset() {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    resetWorkspace();
    setConfirmReset(false);
    setSaved(false);
  }

  return (
    <>
      <form className="ad-card ad-settings" onSubmit={handleSubmit}>
        <h2 className="ad-card-title">Workspace</h2>
        <p className="ad-card-hint">
          How this workspace introduces itself and who is allowed in.
        </p>

        <div className="ad-settings-grid">
          <label className="ad-field">
            <span>Workspace name</span>
            <input
              value={draft.workspace}
              onChange={(event) => patch({ workspace: event.target.value })}
            />
          </label>
          <label className="ad-field">
            <span>Primary domain</span>
            <input
              value={draft.domain}
              onChange={(event) => patch({ domain: event.target.value })}
            />
          </label>
          <label className="ad-field">
            <span>Party size limit</span>
            <input
              type="number"
              min={2}
              max={500}
              value={draft.partyLimit}
              onChange={(event) =>
                patch({ partyLimit: Number(event.target.value) })
              }
            />
          </label>
          <label className="ad-field">
            <span>Retention (days)</span>
            <input
              type="number"
              min={1}
              max={365}
              value={draft.retentionDays}
              onChange={(event) =>
                patch({ retentionDays: Number(event.target.value) })
              }
            />
          </label>
        </div>

        <h2 className="ad-card-title ad-settings-head">Access</h2>
        <div className="ad-switches">
          <label className="ad-switch">
            <span>
              <strong>Allow guests</strong>
              <small>People outside the domain can be invited to a party.</small>
            </span>
            <input
              type="checkbox"
              checked={draft.allowGuests}
              onChange={(event) => patch({ allowGuests: event.target.checked })}
            />
          </label>
          <label className="ad-switch">
            <span>
              <strong>Approve every new member</strong>
              <small>Invites wait for an admin before they can join.</small>
            </span>
            <input
              type="checkbox"
              checked={draft.requireApproval}
              onChange={(event) =>
                patch({ requireApproval: event.target.checked })
              }
            />
          </label>
          <label className="ad-switch">
            <span>
              <strong>Hal digests</strong>
              <small>Summarise each room when the last person leaves.</small>
            </span>
            <input
              type="checkbox"
              checked={draft.aiDigest}
              onChange={(event) => patch({ aiDigest: event.target.checked })}
            />
          </label>
        </div>

        <div className="ad-settings-actions">
          <button type="submit" className="ad-btn ad-btn-solid">
            <Save size={14} strokeWidth={2} aria-hidden="true" />
            Save settings
          </button>
          {saved && (
            <p className="ad-notice" role="status">
              Settings saved to this browser.
            </p>
          )}
        </div>
      </form>

      <section className="ad-card ad-danger">
        <h2 className="ad-card-title">Reset workspace</h2>
        <p className="ad-card-hint">
          Restores the seeded members, rooms and reports, and discards anything
          you changed here. This cannot be undone.
        </p>
        <div className="ad-settings-actions">
          <button
            type="button"
            className="ad-btn ad-btn-danger"
            onClick={handleReset}
            onBlur={() => setConfirmReset(false)}
          >
            <RotateCcw size={14} strokeWidth={1.9} aria-hidden="true" />
            {confirmReset ? "Click again to confirm" : "Reset workspace"}
          </button>
        </div>
      </section>
    </>
  );
}

function clamp(min: number, max: number, value: number) {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}
