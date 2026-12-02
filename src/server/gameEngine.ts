import {
  ChatChannel,
  ChatMessage,
  ClientGameView,
  GamePhase,
  GameResultSummary,
  HostSettings,
  PrivateNotice,
  PublicEventLog,
  PublicPlayerView,
  ROLE_DEFINITIONS,
  RoleId,
  TeamId,
  VoteTallyEntry,
} from '../shared/types.js';

export interface ServerPlayer {
  id: string;
  sessionToken: string;
  name: string;
  isHost: boolean;
  isModerator: boolean;
  isAlive: boolean;
  connected: boolean;
  role?: RoleId;
  team?: TeamId;
  isLover: boolean;
  loverPartnerId?: string;
  gamblerAttempts: number;
  gamblerFoundDon: boolean;
  gamblerKillUsed: boolean;
  gamblerWon: boolean;
  lastDetectiveTargetId: string | null;
  lastDoctorSelfProtected: boolean;
  hunterShotUsed: boolean;
  votedTargetId: string | null;
  privateNotices: PrivateNotice[];
  reconnectCode?: string;
}

export interface NightActionSubmission {
  actorId: string;
  role: RoleId;
  targetId: string;
  secondTargetId?: string; // For Eros
  guessIsMafia?: boolean;
  guessedRole?: RoleId; // For Falci
  skip?: boolean; // For optional actions (Falci / Qumarbaz)
  actionMode?: 'GUESS_DON' | 'GAMBLER_KILL' | 'FALCI_GUESS';
  submittedAt: number;
}

export const LOW_PLAYER_CLOSE_TIMEOUT_MS = 5 * 60 * 1000;
export const LOW_PLAYER_THRESHOLD = 4;

export interface ServerRoomState {
  roomActive: boolean;
  roomCode: string;
  lowPlayerCloseAt: number | null;
  pin: string;
  phase: GamePhase;
  gameNumber: number;
  roundNumber: number;
  phaseEndsAt: number | null;
  votingRound: 1 | 2;
  tiedCandidateIds: string[];
  settings: HostSettings;
  players: ServerPlayer[];
  readyPlayerIds: string[];
  nightActions: Record<string, NightActionSubmission>;
  erosChosenIds: [string, string] | null;
  mistressTargetId: string | null;
  mistressSilencedIds: string[];
  pendingHunterIds: string[];
  afterHunterPhase: 'DAY' | 'NIGHT' | null;
  chats: Record<ChatChannel, ChatMessage[]>;
  eventLog: PublicEventLog[];
  lastVoteTally: VoteTallyEntry[];
  result: GameResultSummary | null;
  history: GameResultSummary[];
}

export const DEFAULT_HOST_SETTINGS: HostSettings = {
  dayDurationSec: 120,
  nightDurationSec: 60,
  votingDurationSec: 45,
  tieRule: 'revote',
  revealRoleOnDeath: true,
  ghostChatEnabled: true,
  loverWinRule: 'coexist',
  preventConsecutiveDetective: true,
};

export function createInitialRoomState(): ServerRoomState {
  return {
    roomActive: false,
    roomCode: '',
    lowPlayerCloseAt: null,
    pin: '4729',
    phase: 'INACTIVE',
    gameNumber: 0,
    roundNumber: 0,
    phaseEndsAt: null,
    votingRound: 1,
    tiedCandidateIds: [],
    settings: { ...DEFAULT_HOST_SETTINGS },
    players: [],
    readyPlayerIds: [],
    nightActions: {},
    erosChosenIds: null,
    mistressTargetId: null,
    mistressSilencedIds: [],
    pendingHunterIds: [],
    afterHunterPhase: null,
    chats: {
      GENERAL: [],
      MAFIA: [],
      LOVERS: [],
      GHOST: [],
    },
    eventLog: [],
    lastVoteTally: [],
    result: null,
    history: [],
  };
}

export function getRolesForPlayerCount(count: number): RoleId[] {
  switch (count) {
    case 7:
      return ['DON', 'VAMPIR', 'DETEKTIV', 'HEKIM', 'CASUS', 'EROS', 'KENDLI'];
    case 8:
      return ['DON', 'VAMPIR', 'DETEKTIV', 'HEKIM', 'CASUS', 'EROS', 'OVCU', 'MESUQE'];
    case 9:
      return ['DON', 'VAMPIR', 'DETEKTIV', 'HEKIM', 'CASUS', 'EROS', 'OVCU', 'KAHIN', 'FALCI'];
    case 10:
      return [
        'DON',
        'VAMPIR',
        'VAMPIR',
        'DETEKTIV',
        'HEKIM',
        'CASUS',
        'EROS',
        'OVCU',
        'KAHIN',
        'QUMARBAZ',
      ];
    case 11:
      return [
        'DON',
        'VAMPIR',
        'VAMPIR',
        'DETEKTIV',
        'HEKIM',
        'CASUS',
        'EROS',
        'OVCU',
        'KAHIN',
        'QUMARBAZ',
        'FALCI',
      ];
    case 12:
      return [
        'DON',
        'VAMPIR',
        'VAMPIR',
        'DETEKTIV',
        'HEKIM',
        'CASUS',
        'EROS',
        'OVCU',
        'KAHIN',
        'QUMARBAZ',
        'FALCI',
        'MESUQE',
      ];
    default:
      throw new Error(`Oyunçu sayı 7 ilə 12 arasında olmalıdır (hazırda: ${count})`);
  }
}

function cryptoRandomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function cryptoRandomInt(min: number, maxExclusive: number): number {
  const range = maxExclusive - min;
  if (range <= 1) return min;
  const maxValid = Math.floor(0x100000000 / range) * range;
  const buf = new Uint32Array(1);
  while (true) {
    globalThis.crypto.getRandomValues(buf);
    if (buf[0] < maxValid) {
      return min + (buf[0] % range);
    }
  }
}

export function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = cryptoRandomInt(0, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function makeId(prefix: string): string {
  return `${prefix}_${cryptoRandomHex(6)}`;
}

export function makeReconnectCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += alphabet[cryptoRandomInt(0, alphabet.length)];
  }
  return out;
}

export function getActiveParticipants(room: ServerRoomState): ServerPlayer[] {
  return room.players.filter((p) => !p.isModerator);
}

export function addPrivateNotice(
  player: ServerPlayer,
  nightNumber: number,
  title: string,
  body: string,
  tone: PrivateNotice['tone'] = 'info'
): void {
  player.privateNotices.push({
    id: makeId('notice'),
    nightNumber,
    title,
    body,
    tone,
    createdAt: Date.now(),
  });
}

export function addPublicLog(
  room: ServerRoomState,
  text: string,
  tone: PublicEventLog['tone'] = 'neutral'
): void {
  room.eventLog.push({
    id: makeId('evt'),
    dayNumber: room.roundNumber,
    phase: room.phase,
    text,
    tone,
    createdAt: Date.now(),
  });
}

export function addSystemChat(
  room: ServerRoomState,
  channel: ChatChannel,
  text: string
): void {
  room.chats[channel].push({
    id: makeId('msg'),
    channel,
    senderId: 'SYSTEM',
    senderName: 'Sistem',
    text,
    createdAt: Date.now(),
    isSystem: true,
  });
}

export function makeRoomCode(existingCodes?: Set<string>): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    for (let i = 0; i < 5; i++) {
      code += alphabet[cryptoRandomInt(0, alphabet.length)];
    }
    if (!existingCodes || !existingCodes.has(code)) {
      return code;
    }
  }
  return `R${cryptoRandomHex(3).toUpperCase()}`;
}

export function refreshLowPlayerAutoClose(
  room: ServerRoomState,
  now = Date.now()
): void {
  if (!room.roomActive || room.phase !== 'LOBBY') {
    room.lowPlayerCloseAt = null;
    return;
  }
  const participantCount = getActiveParticipants(room).length;
  if (participantCount <= LOW_PLAYER_THRESHOLD) {
    if (room.lowPlayerCloseAt === null) {
      room.lowPlayerCloseAt = now + LOW_PLAYER_CLOSE_TIMEOUT_MS;
    }
  } else {
    room.lowPlayerCloseAt = null;
  }
}

export function shouldAutoCloseLowPlayerRoom(
  room: ServerRoomState,
  now = Date.now()
): boolean {
  if (!room.roomActive || room.phase !== 'LOBBY' || room.lowPlayerCloseAt === null) {
    return false;
  }
  return getActiveParticipants(room).length <= LOW_PLAYER_THRESHOLD && now >= room.lowPlayerCloseAt;
}

export function activateRoom(
  room: ServerRoomState,
  hostName: string,
  pin: string,
  isModerator = false,
  roomCode?: string
): { host: ServerPlayer } {
  const trimmedName = hostName.trim();
  const trimmedPin = pin.trim();
  if (!trimmedName || trimmedName.length < 2 || trimmedName.length > 24) {
    throw new Error('Ad 2 ilə 24 simvol arasında olmalıdır.');
  }
  if (!/^\d{4,8}$/.test(trimmedPin)) {
    throw new Error('Otaq PIN kodu 4–8 rəqəmdən ibarət olmalıdır.');
  }

  const fresh = createInitialRoomState();
  const finalRoomCode = roomCode?.trim().toUpperCase() || makeRoomCode();
  Object.assign(room, {
    ...fresh,
    history: room.history,
    gameNumber: room.gameNumber,
    roomActive: true,
    roomCode: finalRoomCode,
    pin: trimmedPin,
    phase: 'LOBBY',
  });

  const host: ServerPlayer = {
    id: makeId('plr'),
    sessionToken: cryptoRandomHex(24),
    name: trimmedName,
    isHost: true,
    isModerator,
    isAlive: !isModerator,
    connected: true,
    isLover: false,
    gamblerAttempts: 0,
    gamblerFoundDon: false,
    gamblerKillUsed: false,
    gamblerWon: false,
    lastDetectiveTargetId: null,
    lastDoctorSelfProtected: false,
    hunterShotUsed: false,
    votedTargetId: null,
    privateNotices: [],
    reconnectCode: makeReconnectCode(),
  };

  room.players.push(host);
  refreshLowPlayerAutoClose(room);
  return { host };
}

export function joinRoom(
  room: ServerRoomState,
  playerName: string,
  pin: string
): { player: ServerPlayer } {
  if (!room.roomActive || room.phase === 'INACTIVE') {
    throw new Error('Otaq hazırda aktiv deyil. Host otağı aktivləşdirməlidir.');
  }
  if (pin.trim() !== room.pin) {
    throw new Error('Otaq PIN kodu yanlışdır.');
  }
  const trimmedName = playerName.trim();
  if (!trimmedName || trimmedName.length < 2 || trimmedName.length > 24) {
    throw new Error('Ad 2 ilə 24 simvol arasında olmalıdır.');
  }

  if (room.phase !== 'LOBBY') {
    throw new Error('Oyun artıq davam edir. Yeni oyun gözləyin.');
  }

  const participants = getActiveParticipants(room);
  if (participants.length >= 12) {
    throw new Error('Otaq doludur (maksimum 12 oyunçu).');
  }

  const duplicate = room.players.find(
    (p) => p.name.toLowerCase() === trimmedName.toLowerCase()
  );
  if (duplicate) {
    throw new Error('Bu ad artıq otaqda istifadə olunur.');
  }

  const player: ServerPlayer = {
    id: makeId('plr'),
    sessionToken: cryptoRandomHex(24),
    name: trimmedName,
    isHost: false,
    isModerator: false,
    isAlive: true,
    connected: true,
    isLover: false,
    gamblerAttempts: 0,
    gamblerFoundDon: false,
    gamblerKillUsed: false,
    gamblerWon: false,
    lastDetectiveTargetId: null,
    lastDoctorSelfProtected: false,
    hunterShotUsed: false,
    votedTargetId: null,
    privateNotices: [],
    reconnectCode: makeReconnectCode(),
  };

  room.players.push(player);
  refreshLowPlayerAutoClose(room);
  return { player };
}

export function rejoinRoom(
  room: ServerRoomState,
  playerName: string,
  pin: string,
  reconnectCode: string
): { player: ServerPlayer } {
  if (!room.roomActive || room.phase === 'INACTIVE') {
    throw new Error('Otaq hazırda aktiv deyil.');
  }
  if (pin.trim() !== room.pin) {
    throw new Error('Otaq PIN kodu yanlışdır.');
  }
  const trimmedName = playerName.trim();
  const cleanCode = reconnectCode.trim().toUpperCase();
  if (!trimmedName || !cleanCode) {
    throw new Error('Ad və bərpa kodu daxil edilməlidir.');
  }

  const player = room.players.find(
    (p) => p.name.toLowerCase() === trimmedName.toLowerCase()
  );
  if (!player) {
    throw new Error('Bu adda oyunçu otaqda tapılmadı.');
  }
  if (!player.reconnectCode || player.reconnectCode !== cleanCode) {
    throw new Error('Bərpa kodu yanlışdır.');
  }

  player.connected = true;
  return { player };
}

export function kickPlayer(
  room: ServerRoomState,
  hostId: string,
  targetId: string
): void {
  const host = room.players.find((p) => p.id === hostId && p.isHost);
  if (!host) throw new Error('Yalnız Host oyunçunu çıxara bilər.');
  if (room.phase !== 'LOBBY') {
    throw new Error('Yalnız gözləmə otağında (Lobby) oyunçu çıxarıla bilər.');
  }
  if (hostId === targetId) {
    throw new Error('Host özünü çıxara bilməz.');
  }
  const idx = room.players.findIndex((p) => p.id === targetId);
  if (idx === -1) throw new Error('Oyunçu tapılmadı.');
  room.players.splice(idx, 1);
  refreshLowPlayerAutoClose(room);
}

export function updateHostSettings(
  room: ServerRoomState,
  hostId: string,
  patch: Partial<HostSettings> & { pin?: string; isModerator?: boolean }
): void {
  const host = room.players.find((p) => p.id === hostId && p.isHost);
  if (!host) throw new Error('Yalnız Host ayarları dəyişə bilər.');

  if (patch.pin !== undefined) {
    const p = patch.pin.trim();
    if (!/^\d{4,8}$/.test(p)) {
      throw new Error('PIN kodu 4–8 rəqəmdən ibarət olmalıdır.');
    }
    room.pin = p;
  }

  if (patch.isModerator !== undefined && room.phase === 'LOBBY') {
    host.isModerator = Boolean(patch.isModerator);
    host.isAlive = !host.isModerator;
    refreshLowPlayerAutoClose(room);
  }

  if (patch.dayDurationSec !== undefined) {
    room.settings.dayDurationSec = Math.max(30, Math.min(600, Number(patch.dayDurationSec)));
  }
  if (patch.nightDurationSec !== undefined) {
    room.settings.nightDurationSec = Math.max(20, Math.min(300, Number(patch.nightDurationSec)));
  }
  if (patch.votingDurationSec !== undefined) {
    room.settings.votingDurationSec = Math.max(20, Math.min(300, Number(patch.votingDurationSec)));
  }
  if (patch.tieRule === 'revote' || patch.tieRule === 'no_lynch') {
    room.settings.tieRule = patch.tieRule;
  }
  if (patch.revealRoleOnDeath !== undefined) {
    room.settings.revealRoleOnDeath = Boolean(patch.revealRoleOnDeath);
  }
  if (patch.ghostChatEnabled !== undefined) {
    room.settings.ghostChatEnabled = Boolean(patch.ghostChatEnabled);
  }
  if (patch.loverWinRule === 'coexist' || patch.loverWinRule === 'sole_survivors') {
    room.settings.loverWinRule = patch.loverWinRule;
  }
  if (patch.preventConsecutiveDetective !== undefined) {
    room.settings.preventConsecutiveDetective = Boolean(patch.preventConsecutiveDetective);
  }
}

export function startGame(room: ServerRoomState, hostId: string): void {
  const host = room.players.find((p) => p.id === hostId && p.isHost);
  if (!host) throw new Error('Yalnız Host oyunu başlada bilər.');
  if (room.phase !== 'LOBBY' && room.phase !== 'GAME_OVER') {
    throw new Error('Oyun yalnız Lobby və ya Oyun Sonu mərhələsindən başlaya bilər.');
  }

  const participants = getActiveParticipants(room);
  if (participants.length < 7 || participants.length > 12) {
    throw new Error('Oyunu başlatmaq üçün 7–12 arası oyunçu olmalıdır.');
  }

  const rolePool = shuffleArray(getRolesForPlayerCount(participants.length));

  room.gameNumber += 1;
  room.roundNumber = 1;
  room.votingRound = 1;
  room.tiedCandidateIds = [];
  room.readyPlayerIds = [];
  room.nightActions = {};
  room.erosChosenIds = null;
  room.mistressTargetId = null;
  room.mistressSilencedIds = [];
  room.pendingHunterIds = [];
  room.afterHunterPhase = null;
  room.lastVoteTally = [];
  room.result = null;
  room.chats = {
    GENERAL: [],
    MAFIA: [],
    LOVERS: [],
    GHOST: [],
  };
  room.eventLog = [];

  for (const player of room.players) {
    player.role = undefined;
    player.team = undefined;
    player.isLover = false;
    player.loverPartnerId = undefined;
    player.gamblerAttempts = 0;
    player.gamblerFoundDon = false;
    player.gamblerKillUsed = false;
    player.gamblerWon = false;
    player.lastDetectiveTargetId = null;
    player.lastDoctorSelfProtected = false;
    player.hunterShotUsed = false;
    player.votedTargetId = null;
    player.privateNotices = [];
    player.isAlive = !player.isModerator;
  }

  participants.forEach((player, idx) => {
    const role = rolePool[idx];
    player.role = role;
    player.team = ROLE_DEFINITIONS[role].team;
    player.isAlive = true;
  });

  room.phase = 'ROLE_REVEAL';
  room.lowPlayerCloseAt = null;
  room.phaseEndsAt = Date.now() + 15000;
  addPublicLog(room, `Oyun #${room.gameNumber} başladı! Gizli rollar paylandı.`, 'neutral');
}

export function resetToLobbyForNewGame(room: ServerRoomState, hostId: string): void {
  const host = room.players.find((p) => p.id === hostId && p.isHost);
  if (!host) throw new Error('Yalnız Host yeni oyun aça bilər.');

  room.phase = 'LOBBY';
  room.roundNumber = 0;
  room.phaseEndsAt = null;
  room.votingRound = 1;
  room.tiedCandidateIds = [];
  room.readyPlayerIds = [];
  room.nightActions = {};
  room.erosChosenIds = null;
  room.mistressTargetId = null;
  room.mistressSilencedIds = [];
  room.pendingHunterIds = [];
  room.afterHunterPhase = null;
  room.lastVoteTally = [];
  room.result = null;
  room.chats = {
    GENERAL: [],
    MAFIA: [],
    LOVERS: [],
    GHOST: [],
  };
  room.eventLog = [];

  for (const player of room.players) {
    player.role = undefined;
    player.team = undefined;
    player.isLover = false;
    player.loverPartnerId = undefined;
    player.gamblerAttempts = 0;
    player.gamblerFoundDon = false;
    player.gamblerKillUsed = false;
    player.gamblerWon = false;
    player.lastDetectiveTargetId = null;
    player.lastDoctorSelfProtected = false;
    player.hunterShotUsed = false;
    player.votedTargetId = null;
    player.privateNotices = [];
    player.isAlive = !player.isModerator;
  }

  refreshLowPlayerAutoClose(room);
}

export function closeRoom(room: ServerRoomState, hostId: string): void {
  const host = room.players.find((p) => p.id === hostId && p.isHost);
  if (!host) throw new Error('Yalnız Host otağı bağlaya bilər.');
  const history = room.history;
  const gameNumber = room.gameNumber;
  Object.assign(room, createInitialRoomState(), { history, gameNumber });
}

export function markReadyFromRoleReveal(room: ServerRoomState, playerId: string): boolean {
  if (room.phase !== 'ROLE_REVEAL') return false;
  const player = room.players.find((p) => p.id === playerId && !p.isModerator);
  if (!player) return false;
  if (!room.readyPlayerIds.includes(playerId)) {
    room.readyPlayerIds.push(playerId);
  }
  const participants = getActiveParticipants(room);
  if (room.readyPlayerIds.length >= participants.length) {
    enterNightPhase(room);
    return true;
  }
  return false;
}

export function enterNightPhase(room: ServerRoomState): void {
  room.phase = 'NIGHT';
  room.nightActions = {};
  room.mistressTargetId = null;
  room.mistressSilencedIds = [];
  room.votingRound = 1;
  room.tiedCandidateIds = [];
  for (const p of room.players) {
    p.votedTargetId = null;
  }
  room.phaseEndsAt = Date.now() + room.settings.nightDurationSec * 1000;
  addPublicLog(room, `${room.roundNumber}-ci gecə düşdü. Kənd qaranlığa qərq oldu.`, 'neutral');
  addSystemChat(
    room,
    'MAFIA',
    `${room.roundNumber}-ci gecə başladı. Hücum hədəfini müzakirə edib seçin.`
  );
}

export function enterDayPhase(room: ServerRoomState): void {
  room.phase = 'DAY';
  room.phaseEndsAt = Date.now() + room.settings.dayDurationSec * 1000;
  addPublicLog(
    room,
    `${room.roundNumber}-ci gün açıldı. Sağ qalan kəndlilər müzakirəyə başladı.`,
    'neutral'
  );
}

export function enterVotingPhase(room: ServerRoomState, round: 1 | 2 = 1, tiedIds: string[] = []): void {
  room.phase = 'VOTING';
  room.votingRound = round;
  room.tiedCandidateIds = tiedIds;
  for (const p of room.players) {
    p.votedTargetId = null;
  }
  room.phaseEndsAt = Date.now() + room.settings.votingDurationSec * 1000;
  if (round === 1) {
    addPublicLog(room, `Gizli səsvermə başladı! Şübhəli şəxsə səs verin.`, 'neutral');
  } else {
    const names = tiedIds
      .map((id) => room.players.find((p) => p.id === id)?.name)
      .filter(Boolean)
      .join(', ');
    addPublicLog(
      room,
      `Səsvermə bərabər bitdi! Təkrar səsvermə (2-ci tur): ${names}`,
      'neutral'
    );
  }
}

export function playerHasNightAction(room: ServerRoomState, player: ServerPlayer): boolean {
  if (!player.isAlive || player.isModerator || !player.role) return false;
  switch (player.role) {
    case 'DON':
    case 'VAMPIR':
    case 'DETEKTIV':
    case 'HEKIM':
    case 'CASUS':
    case 'KAHIN':
    case 'FALCI':
    case 'MESUQE':
      return true;
    case 'QUMARBAZ':
      return (
        (!player.gamblerFoundDon && player.gamblerAttempts < 3) ||
        (player.gamblerFoundDon && !player.gamblerKillUsed)
      );
    case 'EROS':
      return room.roundNumber === 1;
    case 'KENDLI':
    case 'OVCU':
      return false;
  }
}

export function submitNightAction(
  room: ServerRoomState,
  actorId: string,
  targetId: string,
  secondTargetId?: string,
  _guessIsMafia?: boolean,
  guessedRole?: RoleId,
  skip?: boolean
): { allDone: boolean } {
  if (room.phase !== 'NIGHT') {
    throw new Error('Gecə əməliyyatı yalnız gecə mərhələsində mümkündür.');
  }
  const actor = room.players.find((p) => p.id === actorId);
  if (!actor || !actor.isAlive || actor.isModerator || !actor.role) {
    throw new Error('Bu əməliyyatı icra etmək səlahiyyətiniz yoxdur.');
  }
  if (!playerHasNightAction(room, actor)) {
    throw new Error('Sizin rolunuzun bu gecə əməliyyatı yoxdur.');
  }
  if (room.nightActions[actorId]) {
    throw new Error('Bu gecə üçün əməliyyatınızı artıq təsdiqləmisiniz.');
  }

  if (skip && (actor.role === 'FALCI' || actor.role === 'QUMARBAZ')) {
    room.nightActions[actorId] = {
      actorId,
      role: actor.role,
      targetId: '',
      skip: true,
      submittedAt: Date.now(),
    };
    const requiredActors = getActiveParticipants(room).filter((p) =>
      playerHasNightAction(room, p)
    );
    const allDone = requiredActors.every((p) => Boolean(room.nightActions[p.id]));
    if (allDone) {
      resolveNightPhase(room);
    }
    return { allDone };
  }

  const target = room.players.find((p) => p.id === targetId && p.isAlive && !p.isModerator);
  if (!target) {
    throw new Error('Seçilmiş hədəf sağ deyil və ya tapılmadı.');
  }

  let actionMode: NightActionSubmission['actionMode'];

  if (actor.role === 'DON' || actor.role === 'VAMPIR') {
    if (target.team === 'VAMPIR_MAFIYASI') {
      throw new Error('Öz vampir komanda yoldaşınıza hücum edə bilməzsiniz.');
    }
  } else if (actor.role === 'HEKIM') {
    if (target.id === actor.id && actor.lastDoctorSelfProtected) {
      throw new Error('Həkim özünü ardıcıl iki gecə qoruya bilməz.');
    }
  } else if (actor.role === 'DETEKTIV') {
    if (target.id === actor.id) {
      throw new Error('Özünüzü araşdıra bilməzsiniz.');
    }
    if (
      room.settings.preventConsecutiveDetective &&
      actor.lastDetectiveTargetId === target.id
    ) {
      const aliveCandidates = getActiveParticipants(room).filter(
        (p) => p.isAlive && p.id !== actor.id
      );
      if (aliveCandidates.length > 1) {
        throw new Error('Eyni şəxsi ardıcıl iki gecə araşdıra bilməzsiniz.');
      }
    }
  } else if (actor.role === 'CASUS' || actor.role === 'KAHIN') {
    if (target.id === actor.id) {
      throw new Error('Özünüzü hədəf seçə bilməzsiniz.');
    }
  } else if (actor.role === 'QUMARBAZ') {
    if (target.id === actor.id) {
      throw new Error('Özünüzü hədəf seçə bilməzsiniz.');
    }
    if (!actor.gamblerFoundDon) {
      if (actor.gamblerAttempts >= 3) {
        throw new Error('Qumarbaz artıq 3 cəhdini istifadə edib.');
      }
      actionMode = 'GUESS_DON';
    } else if (!actor.gamblerKillUsed) {
      actionMode = 'GAMBLER_KILL';
    } else {
      throw new Error('Qumarbaz bu oyundakı haqqını artıq istifadə edib.');
    }
  } else if (actor.role === 'FALCI') {
    if (target.id === actor.id) {
      throw new Error('Özünüzü hədəf seçə bilməzsiniz.');
    }
    if (!guessedRole || !ROLE_DEFINITIONS[guessedRole]) {
      throw new Error('Falçı hədəfin rolunu təxmin etməlidir.');
    }
    actionMode = 'FALCI_GUESS';
  } else if (actor.role === 'MESUQE') {
    if (target.id === actor.id) {
      throw new Error('Məşuqə özünü seçə bilməz.');
    }
  } else if (actor.role === 'EROS') {
    if (room.roundNumber !== 1) {
      throw new Error('Eros yalnız ilk gecə aşiqləri seçir.');
    }
    if (!secondTargetId) {
      throw new Error('Eros iki fərqli oyunçu seçməlidir.');
    }
    const secondTarget = room.players.find(
      (p) => p.id === secondTargetId && p.isAlive && !p.isModerator
    );
    if (!secondTarget) {
      throw new Error('İkinci seçilmiş oyunçu tapılmadı.');
    }
    if (target.id === actor.id || secondTarget.id === actor.id) {
      throw new Error('Eros özünü aşiq olaraq seçə bilməz.');
    }
    if (target.id === secondTarget.id) {
      throw new Error('İki fərqli oyunçu seçməlisiniz.');
    }
  }

  room.nightActions[actorId] = {
    actorId,
    role: actor.role,
    targetId,
    secondTargetId,
    guessedRole,
    actionMode,
    submittedAt: Date.now(),
  };

  const requiredActors = getActiveParticipants(room).filter((p) =>
    playerHasNightAction(room, p)
  );
  const allDone = requiredActors.every((p) => Boolean(room.nightActions[p.id]));
  if (allDone) {
    resolveNightPhase(room);
  }
  return { allDone };
}

function processDeathQueue(
  room: ServerRoomState,
  initialDeaths: { playerId: string; cause: string }[]
): void {
  const queue = [...initialDeaths];
  const processed = new Set<string>();

  while (queue.length > 0) {
    const item = queue.shift()!;
    if (processed.has(item.playerId)) continue;
    const victim = room.players.find((p) => p.id === item.playerId);
    if (!victim || !victim.isAlive || victim.isModerator) continue;

    processed.add(item.playerId);
    victim.isAlive = false;

    const roleLabel =
      room.settings.revealRoleOnDeath && victim.role
        ? ` (Rolu: ${ROLE_DEFINITIONS[victim.role].name})`
        : '';
    addPublicLog(
      room,
      `${victim.name} həlak oldu — Səbəb: ${item.cause}${roleLabel}`,
      'death'
    );
    if (room.settings.ghostChatEnabled) {
      addSystemChat(room, 'GHOST', `${victim.name} kölgələr aləminə qoşuldu.`);
    }

    // Don succession
    if (victim.role === 'DON') {
      const successor = room.players.find(
        (p) => p.isAlive && !p.isModerator && p.role === 'VAMPIR'
      );
      if (successor) {
        successor.role = 'DON';
        addPrivateNotice(
          successor,
          room.roundNumber,
          'Yeni Don Oldun',
          'Əvvəlki Don həlak oldu. Vampir Mafiyasının liderliyi sənə keçdi.',
          'danger'
        );
        addSystemChat(
          room,
          'MAFIA',
          `Don həlak oldu. ${successor.name} Vampir Mafiyasının yeni Donudur.`
        );
      }
    }

    // Lover heartbreak cascade
    if (victim.isLover && victim.loverPartnerId && !processed.has(victim.loverPartnerId)) {
      const partner = room.players.find((p) => p.id === victim.loverPartnerId);
      if (partner && partner.isAlive) {
        queue.push({
          playerId: partner.id,
          cause: `${victim.name} ilə sevgi bağı (Ürək ağrısı)`,
        });
      }
    }

    // Hunter revenge trigger
    if (victim.role === 'OVCU' && !victim.hunterShotUsed) {
      if (!room.pendingHunterIds.includes(victim.id)) {
        room.pendingHunterIds.push(victim.id);
      }
    }
  }
}

export function resolveNightPhase(room: ServerRoomState): void {
  if (room.phase !== 'NIGHT') return;

  const actions = Object.values(room.nightActions);

  // 0. Məşuqə (Mistress nightly influence: blocks target's night ability & silences both in GENERAL chat for this round)
  let mistressBlockedTargetId: string | null = null;
  room.mistressTargetId = null;
  room.mistressSilencedIds = [];
  const mesuqe = room.players.find(
    (p) => p.isAlive && !p.isModerator && p.role === 'MESUQE'
  );
  if (mesuqe) {
    const mAct = room.nightActions[mesuqe.id];
    if (mAct && !mAct.skip && mAct.targetId) {
      const target = room.players.find(
        (p) => p.id === mAct.targetId && p.isAlive && !p.isModerator
      );
      if (target && target.id !== mesuqe.id) {
        mistressBlockedTargetId = target.id;
        room.mistressTargetId = target.id;
        room.mistressSilencedIds = [mesuqe.id, target.id];

        addPrivateNotice(
          mesuqe,
          room.roundNumber,
          'Məşuqə Təsiri',
          `${target.name} bu gecə təsirin altına düşdü. Onun gecə rol bacarığı bloklandı və bu tur ikiniz də ümumi çata mesaj yaza bilməyəcəksiniz.`,
          'gold'
        );
        addPrivateNotice(
          target,
          room.roundNumber,
          'Gizli Təsir Altındasan',
          'Bu gecə kimsə səni təsir altına aldı! Xüsusi rol bacarığın işləmədi və bu tur ümumi çata mesaj yaza bilməyəcəksən.',
          'danger'
        );
      }
    }
  }

  // 1. Eros Night 1 pairing (blocked if Eros is under Məşuqə's influence)
  if (room.roundNumber === 1) {
    const eros = room.players.find(
      (p) => p.isAlive && !p.isModerator && p.role === 'EROS'
    );
    if (eros && !room.erosChosenIds && eros.id !== mistressBlockedTargetId) {
      const erosAct = room.nightActions[eros.id];
      let id1: string | undefined = erosAct?.targetId;
      let id2: string | undefined = erosAct?.secondTargetId;

      if (!id1 || !id2 || id1 === id2 || id1 === eros.id || id2 === eros.id) {
        const eligible = shuffleArray(
          getActiveParticipants(room).filter((p) => p.isAlive && p.id !== eros.id)
        );
        if (eligible.length >= 2) {
          id1 = eligible[0].id;
          id2 = eligible[1].id;
        }
      }

      if (id1 && id2) {
        const p1 = room.players.find((p) => p.id === id1);
        const p2 = room.players.find((p) => p.id === id2);
        if (p1 && p2) {
          p1.isLover = true;
          p2.isLover = true;
          p1.loverPartnerId = p2.id;
          p2.loverPartnerId = p1.id;
          room.erosChosenIds = [p1.id, p2.id];

          addPrivateNotice(
            p1,
            room.roundNumber,
            'Erosun Oxu',
            `Sən və ${p2.name} bir-birinizə aşiq oldunuz. Biriniz ölsə, digəriniz də dərhal ölər.`,
            'gold'
          );
          addPrivateNotice(
            p2,
            room.roundNumber,
            'Erosun Oxu',
            `Sən və ${p1.name} bir-birinizə aşiq oldunuz. Biriniz ölsə, digəriniz də dərhal ölər.`,
            'gold'
          );
          addPrivateNotice(
            eros,
            room.roundNumber,
            'Aşiqlər Bağlandı',
            `${p1.name} və ${p2.name} aşiq oldular.`,
            'gold'
          );
          addSystemChat(
            room,
            'LOVERS',
            `${p1.name} və ${p2.name} arasındakı gizli Aşiqlər Çatı açıldı.`
          );
        }
      }
    }
  }

  // 2. Collective Vampire Mafia Attack (blocked vampires cannot vote/attack)
  const mafiaActions = actions.filter(
    (a) => (a.role === 'DON' || a.role === 'VAMPIR') && a.actorId !== mistressBlockedTargetId
  );
  let mafiaTargetId: string | null = null;
  let vampireVisitorId: string | null = null;

  if (mafiaActions.length > 0) {
    const counts = new Map<string, number>();
    for (const act of mafiaActions) {
      counts.set(act.targetId, (counts.get(act.targetId) ?? 0) + 1);
    }
    const maxCount = Math.max(...counts.values());
    const tiedTargets = [...counts.entries()]
      .filter(([, c]) => c === maxCount)
      .map(([id]) => id);

    const donAct = mafiaActions.find((a) => a.role === 'DON');
    if (tiedTargets.length === 1) {
      mafiaTargetId = tiedTargets[0];
    } else if (donAct && tiedTargets.includes(donAct.targetId)) {
      mafiaTargetId = donAct.targetId;
    } else {
      mafiaTargetId = tiedTargets[0];
    }

    // Single representative Vampire visitor for the collective Mafia attack
    if (donAct && donAct.targetId === mafiaTargetId) {
      vampireVisitorId = donAct.actorId;
    } else {
      const voter = mafiaActions.find((a) => a.targetId === mafiaTargetId);
      vampireVisitorId = voter ? voter.actorId : donAct?.actorId ?? null;
    }
  }

  // 3. Doctor Protection
  const doctor = room.players.find(
    (p) => p.isAlive && !p.isModerator && p.role === 'HEKIM'
  );
  let protectedTargetId: string | null = null;
  if (doctor && doctor.id !== mistressBlockedTargetId) {
    const docAct = room.nightActions[doctor.id];
    if (docAct) {
      protectedTargetId = docAct.targetId;
      doctor.lastDoctorSelfProtected = docAct.targetId === doctor.id;
    } else {
      doctor.lastDoctorSelfProtected = false;
    }
  }
  const savedByDoctor = Boolean(
    mafiaTargetId && protectedTargetId && mafiaTargetId === protectedTargetId
  );

  // 4. Kahin (Oracle) check
  const kahin = room.players.find(
    (p) => p.isAlive && !p.isModerator && p.role === 'KAHIN'
  );
  if (kahin && kahin.id !== mistressBlockedTargetId) {
    const kAct = room.nightActions[kahin.id];
    if (kAct) {
      const target = room.players.find((p) => p.id === kAct.targetId);
      if (target) {
        const wasAttacked = Boolean(mafiaTargetId && kAct.targetId === mafiaTargetId);
        addPrivateNotice(
          kahin,
          room.roundNumber,
          'Kahin Görüntüsü',
          wasAttacked
            ? `${target.name} bu gecə vampir hücumuna məruz qaldı.`
            : `${target.name} bu gecə vampir hücumuna məruz qalmadı.`,
          wasAttacked ? 'danger' : 'emerald'
        );
      }
    }
  }

  // 5. Detective check
  const detective = room.players.find(
    (p) => p.isAlive && !p.isModerator && p.role === 'DETEKTIV'
  );
  if (detective && detective.id !== mistressBlockedTargetId) {
    const dAct = room.nightActions[detective.id];
    if (dAct) {
      detective.lastDetectiveTargetId = dAct.targetId;
      const target = room.players.find((p) => p.id === dAct.targetId);
      if (target) {
        const isMafia = target.team === 'VAMPIR_MAFIYASI';
        addPrivateNotice(
          detective,
          room.roundNumber,
          'Detektiv Araşdırması',
          isMafia
            ? `${target.name} Vampir Mafiyasına AİDDİR!`
            : `${target.name} Vampir Mafiyasına aid deyil.`,
          isMafia ? 'danger' : 'emerald'
        );
      }
    }
  }

  const nightDeaths: { playerId: string; cause: string }[] = [];

  // 6. Gambler (Don search max 3 attempts; 1-time kill upon finding Don)
  const gambler = room.players.find(
    (p) => p.isAlive && !p.isModerator && p.role === 'QUMARBAZ'
  );
  if (gambler && gambler.id !== mistressBlockedTargetId) {
    const gAct = room.nightActions[gambler.id];
    if (gAct && !gAct.skip) {
      const target = room.players.find((p) => p.id === gAct.targetId && p.isAlive);
      if (target) {
        if (gAct.actionMode === 'GAMBLER_KILL' && gambler.gamblerFoundDon && !gambler.gamblerKillUsed) {
          gambler.gamblerKillUsed = true;
          nightDeaths.push({
            playerId: target.id,
            cause: 'Qumarbazın hədəfli zərbəsi',
          });
          addPrivateNotice(
            gambler,
            room.roundNumber,
            'Qumarbaz Zərbəsi',
            `Bir dəfəlik öldürmə haqqından istifadə etdin: ${target.name} hədəf alındı.`,
            'gold'
          );
        } else if (!gambler.gamblerFoundDon && gambler.gamblerAttempts < 3) {
          gambler.gamblerAttempts += 1;
          if (target.role === 'DON') {
            gambler.gamblerFoundDon = true;
            gambler.gamblerWon = true;
            addPrivateNotice(
              gambler,
              room.roundNumber,
              'Don Tapıldı!',
              `Təxminin DOĞRU çıxdı — ${target.name} Don imiş! İndi bir oyunda bir dəfəlik 1 nəfəri öldürmək haqqın var.`,
              'gold'
            );
          } else if (gambler.gamblerAttempts >= 3) {
            addPrivateNotice(
              gambler,
              room.roundNumber,
              'Cəhdlər Bitdi',
              `3-cü cəhdin də YANLIŞ çıxdı (${target.name} Don deyildi). Bütün şansların bitdi və həlak oldun.`,
              'danger'
            );
            nightDeaths.push({
              playerId: gambler.id,
              cause: 'Qumarbaz 3 cəhddə Donu tapa bilmədi',
            });
          } else {
            addPrivateNotice(
              gambler,
              room.roundNumber,
              'Qumarbaz Təxmini',
              `${target.name} Don deyil. Qalan cəhd: ${3 - gambler.gamblerAttempts}/3.`,
              'info'
            );
          }
        }
      }
    }
  }

  // 6b. Falçı (Fortune-teller role guess: exact match kills target immediately, wrong guess kills Falçı)
  const falci = room.players.find(
    (p) => p.isAlive && !p.isModerator && p.role === 'FALCI'
  );
  if (falci && falci.id !== mistressBlockedTargetId) {
    const fAct = room.nightActions[falci.id];
    if (fAct && !fAct.skip && fAct.guessedRole) {
      const target = room.players.find((p) => p.id === fAct.targetId && p.isAlive);
      if (target) {
        const guessedName = ROLE_DEFINITIONS[fAct.guessedRole].name;
        if (target.role === fAct.guessedRole) {
          nightDeaths.push({
            playerId: target.id,
            cause: 'Falçının dəqiq rol təxmini',
          });
          addPrivateNotice(
            falci,
            room.roundNumber,
            'Falçı Görüntüsü',
            `Təxminin DƏQİQ çıxdı! ${target.name} (${guessedName}) dərhal həlak oldu.`,
            'gold'
          );
        } else {
          nightDeaths.push({
            playerId: falci.id,
            cause: 'Falçının səhv rol təxmini',
          });
          addPrivateNotice(
            falci,
            room.roundNumber,
            'Falçı Xətası',
            `Təxminin SƏHV çıxdı! ${target.name} ${guessedName} deyildi. Özün həlak oldun.`,
            'danger'
          );
        }
      }
    }
  }

  // 7. Spy observation
  const spy = room.players.find(
    (p) => p.isAlive && !p.isModerator && p.role === 'CASUS'
  );
  if (spy && spy.id !== mistressBlockedTargetId) {
    const sAct = room.nightActions[spy.id];
    if (sAct) {
      const watched = room.players.find((p) => p.id === sAct.targetId);
      if (watched) {
        const visitorIds = new Set<string>();
        // Check Vampire attack visit
        if (vampireVisitorId && mafiaTargetId === watched.id) {
          visitorIds.add(vampireVisitorId);
        }
        // Check all non-Mafia, non-Spy, non-blocked night actions targeting watched.id
        for (const act of actions) {
          if (
            act.skip ||
            act.actorId === mistressBlockedTargetId ||
            act.role === 'DON' ||
            act.role === 'VAMPIR' ||
            act.role === 'CASUS'
          ) {
            continue;
          }
          if (act.targetId === watched.id || act.secondTargetId === watched.id) {
            visitorIds.add(act.actorId);
          }
        }
        visitorIds.delete(watched.id);
        visitorIds.delete(spy.id);

        const visitorNames = [...visitorIds]
          .map((id) => room.players.find((p) => p.id === id)?.name)
          .filter((name): name is string => Boolean(name));

        addPrivateNotice(
          spy,
          room.roundNumber,
          `Casus Hesabatı — İzlənilən: ${watched.name}`,
          visitorNames.length > 0
            ? `Yanına gələnlər: ${visitorNames.join(', ')}`
            : 'Bu gecə heç kim gəlmədi.',
          visitorNames.length > 0 ? 'gold' : 'info'
        );
      }
    }
  }

  // 8. Apply night deaths
  if (mafiaTargetId && !savedByDoctor) {
    nightDeaths.unshift({ playerId: mafiaTargetId, cause: 'Vampir hücumu' });
  }

  if (nightDeaths.length > 0) {
    processDeathQueue(room, nightDeaths);
  } else {
    addPublicLog(
      room,
      'Bu gecə kənddə heç kim ölmədi.',
      savedByDoctor ? 'save' : 'neutral'
    );
  }

  // 9. Check Hunter trigger or Win Condition or advance to Day
  continueAfterDeaths(room, 'DAY');
}

function continueAfterDeaths(
  room: ServerRoomState,
  nextPhaseIfAlive: 'DAY' | 'NIGHT'
): void {
  // Remove any pending hunters if no alive non-self target exists
  const aliveParticipants = getActiveParticipants(room).filter((p) => p.isAlive);
  if (room.pendingHunterIds.length > 0 && aliveParticipants.length > 0) {
    room.phase = 'HUNTER_SHOT';
    room.afterHunterPhase = nextPhaseIfAlive;
    room.phaseEndsAt = Date.now() + 25000;
    const hunter = room.players.find((p) => p.id === room.pendingHunterIds[0]);
    if (hunter) {
      addPublicLog(
        room,
        `Ovçu ${hunter.name} ölümündən əvvəl son atəşini seçir!`,
        'death'
      );
    }
    return;
  }

  room.pendingHunterIds = [];
  room.afterHunterPhase = null;

  const gameOver = evaluateWinConditions(room);
  if (gameOver) {
    finalizeGameOver(room, gameOver);
    return;
  }

  if (nextPhaseIfAlive === 'DAY') {
    enterDayPhase(room);
  } else {
    room.roundNumber += 1;
    enterNightPhase(room);
  }
}

export function submitHunterShot(
  room: ServerRoomState,
  hunterId: string,
  targetId: string
): void {
  if (room.phase !== 'HUNTER_SHOT') {
    throw new Error('Hazırda Ovçu atəşi mərhələsi deyil.');
  }
  const activeHunterId = room.pendingHunterIds[0];
  if (activeHunterId !== hunterId) {
    throw new Error('Hazırda atəş seçimi sizin deyil.');
  }
  const hunter = room.players.find((p) => p.id === hunterId);
  if (!hunter || hunter.role !== 'OVCU' || hunter.hunterShotUsed) {
    throw new Error('Ovçu qabiliyyəti artıq istifadə olunub.');
  }

  const target = room.players.find(
    (p) => p.id === targetId && p.isAlive && !p.isModerator
  );
  if (!target) {
    throw new Error('Hədəf sağ oyunçu olmalıdır.');
  }

  hunter.hunterShotUsed = true;
  room.pendingHunterIds.shift();

  processDeathQueue(room, [
    { playerId: target.id, cause: `Ovçu ${hunter.name} atəşi` },
  ]);

  const nextPhase = room.afterHunterPhase ?? 'DAY';
  continueAfterDeaths(room, nextPhase);
}

export function skipPendingHunterTimeout(room: ServerRoomState): void {
  if (room.phase !== 'HUNTER_SHOT') return;
  const activeHunterId = room.pendingHunterIds.shift();
  const hunter = room.players.find((p) => p.id === activeHunterId);
  if (hunter) {
    hunter.hunterShotUsed = true;
    addPublicLog(room, `Ovçu ${hunter.name} vaxt bitdiyi üçün atəş açmadı.`, 'neutral');
  }
  const nextPhase = room.afterHunterPhase ?? 'DAY';
  continueAfterDeaths(room, nextPhase);
}

export function submitVote(
  room: ServerRoomState,
  voterId: string,
  targetId: string
): { allVoted: boolean } {
  if (room.phase !== 'VOTING') {
    throw new Error('Səsvermə yalnız səsvermə mərhələsində mümkündür.');
  }
  const voter = room.players.find((p) => p.id === voterId);
  if (!voter || !voter.isAlive || voter.isModerator) {
    throw new Error('Yalnız sağ oyunçular səs verə bilər.');
  }
  if (voter.votedTargetId !== null) {
    throw new Error('Siz artıq səs vermisiniz.');
  }
  if (voterId === targetId) {
    throw new Error('Özünüzə səs verə bilməzsiniz.');
  }
  const target = room.players.find(
    (p) => p.id === targetId && p.isAlive && !p.isModerator
  );
  if (!target) {
    throw new Error('Seçilmiş oyunçu sağ deyil.');
  }
  if (
    room.votingRound === 2 &&
    room.tiedCandidateIds.length > 0 &&
    !room.tiedCandidateIds.includes(targetId)
  ) {
    throw new Error('2-ci turda yalnız bərabər qalan namizədlərə səs verə bilərsiniz.');
  }

  voter.votedTargetId = targetId;

  const aliveVoters = getActiveParticipants(room).filter((p) => p.isAlive);
  const allVoted = aliveVoters.every((p) => p.votedTargetId !== null);
  if (allVoted) {
    resolveVotingPhase(room);
  }
  return { allVoted };
}

export function resolveVotingPhase(room: ServerRoomState): void {
  if (room.phase !== 'VOTING') return;

  const aliveVoters = getActiveParticipants(room).filter((p) => p.isAlive);
  const voteMap = new Map<string, string[]>();

  for (const voter of aliveVoters) {
    if (voter.votedTargetId) {
      const arr = voteMap.get(voter.votedTargetId) ?? [];
      arr.push(voter.name);
      voteMap.set(voter.votedTargetId, arr);
    }
  }

  const tally: VoteTallyEntry[] = [...voteMap.entries()]
    .map(([targetId, voters]) => ({
      targetId,
      targetName: room.players.find((p) => p.id === targetId)?.name ?? 'Naməlum',
      count: voters.length,
      voters,
    }))
    .sort((a, b) => b.count - a.count);

  room.lastVoteTally = tally;

  if (tally.length === 0) {
    addPublicLog(room, 'Heç kim səs vermədi — kənddə heç kim asılmadı.', 'neutral');
    room.roundNumber += 1;
    enterNightPhase(room);
    return;
  }

  const maxVotes = tally[0].count;
  const topCandidates = tally.filter((t) => t.count === maxVotes);

  if (topCandidates.length > 1) {
    if (room.settings.tieRule === 'revote' && room.votingRound === 1) {
      enterVotingPhase(
        room,
        2,
        topCandidates.map((c) => c.targetId)
      );
      return;
    }
    addPublicLog(room, 'Səsvermə bərabər bitdi — heç kim asılmadı.', 'neutral');
    room.roundNumber += 1;
    enterNightPhase(room);
    return;
  }

  const condemnedId = topCandidates[0].targetId;
  processDeathQueue(room, [
    { playerId: condemnedId, cause: `Kənd səsverməsi (${maxVotes} səs)` },
  ]);

  continueAfterDeaths(room, 'NIGHT');
}

export function evaluateWinConditions(
  room: ServerRoomState
): {
  winningTeams: string[];
  reasonText: string;
  loversWon: boolean;
  erosWon: boolean;
  gamblerWon: boolean;
  falciWon: boolean;
} | null {
  const participants = getActiveParticipants(room);
  const alive = participants.filter((p) => p.isAlive);
  const aliveMafia = alive.filter((p) => p.team === 'VAMPIR_MAFIYASI');
  const aliveNonMafia = alive.filter((p) => p.team !== 'VAMPIR_MAFIYASI');

  const lovers = participants.filter((p) => p.isLover);
  const bothLoversAlive = lovers.length === 2 && lovers.every((l) => l.isAlive);
  const eros = participants.find((p) => p.role === 'EROS');
  const erosAlive = Boolean(eros && eros.isAlive);
  const gambler = participants.find((p) => p.role === 'QUMARBAZ');
  const gamblerWon = Boolean(gambler && gambler.gamblerWon);
  const falci = participants.find((p) => p.role === 'FALCI');
  const falciAlive = Boolean(falci && falci.isAlive);
  const falciWon = falciAlive && alive.length <= 2;

  // Lovers sole survivor check (only the 2 lovers remain, or 2 lovers + Eros remain)
  const onlyLoversOrErosRemain =
    bothLoversAlive &&
    alive.every((p) => p.isLover || (p.role === 'EROS' && erosAlive));

  if (onlyLoversOrErosRemain) {
    const winningTeams = ['Aşiqlər'];
    if (erosAlive) winningTeams.push('Eros');
    if (gamblerWon) winningTeams.push('Qumarbaz');
    if (falciWon) winningTeams.push('Falçı');
    return {
      winningTeams,
      reasonText: 'Yalnız Aşiqlər sona qədər sağ qalaraq xüsusi qələbə qazandılar!',
      loversWon: true,
      erosWon: erosAlive,
      gamblerWon,
      falciWon,
    };
  }

  // Neutral Falçı wins upon surviving to the final 2 living players
  if (falciWon) {
    const winningTeams = ['Falçı'];
    if (bothLoversAlive) winningTeams.push('Aşiqlər');
    if (erosAlive && bothLoversAlive) winningTeams.push('Eros');
    if (gamblerWon) winningTeams.push('Qumarbaz');
    return {
      winningTeams,
      reasonText: 'Falçı son 2 oyunçu arasına qalaraq qalib gəldi!',
      loversWon: bothLoversAlive,
      erosWon: Boolean(erosAlive && bothLoversAlive),
      gamblerWon,
      falciWon: true,
    };
  }

  const crossFactionLovers =
    bothLoversAlive && lovers[0].team !== lovers[1].team;

  // Villagers win when all Vampire Mafia are eliminated
  if (aliveMafia.length === 0) {
    // If sole_survivors mode and cross-faction lovers exist, one lover was mafia so mafia can't be 0 while both live; Villagers win!
    const winningTeams = ['Kəndlilər'];
    if (bothLoversAlive) winningTeams.push('Aşiqlər');
    if (erosAlive && bothLoversAlive) winningTeams.push('Eros');
    if (gamblerWon) winningTeams.push('Qumarbaz');
    return {
      winningTeams,
      reasonText: 'Bütün Vampir Mafiyası üzvləri məhv edildi — Kəndlilər qalib gəldi!',
      loversWon: bothLoversAlive,
      erosWon: Boolean(erosAlive && bothLoversAlive),
      gamblerWon,
      falciWon: false,
    };
  }

  // Mafia win check
  if (aliveMafia.length >= aliveNonMafia.length) {
    if (room.settings.loverWinRule === 'sole_survivors' && crossFactionLovers) {
      // Cross-faction lovers prevent early Mafia victory while both are alive and others remain
      return null;
    }
    const winningTeams = ['Vampir Mafiyası'];
    if (bothLoversAlive) winningTeams.push('Aşiqlər');
    if (erosAlive && bothLoversAlive) winningTeams.push('Eros');
    if (gamblerWon) winningTeams.push('Qumarbaz');
    return {
      winningTeams,
      reasonText: 'Vampir Mafiyası kənddə üstünlük əldə etdi — Mafiya qalib gəldi!',
      loversWon: bothLoversAlive,
      erosWon: Boolean(erosAlive && bothLoversAlive),
      gamblerWon,
      falciWon: false,
    };
  }

  return null;
}

function finalizeGameOver(
  room: ServerRoomState,
  win: {
    winningTeams: string[];
    reasonText: string;
    loversWon: boolean;
    erosWon: boolean;
    gamblerWon: boolean;
    falciWon: boolean;
  }
): void {
  room.phase = 'GAME_OVER';
  room.phaseEndsAt = null;
  const participants = getActiveParticipants(room);
  const summary: GameResultSummary = {
    gameNumber: room.gameNumber,
    endedAt: Date.now(),
    winningTeams: win.winningTeams,
    reasonText: win.reasonText,
    loversWon: win.loversWon,
    erosWon: win.erosWon,
    gamblerWon: win.gamblerWon,
    falciWon: win.falciWon,
    players: participants.map((p) => ({
      id: p.id,
      name: p.name,
      role: p.role ?? 'KENDLI',
      team: p.team ?? 'KENDLILER',
      isAlive: p.isAlive,
      isLover: p.isLover,
      gamblerAttempts: p.role === 'QUMARBAZ' ? p.gamblerAttempts : undefined,
      gamblerFoundDon: p.role === 'QUMARBAZ' ? p.gamblerFoundDon : undefined,
    })),
  };

  room.result = summary;
  room.history.unshift(summary);
  if (room.history.length > 25) {
    room.history = room.history.slice(0, 25);
  }
  addPublicLog(room, win.reasonText, 'victory');
}

export function postChatMessage(
  room: ServerRoomState,
  senderId: string,
  channel: ChatChannel,
  text: string
): ChatMessage {
  const cleanText = text.trim().slice(0, 500);
  if (!cleanText) {
    throw new Error('Boş mesaj göndərilə bilməz.');
  }
  const sender = room.players.find((p) => p.id === senderId);
  if (!sender) {
    throw new Error('Oyunçu tapılmadı.');
  }

  const allowed = getAllowedChannelsForViewer(room, sender);
  if (!allowed.includes(channel)) {
    throw new Error('Bu çata mesaj göndərmək icazəniz yoxdur.');
  }

  if (channel === 'GENERAL') {
    if (sender.isModerator) {
      throw new Error('Moderator ümumi çatda oyunçularla danışa bilməz.');
    }
    if (!sender.isAlive) {
      throw new Error('Ölən oyunçular ümumi çatda yaza bilməz.');
    }
    if (room.phase !== 'DAY' && room.phase !== 'LOBBY' && room.phase !== 'GAME_OVER') {
      throw new Error('Ümumi çat yalnız Gündüz, Lobby və Oyun Sonunda aktivdir.');
    }
    if (room.phase === 'DAY' && room.mistressSilencedIds.includes(sender.id)) {
      throw new Error('Təsir altında olduğunuz üçün bu tur ümumi çata mesaj yaza bilməzsiniz.');
    }
  } else if (channel === 'MAFIA') {
    if (sender.team !== 'VAMPIR_MAFIYASI' || !sender.isAlive || room.phase !== 'NIGHT') {
      throw new Error('Vampir Mafiyası çatı yalnız gecə sağ vampirlər üçün aktivdir.');
    }
  } else if (channel === 'LOVERS') {
    if (!sender.isLover || !sender.isAlive) {
      throw new Error('Aşiqlər çatı yalnız sağ aşiqlər üçündür.');
    }
  } else if (channel === 'GHOST') {
    if (sender.isAlive && !sender.isModerator) {
      throw new Error('Ghost Chat yalnız ölən oyunçular üçündür.');
    }
    if (!room.settings.ghostChatEnabled) {
      throw new Error('Ghost Chat Host tərəfindən söndürülüb.');
    }
  }

  const msg: ChatMessage = {
    id: makeId('msg'),
    channel,
    senderId: sender.id,
    senderName: sender.name,
    text: cleanText,
    createdAt: Date.now(),
  };

  room.chats[channel].push(msg);
  if (room.chats[channel].length > 200) {
    room.chats[channel] = room.chats[channel].slice(-200);
  }
  return msg;
}

export function getAllowedChannelsForViewer(
  room: ServerRoomState,
  viewer: ServerPlayer | null
): ChatChannel[] {
  if (!viewer) return [];
  const channels: ChatChannel[] = ['GENERAL'];

  const isGameOver = room.phase === 'GAME_OVER';
  const modReveal = viewer.isModerator && room.phase !== 'LOBBY';

  if (viewer.team === 'VAMPIR_MAFIYASI' || isGameOver || modReveal) {
    channels.push('MAFIA');
  }
  if (viewer.isLover || isGameOver || modReveal) {
    if (room.erosChosenIds || isGameOver) {
      channels.push('LOVERS');
    }
  }
  if (
    room.settings.ghostChatEnabled &&
    ((!viewer.isAlive && !viewer.isModerator) || isGameOver || modReveal)
  ) {
    channels.push('GHOST');
  }
  return channels;
}

export function hostAdvancePhase(room: ServerRoomState, hostId: string): boolean {
  const host = room.players.find((p) => p.id === hostId && p.isHost);
  if (!host) throw new Error('Yalnız Host mərhələni keçirə bilər.');
  if (room.phase === 'ROLE_REVEAL') {
    enterNightPhase(room);
    return true;
  }
  if (room.phase === 'NIGHT') {
    resolveNightPhase(room);
    return true;
  }
  if (room.phase === 'HUNTER_SHOT') {
    skipPendingHunterTimeout(room);
    return true;
  }
  if (room.phase === 'DAY') {
    enterVotingPhase(room, 1, []);
    return true;
  }
  if (room.phase === 'VOTING') {
    resolveVotingPhase(room);
    return true;
  }
  return false;
}

export function advancePhaseOnTimer(room: ServerRoomState, now = Date.now()): boolean {
  if (!room.roomActive || !room.phaseEndsAt || now < room.phaseEndsAt) {
    return false;
  }

  if (room.phase === 'ROLE_REVEAL') {
    enterNightPhase(room);
    return true;
  }
  if (room.phase === 'NIGHT') {
    resolveNightPhase(room);
    return true;
  }
  if (room.phase === 'HUNTER_SHOT') {
    skipPendingHunterTimeout(room);
    return true;
  }
  if (room.phase === 'DAY') {
    enterVotingPhase(room, 1, []);
    return true;
  }
  if (room.phase === 'VOTING') {
    resolveVotingPhase(room);
    return true;
  }
  return false;
}

/**
 * Strictly filtered per-player view projection.
 * Secret roles, Mafia chat, Lovers chat, and Ghost chat are NEVER leaked to unauthorized clients.
 */
export function buildClientGameView(
  room: ServerRoomState,
  viewerId: string | null,
  activeRoomCount?: number
): ClientGameView {
  const viewer = viewerId ? room.players.find((p) => p.id === viewerId) ?? null : null;
  const isGameOver = room.phase === 'GAME_OVER';
  const modCanSeeSecrets = Boolean(viewer?.isModerator);
  const viewerIsMafia = Boolean(viewer && viewer.team === 'VAMPIR_MAFIYASI');

  const allowedChannels = getAllowedChannelsForViewer(room, viewer);

  const players: PublicPlayerView[] = room.players.map((p) => {
    const isSelf = viewer?.id === p.id;
    const revealedByDeath = !p.isAlive && room.settings.revealRoleOnDeath;
    const mafiaMutual = viewerIsMafia && p.team === 'VAMPIR_MAFIYASI';

    const canSeeRole =
      isSelf || isGameOver || modCanSeeSecrets || revealedByDeath || mafiaMutual;

    const isKnownLoverPartner = Boolean(
      viewer &&
        ((viewer.isLover && viewer.loverPartnerId === p.id) ||
          (viewer.role === 'EROS' && room.erosChosenIds?.includes(p.id)))
    );

    return {
      id: p.id,
      name: p.name,
      isAlive: p.isAlive,
      isHost: p.isHost,
      isModerator: p.isModerator,
      connected: p.connected,
      hasVoted: p.votedTargetId !== null,
      hasSubmittedNightAction: Boolean(room.nightActions[p.id]),
      revealedRole: canSeeRole ? p.role : undefined,
      revealedTeam: canSeeRole ? p.team : undefined,
      isKnownMafiaTeammate: mafiaMutual && !isSelf ? true : undefined,
      isKnownLoverPartner: isKnownLoverPartner ? true : undefined,
      isKnownErosTarget:
        viewer?.role === 'EROS' && room.erosChosenIds?.includes(p.id)
          ? true
          : undefined,
      isLoverAtEnd: isGameOver ? p.isLover : undefined,
    };
  });

  const pendingHunter =
    room.phase === 'HUNTER_SHOT' && room.pendingHunterIds.length > 0
      ? room.players.find((p) => p.id === room.pendingHunterIds[0]) ?? null
      : null;

  const myNightAction = viewer ? room.nightActions[viewer.id] : undefined;
  let submittedNightSummary: string | null = null;
  if (myNightAction) {
    if (myNightAction.skip) {
      submittedNightSummary = 'Bu gecə əməliyyat ötürüldü';
    } else {
      const t1 = room.players.find((p) => p.id === myNightAction.targetId)?.name ?? '';
      const t2 = myNightAction.secondTargetId
        ? room.players.find((p) => p.id === myNightAction.secondTargetId)?.name ?? ''
        : '';
      if (myNightAction.guessedRole) {
        submittedNightSummary = `${t1} (${ROLE_DEFINITIONS[myNightAction.guessedRole].name})`;
      } else {
        submittedNightSummary = t2 ? `${t1} & ${t2}` : t1;
      }
    }
  }

  return {
    roomActive: room.roomActive,
    roomCode: viewer && room.roomActive ? room.roomCode : undefined,
    activeRoomCount: activeRoomCount ?? (room.roomActive ? 1 : 0),
    lowPlayerCloseAt: room.lowPlayerCloseAt,
    phase: room.phase,
    gameNumber: room.gameNumber,
    roundNumber: room.roundNumber,
    phaseEndsAt: room.phaseEndsAt,
    serverNow: Date.now(),
    votingRound: room.votingRound,
    tiedCandidateIds: room.tiedCandidateIds,
    settings: room.settings,
    hostPin: viewer?.isHost ? room.pin : undefined,
    me: viewer
      ? {
          id: viewer.id,
          name: viewer.name,
          isHost: viewer.isHost,
          isModerator: viewer.isModerator,
          isAlive: viewer.isAlive,
          role: viewer.role,
          team: viewer.team,
          isLover: viewer.isLover,
          loverPartnerId: viewer.loverPartnerId,
          loverPartnerName: viewer.loverPartnerId
            ? room.players.find((p) => p.id === viewer.loverPartnerId)?.name
            : undefined,
          erosChosenNames:
            viewer.role === 'EROS' && room.erosChosenIds
              ? room.erosChosenIds
                  .map((id) => room.players.find((p) => p.id === id)?.name)
                  .filter((n): n is string => Boolean(n))
              : undefined,
          gamblerAttempts: viewer.gamblerAttempts,
          gamblerFoundDon: viewer.gamblerFoundDon,
          gamblerKillUsed: viewer.gamblerKillUsed,
          gamblerWon: viewer.gamblerWon,
          lastDetectiveTargetId: viewer.lastDetectiveTargetId,
          lastDoctorSelfProtected: viewer.lastDoctorSelfProtected,
          hasVoted: viewer.votedTargetId !== null,
          votedTargetId: viewer.votedTargetId,
          hasSubmittedNightAction: Boolean(myNightAction),
          submittedNightSummary,
          pendingHunterShot:
            room.phase === 'HUNTER_SHOT' && room.pendingHunterIds[0] === viewer.id,
          isMistressSilenced:
            (room.phase === 'DAY' || room.phase === 'NIGHT') &&
            room.mistressSilencedIds.includes(viewer.id),
          mistressTargetName:
            viewer.role === 'MESUQE' && room.mistressTargetId
              ? room.players.find((p) => p.id === room.mistressTargetId)?.name
              : undefined,
          reconnectCode: viewer.reconnectCode,
        }
      : null,
    players,
    chats: {
      GENERAL: allowedChannels.includes('GENERAL') ? room.chats.GENERAL : [],
      MAFIA: allowedChannels.includes('MAFIA') ? room.chats.MAFIA : [],
      LOVERS: allowedChannels.includes('LOVERS') ? room.chats.LOVERS : [],
      GHOST: allowedChannels.includes('GHOST') ? room.chats.GHOST : [],
    },
    allowedChannels,
    privateNotices: viewer ? viewer.privateNotices : [],
    eventLog: room.eventLog,
    lastVoteTally: room.lastVoteTally,
    result: room.result,
    history: room.history,
    pendingHunterId: pendingHunter?.id ?? null,
    pendingHunterName: pendingHunter?.name ?? null,
  };
}
