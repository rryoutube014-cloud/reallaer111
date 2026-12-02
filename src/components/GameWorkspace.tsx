import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChatChannel,
  ClientGameView,
  HostSettings,
  ROLE_DEFINITIONS,
  RoleId,
} from '../shared/types';
import { RoleVisual } from './RoleVisual';
import { HostSettingsPanel } from './HostSettingsPanel';
import {
  CheckCircle2,
  Crosshair,
  Eye,
  EyeOff,
  FastForward,
  Flame,
  Ghost,
  Heart,
  MessageSquare,
  Moon,
  Send,
  Shield,
  Sliders,
  Sun,
  Users,
  Vote,
  Volume2,
  VolumeX,
} from 'lucide-react';

interface GameWorkspaceProps {
  gameView: ClientGameView;
  clockOffsetMs?: number;
  errorMsg: string | null;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onSendChat: (channel: ChatChannel, text: string) => void;
  onSubmitNightAction: (
    targetId: string,
    secondTargetId?: string,
    guessIsMafia?: boolean,
    guessedRole?: RoleId,
    skip?: boolean
  ) => void;
  onSubmitVote: (targetId: string) => void;
  onSubmitHunterShot: (targetId: string) => void;
  onHostAdvancePhase: () => void;
  onUpdateSettings: (patch: Partial<HostSettings> & { pin?: string; isModerator?: boolean }) => void;
  onCloseRoom: () => void;
}

const CHANNEL_LABELS: Record<ChatChannel, string> = {
  GENERAL: 'Ümumi Çat',
  MAFIA: 'Vampir Çatı',
  LOVERS: 'Aşiqlər Çatı',
  GHOST: 'Ghost Chat',
};

export const GameWorkspace: React.FC<GameWorkspaceProps> = ({
  gameView,
  clockOffsetMs = 0,
  errorMsg,
  soundEnabled,
  onToggleSound,
  onSendChat,
  onSubmitNightAction,
  onSubmitVote,
  onSubmitHunterShot,
  onHostAdvancePhase,
  onUpdateSettings,
  onCloseRoom,
}) => {
  const me = gameView.me;
  const [mobileTab, setMobileTab] = useState<'chat' | 'action' | 'players' | 'role'>('chat');
  const [activeChannel, setActiveChannel] = useState<ChatChannel>('GENERAL');
  const [chatDraft, setChatDraft] = useState('');
  const [selectedTarget, setSelectedTarget] = useState<string>('');
  const [selectedSecondTarget, setSelectedSecondTarget] = useState<string>('');
  const [guessedRole, setGuessedRole] = useState<RoleId | ''>('');
  const [hideSecrets, setHideSecrets] = useState(false);
  const [showHostDrawer, setShowHostDrawer] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Sync countdown
  useEffect(() => {
    const update = () => {
      if (!gameView.phaseEndsAt) {
        setSecondsLeft(0);
        return;
      }
      const diff = Math.max(
        0,
        Math.ceil((gameView.phaseEndsAt - (Date.now() + clockOffsetMs)) / 1000)
      );
      setSecondsLeft(diff);
    };
    update();
    const id = setInterval(update, 500);
    return () => clearInterval(id);
  }, [gameView.phaseEndsAt, clockOffsetMs]);

  // Reset selections on phase/round change
  useEffect(() => {
    setSelectedTarget('');
    setSelectedSecondTarget('');
    setGuessedRole('');
    if (gameView.phase === 'NIGHT' && me?.team === 'VAMPIR_MAFIYASI' && gameView.allowedChannels.includes('MAFIA')) {
      setActiveChannel('MAFIA');
    } else if (gameView.phase === 'DAY' && gameView.allowedChannels.includes('GENERAL')) {
      setActiveChannel('GENERAL');
    } else if (!me?.isAlive && gameView.allowedChannels.includes('GHOST')) {
      setActiveChannel('GHOST');
    }
  }, [gameView.phase, gameView.roundNumber, gameView.votingRound]);

  // Keep activeChannel valid
  useEffect(() => {
    if (!gameView.allowedChannels.includes(activeChannel)) {
      setActiveChannel(gameView.allowedChannels[0] ?? 'GENERAL');
    }
  }, [gameView.allowedChannels, activeChannel]);

  const currentMessages = gameView.chats[activeChannel] ?? [];

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [currentMessages.length, activeChannel]);

  const participants = useMemo(
    () => gameView.players.filter((p) => !p.isModerator),
    [gameView.players]
  );
  const aliveParticipants = useMemo(
    () => participants.filter((p) => p.isAlive),
    [participants]
  );
  const deadCount = participants.length - aliveParticipants.length;

  if (!me) return null;

  const canWriteInChannel = (() => {
    if (activeChannel === 'GENERAL') {
      return !me.isModerator && me.isAlive && gameView.phase === 'DAY' && !me.isMistressSilenced;
    }
    if (activeChannel === 'MAFIA') {
      return (
        !me.isModerator &&
        me.isAlive &&
        me.team === 'VAMPIR_MAFIYASI' &&
        gameView.phase === 'NIGHT'
      );
    }
    if (activeChannel === 'LOVERS') {
      return !me.isModerator && me.isAlive && me.isLover;
    }
    if (activeChannel === 'GHOST') {
      return !me.isModerator && !me.isAlive && gameView.settings.ghostChatEnabled;
    }
    return false;
  })();

  const hasNightAbilityTonight = (() => {
    if (!me.isAlive || me.isModerator || !me.role || gameView.phase !== 'NIGHT') {
      return false;
    }
    if (me.role === 'KENDLI' || me.role === 'OVCU') return false;
    if (me.role === 'EROS') return gameView.roundNumber === 1;
    if (me.role === 'QUMARBAZ') {
      return (
        (!me.gamblerFoundDon && me.gamblerAttempts < 3) ||
        (me.gamblerFoundDon && !me.gamblerKillUsed)
      );
    }
    return true;
  })();

  const needsActionBadge =
    (gameView.phase === 'NIGHT' && hasNightAbilityTonight && !me.hasSubmittedNightAction) ||
    (gameView.phase === 'VOTING' && me.isAlive && !me.isModerator && !me.hasVoted) ||
    me.pendingHunterShot;

  const phaseTitle = (() => {
    switch (gameView.phase) {
      case 'NIGHT':
        return `Gecə ${gameView.roundNumber}`;
      case 'DAY':
        return `Gündüz ${gameView.roundNumber}`;
      case 'VOTING':
        return gameView.votingRound === 2 ? 'Təkrar Səsvermə' : 'Gizli Səsvermə';
      case 'HUNTER_SHOT':
        return 'Ovçu Atəşi';
      default:
        return gameView.phase;
    }
  })();

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatDraft.trim() || !canWriteInChannel) return;
    onSendChat(activeChannel, chatDraft.trim());
    setChatDraft('');
  };

  // Render Action Panel content (used in right column on desktop & 'Əməliyyat' tab on mobile)
  const renderActionContent = () => {
    // 1. Hunter Shot State
    if (gameView.phase === 'HUNTER_SHOT') {
      if (me.pendingHunterShot) {
        const targets = aliveParticipants;
        return (
          <div className="rounded-2xl border border-[#A83E46] bg-[#102D25]/95 p-5 space-y-4">
            <div className="flex items-center gap-2 text-[#A83E46]">
              <Crosshair className="w-5 h-5" />
              <h3 className="font-display text-lg font-bold">
                Ovçunun Son Atəşi
              </h3>
            </div>
            <p className="text-xs text-[#E8EFEA]/85 leading-relaxed">
              Sən öldürüldün! Ölümündən əvvəl özünlə aparacağın bir nəfəri seç:
            </p>
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {targets.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedTarget(t.id)}
                  className={`w-full min-h-[44px] px-3.5 rounded-xl border text-left text-sm font-medium transition-colors flex items-center justify-between ${
                    selectedTarget === t.id
                      ? 'border-[#A83E46] bg-[#A83E46]/25 text-[#E8EFEA]'
                      : 'border-[#284C3F] bg-[#101A18]/70 text-[#E8EFEA]/85 hover:border-[#C6A45C]/50'
                  }`}
                >
                  <span>{t.name}</span>
                  {selectedTarget === t.id && <CheckCircle2 className="w-4 h-4 text-[#A83E46]" />}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={!selectedTarget}
              onClick={() => onSubmitHunterShot(selectedTarget)}
              className="w-full h-12 rounded-xl bg-[#A83E46] hover:bg-[#A83E46]/90 disabled:opacity-40 text-sm font-semibold text-[#E8EFEA] transition-colors"
            >
              Atəş Et və Öldür
            </button>
          </div>
        );
      }

      return (
        <div className="rounded-2xl border border-[#A83E46]/50 bg-[#102D25]/70 p-5 text-center space-y-2">
          <Crosshair className="w-7 h-7 text-[#A83E46] mx-auto" />
          <h3 className="font-display text-base font-bold text-[#E8EFEA]">
            Ovçu {gameView.pendingHunterName} Son Atəşini Seçir
          </h3>
          <p className="text-xs text-[#E8EFEA]/70">
            Ovçu hədəfini seçənə qədər kənd nəfəsini tutub gözləyir...
          </p>
        </div>
      );
    }

    // 2. Voting State
    if (gameView.phase === 'VOTING') {
      if (me.isModerator || !me.isAlive) {
        return (
          <div className="rounded-2xl border border-[#284C3F] bg-[#102D25]/60 p-5 space-y-2">
            <h3 className="font-display text-base font-semibold text-[#C6A45C]">
              Səsvermə Davam Edir
            </h3>
            <p className="text-xs text-[#E8EFEA]/70">
              {me.isModerator
                ? 'Moderator kimi səsvermə prosesini izləyirsiniz.'
                : 'Ölən oyunçular səsvermədə iştirak edə bilməz.'}
            </p>
            <p className="text-xs font-mono tabular-nums text-[#E8EFEA]/85 pt-2">
              Səs verənlər: {aliveParticipants.filter((p) => p.hasVoted).length} /{' '}
              {aliveParticipants.length}
            </p>
          </div>
        );
      }

      if (me.hasVoted) {
        const votedName =
          gameView.players.find((p) => p.id === me.votedTargetId)?.name ?? '';
        return (
          <div className="rounded-2xl border border-[#0B8F62]/50 bg-[#102D25]/70 p-5 space-y-2">
            <div className="flex items-center gap-2 text-[#0B8F62]">
              <CheckCircle2 className="w-5 h-5" />
              <h3 className="font-display text-base font-semibold">
                Səsiniz Qeydə Alındı
              </h3>
            </div>
            <p className="text-sm text-[#E8EFEA]">
              Gizli seçiminiz: <strong className="text-[#C6A45C]">{votedName}</strong>
            </p>
            <p className="text-xs font-mono tabular-nums text-[#E8EFEA]/70">
              Digər oyunçular gözlənilir ({aliveParticipants.filter((p) => p.hasVoted).length}/
              {aliveParticipants.length})
            </p>
          </div>
        );
      }

      const voteCandidates = aliveParticipants.filter((p) => {
        if (p.id === me.id) return false;
        if (gameView.votingRound === 2 && gameView.tiedCandidateIds.length > 0) {
          return gameView.tiedCandidateIds.includes(p.id);
        }
        return true;
      });

      return (
        <div className="rounded-2xl border border-[#C6A45C]/45 bg-[#102D25]/85 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-[#C6A45C]">
              <Vote className="w-5 h-5" />
              <h3 className="font-display text-base font-bold">
                {gameView.votingRound === 2 ? '2-ci Tur Gizli Səsvermə' : 'Gizli Səsvermə'}
              </h3>
            </div>
            <span className="text-xs font-mono tabular-nums text-[#E8EFEA]/70">
              {aliveParticipants.filter((p) => p.hasVoted).length}/{aliveParticipants.length}
            </span>
          </div>
          <p className="text-xs text-[#E8EFEA]/75">
            Şübhələndiyiniz şəxsi seçin. Səslər gizlidir və səsvermə bitəndə nəticə
            açıqlanacaq.
          </p>
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {voteCandidates.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedTarget(c.id)}
                className={`w-full min-h-[44px] px-3.5 rounded-xl border text-left text-sm font-medium transition-colors flex items-center justify-between ${
                  selectedTarget === c.id
                    ? 'border-[#C6A45C] bg-[#C6A45C]/20 text-[#E8EFEA]'
                    : 'border-[#284C3F] bg-[#101A18]/70 text-[#E8EFEA]/85 hover:border-[#0B8F62]/60'
                }`}
              >
                <span>{c.name}</span>
                {selectedTarget === c.id && <CheckCircle2 className="w-4 h-4 text-[#C6A45C]" />}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={!selectedTarget}
            onClick={() => onSubmitVote(selectedTarget)}
            className="w-full h-12 rounded-xl bg-[#C6A45C] hover:bg-[#C6A45C]/90 disabled:opacity-40 text-sm font-semibold text-[#101A18] transition-colors"
          >
            Səsimi Təsdiqlə
          </button>
        </div>
      );
    }

    // 3. Night Action State
    if (gameView.phase === 'NIGHT') {
      if (me.isModerator || !me.isAlive) {
        return (
          <div className="rounded-2xl border border-[#284C3F] bg-[#102D25]/60 p-5 space-y-2">
            <h3 className="font-display text-base font-semibold text-[#C6A45C]">
              Gecə Mərhələsi
            </h3>
            <p className="text-xs text-[#E8EFEA]/70">
              {me.isModerator
                ? 'Moderator kimi gecə əməliyyatlarını izləyirsiniz.'
                : 'Ruhlar aləmində gecənin bitməsini gözləyirsiniz.'}
            </p>
          </div>
        );
      }

      if (!hasNightAbilityTonight) {
        return (
          <div className="rounded-2xl border border-[#284C3F] bg-[#102D25]/60 p-5 space-y-2">
            <div className="flex items-center gap-2 text-[#C6A45C]">
              <Moon className="w-4 h-4" />
              <h3 className="font-display text-base font-semibold">Sakit Gecə</h3>
            </div>
            <p className="text-xs text-[#E8EFEA]/75 leading-relaxed">
              Sizin rolunuzun bu gecə aktiv əməliyyatı yoxdur. Digər rolların
              əməliyyatlarını bitirməsini gözləyin.
            </p>
          </div>
        );
      }

      if (me.hasSubmittedNightAction) {
        return (
          <div className="rounded-2xl border border-[#0B8F62]/50 bg-[#102D25]/75 p-5 space-y-2">
            <div className="flex items-center gap-2 text-[#0B8F62]">
              <CheckCircle2 className="w-5 h-5" />
              <h3 className="font-display text-base font-semibold">
                Gecə Əməliyyatı Göndərildi
              </h3>
            </div>
            {me.submittedNightSummary && (
              <p className="text-sm text-[#E8EFEA]">
                Seçiminiz: <strong className="text-[#C6A45C]">{me.submittedNightSummary}</strong>
              </p>
            )}
            <p className="text-xs text-[#E8EFEA]/70">
              Gecə bitdikdə nəticələr səhər hesablanacaq.
            </p>
          </div>
        );
      }

      const roleDef = me.role ? ROLE_DEFINITIONS[me.role] : null;
      const eligibleTargets = aliveParticipants.filter((p) => {
        if (me.role === 'DON' || me.role === 'VAMPIR') {
          return p.revealedTeam !== 'VAMPIR_MAFIYASI' && !p.isKnownMafiaTeammate && p.id !== me.id;
        }
        if (me.role === 'HEKIM') {
          if (p.id === me.id && me.lastDoctorSelfProtected) return false;
          return true;
        }
        if (me.role === 'DETEKTIV') {
          if (p.id === me.id) return false;
          if (
            gameView.settings.preventConsecutiveDetective &&
            me.lastDetectiveTargetId === p.id &&
            aliveParticipants.length > 2
          ) {
            return false;
          }
          return true;
        }
        return p.id !== me.id;
      });

      const isEros = me.role === 'EROS';
      const isGambler = me.role === 'QUMARBAZ';
      const isFalci = me.role === 'FALCI';
      const canConfirm = isEros
        ? Boolean(selectedTarget && selectedSecondTarget && selectedTarget !== selectedSecondTarget)
        : isFalci
        ? Boolean(selectedTarget && guessedRole)
        : Boolean(selectedTarget);

      const allRolesList = Object.values(ROLE_DEFINITIONS);

      return (
        <div className="rounded-2xl border border-[#284C3F] bg-[#102D25]/85 p-5 space-y-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-[#C6A45C]">
              Gecə Əməliyyatı · {roleDef?.name}
            </p>
            <h3 className="font-display text-base font-bold text-[#E8EFEA]">
              {isGambler
                ? me.gamblerFoundDon
                  ? 'Bir Dəfəlik Öldürmə Haqqı: Hədəf Seç'
                  : `Donu Tap (Cəhd: ${me.gamblerAttempts}/3)`
                : roleDef?.nightActionLabel ?? 'Hədəf Seç'}
            </h3>
          </div>

          {isGambler && (
            <p className="text-xs text-[#E8EFEA]/75 leading-relaxed">
              {me.gamblerFoundDon
                ? 'Donu tapdın! Bu oyunda bir dəfə seçdiyin oyunçunu öldürə bilərsən.'
                : '3 cəhddə Donu tapa bilməsən öləcəksən. Taparsan 1 nəfəri öldürmək haqqın açılacaq.'}
            </p>
          )}

          {isFalci && (
            <p className="text-xs text-[#E8EFEA]/75 leading-relaxed">
              Bir oyunçu və onun rolunu təxmin et. Düzgün təxmin etsən hədəf dərhal ölür,
              səhv etsən özün ölürsən. İstəsən bu gecə ötürə bilərsən.
            </p>
          )}

          {isEros && (
            <p className="text-xs text-[#E8EFEA]/75 leading-relaxed">
              İki fərqli oyunçu seçin. Özünüzü seçə bilməzsiniz.
              {selectedTarget && (
                <span className="block mt-1 text-[#C6A45C]">
                  1-ci Aşiq:{' '}
                  {eligibleTargets.find((t) => t.id === selectedTarget)?.name ?? ''}
                  {selectedSecondTarget
                    ? ` · 2-ci Aşiq: ${
                        eligibleTargets.find((t) => t.id === selectedSecondTarget)?.name ?? ''
                      }`
                    : ''}
                </span>
              )}
            </p>
          )}

          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {eligibleTargets.map((t) => {
              const isSelected1 = selectedTarget === t.id;
              const isSelected2 = isEros && selectedSecondTarget === t.id;
              const isSelected = isSelected1 || isSelected2;

              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    if (!isEros) {
                      setSelectedTarget(t.id);
                    } else {
                      if (isSelected1) setSelectedTarget('');
                      else if (isSelected2) setSelectedSecondTarget('');
                      else if (!selectedTarget) setSelectedTarget(t.id);
                      else setSelectedSecondTarget(t.id);
                    }
                  }}
                  className={`w-full min-h-[44px] px-3.5 rounded-xl border text-left text-sm font-medium transition-colors flex items-center justify-between ${
                    isSelected
                      ? 'border-[#0B8F62] bg-[#0B8F62]/25 text-[#E8EFEA]'
                      : 'border-[#284C3F] bg-[#101A18]/70 text-[#E8EFEA]/85 hover:border-[#C6A45C]/50'
                  }`}
                >
                  <span>
                    {t.name} {t.id === me.id ? '(Özün)' : ''}
                  </span>
                  {isSelected && <CheckCircle2 className="w-4 h-4 text-[#0B8F62]" />}
                </button>
              );
            })}
          </div>

          {isFalci && (
            <div className="space-y-2 pt-1">
              <p className="text-xs font-medium text-[#C6A45C]">
                Təxmin Etdiyin Rol:
              </p>
              <div className="grid grid-cols-2 gap-1.5 max-h-48 overflow-y-auto pr-1">
                {allRolesList.map((r) => {
                  const selected = guessedRole === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setGuessedRole(r.id)}
                      className={`min-h-[40px] px-2.5 py-1.5 rounded-lg border text-left text-xs font-semibold transition-colors flex items-center justify-between gap-1 ${
                        selected
                          ? 'border-[#C6A45C] bg-[#C6A45C]/25 text-[#E8EFEA]'
                          : 'border-[#284C3F] bg-[#101A18] text-[#E8EFEA]/75 hover:border-[#C6A45C]/45'
                      }`}
                    >
                      <span className="truncate">{r.name}</span>
                      {selected && <CheckCircle2 className="w-3.5 h-3.5 text-[#C6A45C] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <button
              type="button"
              disabled={!canConfirm}
              onClick={() =>
                onSubmitNightAction(
                  selectedTarget,
                  isEros ? selectedSecondTarget : undefined,
                  undefined,
                  isFalci && guessedRole ? guessedRole : undefined,
                  false
                )
              }
              className="w-full h-12 rounded-xl bg-[#0B8F62] hover:bg-[#0B8F62]/90 disabled:opacity-40 text-sm font-semibold text-[#E8EFEA] transition-colors"
            >
              {isGambler && me.gamblerFoundDon
                ? 'Hədəfi Öldür (1 Dəfəlik)'
                : isGambler
                ? 'Don Təxminini Təsdiqlə'
                : isFalci
                ? 'Rol Təxminini Təsdiqlə'
                : 'Əməliyyatı Təsdiqlə'}
            </button>

            {(isFalci || isGambler) && (
              <button
                type="button"
                onClick={() =>
                  onSubmitNightAction('', undefined, undefined, undefined, true)
                }
                className="w-full min-h-[44px] rounded-xl border border-[#284C3F] bg-[#101A18]/60 hover:border-[#C6A45C]/50 text-xs font-semibold text-[#E8EFEA]/80 transition-colors"
              >
                Bu Gecə Seçim Etmə (Ötür)
              </button>
            )}
          </div>
        </div>
      );
    }

    // 4. Day Discussion State
    return (
      <div className="rounded-2xl border border-[#284C3F] bg-[#102D25]/65 p-5 space-y-3">
        <div className="flex items-center gap-2 text-[#C6A45C]">
          <Sun className="w-5 h-5" />
          <h3 className="font-display text-base font-semibold">Gündüz Müzakirəsi</h3>
        </div>
        <p className="text-xs text-[#E8EFEA]/80 leading-relaxed">
          Ümumi çatda şübhələndiyiniz şəxsləri müzakirə edin. Vaxt bitdikdə gizli
          səsvermə başlayacaq.
        </p>
        {gameView.lastVoteTally.length > 0 && (
          <div className="pt-2 border-t border-[#284C3F]/60 space-y-1.5">
            <p className="text-xs font-semibold text-[#C6A45C]">Son Səsvermə Nəticəsi</p>
            {gameView.lastVoteTally.map((entry) => (
              <div
                key={entry.targetId}
                className="flex items-center justify-between text-xs text-[#E8EFEA]/80"
              >
                <span>{entry.targetName}</span>
                <span className="font-mono tabular-nums">{entry.count} səs</span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  // Render Role & Private Reports Panel
  const renderRoleCard = () => {
    const roleDef = me.role ? ROLE_DEFINITIONS[me.role] : null;
    const mafiaTeammates = gameView.players.filter((p) => p.isKnownMafiaTeammate);

    return (
      <div className="rounded-2xl border border-[#284C3F] bg-[#102D25]/70 p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-[#284C3F]/60 pb-3">
          <span className="text-xs font-semibold text-[#C6A45C]">Şəxsi Rol Kartın</span>
          <button
            type="button"
            onClick={() => setHideSecrets(!hideSecrets)}
            className="min-h-[36px] px-2.5 rounded-lg border border-[#284C3F] text-xs text-[#E8EFEA]/75 hover:text-[#E8EFEA] flex items-center gap-1.5"
          >
            {hideSecrets ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{hideSecrets ? 'Göstər' : 'Gizlət'}</span>
          </button>
        </div>

        {hideSecrets ? (
          <div className="py-6 text-center text-xs text-[#E8EFEA]/60">
            Məxfilik üçün rol və gizli hesabatlar gizlədildi.
          </div>
        ) : me.isModerator ? (
          <div className="space-y-2 text-xs text-[#E8EFEA]/80">
            <p className="font-semibold text-[#C6A45C] flex items-center gap-1.5">
              <Shield className="w-4 h-4" /> Moderator Rejimi
            </p>
            <p>Oyunçuların siyahısında bütün rolları izləyə bilərsiniz.</p>
          </div>
        ) : roleDef ? (
          <div className="space-y-3">
            <div className="flex items-center gap-3.5">
              <RoleVisual role={roleDef.id} size="md" />
              <div className="min-w-0">
                <p
                  className={`text-xs font-semibold ${
                    roleDef.team === 'VAMPIR_MAFIYASI'
                      ? 'text-[#A83E46]'
                      : roleDef.team === 'TEREFSIZLER'
                      ? 'text-[#C6A45C]'
                      : 'text-[#0B8F62]'
                  }`}
                >
                  {roleDef.teamLabel}
                </p>
                <h3 className="font-display text-lg font-bold text-[#E8EFEA]">
                  {roleDef.name}
                </h3>
                <p className="text-xs text-[#E8EFEA]/70 mt-0.5">
                  {me.isAlive ? 'Vəziyyət: Sağ' : 'Vəziyyət: Ölü'}
                </p>
              </div>
            </div>
            <p className="text-xs text-[#E8EFEA]/80 leading-relaxed">
              {roleDef.shortAbility}
            </p>

            {me.isLover && me.loverPartnerName && (
              <div className="rounded-xl border border-[#C6A45C]/45 bg-[#101A18]/80 px-3.5 py-2.5 text-xs flex items-center gap-2 text-[#C6A45C]">
                <Heart className="w-4 h-4 shrink-0" />
                <span>
                  Aşiq Partnyorun: <strong>{me.loverPartnerName}</strong>
                </span>
              </div>
            )}

            {me.role === 'EROS' && me.erosChosenNames && me.erosChosenNames.length === 2 && (
              <div className="rounded-xl border border-[#C6A45C]/45 bg-[#101A18]/80 px-3.5 py-2.5 text-xs text-[#C6A45C]">
                Seçdiyin Aşiqlər: <strong>{me.erosChosenNames.join(' & ')}</strong>
              </div>
            )}

            {me.role === 'MESUQE' && me.mistressTargetName && (
              <div className="rounded-xl border border-[#C6A45C]/45 bg-[#101A18]/80 px-3.5 py-2.5 text-xs text-[#C6A45C]">
                Təsir Altındakı Oyunçu: <strong>{me.mistressTargetName}</strong>
              </div>
            )}

            {me.isMistressSilenced && gameView.phase === 'DAY' && (
              <div className="rounded-xl border border-[#A83E46]/55 bg-[#A83E46]/15 px-3.5 py-2.5 text-xs text-[#E8EFEA]/90">
                Bu tur ümumi çata mesaj yazmaq imkanınız bağlıdır.
              </div>
            )}

            {me.role === 'QUMARBAZ' && (
              <div className="rounded-xl border border-[#C6A45C]/40 bg-[#101A18]/80 px-3.5 py-2.5 text-xs flex items-center justify-between gap-2">
                <span className="text-[#E8EFEA]/80">Don Axtarışı</span>
                <span className="font-mono tabular-nums font-bold text-[#C6A45C]">
                  {me.gamblerFoundDon
                    ? me.gamblerKillUsed
                      ? 'Don tapıldı · Haqq istifadə edildi'
                      : 'Don tapıldı · 1 öldürmə haqqı'
                    : `${me.gamblerAttempts} / 3 cəhd`}
                </span>
              </div>
            )}

            {mafiaTeammates.length > 0 && (
              <div className="rounded-xl border border-[#A83E46]/45 bg-[#101A18]/80 px-3.5 py-2.5 text-xs space-y-1">
                <p className="font-semibold text-[#A83E46]">Mafiya Yoldaşların</p>
                <p className="text-[#E8EFEA]/85">
                  {mafiaTeammates
                    .map(
                      (m) =>
                        `${m.name}${m.revealedRole === 'DON' ? ' (Don)' : ''}${
                          !m.isAlive ? ' [Ölü]' : ''
                        }`
                    )
                    .join(' · ')}
                </p>
              </div>
            )}

            {/* Private Night Reports (Detective / Spy / Kahin / Gambler / Eros) */}
            {gameView.privateNotices.length > 0 && (
              <div className="pt-2 border-t border-[#284C3F]/60 space-y-2">
                <p className="text-xs font-semibold text-[#C6A45C]">
                  Gizli Hesabatlar
                </p>
                <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                  {[...gameView.privateNotices].reverse().map((n) => (
                    <div
                      key={n.id}
                      className={`rounded-xl border px-3 py-2 text-xs space-y-0.5 ${
                        n.tone === 'danger'
                          ? 'border-[#A83E46]/60 bg-[#A83E46]/15'
                          : n.tone === 'gold'
                          ? 'border-[#C6A45C]/50 bg-[#C6A45C]/10'
                          : 'border-[#0B8F62]/45 bg-[#0B8F62]/10'
                      }`}
                    >
                      <p className="font-semibold text-[#E8EFEA]">
                        Gecə {n.nightNumber} · {n.title}
                      </p>
                      <p className="text-[#E8EFEA]/85 leading-relaxed">{n.body}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : null}

        {!hideSecrets && me.reconnectCode && (
          <div className="pt-3 border-t border-[#284C3F]/60 flex items-center justify-between text-xs">
            <span className="text-[#E8EFEA]/60">Şəxsi Bərpa Kodu</span>
            <span className="font-mono tabular-nums font-bold text-[#0B8F62]">
              {me.reconnectCode}
            </span>
          </div>
        )}
      </div>
    );
  };

  // Render Player List
  const renderPlayerList = () => (
    <div className="rounded-2xl border border-[#284C3F] bg-[#102D25]/55 p-4 space-y-3">
      <div className="flex items-center justify-between border-b border-[#284C3F]/60 pb-2.5">
        <h2 className="font-display text-sm font-semibold text-[#C6A45C]">
          Kənd Sakinləri
        </h2>
        <span className="text-xs font-mono tabular-nums text-[#E8EFEA]/70">
          {aliveParticipants.length} Sağ · {deadCount} Ölü
        </span>
      </div>

      <div className="divide-y divide-[#284C3F]/45">
        {gameView.players.map((p) => {
          const roleDef = p.revealedRole ? ROLE_DEFINITIONS[p.revealedRole] : null;
          return (
            <div
              key={p.id}
              className={`py-2.5 flex items-center justify-between gap-2 ${
                !p.isAlive && !p.isModerator ? 'opacity-55' : ''
              }`}
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#E8EFEA] truncate flex items-center gap-1.5">
                  <span className={!p.isAlive && !p.isModerator ? 'line-through' : ''}>
                    {p.name}
                  </span>
                  {p.id === me.id && (
                    <span className="text-xs text-[#0B8F62]">(Sən)</span>
                  )}
                  {p.isKnownLoverPartner && (
                    <Heart className="w-3.5 h-3.5 text-[#C6A45C] shrink-0" />
                  )}
                </p>
                <p className="text-xs text-[#E8EFEA]/60 truncate">
                  {p.isModerator
                    ? 'Moderator'
                    : p.isAlive
                    ? 'Sağ'
                    : 'Ölü'}
                  {roleDef && !hideSecrets ? ` · ${roleDef.name}` : ''}
                  {!p.connected ? ' · Bağlantı kəsilib' : ''}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0 text-xs">
                {gameView.phase === 'VOTING' && p.isAlive && !p.isModerator && (
                  <span
                    className={
                      p.hasVoted ? 'text-[#0B8F62] font-medium' : 'text-[#E8EFEA]/45'
                    }
                  >
                    {p.hasVoted ? 'Səs verdi' : 'Gözləyir'}
                  </span>
                )}
                {gameView.phase === 'NIGHT' && p.isAlive && !p.isModerator && p.hasSubmittedNightAction && (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#0B8F62]" />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#101A18] text-[#E8EFEA] flex flex-col">
      {/* Compact Sticky Top HUD (56px) */}
      <header className="sticky top-0 z-30 h-14 border-b border-[#284C3F]/80 bg-[#101A18]/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {gameView.phase === 'NIGHT' ? (
              <Moon className="w-4 h-4 text-[#C6A45C] shrink-0" />
            ) : gameView.phase === 'HUNTER_SHOT' ? (
              <Crosshair className="w-4 h-4 text-[#A83E46] shrink-0" />
            ) : gameView.phase === 'VOTING' ? (
              <Vote className="w-4 h-4 text-[#C6A45C] shrink-0" />
            ) : (
              <Sun className="w-4 h-4 text-[#0B8F62] shrink-0" />
            )}
            <span className="font-display text-sm sm:text-base font-bold text-[#E8EFEA] truncate">
              {phaseTitle}
            </span>
            <span className="hidden sm:inline text-xs text-[#E8EFEA]/60 whitespace-nowrap">
              · {aliveParticipants.length} Sağ / {deadCount} Ölü
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono tabular-nums text-sm sm:text-base font-semibold px-2.5 py-1 rounded-lg bg-[#102D25] border border-[#284C3F] text-[#C6A45C]">
              {formatTimer(secondsLeft)}
            </span>

            <button
              type="button"
              onClick={onToggleSound}
              aria-label={soundEnabled ? 'Səsi söndür' : 'Səsi aç'}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-[#284C3F] text-[#E8EFEA]/75 hover:text-[#E8EFEA]"
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4" />
              ) : (
                <VolumeX className="w-4 h-4" />
              )}
            </button>

            {me.isHost && (
              <>
                <button
                  type="button"
                  onClick={onHostAdvancePhase}
                  title="Növbəti mərhələyə keç"
                  className="min-h-[40px] px-2.5 rounded-lg border border-[#C6A45C]/45 text-xs font-semibold text-[#C6A45C] hover:bg-[#C6A45C]/10 flex items-center gap-1 whitespace-nowrap"
                >
                  <FastForward className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Mərhələni Keç</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowHostDrawer(!showHostDrawer)}
                  aria-label="Host ayarları"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-[#284C3F] text-[#C6A45C] hover:bg-[#102D25]"
                >
                  <Sliders className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Host Drawer Overlay */}
      {showHostDrawer && me.isHost && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-lg my-auto">
            <HostSettingsPanel
              settings={gameView.settings}
              currentPin={gameView.hostPin}
              isModerator={me.isModerator}
              canEditStructural={false}
              onSaveSettings={onUpdateSettings}
              onCloseRoom={onCloseRoom}
              onClosePanel={() => setShowHostDrawer(false)}
            />
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="max-w-7xl mx-auto w-full px-4 pt-3">
          <div className="rounded-xl border border-[#A83E46]/70 bg-[#A83E46]/15 px-4 py-2.5 text-xs text-[#E8EFEA]">
            {errorMsg}
          </div>
        </div>
      )}

      {/* Main 3-Column Desktop / Tabbed Mobile Content */}
      <main className="max-w-7xl mx-auto w-full flex-1 px-3 sm:px-6 py-4 pb-20 lg:pb-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Players */}
        <section
          className={`lg:col-span-3 space-y-4 ${
            mobileTab === 'players' ? 'block' : 'hidden lg:block'
          }`}
        >
          {renderPlayerList()}

          {/* Village Chronicle Events */}
          <div className="rounded-2xl border border-[#284C3F] bg-[#102D25]/45 p-4 space-y-2.5">
            <h3 className="font-display text-sm font-semibold text-[#C6A45C] border-b border-[#284C3F]/60 pb-2">
              Kənd Salnaməsi
            </h3>
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1 text-xs">
              {[...gameView.eventLog].reverse().map((evt) => (
                <p
                  key={evt.id}
                  className={`leading-relaxed ${
                    evt.tone === 'death'
                      ? 'text-[#A83E46]'
                      : evt.tone === 'save'
                      ? 'text-[#0B8F62]'
                      : evt.tone === 'victory'
                      ? 'text-[#C6A45C]'
                      : 'text-[#E8EFEA]/80'
                  }`}
                >
                  {evt.text}
                </p>
              ))}
            </div>
          </div>
        </section>

        {/* Center Column: 4-Channel Chat Workspace */}
        <section
          className={`lg:col-span-5 flex flex-col rounded-2xl border border-[#284C3F] bg-[#102D25]/55 overflow-hidden h-[calc(100dvh-136px)] lg:h-[calc(100dvh-104px)] ${
            mobileTab === 'chat' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {/* Channel Tabs */}
          <div className="flex items-center gap-1 p-1.5 bg-[#101A18] border-b border-[#284C3F]/70 overflow-x-auto shrink-0">
            {gameView.allowedChannels.map((ch) => {
              const Icon =
                ch === 'MAFIA'
                  ? Flame
                  : ch === 'LOVERS'
                  ? Heart
                  : ch === 'GHOST'
                  ? Ghost
                  : MessageSquare;
              const active = activeChannel === ch;
              return (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setActiveChannel(ch)}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? ch === 'MAFIA'
                        ? 'bg-[#A83E46] text-[#E8EFEA]'
                        : ch === 'LOVERS'
                        ? 'bg-[#C6A45C] text-[#101A18]'
                        : 'bg-[#0B8F62] text-[#E8EFEA]'
                      : 'text-[#E8EFEA]/70 hover:text-[#E8EFEA]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{CHANNEL_LABELS[ch]}</span>
                </button>
              );
            })}
          </div>

          {/* Messages Stream */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {currentMessages.length === 0 ? (
              <div className="h-full flex items-center justify-center text-center text-xs text-[#E8EFEA]/50 px-4">
                {activeChannel === 'MAFIA'
                  ? 'Vampir Mafiyasının gizli çatı. Yalnız Don və vampirlər görə bilər.'
                  : activeChannel === 'LOVERS'
                  ? 'Aşiqlərin gizli çatı. Yalnız iki aşiq görə bilər.'
                  : activeChannel === 'GHOST'
                  ? 'Ghost Chat. Ölən oyunçular burada danışır.'
                  : 'Gündüz müzakirə çatı. Fikirlərinizi paylaşın.'}
              </div>
            ) : (
              currentMessages.map((msg) => {
                const isMine = msg.senderId === me.id;
                if (msg.isSystem) {
                  return (
                    <div
                      key={msg.id}
                      className="text-center text-xs text-[#C6A45C]/90 py-1"
                    >
                      {msg.text}
                    </div>
                  );
                }
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                  >
                    <span className="text-[11px] text-[#E8EFEA]/55 mb-0.5 px-1">
                      {msg.senderName}
                    </span>
                    <div
                      className={`max-w-[85%] rounded-xl px-3.5 py-2 text-sm leading-relaxed break-words ${
                        isMine
                          ? 'bg-[#0B8F62] text-[#E8EFEA]'
                          : 'bg-[#101A18] border border-[#284C3F] text-[#E8EFEA]'
                      }`}
                    >
                      {msg.text}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Message Input */}
          <form
            onSubmit={handleChatSubmit}
            className="p-2.5 border-t border-[#284C3F]/70 bg-[#101A18]/90 flex items-center gap-2 shrink-0"
          >
            <input
              type="text"
              disabled={!canWriteInChannel}
              maxLength={500}
              value={chatDraft}
              onChange={(e) => setChatDraft(e.target.value)}
              placeholder={
                canWriteInChannel
                  ? `${CHANNEL_LABELS[activeChannel]} üçün mesaj yaz...`
                  : activeChannel === 'GENERAL' && gameView.phase === 'DAY' && me.isMistressSilenced
                  ? 'Təsir altında olduğunuz üçün bu tur ümumi çata yaza bilməzsiniz'
                  : activeChannel === 'GENERAL' && gameView.phase === 'NIGHT'
                  ? 'Gecə ümumi çat bağlıdır'
                  : !me.isAlive && activeChannel !== 'GHOST'
                  ? 'Ölən oyunçular burada yaza bilməz'
                  : 'Hazırda bu çatda yazmaq bağlıdır'
              }
              className="flex-1 h-11 px-3.5 rounded-xl bg-[#102D25]/60 border border-[#284C3F] text-sm text-[#E8EFEA] placeholder:text-[#E8EFEA]/40 disabled:opacity-50 focus:outline-none focus:border-[#0B8F62]"
            />
            <button
              type="submit"
              disabled={!canWriteInChannel || !chatDraft.trim()}
              aria-label="Mesaj göndər"
              className="h-11 w-11 rounded-xl bg-[#0B8F62] hover:bg-[#0B8F62]/90 disabled:opacity-40 flex items-center justify-center text-[#E8EFEA] shrink-0 transition-colors"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </section>

        {/* Right Column: Action Panel + Role Card */}
        <section
          className={`lg:col-span-4 space-y-5 ${
            mobileTab === 'action' || mobileTab === 'role' ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className={mobileTab === 'role' ? 'hidden lg:block' : 'block'}>
            {renderActionContent()}
          </div>
          <div className={mobileTab === 'action' ? 'hidden lg:block' : 'block'}>
            {renderRoleCard()}
          </div>
        </section>
      </main>

      {/* Mobile Bottom Navigation Bar (56px, within <=15% sticky cap) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-[#101A18]/95 backdrop-blur-md border-t border-[#284C3F] grid grid-cols-4 items-center">
        {(
          [
            ['chat', 'Çat', MessageSquare],
            ['action', 'Əməliyyat', needsActionBadge ? Vote : Moon],
            ['players', 'Oyunçular', Users],
            ['role', 'Rolum', Shield],
          ] as const
        ).map(([key, label, Icon]) => {
          const active = mobileTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setMobileTab(key)}
              className={`relative h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                active ? 'text-[#C6A45C]' : 'text-[#E8EFEA]/65'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{label}</span>
              {key === 'action' && needsActionBadge && (
                <span className="text-[9px] text-[#A83E46] font-bold leading-none">
                  • Seç
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
};
