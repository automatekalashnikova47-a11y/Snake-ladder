# Security Specification — Reclan Dice Arcade

## 1. Data Invariants
1. Online multiplayer rooms (`/rooms/{roomId}`, `/xoxRooms/{roomId}`, `/sosRooms/{roomId}`, and `/rpsRooms/{roomId}`) are keyed by a 6-character uppercase code (`^[A-Z0-9]{6}$`) and allow guest and authenticated players to play without mandatory sign-in.
2. Room creation strictly validates schema keys (`hasAll` + `hasOnly`), starting state (`status == 'waiting'`, `turnCount == 1` / `round == 1`), and server timestamps (`request.time`).
3. Room `list` queries are completely disabled (`allow list: if false`) on all room collections so rooms cannot be enumerated or scraped.
4. Player documents (`/rooms/{roomId}/players/{playerId}`) enforce `getAfter` atomicity on creation/rematch resets, immutable seat/palette/join timestamps, and action-scoped updates.
5. Game rooms validate bounded board strings (`^[XO.]{9}$` for XOX, `^[SO.]{25,100}$` for SOS 5×5, 6×6, and 10×10), RPS move enums (`rock | paper | scissors`), immutable `hostId`/`variant`/`createdAt`, single-guest joining, host room closing, forfeit/timeout completion, and strict same-room rematch transitions when `status == 'finished'` and `winnerName != 'Room Closed'`.
6. Closed rooms (`winnerName == 'Room Closed'`) are permanently locked against all further updates.
7. Match History (`/users/{userId}/history/{matchId}`) is strictly private and requires verified Google authentication (`request.auth.uid == userId && request.auth.token.email_verified == true`).

## 2. Dirty Dozen Adversarial Payloads
1. Unauthenticated read or write on `/users/{userId}/history/{matchId}` -> `PERMISSION_DENIED`
2. Authenticated user reading/writing another user's `/users/{otherUid}/history` -> `PERMISSION_DENIED`
3. Unverified email user writing to `/users/{userId}/history` -> `PERMISSION_DENIED`
4. Shadow/ghost field `isAdmin: true` on room, xoxRoom, or match history create -> `PERMISSION_DENIED`
5. Unscoped `list` query on `/rooms` or `/xoxRooms` -> `PERMISSION_DENIED`
6. Oversized `roomId` (`> 6` chars or lowercase) -> `PERMISSION_DENIED`
7. Client-forged `createdAt` or `playedAt` != `request.time` -> `PERMISSION_DENIED`
8. Updating a room or xoxRoom after `status == 'finished'` -> `PERMISSION_DENIED`
9. Joining a `/rooms` room after `'playing'`/`full` or overwriting `guestId` on `/xoxRooms` -> `PERMISSION_DENIED`
10. Injecting invalid board characters (`'Z'`) or oversized `board` (`size != 9`) on `/xoxRooms` -> `PERMISSION_DENIED`
11. Mutating `seatIndex` or `paletteId` on `/players/{playerId}` update -> `PERMISSION_DENIED`
12. Deleting any room, xoxRoom, player, or history document -> `PERMISSION_DENIED`
