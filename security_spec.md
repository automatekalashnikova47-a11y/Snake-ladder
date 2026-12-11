# Security Specification — Reclan Dice

## 1. Data Invariants
1. Online multiplayer rooms (`/rooms/{roomId}`) are keyed by a 6-character uppercase code and allow guest and authenticated players to play without mandatory sign-in.
2. Room creation strictly validates schema keys (`hasAll` + `hasOnly`), starting state (`status == 'waiting'`, `turnCount == 1`, `playerIds.size() == 1`), and server timestamps (`request.time`).
3. Room `list` queries are completely disabled (`allow list: if false`) so rooms cannot be enumerated or scraped—players only access a room by exact 6-character code.
4. Player documents (`/rooms/{roomId}/players/{playerId}`) enforce `getAfter` atomicity on creation (`playerId in getRoomAfter(roomId).data.playerIds`), immutable seat/palette/join timestamps, and action-scoped updates.
5. Terminal state locking prevents any updates to a room once `status == 'finished'`.
6. Match History (`/users/{userId}/history/{matchId}`) is strictly private and requires verified Google authentication (`request.auth.uid == userId && request.auth.token.email_verified == true`).

## 2. Dirty Dozen Adversarial Payloads
1. Unauthenticated read or write on `/users/{userId}/history/{matchId}` -> `PERMISSION_DENIED`
2. Authenticated user reading/writing another user's `/users/{otherUid}/history` -> `PERMISSION_DENIED`
3. Unverified email user writing to `/users/{userId}/history` -> `PERMISSION_DENIED`
4. Shadow/ghost field `isAdmin: true` on room or match history create -> `PERMISSION_DENIED`
5. Unscoped `list` query on `/rooms` -> `PERMISSION_DENIED`
6. Oversized `roomId` (`> 6` chars or lowercase) -> `PERMISSION_DENIED`
7. Client-forged `createdAt` or `playedAt` != `request.time` -> `PERMISSION_DENIED`
8. Updating a room after `status == 'finished'` -> `PERMISSION_DENIED`
9. Joining a room that is already `'playing'` or full (`playerIds.size() >= maxPlayers`) -> `PERMISSION_DENIED`
10. Creating a `/players/{playerId}` doc without being in `getAfter(room).playerIds` -> `PERMISSION_DENIED`
11. Mutating `seatIndex` or `paletteId` on `/players/{playerId}` update -> `PERMISSION_DENIED`
12. Deleting any room, player, or history document -> `PERMISSION_DENIED`
