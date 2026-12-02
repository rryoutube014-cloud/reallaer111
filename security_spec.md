# NIGHTFALL Security Specification (Serverless Firestore)

## Access Model
- **Accountless Mobile Play**: Players join games using only a display name, room PIN (4–8 digits), and optional 5-character `roomCode` without creating or signing into Google accounts.
- **No Unbounded / Open Rules**: No rule uses `if true`. All reads and writes enforce document existence checks, bounded query limits, strict key whitelists (`keys().hasOnly`), regex/type/length checks, and state invariants.

## Collection Invariants
1. `/test/connection`:
   - `get` allowed solely for client Firestore connectivity verification (`getDocFromServer`); `list` and `write` denied.
2. `/rooms/{roomCode}`:
   - Stores only public room metadata (`roomCode`, `roomActive`, SHA-256 `pinHash`, `phase`, `playerCount`, `lowPlayerCloseAt`, `activeCoordinatorId`, `coordinatorHeartbeatAt`, `updatedAt`). Raw PIN and secret player roles are never stored here.
   - `list` requires `request.query.limit <= 50`.
   - `create` requires `roomActive == true`, `phase == 'LOBBY'`, `playerCount == 1`, valid 64-char SHA-256 `pinHash`.
   - `update` keeps `roomCode` immutable, enforces valid phase enum, non-decreasing `gameNumber`, and bounded `playerCount` (`0..13`).
   - `delete` denied (rooms transition to `roomActive: false`, `phase: 'INACTIVE'`).
3. `/rooms/{roomCode}/engine/state`:
   - Stores serialized `ServerRoomState` for atomic join/rejoin transactions and seamless coordinator failover.
   - `list` and `delete` denied. `seq` must be monotonically non-decreasing.
4. `/rooms/{roomCode}/playerViews/{playerId}`:
   - Stores strictly filtered `ClientGameView` per `playerId` (`buildClientGameView`).
   - `list` is **explicitly denied** (`allow list: if false;`) so no client can enumerate other players' views.
   - `create`/`update` require parent room existence (via `existsAfter`) and matching `playerId == resource.playerId`.
5. `/rooms/{roomCode}/actions/{actionId}`:
   - Append-only action queue requiring `roomActive == true` and valid 64-char `sessionTokenHash` verified by the coordinator before mutating game state.
   - `processed` must start as `false` and can only transition `false -> true` with `processedAt` via `affectedKeys().hasOnly(['processed', 'processedAt'])`.
   - `delete` denied.
6. `/history/{gameId}`:
   - Immutable completed game summaries (`create` only, `update`/`delete` denied, `list` bounded to `<= 30`).
7. Catch-all `/{document=**}`:
   - Denied (`allow read, write: if false;`).
