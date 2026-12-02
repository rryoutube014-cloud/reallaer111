import { useCallback, useEffect, useRef, useState } from 'react';
import { ChatChannel, ClientGameView, HostSettings, RoleId } from './shared/types';
import { LandingView } from './components/LandingView';
import { LobbyView } from './components/LobbyView';
import { RoleRevealView } from './components/RoleRevealView';
import { GameWorkspace } from './components/GameWorkspace';
import { ResultsView } from './components/ResultsView';
import { HistoryView } from './components/HistoryView';
import { soundFx } from './utils/soundFx';
import { testConnection } from './firebase';
import {
  activateFirebaseRoom,
  enqueueFirebaseAction,
  joinFirebaseRoom,
  leaveFirebaseRoom,
  loadStoredSession,
  rejoinFirebaseRoom,
  restoreFirebaseSession,
  saveStoredSession,
  StoredSession,
  subscribePublicLandingState,
  subscribeToFirebaseRoom,
} from './services/firebaseGameService';

const EMPTY_GAME_VIEW: ClientGameView = {
  roomActive: false,
  activeRoomCount: 0,
  lowPlayerCloseAt: null,
  phase: 'INACTIVE',
  gameNumber: 0,
  roundNumber: 0,
  phaseEndsAt: null,
  serverNow: Date.now(),
  votingRound: 1,
  tiedCandidateIds: [],
  settings: {
    dayDurationSec: 120,
    nightDurationSec: 60,
    votingDurationSec: 45,
    tieRule: 'revote',
    revealRoleOnDeath: true,
    ghostChatEnabled: true,
    loverWinRule: 'coexist',
    preventConsecutiveDetective: true,
  },
  me: null,
  players: [],
  chats: { GENERAL: [], MAFIA: [], LOVERS: [], GHOST: [] },
  allowedChannels: [],
  privateNotices: [],
  eventLog: [],
  lastVoteTally: [],
  result: null,
  history: [],
};

function readInitialRoomCode(): string {
  try {
    const param = new URLSearchParams(window.location.search).get('room');
    return param ? param.trim().toUpperCase() : '';
  } catch {
    return '';
  }
}

export default function App() {
  const [gameView, setGameView] = useState<ClientGameView>(EMPTY_GAME_VIEW);
  const [initialRoomCode] = useState<string>(() => readInitialRoomCode());
  const [session, setSession] = useState<StoredSession | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);

  const prevPhaseRef = useRef<string>('INACTIVE');

  const clearErrorSoon = useCallback(() => {
    setTimeout(() => setErrorMsg(null), 5000);
  }, []);

  const applyNewState = useCallback((next: ClientGameView) => {
    if (typeof next.serverNow === 'number' && next.serverNow > 0) {
      setClockOffsetMs(next.serverNow - Date.now());
    }
    if (prevPhaseRef.current !== next.phase) {
      soundFx.playPhaseChange(next.phase);
      prevPhaseRef.current = next.phase;
    }
    setGameView(next);
  }, []);

  // Verify Firestore connection and restore active tab session if present
  useEffect(() => {
    let active = true;
    testConnection().then((ok) => {
      if (!ok && active) {
        setErrorMsg('Firebase Firestore bağlantısı qurulmadı. Şəbəkəni yoxlayın.');
        clearErrorSoon();
      }
    });

    const stored = loadStoredSession();
    if (stored) {
      restoreFirebaseSession(stored).then((restoredView) => {
        if (!active) return;
        if (restoredView) {
          setSession(stored);
          applyNewState(restoredView);
        } else {
          saveStoredSession(null);
        }
      });
    }

    return () => {
      active = false;
    };
  }, [applyNewState, clearErrorSoon]);

  // Real-time Firestore subscriptions (Landing public counts/history OR active room view)
  useEffect(() => {
    if (!session) {
      const unsub = subscribePublicLandingState(
        (view) => applyNewState(view),
        (msg) => {
          setErrorMsg(msg);
          clearErrorSoon();
        }
      );
      return () => unsub();
    }

    const unsubRoom = subscribeToFirebaseRoom(
      session,
      (nextView) => {
        applyNewState(nextView);
        if (!nextView.roomActive || !nextView.me || nextView.phase === 'INACTIVE') {
          setSession(null);
        }
      },
      (actionErr) => {
        setErrorMsg(actionErr);
        clearErrorSoon();
      }
    );

    return () => unsubRoom();
  }, [session, applyNewState, clearErrorSoon]);

  const sendAction = useCallback(
    async (type: string, payload: Record<string, unknown> = {}) => {
      setErrorMsg(null);
      if (!session) {
        setErrorMsg('Aktiv sessiya tapılmadı. Yenidən qoşulun.');
        clearErrorSoon();
        return;
      }
      try {
        await enqueueFirebaseAction(
          session.roomCode,
          session.playerId,
          session.sessionToken,
          type,
          payload
        );
      } catch {
        setErrorMsg('Əməliyyat göndərilmədi. İnternet bağlantısını yoxlayın.');
        clearErrorSoon();
      }
    },
    [session, clearErrorSoon]
  );

  const handleJoin = async (name: string, pin: string, roomCode?: string) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await joinFirebaseRoom(name, pin, roomCode);
      setSession(res.session);
      applyNewState(res.state);
      soundFx.playConfirm();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Qoşulmaq mümkün olmadı.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleActivateHost = async (
    name: string,
    pin: string,
    isModerator: boolean
  ) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await activateFirebaseRoom(name, pin, isModerator);
      setSession(res.session);
      applyNewState(res.state);
      soundFx.playConfirm();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Otaq aktivləşdirilmədi.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleRejoin = async (
    name: string,
    pin: string,
    reconnectCode: string,
    roomCode?: string
  ) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await rejoinFirebaseRoom(name, pin, reconnectCode, roomCode);
      setSession(res.session);
      applyNewState(res.state);
      soundFx.playConfirm();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Sessiya bərpa edilmədi.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleLeave = async () => {
    const activeSession = session;
    setSession(null);
    if (activeSession) {
      await leaveFirebaseRoom(activeSession);
    }
    setGameView((prev) => ({
      ...prev,
      me: null,
      roomCode: undefined,
      lowPlayerCloseAt: null,
      players: [],
      phase: 'INACTIVE',
    }));
  };

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    soundFx.enabled = next;
  };

  if (showHistory) {
    return (
      <HistoryView
        history={gameView.history}
        onBack={() => setShowHistory(false)}
      />
    );
  }

  // Not authenticated in active room -> Landing / Join View
  if (!gameView.me || !gameView.roomActive || gameView.phase === 'INACTIVE') {
    return (
      <LandingView
        gameView={gameView}
        initialRoomCode={initialRoomCode}
        errorMsg={errorMsg}
        loading={loading}
        onJoin={handleJoin}
        onRejoin={handleRejoin}
        onActivateHost={handleActivateHost}
        onOpenHistory={() => setShowHistory(true)}
      />
    );
  }

  if (gameView.phase === 'LOBBY') {
    return (
      <LobbyView
        gameView={gameView}
        clockOffsetMs={clockOffsetMs}
        errorMsg={errorMsg}
        onStartGame={() => sendAction('start_game')}
        onKickPlayer={(targetId) => sendAction('kick_player', { targetId })}
        onUpdateSettings={(
          patch: Partial<HostSettings> & { pin?: string; isModerator?: boolean }
        ) => sendAction('update_settings', patch)}
        onCloseRoom={() => sendAction('close_room')}
        onLeave={handleLeave}
        onOpenHistory={() => setShowHistory(true)}
      />
    );
  }

  if (gameView.phase === 'ROLE_REVEAL') {
    return (
      <RoleRevealView
        gameView={gameView}
        clockOffsetMs={clockOffsetMs}
        onReady={() => {
          soundFx.playConfirm();
          sendAction('ready_reveal');
        }}
        onHostAdvance={() => sendAction('advance_phase')}
      />
    );
  }

  if (gameView.phase === 'GAME_OVER') {
    return (
      <ResultsView
        gameView={gameView}
        onNewGame={() => sendAction('new_game')}
        onOpenHistory={() => setShowHistory(true)}
        onLeave={handleLeave}
      />
    );
  }

  return (
    <GameWorkspace
      gameView={gameView}
      clockOffsetMs={clockOffsetMs}
      errorMsg={errorMsg}
      soundEnabled={soundEnabled}
      onToggleSound={toggleSound}
      onSendChat={(channel: ChatChannel, text: string) =>
        sendAction('chat', { channel, text })
      }
      onSubmitNightAction={(
        targetId,
        secondTargetId,
        guessIsMafia,
        guessedRole?: RoleId,
        skip?: boolean
      ) => {
        soundFx.playConfirm();
        sendAction('night_action', {
          targetId,
          secondTargetId,
          guessIsMafia,
          guessedRole,
          skip,
        });
      }}
      onSubmitVote={(targetId) => {
        soundFx.playConfirm();
        sendAction('vote', { targetId });
      }}
      onSubmitHunterShot={(targetId) => {
        soundFx.playConfirm();
        sendAction('hunter_shot', { targetId });
      }}
      onHostAdvancePhase={() => sendAction('advance_phase')}
      onUpdateSettings={(patch) => sendAction('update_settings', patch)}
      onCloseRoom={() => sendAction('close_room')}
    />
  );
}
