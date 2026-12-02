export type TeamId = 'KENDLILER' | 'VAMPIR_MAFIYASI' | 'TEREFSIZLER';

export type RoleId =
  | 'DON'
  | 'VAMPIR'
  | 'KENDLI'
  | 'DETEKTIV'
  | 'HEKIM'
  | 'OVCU'
  | 'KAHIN'
  | 'CASUS'
  | 'EROS'
  | 'QUMARBAZ'
  | 'FALCI'
  | 'MESUQE';

export type GamePhase =
  | 'INACTIVE'
  | 'LOBBY'
  | 'ROLE_REVEAL'
  | 'NIGHT'
  | 'HUNTER_SHOT'
  | 'DAY'
  | 'VOTING'
  | 'GAME_OVER';

export type ChatChannel = 'GENERAL' | 'MAFIA' | 'LOVERS' | 'GHOST';

export type TieRule = 'revote' | 'no_lynch';
export type LoverWinRule = 'coexist' | 'sole_survivors';

export interface HostSettings {
  dayDurationSec: number;
  nightDurationSec: number;
  votingDurationSec: number;
  tieRule: TieRule;
  revealRoleOnDeath: boolean;
  ghostChatEnabled: boolean;
  loverWinRule: LoverWinRule;
  preventConsecutiveDetective: boolean;
}

export interface ChatMessage {
  id: string;
  channel: ChatChannel;
  senderId: string;
  senderName: string;
  text: string;
  createdAt: number;
  isSystem?: boolean;
}

export interface PrivateNotice {
  id: string;
  nightNumber: number;
  title: string;
  body: string;
  tone: 'info' | 'emerald' | 'danger' | 'gold';
  createdAt: number;
}

export interface PublicEventLog {
  id: string;
  dayNumber: number;
  phase: GamePhase;
  text: string;
  tone: 'neutral' | 'death' | 'save' | 'victory';
  createdAt: number;
}

export interface PublicPlayerView {
  id: string;
  name: string;
  isAlive: boolean;
  isHost: boolean;
  isModerator: boolean;
  connected: boolean;
  hasVoted: boolean;
  hasSubmittedNightAction: boolean;
  // Strictly filtered by server per viewer:
  revealedRole?: RoleId;
  revealedTeam?: TeamId;
  isKnownMafiaTeammate?: boolean;
  isKnownLoverPartner?: boolean;
  isKnownErosTarget?: boolean;
  isLoverAtEnd?: boolean;
}

export interface GameResultSummary {
  gameNumber: number;
  endedAt: number;
  winningTeams: string[];
  reasonText: string;
  loversWon: boolean;
  erosWon: boolean;
  gamblerWon: boolean;
  falciWon: boolean;
  players: {
    id: string;
    name: string;
    role: RoleId;
    team: TeamId;
    isAlive: boolean;
    isLover: boolean;
    gamblerAttempts?: number;
    gamblerFoundDon?: boolean;
  }[];
}

export interface VoteTallyEntry {
  targetId: string;
  targetName: string;
  count: number;
  voters: string[];
}

export interface ClientGameView {
  roomActive: boolean;
  roomCode?: string;
  activeRoomCount: number;
  lowPlayerCloseAt: number | null;
  phase: GamePhase;
  gameNumber: number;
  roundNumber: number; // 1-based night/day cycle
  phaseEndsAt: number | null;
  serverNow: number;
  votingRound: 1 | 2;
  tiedCandidateIds: string[];
  settings: HostSettings;
  // Self identity
  me: {
    id: string;
    name: string;
    isHost: boolean;
    isModerator: boolean;
    isAlive: boolean;
    role?: RoleId;
    team?: TeamId;
    isLover: boolean;
    loverPartnerId?: string;
    loverPartnerName?: string;
    erosChosenNames?: string[];
    gamblerAttempts: number;
    gamblerFoundDon: boolean;
    gamblerKillUsed: boolean;
    gamblerWon: boolean;
    lastDetectiveTargetId?: string | null;
    lastDoctorSelfProtected?: boolean;
    hasVoted: boolean;
    votedTargetId?: string | null;
    hasSubmittedNightAction: boolean;
    submittedNightSummary?: string | null;
    pendingHunterShot: boolean;
    isMistressSilenced?: boolean;
    mistressTargetName?: string;
    reconnectCode?: string;
  } | null;
  // Only included for Host in Lobby or when Host requests settings
  hostPin?: string;
  players: PublicPlayerView[];
  chats: {
    GENERAL: ChatMessage[];
    MAFIA: ChatMessage[];
    LOVERS: ChatMessage[];
    GHOST: ChatMessage[];
  };
  allowedChannels: ChatChannel[];
  privateNotices: PrivateNotice[];
  eventLog: PublicEventLog[];
  lastVoteTally: VoteTallyEntry[];
  result: GameResultSummary | null;
  history: GameResultSummary[];
  // Hunter context
  pendingHunterName?: string | null;
  pendingHunterId?: string | null;
}

export interface RoleDefinition {
  id: RoleId;
  name: string;
  team: TeamId;
  teamLabel: string;
  shortAbility: string;
  fullDescription: string;
  nightActionLabel?: string;
  portraitUrl?: string;
}

export const ROLE_DEFINITIONS: Record<RoleId, RoleDefinition> = {
  DON: {
    id: 'DON',
    name: 'Don',
    team: 'VAMPIR_MAFIYASI',
    teamLabel: 'Vampir Mafiyası',
    shortAbility: 'Mafiya lideri · Səs bərabərliyində son qərarı verir',
    fullDescription:
      'Vampir Mafiyasının başçısıdır. Bütün vampirləri tanıyır, gecə gizli çatda danışır və öldürüləcək hədəfə səs verir. Səsvermə bərabər olduqda son qərar Donundur. Don ölərsə, liderlik digər vampirə keçir.',
    nightActionLabel: 'Gecə hücum hədəfini seç',
    portraitUrl: '/src/assets/images/role_don_vampire_1796225019316.jpg',
  },
  VAMPIR: {
    id: 'VAMPIR',
    name: 'Vampir',
    team: 'VAMPIR_MAFIYASI',
    teamLabel: 'Vampir Mafiyası',
    shortAbility: 'Gecə gizli hücuma səs verir · Donu tanıyır',
    fullDescription:
      'Vampir Mafiyasının üzvüdür. Digər vampirləri tanıyır və gecə gizli çatda iştirak edir. Mafiya gecə yalnız bir ümumi hücum edir.',
    nightActionLabel: 'Gecə hücum hədəfini seç',
  },
  KENDLI: {
    id: 'KENDLI',
    name: 'Kəndli',
    team: 'KENDLILER',
    teamLabel: 'Kəndlilər',
    shortAbility: 'Gündüz müzakirə və səsvermədə vampirləri tapır',
    fullDescription:
      'Xüsusi gecə bacarığı yoxdur, lakin kəndin əsas gücüdür. Gündüz müzakirələrində müşahidə aparır və səsvermədə vampirləri üzə çıxarmağa çalışır.',
  },
  DETEKTIV: {
    id: 'DETEKTIV',
    name: 'Detektiv',
    team: 'KENDLILER',
    teamLabel: 'Kəndlilər',
    shortAbility: 'Hər gecə 1 nəfərin Vampir Mafiyası olub-olmadığını yoxlayır',
    fullDescription:
      'Hər gecə bir oyunçunu araşdırır və onun Vampir Mafiyasına aid olub-olmadığını gizli şəkildə öyrənir.',
    nightActionLabel: 'Araşdırılacaq oyunçunu seç',
    portraitUrl: '/src/assets/images/role_detective_1796225020856.jpg',
  },
  HEKIM: {
    id: 'HEKIM',
    name: 'Həkim',
    team: 'KENDLILER',
    teamLabel: 'Kəndlilər',
    shortAbility: 'Hər gecə 1 nəfəri vampir hücumundan qoruyur',
    fullDescription:
      'Hər gecə bir oyunçunu qoruyur. Həmin şəxs vampirlərin hücumuna məruz qalarsa, ölmür. Özünü də qoruya bilər, lakin ardıcıl iki gecə özünü qoruya bilməz.',
    nightActionLabel: 'Qorunacaq oyunçunu seç',
    portraitUrl: '/src/assets/images/role_doctor_1796225019558.jpg',
  },
  OVCU: {
    id: 'OVCU',
    name: 'Ovçu',
    team: 'KENDLILER',
    teamLabel: 'Kəndlilər',
    shortAbility: 'Öldürüldükdə son atəşi ilə 1 nəfəri özü ilə aparır',
    fullDescription:
      'Vampir hücumu, səsvermə və ya digər səbəbdən öldürüldükdə ölümündən əvvəl 1 oyunçunu seçərək dərhal öldürə bilər.',
  },
  KAHIN: {
    id: 'KAHIN',
    name: 'Kahin',
    team: 'KENDLILER',
    teamLabel: 'Kəndlilər',
    shortAbility: 'Hədəfin həmin gecə vampir hücumuna məruz qaldığını öyrənir',
    fullDescription:
      'Hər gecə bir oyunçunu yoxlayır və həmin gecə vampir hücumuna məruz qalıb-qalmadığını öyrənir. Rolu və komandanı görmür.',
    nightActionLabel: 'Yoxlanılacaq oyunçunu seç',
  },
  CASUS: {
    id: 'CASUS',
    name: 'Casus',
    team: 'KENDLILER',
    teamLabel: 'Kəndlilər',
    shortAbility: 'İzlədiyi şəxsin yanına gecə gələn bütün ziyarətçiləri görür',
    fullDescription:
      'Hər gecə bir sağ oyunçunu izləyir. Səhər həmin oyunçunun yanına gecə gələn bütün şəxslərin adlarını görür, lakin rollarını bilmir.',
    nightActionLabel: 'İzləniləcək oyunçunu seç',
    portraitUrl: '/src/assets/images/role_spy_shadow_1796225020459.jpg',
  },
  EROS: {
    id: 'EROS',
    name: 'Eros',
    team: 'TEREFSIZLER',
    teamLabel: 'Tərəfsizlər',
    shortAbility: 'İlk gecə 2 aşiq seçir · Biri ölsə digəri də ölür',
    fullDescription:
      'İlk gecə iki fərqli oyunçunu aşiq edir. Aşiqlərdən biri öldükdə digəri də dərhal ölür. Eros və hər iki aşiq oyunun sonuna qədər sağ qalarsa, Eros xüsusi qələbə qazanır.',
    nightActionLabel: 'İlk gecə 2 fərqli aşiq seç',
    portraitUrl: '/src/assets/images/role_eros_cupid_1796225021696.jpg',
  },
  QUMARBAZ: {
    id: 'QUMARBAZ',
    name: 'Qumarbaz',
    team: 'TEREFSIZLER',
    teamLabel: 'Tərəfsizlər',
    shortAbility: '3 cəhddə Donu tapmağa çalışır · Taparsa 1 nəfəri öldürə bilər',
    fullDescription:
      'Oyunda maksimum 3 dəfə Donu tapmaq üçün seçim edir. 3 cəhddə Donu tapa bilməsə ölür. Donu düzgün taparsa, bir oyunda bir dəfəlik 1 nəfəri öldürmək şansı qazanır.',
    nightActionLabel: 'Don olduğunu düşündüyün oyunçunu seç',
  },
  FALCI: {
    id: 'FALCI',
    name: 'Falçı',
    team: 'TEREFSIZLER',
    teamLabel: 'Tərəfsizlər',
    shortAbility: 'Rol təxmini ilə öldürür · Son 2 oyunçu arasına qalarsa qalib gəlir',
    fullDescription:
      'Tərəfsiz roldur və son 2 oyunçu arasına qalarsa qalib gəlir. Hər gecə bir sağ oyunçu seçib rolunu təxmin edir (özünü seçə bilməz). Düzgün tapsa hədəf dərhal ölür, səhv tapsa özü ölür. Seçim etmək məcburi deyil — istəsə əməliyyatı cəzasız ötürə bilər.',
    nightActionLabel: 'Hədəf və rol təxminini seç',
  },
  MESUQE: {
    id: 'MESUQE',
    name: 'Məşuqə',
    team: 'KENDLILER',
    teamLabel: 'Kəndlilər',
    shortAbility: 'Hər gecə 1 oyunçunun bacarığını bloklayır · İkisi də həmin tur ümumi çata yaza bilmir',
    fullDescription:
      'Hər gecə bir oyunçu seçir. Seçilmiş oyunçu həmin gecə Məşuqənin təsiri altına düşür: öz xüsusi rol bacarığını istifadə edə bilmir və həmin tur ümumi çata mesaj yaza bilmir. Məşuqə də həmin tur ümumi çata mesaj yaza bilmir. Seçilmiş oyunçu Məşuqənin kim olduğunu öyrənmir və sonrakı tur bacarıqlarını geri qazanır.',
    nightActionLabel: 'Təsir altına alınacaq oyunçunu seç',
  },
};
