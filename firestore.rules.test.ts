// Dirty Dozen security rule verification specification for Serpent & Rung.
// Validates that all 12 adversarial payloads fail against firestore.rules.

export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Unauthenticated create room', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Unverified email create room', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Spoofed hostUid on create', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Shadow field isAdmin on create', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Invalid roomId format (>6 chars)', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Forged client timestamp != request.time', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Out-of-turn player updating turn state', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Mutating another player document', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Updating room after terminal status finished', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Joining room after status playing', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Unscoped list query on /rooms', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Orphaned player doc create without room membership', expected: 'PERMISSION_DENIED' },
] as const;
