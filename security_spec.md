# Security Specification — Serpent & Rung Online Multiplayer

## 1. Data Invariants
1. A `Room` (`/rooms/{roomId}`) can only be created by an authenticated, email-verified user who sets `hostUid == request.auth.uid`, `playerUids == [request.auth.uid]`, `status == 'waiting'`, `turnCount == 1`, and server timestamps.
2. A `RoomPlayer` (`/rooms/{roomId}/players/{playerUid}`) can only be created when `playerUid == request.auth.uid` and `request.auth.uid` is atomically present in `getAfter(/databases/$(database)/documents/rooms/$(roomId)).data.playerUids`.
3. Only the room host (`hostUid`) may transition a room from `waiting` to `playing` (with >= 2 players).
4. Only the current `activePlayerUid` may advance turn state on `/rooms/{roomId}` or update their own movement stats on `/rooms/{roomId}/players/{playerUid}`.
5. Once `status == 'finished'`, the room is terminally locked against all further updates or deletes.

## 2. Dirty Dozen Adversarial Payloads
1. Unauthenticated room create -> `PERMISSION_DENIED`
2. Unverified email room create -> `PERMISSION_DENIED`
3. Spoofed `hostUid != request.auth.uid` on create -> `PERMISSION_DENIED`
4. Shadow/ghost field `isAdmin: true` on room create -> `PERMISSION_DENIED`
5. Oversized `roomId` (`> 6` chars or invalid characters) -> `PERMISSION_DENIED`
6. Client-forged `createdAt` timestamp != `request.time` -> `PERMISSION_DENIED`
7. Non-active player attempting to advance `activePlayerUid` / `turnCount` -> `PERMISSION_DENIED`
8. Player attempting to mutate another player's `/players/{otherUid}` document -> `PERMISSION_DENIED`
9. Updating a room after `status == 'finished'` -> `PERMISSION_DENIED`
10. Joining a room that is already `'playing'` or full (`playerUids.size() >= maxPlayers`) -> `PERMISSION_DENIED`
11. Unscoped `list` query on `/rooms` without `array-contains` UID filter -> `PERMISSION_DENIED`
12. Creating a `/players/{uid}` doc without being in `getAfter(room).playerUids` -> `PERMISSION_DENIED`
