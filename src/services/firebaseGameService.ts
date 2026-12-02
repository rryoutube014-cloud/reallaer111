import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  activateRoom,
  advancePhaseOnTimer,
  buildClientGameView,
  closeRoom,
  createInitialRoomState,
  getActiveParticipants,
  hostAdvancePhase,
  joinRoom,
  kickPlayer,
  makeRoomCode,
  markReadyFromRoleReveal,
  postChatMessage,
  refreshLowPlayerAutoClose,
  rejoinRoom,
  resetToLobbyForNewGame,
  ServerPlayer,
  ServerRoomState,
  shouldAutoCloseLowPlayerRoom,
  startGame,
  submitHunterShot,
  submitNightAction,
  submitVote,
  updateHostSettings,
} from '../server/gameEngine';
import { ChatChannel, ClientGameView, GameResultSummary, RoleId } from '../shared/types';

export interface StoredSession {
  roomCode: string;
  playerId: string;
  sessionToken: string;
}

interface RoomPublicDoc {
  roomCode: string;
  roomActive: boolean;
  pinHash: string;
  phase: string;
  gameNumber: number;
  roundNumber: number;
  playerCount: number;
  lowPlayerCloseAt: number | null;
  activeCoordinatorId: string;
  coordinatorHeartbeatAt: number;
  updatedAt: number;
}

interface EngineStateDoc {
  stateJson: string;
  coordinatorId: string;
  seq: number;
  updatedAt: number;
}

interface ActionDoc {
  id: string;
  type: string;
  playerId: string;
  sessionTokenHash: string;
  payloadJson: string;
  processed: boolean;
  createdAt: number;
  processedAt?: number;
}

type ClientViewWithError = ClientGameView & {
  lastActionError?: {
    id: string;
    message: string;
  };
};

const SESSION_STORAGE_KEY = 'nightfall_fb_session_v1';
const MAX_ACTIVE_ROOMS = 20;
const HEARTBEAT_INTERVAL_MS = 4000;
const COORDINATOR_STALE_MS = 9500;

export function saveStoredSession(session: StoredSession | null): void {
  try {
    if (!session) {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage errors in private browsing
  }
}

export function loadStoredSession(): StoredSession | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (
      typeof parsed.roomCode === 'string' &&
      typeof parsed.playerId === 'string' &&
      typeof parsed.sessionToken === 'string'
    ) {
      return {
        roomCode: parsed.roomCode,
        playerId: parsed.playerId,
        sessionToken: parsed.sessionToken,
      };
    }
    return null;
  } catch {
    return null;
  }
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  const arr = new Uint8Array(digest);
  let out = '';
  for (let i = 0; i < arr.length; i++) {
    out += arr[i].toString(16).padStart(2, '0');
  }
  return out;
}

async function hashPin(pin: string): Promise<string> {
  return sha256Hex(`NIGHTFALL_PIN:${pin.trim()}`);
}

async function hashSessionToken(token: string): Promise<string> {
  return sha256Hex(token);
}

function makeActionId(): string {
  const bytes = new Uint8Array(6);
  globalThis.crypto.getRandomValues(bytes);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return `act_${Date.now().toString(36)}_${hex}`;
}

function buildPublicEmptyView(
  activeRoomCount: number,
  history: GameResultSummary[]
): ClientGameView {
  const empty = createInitialRoomState();
  const base = buildClientGameView(empty, null, activeRoomCount);
  return {
    ...base,
    roomActive: activeRoomCount > 0,
    activeRoomCount,
    history,
  };
}

function buildInactivePlayerView(
  activeRoomCount: number,
  history: GameResultSummary[],
  actionError?: { id: string; message: string }
): ClientViewWithError {
  const empty = createInitialRoomState();
  const base = buildClientGameView(empty, null, activeRoomCount);
  return {
    ...base,
    roomActive: false,
    activeRoomCount,
    phase: 'INACTIVE',
    me: null,
    history,
    ...(actionError ? { lastActionError: actionError } : {}),
  };
}

function applyPlayerActionToRoom(
  room: ServerRoomState,
  playerId: string,
  type: string,
  payload: Record<string, unknown>
): { closed: boolean } {
  switch (type) {
    case 'ready_reveal':
      markReadyFromRoleReveal(room, playerId);
      return { closed: false };
    case 'start_game':
      startGame(room, playerId);
      return { closed: false };
    case 'new_game':
      resetToLobbyForNewGame(room, playerId);
      return { closed: false };
    case 'close_room':
      closeRoom(room, playerId);
      return { closed: true };
    case 'kick_player':
      kickPlayer(room, playerId, String(payload.targetId ?? ''));
      return { closed: false };
    case 'update_settings':
      updateHostSettings(room, playerId, payload);
      return { closed: false };
    case 'advance_phase':
      hostAdvancePhase(room, playerId);
      return { closed: false };
    case 'night_action':
      submitNightAction(
        room,
        playerId,
        String(payload.targetId ?? ''),
        payload.secondTargetId ? String(payload.secondTargetId) : undefined,
        typeof payload.guessIsMafia === 'boolean' ? payload.guessIsMafia : undefined,
        payload.guessedRole ? (String(payload.guessedRole) as RoleId) : undefined,
        Boolean(payload.skip)
      );
      return { closed: false };
    case 'hunter_shot':
      submitHunterShot(room, playerId, String(payload.targetId ?? ''));
      return { closed: false };
    case 'vote':
      submitVote(room, playerId, String(payload.targetId ?? ''));
      return { closed: false };
    case 'chat':
      postChatMessage(
        room,
        playerId,
        String(payload.channel ?? 'GENERAL') as ChatChannel,
        String(payload.text ?? '')
      );
      return { closed: false };
    default:
      throw new Error('Naməlum əməliyyat növü.');
  }
}

async function persistHistoryIfNeeded(
  room: ServerRoomState,
  roomCode: string
): Promise<void> {
  if (!room.result) return;
  const recordId = `hist_${roomCode}_${room.result.gameNumber}_${room.result.endedAt}`;
  try {
    const ref = doc(db, 'history', recordId);
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        id: recordId,
        roomCode,
        gameNumber: room.result.gameNumber,
        endedAt: room.result.endedAt,
        summaryJson: JSON.stringify(room.result),
      });
    }
  } catch (err) {
    console.warn('History persist warning:', err);
  }
}

async function publishViewsForRoom(
  room: ServerRoomState,
  roomCode: string,
  activeRoomCount: number,
  extraPlayerIdsToClear: string[] = [],
  actionErrorTarget?: { playerId: string; id: string; message: string }
): Promise<void> {
  const now = Date.now();
  const batch = writeBatch(db);
  const currentIds = new Set(room.players.map((p) => p.id));

  for (const player of room.players) {
    const view: ClientViewWithError = room.roomActive
      ? buildClientGameView(room, player.id, activeRoomCount)
      : buildInactivePlayerView(
          Math.max(0, activeRoomCount - 1),
          room.history,
          actionErrorTarget?.playerId === player.id
            ? { id: actionErrorTarget.id, message: actionErrorTarget.message }
            : undefined
        );

    if (
      room.roomActive &&
      actionErrorTarget &&
      actionErrorTarget.playerId === player.id
    ) {
      view.lastActionError = {
        id: actionErrorTarget.id,
        message: actionErrorTarget.message,
      };
    }

    batch.set(doc(db, 'rooms', roomCode, 'playerViews', player.id), {
      playerId: player.id,
      viewJson: JSON.stringify(view),
      updatedAt: now,
    });
  }

  for (const clearedId of extraPlayerIdsToClear) {
    if (currentIds.has(clearedId)) continue;
    const isErrorTarget = actionErrorTarget?.playerId === clearedId;
    const fallbackError = room.roomActive
      ? {
          id: `removed_${now}`,
          message: 'Otaq sessiyanız başa çatdı və ya otaqdan çıxarıldınız.',
        }
      : undefined;
    const clearedView = buildInactivePlayerView(
      room.roomActive ? activeRoomCount : Math.max(0, activeRoomCount - 1),
      room.history,
      isErrorTarget
        ? { id: actionErrorTarget.id, message: actionErrorTarget.message }
        : fallbackError
    );
    batch.set(doc(db, 'rooms', roomCode, 'playerViews', clearedId), {
      playerId: clearedId,
      viewJson: JSON.stringify(clearedView),
      updatedAt: now,
    });
  }

  await batch.commit();
}

async function fetchActiveRoomsAndHistory(): Promise<{
  activeRooms: RoomPublicDoc[];
  history: GameResultSummary[];
}> {
  const [roomsSnap, histSnap] = await Promise.all([
    getDocs(
      query(collection(db, 'rooms'), where('roomActive', '==', true), limit(50))
    ),
    getDocs(
      query(collection(db, 'history'), orderBy('endedAt', 'desc'), limit(20))
    ),
  ]);

  const activeRooms = roomsSnap.docs.map((d) => d.data() as RoomPublicDoc);
  const history: GameResultSummary[] = [];
  for (const d of histSnap.docs) {
    try {
      const data = d.data() as { summaryJson?: string };
      if (data.summaryJson) {
        history.push(JSON.parse(data.summaryJson) as GameResultSummary);
      }
    } catch {
      // Skip malformed history item
    }
  }
  return { activeRooms, history };
}

async function resolveRoomForJoin(
  rawRoomCode: string | undefined,
  pin: string,
  forRejoin: boolean,
  name?: string,
  reconnectCode?: string
): Promise<{ roomCode: string; activeRoomCount: number; history: GameResultSummary[] }> {
  const cleanCode = (rawRoomCode ?? '').trim().toUpperCase();
  const { activeRooms, history } = await fetchActiveRoomsAndHistory();

  if (cleanCode) {
    const match = activeRooms.find((r) => r.roomCode === cleanCode);
    if (!match) {
      throw new Error('Bu otaq kodu ilə aktiv otaq tapılmadı.');
    }
    return {
      roomCode: match.roomCode,
      activeRoomCount: activeRooms.length,
      history,
    };
  }

  if (activeRooms.length === 0) {
    throw new Error(
      forRejoin
        ? 'Hazırda aktiv otaq yoxdur.'
        : 'Hazırda aktiv otaq yoxdur. Host əvvəlcə otağı aktivləşdirməlidir.'
    );
  }

  if (activeRooms.length === 1) {
    return {
      roomCode: activeRooms[0].roomCode,
      activeRoomCount: 1,
      history,
    };
  }

  const targetPinHash = await hashPin(pin);
  const pinMatches = activeRooms.filter((r) => r.pinHash === targetPinHash);

  if (pinMatches.length === 1) {
    return {
      roomCode: pinMatches[0].roomCode,
      activeRoomCount: activeRooms.length,
      history,
    };
  }

  if (pinMatches.length > 1) {
    if (forRejoin && name && reconnectCode) {
      const cleanName = name.trim().toLowerCase();
      const cleanReconnect = reconnectCode.trim().toUpperCase();
      for (const candidate of pinMatches) {
        const engSnap = await getDoc(
          doc(db, 'rooms', candidate.roomCode, 'engine', 'state')
        );
        if (!engSnap.exists()) continue;
        const parsed = JSON.parse(
          (engSnap.data() as EngineStateDoc).stateJson
        ) as ServerRoomState;
        const matched = parsed.players.some(
          (p) =>
            p.name.toLowerCase() === cleanName &&
            p.reconnectCode === cleanReconnect
        );
        if (matched) {
          return {
            roomCode: candidate.roomCode,
            activeRoomCount: activeRooms.length,
            history,
          };
        }
      }
    }
    throw new Error(
      'Eyni PIN-ə malik bir neçə aktiv otaq var. Xahiş olunur Otaq Kodunu daxil edin.'
    );
  }

  throw new Error(
    forRejoin
      ? 'Bu PIN ilə aktiv otaq tapılmadı.'
      : 'Bu PIN ilə aktiv otaq tapılmadı. Dəvət linkindəki Otaq Kodunu yoxlayın.'
  );
}

export function subscribePublicLandingState(
  onUpdate: (view: ClientGameView) => void,
  onError?: (msg: string) => void
): Unsubscribe {
  let activeCount = 0;
  let recentHistory: GameResultSummary[] = [];

  const emit = () => {
    onUpdate(buildPublicEmptyView(activeCount, recentHistory));
  };

  const roomsQuery = query(
    collection(db, 'rooms'),
    where('roomActive', '==', true),
    limit(50)
  );
  const historyQuery = query(
    collection(db, 'history'),
    orderBy('endedAt', 'desc'),
    limit(20)
  );

  const unsubRooms = onSnapshot(
    roomsQuery,
    (snap) => {
      activeCount = snap.size;
      emit();
    },
    (err) => {
      onError?.('Otaq siyahısı oxunarkən xəta baş verdi.');
      handleFirestoreError(err, OperationType.LIST, 'rooms');
    }
  );

  const unsubHistory = onSnapshot(
    historyQuery,
    (snap) => {
      const items: GameResultSummary[] = [];
      for (const d of snap.docs) {
        try {
          const data = d.data() as { summaryJson?: string };
          if (data.summaryJson) {
            items.push(JSON.parse(data.summaryJson) as GameResultSummary);
          }
        } catch {
          // Ignore invalid entry
        }
      }
      recentHistory = items;
      emit();
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'history');
    }
  );

  return () => {
    unsubRooms();
    unsubHistory();
  };
}

export async function activateFirebaseRoom(
  name: string,
  pin: string,
  isModerator: boolean
): Promise<{
  session: StoredSession;
  state: ClientGameView;
}> {
  const { activeRooms, history } = await fetchActiveRoomsAndHistory();
  if (activeRooms.length >= MAX_ACTIVE_ROOMS) {
    throw new Error(
      'Maksimum aktiv otaq limitinə çatılıb. Bir qədər sonra yenidən cəhd edin.'
    );
  }

  const existingCodes = new Set(activeRooms.map((r) => r.roomCode));
  let roomCode = makeRoomCode(existingCodes);
  // Ensure document ID has not existed before as an active or past room
  for (let i = 0; i < 6; i++) {
    const check = await getDoc(doc(db, 'rooms', roomCode));
    if (!check.exists()) break;
    existingCodes.add(roomCode);
    roomCode = makeRoomCode(existingCodes);
  }

  const room = createInitialRoomState();
  room.history = [...history];
  const { host } = activateRoom(room, name, pin, isModerator, roomCode);
  const pinHash = await hashPin(pin);
  const now = Date.now();
  const nextActiveCount = activeRooms.length + 1;
  const hostView = buildClientGameView(room, host.id, nextActiveCount);

  const batch = writeBatch(db);
  batch.set(doc(db, 'rooms', room.roomCode), {
    roomCode: room.roomCode,
    roomActive: true,
    pinHash,
    phase: room.phase,
    gameNumber: room.gameNumber,
    roundNumber: room.roundNumber,
    playerCount: room.players.length,
    lowPlayerCloseAt: room.lowPlayerCloseAt,
    activeCoordinatorId: host.id,
    coordinatorHeartbeatAt: now,
    updatedAt: now,
  } satisfies RoomPublicDoc);

  batch.set(doc(db, 'rooms', room.roomCode, 'engine', 'state'), {
    stateJson: JSON.stringify(room),
    coordinatorId: host.id,
    seq: 1,
    updatedAt: now,
  } satisfies EngineStateDoc);

  batch.set(doc(db, 'rooms', room.roomCode, 'playerViews', host.id), {
    playerId: host.id,
    viewJson: JSON.stringify(hostView),
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `rooms/${room.roomCode}`);
  }

  const session: StoredSession = {
    roomCode: room.roomCode,
    playerId: host.id,
    sessionToken: host.sessionToken,
  };
  saveStoredSession(session);
  return { session, state: hostView };
}

export async function joinFirebaseRoom(
  name: string,
  pin: string,
  rawRoomCode?: string
): Promise<{
  session: StoredSession;
  state: ClientGameView;
}> {
  const { roomCode, activeRoomCount } = await resolveRoomForJoin(
    rawRoomCode,
    pin,
    false
  );

  let joinedPlayer: ServerPlayer | null = null;
  let joinedView: ClientGameView | null = null;
  let updatedRoom: ServerRoomState | null = null;

  const roomRef = doc(db, 'rooms', roomCode);
  const engineRef = doc(db, 'rooms', roomCode, 'engine', 'state');

  await runTransaction(db, async (tx) => {
    const [roomSnap, engSnap] = await Promise.all([
      tx.get(roomRef),
      tx.get(engineRef),
    ]);
    if (!roomSnap.exists() || !engSnap.exists()) {
      throw new Error('Otaq tapılmadı.');
    }
    const pub = roomSnap.data() as RoomPublicDoc;
    if (!pub.roomActive) {
      throw new Error('Otaq artıq bağlanıb.');
    }
    const eng = engSnap.data() as EngineStateDoc;
    const roomState = JSON.parse(eng.stateJson) as ServerRoomState;

    const { player } = joinRoom(roomState, name, pin);
    joinedPlayer = player;
    updatedRoom = roomState;

    const now = Date.now();
    const view = buildClientGameView(roomState, player.id, activeRoomCount);
    joinedView = view;

    tx.update(roomRef, {
      playerCount: roomState.players.length,
      lowPlayerCloseAt: roomState.lowPlayerCloseAt,
      updatedAt: now,
    });
    tx.update(engineRef, {
      stateJson: JSON.stringify(roomState),
      seq: eng.seq + 1,
      updatedAt: now,
    });
    tx.set(doc(db, 'rooms', roomCode, 'playerViews', player.id), {
      playerId: player.id,
      viewJson: JSON.stringify(view),
      updatedAt: now,
    });
  });

  if (!joinedPlayer || !joinedView || !updatedRoom) {
    throw new Error('Oyuna qoşulmaq mümkün olmadı.');
  }

  const p = joinedPlayer as ServerPlayer;
  const session: StoredSession = {
    roomCode,
    playerId: p.id,
    sessionToken: p.sessionToken,
  };
  saveStoredSession(session);

  // Best-effort immediate view fan-out so lobby players see newcomer instantly
  await publishViewsForRoom(updatedRoom, roomCode, activeRoomCount).catch(
    () => {}
  );

  return { session, state: joinedView };
}

export async function rejoinFirebaseRoom(
  name: string,
  pin: string,
  reconnectCode: string,
  rawRoomCode?: string
): Promise<{
  session: StoredSession;
  state: ClientGameView;
}> {
  const { roomCode, activeRoomCount } = await resolveRoomForJoin(
    rawRoomCode,
    pin,
    true,
    name,
    reconnectCode
  );

  let restoredPlayer: ServerPlayer | null = null;
  let restoredView: ClientGameView | null = null;
  let updatedRoom: ServerRoomState | null = null;

  const roomRef = doc(db, 'rooms', roomCode);
  const engineRef = doc(db, 'rooms', roomCode, 'engine', 'state');

  await runTransaction(db, async (tx) => {
    const [roomSnap, engSnap] = await Promise.all([
      tx.get(roomRef),
      tx.get(engineRef),
    ]);
    if (!roomSnap.exists() || !engSnap.exists()) {
      throw new Error('Otaq tapılmadı.');
    }
    const pub = roomSnap.data() as RoomPublicDoc;
    if (!pub.roomActive) {
      throw new Error('Otaq artıq bağlanıb.');
    }
    const eng = engSnap.data() as EngineStateDoc;
    const roomState = JSON.parse(eng.stateJson) as ServerRoomState;

    const { player } = rejoinRoom(roomState, name, pin, reconnectCode);
    restoredPlayer = player;
    updatedRoom = roomState;

    const now = Date.now();
    const view = buildClientGameView(roomState, player.id, activeRoomCount);
    restoredView = view;

    tx.update(engineRef, {
      stateJson: JSON.stringify(roomState),
      seq: eng.seq + 1,
      updatedAt: now,
    });
    tx.set(doc(db, 'rooms', roomCode, 'playerViews', player.id), {
      playerId: player.id,
      viewJson: JSON.stringify(view),
      updatedAt: now,
    });
  });

  if (!restoredPlayer || !restoredView || !updatedRoom) {
    throw new Error('Sessiya bərpa edilmədi.');
  }

  const p = restoredPlayer as ServerPlayer;
  const session: StoredSession = {
    roomCode,
    playerId: p.id,
    sessionToken: p.sessionToken,
  };
  saveStoredSession(session);

  await publishViewsForRoom(updatedRoom, roomCode, activeRoomCount).catch(
    () => {}
  );

  return { session, state: restoredView };
}

export async function restoreFirebaseSession(
  session: StoredSession
): Promise<ClientGameView | null> {
  try {
    const [roomSnap, viewSnap, activeSnap] = await Promise.all([
      getDoc(doc(db, 'rooms', session.roomCode)),
      getDoc(
        doc(db, 'rooms', session.roomCode, 'playerViews', session.playerId)
      ),
      getDocs(
        query(collection(db, 'rooms'), where('roomActive', '==', true), limit(50))
      ),
    ]);

    if (!roomSnap.exists() || !viewSnap.exists()) {
      saveStoredSession(null);
      return null;
    }

    const roomMeta = roomSnap.data() as RoomPublicDoc;
    if (!roomMeta.roomActive) {
      saveStoredSession(null);
      return null;
    }

    const viewData = viewSnap.data() as { viewJson?: string };
    if (!viewData.viewJson) {
      saveStoredSession(null);
      return null;
    }

    const parsed = JSON.parse(viewData.viewJson) as ClientGameView;
    if (!parsed.me || !parsed.roomActive) {
      saveStoredSession(null);
      return null;
    }

    // Mark player connected via lightweight action if needed
    await enqueueFirebaseAction(
      session.roomCode,
      session.playerId,
      session.sessionToken,
      'presence_ping',
      { connected: true }
    ).catch(() => {});

    return {
      ...parsed,
      activeRoomCount: activeSnap.size || 1,
    };
  } catch {
    return null;
  }
}

export async function leaveFirebaseRoom(session: StoredSession): Promise<void> {
  saveStoredSession(null);
  const { roomCode, playerId, sessionToken } = session;
  const roomRef = doc(db, 'rooms', roomCode);
  const engineRef = doc(db, 'rooms', roomCode, 'engine', 'state');

  try {
    let roomAfter: ServerRoomState | null = null;
    let shouldClearPlayer = false;

    await runTransaction(db, async (tx) => {
      const [roomSnap, engSnap] = await Promise.all([
        tx.get(roomRef),
        tx.get(engineRef),
      ]);
      if (!roomSnap.exists() || !engSnap.exists()) return;
      const eng = engSnap.data() as EngineStateDoc;
      const roomState = JSON.parse(eng.stateJson) as ServerRoomState;
      const player = roomState.players.find(
        (p) => p.id === playerId && p.sessionToken === sessionToken
      );
      if (!player) return;

      if (roomState.phase === 'LOBBY') {
        if (!player.isHost) {
          roomState.players = roomState.players.filter((p) => p.id !== playerId);
          refreshLowPlayerAutoClose(roomState);
          shouldClearPlayer = true;
        } else if (roomState.players.length <= 1) {
          roomState.roomActive = false;
          roomState.phase = 'INACTIVE';
          roomState.lowPlayerCloseAt = null;
          shouldClearPlayer = true;
        } else {
          player.connected = false;
        }
      } else {
        player.connected = false;
      }

      const now = Date.now();
      roomAfter = roomState;

      const pub = roomSnap.data() as RoomPublicDoc;
      const nextCoordinator =
        pub.activeCoordinatorId === playerId
          ? roomState.players.find((p) => p.id !== playerId && p.connected)?.id ||
            roomState.players.find((p) => p.id !== playerId)?.id ||
            playerId
          : pub.activeCoordinatorId;

      tx.update(roomRef, {
        roomActive: roomState.roomActive,
        phase: roomState.phase,
        playerCount: roomState.roomActive ? roomState.players.length : 0,
        lowPlayerCloseAt: roomState.lowPlayerCloseAt,
        activeCoordinatorId: nextCoordinator,
        updatedAt: now,
      });
      tx.update(engineRef, {
        stateJson: JSON.stringify(roomState),
        seq: eng.seq + 1,
        updatedAt: now,
      });
    });

    if (roomAfter) {
      const { activeRooms } = await fetchActiveRoomsAndHistory().catch(() => ({
        activeRooms: [],
      }));
      await publishViewsForRoom(
        roomAfter,
        roomCode,
        activeRooms.length,
        shouldClearPlayer ? [playerId] : []
      );
    }
  } catch (err) {
    console.warn('Leave room warning:', err);
  }
}

export async function enqueueFirebaseAction(
  roomCode: string,
  playerId: string,
  sessionToken: string,
  type: string,
  payload: Record<string, unknown> = {}
): Promise<void> {
  const actionId = makeActionId();
  const sessionTokenHash = await hashSessionToken(sessionToken);
  const docData: ActionDoc = {
    id: actionId,
    type,
    playerId,
    sessionTokenHash,
    payloadJson: JSON.stringify(payload),
    processed: false,
    createdAt: Date.now(),
  };

  try {
    await setDoc(doc(db, 'rooms', roomCode, 'actions', actionId), docData);
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.CREATE,
      `rooms/${roomCode}/actions/${actionId}`
    );
  }
}

export function subscribeToFirebaseRoom(
  session: StoredSession,
  onState: (view: ClientGameView) => void,
  onActionError: (message: string) => void
): () => void {
  const { roomCode, playerId } = session;
  let disposed = false;
  let isCoordinator = false;
  let lastSeenActionErrorId = '';
  let lastPublishedSeq = 0;
  let activeRoomCount = 1;
  let lastRoomMeta: RoomPublicDoc | null = null;
  let coordinatorActionUnsub: Unsubscribe | null = null;
  let coordinatorEngineUnsub: Unsubscribe | null = null;
  let coordinatorTimer: ReturnType<typeof setInterval> | null = null;
  let watchdogTimer: ReturnType<typeof setInterval> | null = null;
  let lastHeartbeatSentAt = 0;
  let processingChain: Promise<void> = Promise.resolve();

  const stopCoordinatorLoops = () => {
    isCoordinator = false;
    coordinatorActionUnsub?.();
    coordinatorActionUnsub = null;
    coordinatorEngineUnsub?.();
    coordinatorEngineUnsub = null;
    if (coordinatorTimer) {
      clearInterval(coordinatorTimer);
      coordinatorTimer = null;
    }
  };

  const enqueueCoordinatorWork = (task: () => Promise<void>) => {
    processingChain = processingChain
      .then(async () => {
        if (!disposed && isCoordinator) {
          await task();
        }
      })
      .catch((err) => {
        console.warn('Coordinator task error:', err);
      });
  };

  const runCoordinatorBatch = async (
    mutator: (room: ServerRoomState) => Promise<{
      changed: boolean;
      closed?: boolean;
      removedIds?: string[];
      errorTarget?: { playerId: string; id: string; message: string };
      actionsToMark?: ActionDoc[];
    }>
  ) => {
    const roomRef = doc(db, 'rooms', roomCode);
    const engineRef = doc(db, 'rooms', roomCode, 'engine', 'state');

    let resultingRoom: ServerRoomState | null = null;
    let resultingRemoved: string[] = [];
    let resultingError: { playerId: string; id: string; message: string } | undefined;
    let didClose = false;
    let didChange = false;

    await runTransaction(db, async (tx) => {
      const [roomSnap, engSnap] = await Promise.all([
        tx.get(roomRef),
        tx.get(engineRef),
      ]);
      if (!roomSnap.exists() || !engSnap.exists()) return;
      const pub = roomSnap.data() as RoomPublicDoc;
      if (!pub.roomActive) return;

      const eng = engSnap.data() as EngineStateDoc;
      const roomState = JSON.parse(eng.stateJson) as ServerRoomState;

      const outcome = await mutator(roomState);
      resultingRoom = roomState;
      resultingRemoved = outcome.removedIds || [];
      resultingError = outcome.errorTarget;
      didClose = Boolean(outcome.closed);
      didChange = outcome.changed;

      const now = Date.now();
      if (outcome.actionsToMark && outcome.actionsToMark.length > 0) {
        for (const act of outcome.actionsToMark) {
          tx.update(doc(db, 'rooms', roomCode, 'actions', act.id), {
            processed: true,
            processedAt: now,
          });
        }
      }

      if (outcome.changed) {
        const nextPinHash = await hashPin(roomState.pin);
        const nextSeq = eng.seq + 1;
        lastPublishedSeq = nextSeq;
        tx.update(roomRef, {
          roomActive: roomState.roomActive,
          pinHash: nextPinHash,
          phase: roomState.phase,
          gameNumber: roomState.gameNumber,
          roundNumber: roomState.roundNumber,
          playerCount: roomState.roomActive ? roomState.players.length : 0,
          lowPlayerCloseAt: roomState.lowPlayerCloseAt,
          activeCoordinatorId: playerId,
          coordinatorHeartbeatAt: now,
          updatedAt: now,
        });
        tx.update(engineRef, {
          stateJson: JSON.stringify(roomState),
          coordinatorId: playerId,
          seq: nextSeq,
          updatedAt: now,
        });
      }
    });

    if (!resultingRoom) return;
    const finalRoom = resultingRoom as ServerRoomState;
    if (finalRoom.result) {
      await persistHistoryIfNeeded(finalRoom, roomCode);
    }

    if (didChange || resultingError) {
      await publishViewsForRoom(
        finalRoom,
        roomCode,
        activeRoomCount,
        resultingRemoved,
        resultingError
      );
    }

    if (didClose) {
      stopCoordinatorLoops();
    }
  };

  const startCoordinatorLoops = () => {
    if (isCoordinator || disposed) return;
    isCoordinator = true;

    // 1. Watch engine/state for external transaction updates (e.g. join/rejoin from another phone)
    coordinatorEngineUnsub = onSnapshot(
      doc(db, 'rooms', roomCode, 'engine', 'state'),
      (snap) => {
        if (!snap.exists() || !isCoordinator || disposed) return;
        const eng = snap.data() as EngineStateDoc;
        if (eng.seq > lastPublishedSeq) {
          lastPublishedSeq = eng.seq;
          const roomState = JSON.parse(eng.stateJson) as ServerRoomState;
          enqueueCoordinatorWork(async () => {
            await publishViewsForRoom(roomState, roomCode, activeRoomCount);
          });
        }
      }
    );

    // 2. Watch unprocessed player actions
    const actionsQ = query(
      collection(db, 'rooms', roomCode, 'actions'),
      where('processed', '==', false),
      limit(100)
    );
    coordinatorActionUnsub = onSnapshot(
      actionsQ,
      (snap) => {
        if (!isCoordinator || disposed || snap.empty) return;
        const docs = snap.docs
          .map((d) => d.data() as ActionDoc)
          .sort((a, b) => a.createdAt - b.createdAt);

        enqueueCoordinatorWork(async () => {
          for (const action of docs) {
            await runCoordinatorBatch(async (roomState) => {
              const actor = roomState.players.find(
                (p) => p.id === action.playerId
              );
              if (!actor) {
                return { changed: false, actionsToMark: [action] };
              }
              const expectedHash = await hashSessionToken(actor.sessionToken);
              if (expectedHash !== action.sessionTokenHash) {
                return { changed: false, actionsToMark: [action] };
              }

              if (action.type === 'presence_ping') {
                if (!actor.connected) {
                  actor.connected = true;
                  return { changed: true, actionsToMark: [action] };
                }
                return { changed: false, actionsToMark: [action] };
              }

              const prevPlayerIds = roomState.players.map((p) => p.id);
              try {
                let payload: Record<string, unknown> = {};
                if (action.payloadJson) {
                  payload = JSON.parse(action.payloadJson) as Record<
                    string,
                    unknown
                  >;
                }
                const { closed } = applyPlayerActionToRoom(
                  roomState,
                  actor.id,
                  action.type,
                  payload
                );
                const removedIds = closed
                  ? prevPlayerIds
                  : prevPlayerIds.filter(
                      (id) => !roomState.players.some((p) => p.id === id)
                    );
                return {
                  changed: true,
                  closed,
                  removedIds,
                  actionsToMark: [action],
                };
              } catch (err) {
                return {
                  changed: false,
                  actionsToMark: [action],
                  errorTarget: {
                    playerId: actor.id,
                    id: action.id,
                    message:
                      err instanceof Error
                        ? err.message
                        : 'Əməliyyat uğursuz oldu.',
                  },
                };
              }
            });
          }
        });
      },
      (err) => {
        console.warn('Coordinator actions listener warning:', err);
      }
    );

    // 3. 1-second phase timer, 5-min low-player auto-close, and coordinator heartbeat
    coordinatorTimer = setInterval(() => {
      if (!isCoordinator || disposed) return;
      const now = Date.now();
      enqueueCoordinatorWork(async () => {
        await runCoordinatorBatch(async (roomState) => {
          const prevIds = roomState.players.map((p) => p.id);
          if (shouldAutoCloseLowPlayerRoom(roomState, now)) {
            const count = getActiveParticipants(roomState).length;
            roomState.roomActive = false;
            roomState.phase = 'INACTIVE';
            roomState.lowPlayerCloseAt = null;
            return {
              changed: true,
              closed: true,
              removedIds: prevIds,
              errorTarget: {
                playerId,
                id: `autoclose_${now}`,
                message: `Otaqda oyunçu sayı ${count} olduğu üçün (4-dən çox olmadığına görə) 5 dəqiqə tamamında otaq avtomatik bağlandı.`,
              },
            };
          }

          const advanced = advancePhaseOnTimer(roomState, now);
          if (advanced) {
            return { changed: true };
          }
          return { changed: false };
        });

        if (now - lastHeartbeatSentAt >= HEARTBEAT_INTERVAL_MS && !disposed) {
          lastHeartbeatSentAt = now;
          await updateDoc(doc(db, 'rooms', roomCode), {
            coordinatorHeartbeatAt: now,
            activeCoordinatorId: playerId,
            updatedAt: now,
          }).catch(() => {});
        }
      });
    }, 1000);
  };

  // Watch active rooms count
  const unsubActiveCount = onSnapshot(
    query(collection(db, 'rooms'), where('roomActive', '==', true), limit(50)),
    (snap) => {
      activeRoomCount = snap.size;
    },
    () => {}
  );

  // Watch room public metadata for coordinator role & closure
  const unsubRoom = onSnapshot(
    doc(db, 'rooms', roomCode),
    (snap) => {
      if (disposed) return;
      if (!snap.exists()) {
        stopCoordinatorLoops();
        saveStoredSession(null);
        onState(buildInactivePlayerView(activeRoomCount, []));
        return;
      }
      const meta = snap.data() as RoomPublicDoc;
      lastRoomMeta = meta;
      if (!meta.roomActive) {
        stopCoordinatorLoops();
        saveStoredSession(null);
        onState(buildInactivePlayerView(Math.max(0, activeRoomCount - 1), []));
        return;
      }

      if (meta.activeCoordinatorId === playerId) {
        startCoordinatorLoops();
      } else {
        stopCoordinatorLoops();
      }
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, `rooms/${roomCode}`);
    }
  );

  // Watch strictly isolated per-player view
  const unsubPlayerView = onSnapshot(
    doc(db, 'rooms', roomCode, 'playerViews', playerId),
    (snap) => {
      if (disposed) return;
      if (!snap.exists()) return;
      const data = snap.data() as { viewJson?: string };
      if (!data.viewJson) return;
      const parsed = JSON.parse(data.viewJson) as ClientViewWithError;

      if (
        parsed.lastActionError &&
        parsed.lastActionError.id !== lastSeenActionErrorId
      ) {
        lastSeenActionErrorId = parsed.lastActionError.id;
        onActionError(parsed.lastActionError.message);
      }

      if (!parsed.roomActive || !parsed.me || parsed.phase === 'INACTIVE') {
        stopCoordinatorLoops();
        saveStoredSession(null);
      }

      onState({
        ...parsed,
        activeRoomCount: parsed.roomActive
          ? Math.max(1, activeRoomCount)
          : activeRoomCount,
      });
    },
    (err) => {
      handleFirestoreError(
        err,
        OperationType.GET,
        `rooms/${roomCode}/playerViews/${playerId}`
      );
    }
  );

  // Watchdog for coordinator failover if active coordinator disconnects
  watchdogTimer = setInterval(() => {
    if (disposed || isCoordinator || !lastRoomMeta || !lastRoomMeta.roomActive) {
      return;
    }
    const now = Date.now();
    if (now - lastRoomMeta.coordinatorHeartbeatAt > COORDINATOR_STALE_MS) {
      const jitter = Math.floor(Math.random() * 500);
      setTimeout(() => {
        if (disposed || isCoordinator) return;
        runTransaction(db, async (tx) => {
          const snap = await tx.get(doc(db, 'rooms', roomCode));
          if (!snap.exists()) return;
          const pub = snap.data() as RoomPublicDoc;
          const checkNow = Date.now();
          if (
            !pub.roomActive ||
            checkNow - pub.coordinatorHeartbeatAt <= COORDINATOR_STALE_MS
          ) {
            return;
          }
          tx.update(doc(db, 'rooms', roomCode), {
            activeCoordinatorId: playerId,
            coordinatorHeartbeatAt: checkNow,
            updatedAt: checkNow,
          });
        }).catch(() => {});
      }, jitter);
    }
  }, 4000);

  return () => {
    disposed = true;
    stopCoordinatorLoops();
    if (watchdogTimer) {
      clearInterval(watchdogTimer);
      watchdogTimer = null;
    }
    unsubActiveCount();
    unsubRoom();
    unsubPlayerView();
  };
}
