export function sortParticipants(uidA: string, uidB: string): [string, string] {
  return uidA < uidB ? [uidA, uidB] : [uidB, uidA];
}

export function buildConversationId(uidA: string, uidB: string): string {
  const [first, second] = sortParticipants(uidA, uidB);
  return `${first}_${second}`;
}

export function getPartnerUid(participants: string[], currentUid: string): string {
  return participants.find((id) => id !== currentUid) || '';
}
