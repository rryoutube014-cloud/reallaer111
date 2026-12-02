import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { WebSocketServer, WebSocket } from 'ws';
import {
  activateRoom,
  advancePhaseOnTimer,
  buildClientGameView,
  closeRoom,
  createInitialRoomState,
  hostAdvancePhase,
  joinRoom,
  kickPlayer,
  makeReconnectCode,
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
} from './src/server/gameEngine.js';
import { ChatChannel, ClientGameView, GameResultSummary, RoleId } from './src/shared/types.js';

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.env.NIGHTFALL_DATA_DIR || path.join(process.cwd(), 'data'));
const STATE_FILE = path.join(DATA_DIR, 'nightfall-state.json');
const MAX_ACTIVE_ROOMS = 25;

interface PersistedRegistry {
  rooms: ServerRoomState[];
  history: GameResultSummary[];
}

function normalizeLoadedRoom(parsed: ServerRoomState, existingCodes: Set<string>): ServerRoomState {
  const base = createInitialRoomState();
  const room: ServerRoomState = {
    ...base,
    ...parsed,
    settings: { ...base.settings, ...(parsed.settings ?? {}) },
    chats: {
      GENERAL: Array.isArray(parsed.chats?.GENERAL) ? parsed.chats.GENERAL : [],
      MAFIA: Array.isArray(parsed.chats?.MAFIA) ? parsed.chats.MAFIA : [],
      LOVERS: Array.isArray(parsed.chats?.LOVERS) ? parsed.chats.LOVERS : [],
      GHOST: Array.isArray(parsed.chats?.GHOST) ? parsed.chats.GHOST : [],
    },
    players: Array.isArray(parsed.players) ? parsed.players : [],
    readyPlayerIds: Array.isArray(parsed.readyPlayerIds) ? parsed.readyPlayerIds : [],
    nightActions: parsed.nightActions && typeof parsed.nightActions === 'object' ? parsed.nightActions : {},
    mistressTargetId: typeof parsed.mistressTargetId === 'string' ? parsed.mistressTargetId : null,
    mistressSilencedIds: Array.isArray(parsed.mistressSilencedIds) ? parsed.mistressSilencedIds : [],
    pendingHunterIds: Array.isArray(parsed.pendingHunterIds) ? parsed.pendingHunterIds : [],
    eventLog: Array.isArray(parsed.eventLog) ? parsed.eventLog : [],
    lastVoteTally: Array.isArray(parsed.lastVoteTally) ? parsed.lastVoteTally : [],
    history: Array.isArray(parsed.history) ? parsed.history : [],
  };

  if (!room.roomCode || existingCodes.has(room.roomCode)) {
    room.roomCode = makeRoomCode(existingCodes);
  }
  existingCodes.add(room.roomCode);

  for (const p of room.players) {
    p.connected = false;
    if (!p.reconnectCode) {
      p.reconnectCode = makeReconnectCode();
    }
    p.gamblerAttempts = typeof p.gamblerAttempts === 'number' ? p.gamblerAttempts : 0;
    p.gamblerFoundDon = Boolean(p.gamblerFoundDon);
    p.gamblerKillUsed = Boolean(p.gamblerKillUsed);
    p.gamblerWon = Boolean(p.gamblerWon);
  }

  refreshLowPlayerAutoClose(room);
  return room;
}

function loadPersistedRegistry(): {
  rooms: Map<string, ServerRoomState>;
  history: GameResultSummary[];
} {
  const rooms = new Map<string, ServerRoomState>();
  let history: GameResultSummary[] = [];

  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedRegistry> & Partial<ServerRoomState>;
      const usedCodes = new Set<string>();

      if (parsed && Array.isArray(parsed.rooms)) {
        if (Array.isArray(parsed.history)) {
          history = parsed.history.slice(0, 50);
        }
        for (const r of parsed.rooms) {
          if (r && r.roomActive && r.phase !== 'INACTIVE' && Array.isArray(r.players)) {
            const normalized = normalizeLoadedRoom(r, usedCodes);
            rooms.set(normalized.roomCode, normalized);
          }
        }
      } else if (parsed && typeof parsed === 'object' && Array.isArray(parsed.players)) {
        // Legacy single-room JSON migration
        if (Array.isArray(parsed.history)) {
          history = parsed.history.slice(0, 50);
        }
        if (parsed.roomActive && parsed.phase !== 'INACTIVE') {
          const normalized = normalizeLoadedRoom(parsed as ServerRoomState, usedCodes);
          rooms.set(normalized.roomCode, normalized);
        }
      }
    }
  } catch (err) {
    console.error('Failed to load persisted state, starting fresh:', err);
  }

  return { rooms, history };
}

const initialRegistry = loadPersistedRegistry();
const rooms = initialRegistry.rooms;
let globalHistory: GameResultSummary[] = initialRegistry.history;

function saveRegistry(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const payload: PersistedRegistry = {
      rooms: [...rooms.values()],
      history: globalHistory.slice(0, 50),
    };
    const tmp = `${STATE_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf8');
    fs.renameSync(tmp, STATE_FILE);
  } catch (err) {
    console.error('Failed to persist room registry:', err);
  }
}

function syncHistoryFromRoom(room: ServerRoomState): void {
  if (!room.result) return;
  const exists = globalHistory.some(
    (h) => h.endedAt === room.result!.endedAt && h.gameNumber === room.result!.gameNumber
  );
  if (!exists) {
    globalHistory.unshift(room.result);
    if (globalHistory.length > 50) {
      globalHistory = globalHistory.slice(0, 50);
    }
  }
}

interface AuthedSocket {
  ws: WebSocket;
  playerId: string | null;
  roomCode: string | null;
  isAlive: boolean;
}

const clients = new Set<AuthedSocket>();
const joinAttemptsByIp = new Map<string, { count: number; resetAt: number }>();

function checkJoinRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = joinAttemptsByIp.get(ip);
  if (!entry || now > entry.resetAt) {
    joinAttemptsByIp.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  entry.count += 1;
  return entry.count <= 30;
}

function buildPublicSnapshot(): ClientGameView {
  const empty = createInitialRoomState();
  const view = buildClientGameView(empty, null, rooms.size);
  return {
    ...view,
    roomActive: rooms.size > 0,
    activeRoomCount: rooms.size,
    history: globalHistory,
  };
}

function buildAuthedView(room: ServerRoomState, playerId: string): ClientGameView {
  const view = buildClientGameView(room, playerId, rooms.size);
  return {
    ...view,
    history: globalHistory.length > 0 ? globalHistory : view.history,
  };
}

function broadcastPublicCounts(): void {
  const snapshot = buildPublicSnapshot();
  for (const client of clients) {
    if (!client.playerId && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(JSON.stringify({ type: 'state', data: snapshot }));
    }
  }
}

function broadcastRoom(room: ServerRoomState): void {
  syncHistoryFromRoom(room);
  saveRegistry();
  for (const client of clients) {
    if (client.roomCode !== room.roomCode || client.ws.readyState !== WebSocket.OPEN) {
      continue;
    }
    if (!client.playerId) continue;
    const stillInRoom = room.players.some((p) => p.id === client.playerId);
    if (!stillInRoom) {
      client.playerId = null;
      client.roomCode = null;
      client.ws.send(
        JSON.stringify({
          type: 'error',
          message: 'Otaq sessiyanız başa çatdı və ya otaqdan çıxarıldınız.',
        })
      );
      client.ws.send(JSON.stringify({ type: 'state', data: buildPublicSnapshot() }));
      continue;
    }
    const payload = buildAuthedView(room, client.playerId);
    client.ws.send(JSON.stringify({ type: 'state', data: payload }));
  }
}

function closeAndRemoveRoom(
  room: ServerRoomState,
  reasonMessage?: string,
  explicitRoomCode?: string
): void {
  const code = explicitRoomCode || room.roomCode;
  syncHistoryFromRoom(room);
  rooms.delete(code);

  const inactiveView = buildPublicSnapshot();
  for (const client of clients) {
    if (client.roomCode === code) {
      client.playerId = null;
      client.roomCode = null;
      if (client.ws.readyState === WebSocket.OPEN) {
        if (reasonMessage) {
          client.ws.send(JSON.stringify({ type: 'error', message: reasonMessage }));
        }
        client.ws.send(JSON.stringify({ type: 'state', data: inactiveView }));
      }
    }
  }

  saveRegistry();
  broadcastPublicCounts();
}

function parseCookies(cookieHeader?: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      result[k] = v;
    }
  }
  return result;
}

function extractTokenFromReq(req: express.Request | http.IncomingMessage): string | null {
  const auth = req.headers.authorization;
  if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
    const tok = auth.slice(7).trim();
    if (tok) return tok;
  }
  const cookies = parseCookies(req.headers.cookie);
  if (cookies.nightfall_session) {
    return cookies.nightfall_session;
  }
  return null;
}

function findSessionByToken(
  token: string | null
): { room: ServerRoomState; player: ServerPlayer } | null {
  if (!token) return null;
  for (const room of rooms.values()) {
    const player = room.players.find((p) => p.sessionToken === token);
    if (player) {
      return { room, player };
    }
  }
  return null;
}

function resolveTargetRoom(rawRoomCode: unknown, pin: string): ServerRoomState {
  const cleanCode = String(rawRoomCode ?? '').trim().toUpperCase();
  if (rooms.size === 0) {
    throw new Error('Hazırda aktiv otaq yoxdur. Host əvvəlcə otağı aktivləşdirməlidir.');
  }
  if (cleanCode) {
    const found = rooms.get(cleanCode);
    if (!found) {
      throw new Error('Bu otaq kodu ilə aktiv otaq tapılmadı.');
    }
    return found;
  }
  if (rooms.size === 1) {
    return [...rooms.values()][0];
  }
  const cleanPin = pin.trim();
  const pinMatches = [...rooms.values()].filter((r) => r.pin === cleanPin);
  if (pinMatches.length === 1) {
    return pinMatches[0];
  }
  if (pinMatches.length > 1) {
    throw new Error(
      'Eyni PIN-ə malik bir neçə aktiv otaq var. Xahiş olunur Otaq Kodunu daxil edin.'
    );
  }
  throw new Error('Bu PIN ilə aktiv otaq tapılmadı. Dəvət linkindəki Otaq Kodunu yoxlayın.');
}

function resolveRoomForRejoin(
  rawRoomCode: unknown,
  name: string,
  pin: string,
  reconnectCode: string
): ServerRoomState {
  const cleanCode = String(rawRoomCode ?? '').trim().toUpperCase();
  if (rooms.size === 0) {
    throw new Error('Hazırda aktiv otaq yoxdur.');
  }
  if (cleanCode) {
    const found = rooms.get(cleanCode);
    if (!found) {
      throw new Error('Bu otaq kodu ilə aktiv otaq tapılmadı.');
    }
    return found;
  }
  if (rooms.size === 1) {
    return [...rooms.values()][0];
  }
  const cleanPin = pin.trim();
  const cleanName = name.trim().toLowerCase();
  const cleanReconnect = reconnectCode.trim().toUpperCase();
  const pinMatches = [...rooms.values()].filter((r) => r.pin === cleanPin);
  if (pinMatches.length === 1) {
    return pinMatches[0];
  }
  if (pinMatches.length > 1) {
    const playerMatches = pinMatches.filter((r) =>
      r.players.some(
        (p) => p.name.toLowerCase() === cleanName && p.reconnectCode === cleanReconnect
      )
    );
    if (playerMatches.length === 1) {
      return playerMatches[0];
    }
    throw new Error(
      'Eyni PIN-ə malik bir neçə aktiv otaq var. Xahiş olunur Otaq Kodunu daxil edin.'
    );
  }
  throw new Error('Bu PIN ilə aktiv otaq tapılmadı.');
}

function setSessionCookie(req: express.Request, res: express.Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `nightfall_session=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
    'Max-Age=86400',
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: express.Request, res: express.Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = ['nightfall_session=', 'HttpOnly', 'Path=/', 'Max-Age=0'];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function verifyMutationRequest(req: express.Request): boolean {
  if (req.headers['x-requested-with'] === 'NightfallClient') return true;
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] || req.headers.host) as string | undefined;
  if (!origin || !host) return false;
  try {
    const originHost = new URL(origin).host;
    return originHost === host;
  } catch {
    return false;
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  // Health check endpoint for hosting providers and tunnels
  app.get('/api/health', (_req, res) => {
    let totalPlayers = 0;
    for (const r of rooms.values()) {
      totalPlayers += r.players.length;
    }
    res.json({
      ok: true,
      activeRooms: rooms.size,
      players: totalPlayers,
    });
  });

  // Public status (never leaks room PINs, room codes, or secret roles)
  app.get('/api/room/public', (req, res) => {
    const session = findSessionByToken(extractTokenFromReq(req));
    if (session) {
      return res.json(buildAuthedView(session.room, session.player.id));
    }
    return res.json(buildPublicSnapshot());
  });

  // Restore existing session
  app.get('/api/state', (req, res) => {
    const session = findSessionByToken(extractTokenFromReq(req));
    if (session) {
      return res.json({
        authenticated: true,
        state: buildAuthedView(session.room, session.player.id),
      });
    }
    return res.json({
      authenticated: false,
      state: buildPublicSnapshot(),
    });
  });

  // Host activates a new private room (multiple concurrent rooms supported)
  app.post('/api/host/activate', (req, res) => {
    try {
      if (!verifyMutationRequest(req)) {
        return res.status(403).json({ error: 'Etibarsız sorğu mənbəyi.' });
      }
      if (rooms.size >= MAX_ACTIVE_ROOMS) {
        return res.status(429).json({
          error: 'Maksimum aktiv otaq limitinə çatılıb. Bir qədər sonra yenidən cəhd edin.',
        });
      }
      const { name, pin, isModerator } = req.body ?? {};
      const newRoom = createInitialRoomState();
      newRoom.history = [...globalHistory];
      const code = makeRoomCode(new Set(rooms.keys()));
      const { host } = activateRoom(
        newRoom,
        String(name ?? ''),
        String(pin ?? ''),
        Boolean(isModerator),
        code
      );
      rooms.set(newRoom.roomCode, newRoom);
      setSessionCookie(req, res, host.sessionToken);
      saveRegistry();
      broadcastPublicCounts();
      return res.json({
        sessionToken: host.sessionToken,
        playerId: host.id,
        roomCode: newRoom.roomCode,
        state: buildAuthedView(newRoom, host.id),
      });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Otaq aktivləşdirilmədi.',
      });
    }
  });

  // Player joins target room with Name + PIN (+ optional Room Code when multiple rooms exist)
  app.post('/api/join', (req, res) => {
    try {
      if (!verifyMutationRequest(req)) {
        return res.status(403).json({ error: 'Etibarsız sorğu mənbəyi.' });
      }
      if (!checkJoinRateLimit(req.ip || 'unknown')) {
        return res.status(429).json({ error: 'Çox sayda cəhd edildi. 1 dəqiqə gözləyin.' });
      }
      const { name, pin, roomCode } = req.body ?? {};
      const targetRoom = resolveTargetRoom(roomCode, String(pin ?? ''));
      const { player } = joinRoom(targetRoom, String(name ?? ''), String(pin ?? ''));
      setSessionCookie(req, res, player.sessionToken);
      broadcastRoom(targetRoom);
      broadcastPublicCounts();
      return res.json({
        sessionToken: player.sessionToken,
        playerId: player.id,
        roomCode: targetRoom.roomCode,
        state: buildAuthedView(targetRoom, player.id),
      });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Oyuna qoşulmaq mümkün olmadı.',
      });
    }
  });

  // Player reclaims existing seat mid-game with Name + PIN + Reconnect Code (+ optional Room Code)
  app.post('/api/rejoin', (req, res) => {
    try {
      if (!verifyMutationRequest(req)) {
        return res.status(403).json({ error: 'Etibarsız sorğu mənbəyi.' });
      }
      if (!checkJoinRateLimit(req.ip || 'unknown')) {
        return res.status(429).json({ error: 'Çox sayda cəhd edildi. 1 dəqiqə gözləyin.' });
      }
      const { name, pin, reconnectCode, roomCode } = req.body ?? {};
      const targetRoom = resolveRoomForRejoin(
        roomCode,
        String(name ?? ''),
        String(pin ?? ''),
        String(reconnectCode ?? '')
      );
      const { player } = rejoinRoom(
        targetRoom,
        String(name ?? ''),
        String(pin ?? ''),
        String(reconnectCode ?? '')
      );
      setSessionCookie(req, res, player.sessionToken);
      broadcastRoom(targetRoom);
      return res.json({
        sessionToken: player.sessionToken,
        playerId: player.id,
        roomCode: targetRoom.roomCode,
        state: buildAuthedView(targetRoom, player.id),
      });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Sessiya bərpa edilmədi.',
      });
    }
  });

  // Leave / Logout session
  app.post('/api/leave', (req, res) => {
    if (!verifyMutationRequest(req)) {
      return res.status(403).json({ error: 'Etibarsız sorğu mənbəyi.' });
    }
    const session = findSessionByToken(extractTokenFromReq(req));
    clearSessionCookie(req, res);
    if (session) {
      const { room, player } = session;
      if (room.phase === 'LOBBY') {
        if (!player.isHost) {
          room.players = room.players.filter((p) => p.id !== player.id);
          refreshLowPlayerAutoClose(room);
          broadcastRoom(room);
        } else if (room.players.length <= 1) {
          closeAndRemoveRoom(room);
        } else {
          player.connected = false;
          broadcastRoom(room);
        }
      } else {
        player.connected = false;
        broadcastRoom(room);
      }
    }
    return res.json({ ok: true });
  });

  // Authenticated player actions via REST fallback as well as WS
  app.post('/api/action', (req, res) => {
    try {
      if (!verifyMutationRequest(req)) {
        return res.status(403).json({ error: 'Etibarsız sorğu mənbəyi.' });
      }
      const session = findSessionByToken(extractTokenFromReq(req));
      if (!session) {
        return res.status(401).json({ error: 'Sessiya tapılmadı. Yenidən qoşulun.' });
      }
      const { type, payload } = req.body ?? {};
      const wasClosed = handlePlayerAction(session.room, session.player, type, payload);
      if (wasClosed) {
        return res.json({ ok: true, state: buildPublicSnapshot() });
      }
      return res.json({ ok: true, state: buildAuthedView(session.room, session.player.id) });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Əməliyyat uğursuz oldu.',
      });
    }
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    try {
      const pathname = new URL(req.url || '/', 'http://localhost').pathname;
      if (pathname === '/ws') {
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit('connection', ws, req);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  function handlePlayerAction(
    room: ServerRoomState,
    player: ServerPlayer,
    type: string,
    payload: Record<string, unknown> = {}
  ): boolean {
    switch (type) {
      case 'ready_reveal':
        markReadyFromRoleReveal(room, player.id);
        break;
      case 'start_game':
        startGame(room, player.id);
        break;
      case 'new_game':
        resetToLobbyForNewGame(room, player.id);
        break;
      case 'close_room': {
        const closingCode = room.roomCode;
        closeRoom(room, player.id);
        closeAndRemoveRoom(room, undefined, closingCode);
        return true;
      }
      case 'kick_player':
        kickPlayer(room, player.id, String(payload.targetId ?? ''));
        break;
      case 'update_settings':
        updateHostSettings(room, player.id, payload);
        break;
      case 'advance_phase':
        hostAdvancePhase(room, player.id);
        break;
      case 'night_action':
        submitNightAction(
          room,
          player.id,
          String(payload.targetId ?? ''),
          payload.secondTargetId ? String(payload.secondTargetId) : undefined,
          typeof payload.guessIsMafia === 'boolean' ? payload.guessIsMafia : undefined,
          payload.guessedRole ? (String(payload.guessedRole) as RoleId) : undefined,
          Boolean(payload.skip)
        );
        break;
      case 'hunter_shot':
        submitHunterShot(room, player.id, String(payload.targetId ?? ''));
        break;
      case 'vote':
        submitVote(room, player.id, String(payload.targetId ?? ''));
        break;
      case 'chat':
        postChatMessage(
          room,
          player.id,
          String(payload.channel ?? 'GENERAL') as ChatChannel,
          String(payload.text ?? '')
        );
        break;
      default:
        throw new Error('Naməlum əməliyyat növü.');
    }
    broadcastRoom(room);
    return false;
  }

  wss.on('connection', (ws, req) => {
    const cookieToken = extractTokenFromReq(req);
    const initialSession = findSessionByToken(cookieToken);
    const client: AuthedSocket = {
      ws,
      playerId: initialSession?.player.id ?? null,
      roomCode: initialSession?.room.roomCode ?? null,
      isAlive: true,
    };
    clients.add(client);

    ws.on('pong', () => {
      client.isAlive = true;
    });

    if (initialSession) {
      initialSession.player.connected = true;
      broadcastRoom(initialSession.room);
    } else {
      ws.send(
        JSON.stringify({
          type: 'state',
          data: buildPublicSnapshot(),
        })
      );
    }

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type: string;
          token?: string;
          payload?: Record<string, unknown>;
        };

        if (msg.type === 'auth') {
          const prevPlayerId = client.playerId;
          const prevRoomCode = client.roomCode;
          const nextSession = findSessionByToken(
            typeof msg.token === 'string' ? msg.token || null : cookieToken
          );

          if (nextSession) {
            client.playerId = nextSession.player.id;
            client.roomCode = nextSession.room.roomCode;
            nextSession.player.connected = true;
            broadcastRoom(nextSession.room);
          } else {
            client.playerId = null;
            client.roomCode = null;
            if (prevPlayerId && prevRoomCode) {
              const prevRoom = rooms.get(prevRoomCode);
              const stillConnected = [...clients].some((c) => c.playerId === prevPlayerId);
              if (prevRoom && !stillConnected) {
                const prevPlayer = prevRoom.players.find((p) => p.id === prevPlayerId);
                if (prevPlayer && prevPlayer.connected) {
                  prevPlayer.connected = false;
                  broadcastRoom(prevRoom);
                }
              }
            }
            ws.send(
              JSON.stringify({
                type: 'state',
                data: buildPublicSnapshot(),
              })
            );
          }
          return;
        }

        if (!client.playerId || !client.roomCode) {
          ws.send(JSON.stringify({ type: 'error', message: 'Sessiya təsdiqlənməyib.' }));
          return;
        }
        const room = rooms.get(client.roomCode);
        const player = room?.players.find((p) => p.id === client.playerId);
        if (!room || !player) {
          client.playerId = null;
          client.roomCode = null;
          ws.send(JSON.stringify({ type: 'error', message: 'Oyunçu otaqda tapılmadı.' }));
          ws.send(
            JSON.stringify({
              type: 'state',
              data: buildPublicSnapshot(),
            })
          );
          return;
        }

        handlePlayerAction(room, player, msg.type, msg.payload ?? {});
      } catch (err) {
        ws.send(
          JSON.stringify({
            type: 'error',
            message: err instanceof Error ? err.message : 'Xəta baş verdi.',
          })
        );
      }
    });

    ws.on('close', () => {
      clients.delete(client);
      if (client.playerId && client.roomCode) {
        const room = rooms.get(client.roomCode);
        if (room) {
          const stillConnected = [...clients].some((c) => c.playerId === client.playerId);
          if (!stillConnected) {
            const player = room.players.find((p) => p.id === client.playerId);
            if (player) {
              player.connected = false;
              broadcastRoom(room);
            }
          }
        }
      }
    });
  });

  // Authoritative phase & low-player auto-close timer loop (1s tick)
  setInterval(() => {
    const now = Date.now();
    for (const room of [...rooms.values()]) {
      try {
        if (shouldAutoCloseLowPlayerRoom(room, now)) {
          closeAndRemoveRoom(
            room,
            'Otaqda 5 dəqiqə ərzində 4-dən çox oyunçu olmadığı üçün otaq avtomatik bağlandı.'
          );
          continue;
        }
        if (advancePhaseOnTimer(room, now)) {
          broadcastRoom(room);
        }
      } catch (err) {
        console.error(`Timer tick error in room ${room.roomCode}:`, err);
      }
    }
  }, 1000);

  // Mobile WebSocket ping/pong keepalive (detects dropped cellular/background connections)
  setInterval(() => {
    const dirtyRooms = new Set<ServerRoomState>();
    for (const client of clients) {
      if (!client.isAlive) {
        clients.delete(client);
        client.ws.terminate();
        if (client.playerId && client.roomCode) {
          const room = rooms.get(client.roomCode);
          if (room) {
            const stillConnected = [...clients].some((c) => c.playerId === client.playerId);
            if (!stillConnected) {
              const p = room.players.find((pl) => pl.id === client.playerId);
              if (p && p.connected) {
                p.connected = false;
                dirtyRooms.add(room);
              }
            }
          }
        }
        continue;
      }
      client.isAlive = false;
      if (client.ws.readyState === WebSocket.OPEN) {
        client.ws.ping();
      }
    }
    for (const room of dirtyRooms) {
      broadcastRoom(room);
    }
  }, 20000);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: {
          server,
          path: '/vite-hmr',
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`NIGHTFALL server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
