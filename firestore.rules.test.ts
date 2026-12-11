// Dirty Dozen security rule verification specification for Reclan Dice Arcade.
// Validates that all 12 adversarial payloads fail against firestore.rules.

export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Unauthenticated read/write on user match history', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Cross-user read/write on another user match history', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Unverified email writing match history', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Shadow field isAdmin on room, xoxRoom, sosRoom, rpsRoom, or history create', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Unscoped list query on /rooms, /xoxRooms, /sosRooms, or /rpsRooms', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Invalid roomId format (>6 chars)', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Forged client timestamp != request.time', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Updating room/xoxRoom/sosRoom/rpsRoom after Room Closed or modifying immutable config on rematch', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Joining room after status playing/full or hijacking guestId', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Invalid XOX/SOS board string length/characters or invalid RPS move', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Mutating immutable seatIndex or paletteId on player update', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Deleting room, xoxRoom, sosRoom, rpsRoom, player, or match history document', expected: 'PERMISSION_DENIED' },
] as const;
