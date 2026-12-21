export function normalize(value?: string | null) {
  return (value ?? "").trim().toLocaleLowerCase();
}

export type ParticipantIdentity = {
  name?: string | null;
  email?: string | null;
};

export type ResolvableParticipant = {
  _id?: unknown;
  name: string;
  email?: string | null;
  status?: string | null;
};

export const ACTIVE_PARTICIPANT_STATUSES = new Set(["invited", "joined"]);

export function statusRank(participant: ResolvableParticipant) {
  return participant.status && ACTIVE_PARTICIPANT_STATUSES.has(participant.status)
    ? 0
    : 1;
}

export function participantKey(participant: ResolvableParticipant) {
  if (participant._id !== undefined && participant._id !== null) {
    return String(participant._id);
  }
  return `${normalize(participant.email)}|${normalize(participant.name)}`;
}

/**
 * The one participant resolver shared by calls, signaling, voice channels and
 * the browser client. Match order: exact email, exact display name, then the
 * email local part against the display name. When several rows match, active
 * rows (invited/joined) win over left/declined rows, and the remaining tie is
 * broken by row id so the result is deterministic and independent of query
 * order.
 */
export function resolveParticipant<T extends ResolvableParticipant>(
  participants: readonly T[],
  identity: ParticipantIdentity,
): T | null {
  const email = normalize(identity.email);
  const name = normalize(identity.name);
  const localPart = email ? (email.split("@")[0] ?? "") : "";

  const tiers: Array<(participant: T) => boolean> = [];
  if (email) {
    tiers.push((participant) => normalize(participant.email) === email);
  }
  if (name) {
    tiers.push((participant) => normalize(participant.name) === name);
  }
  if (localPart) {
    tiers.push((participant) => normalize(participant.name) === localPart);
  }

  for (const matches of tiers) {
    const candidates = participants
      .map((participant, index) => ({ participant, index }))
      .filter(({ participant }) => matches(participant));
    if (candidates.length === 0) continue;
    candidates.sort((a, b) => {
      const rank = statusRank(a.participant) - statusRank(b.participant);
      if (rank !== 0) return rank;
      const key = participantKey(a.participant).localeCompare(
        participantKey(b.participant),
      );
      if (key !== 0) return key;
      return a.index - b.index;
    });
    return candidates[0].participant;
  }
  return null;
}
