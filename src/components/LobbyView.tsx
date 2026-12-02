import React, { useEffect, useState } from 'react';
import { ClientGameView, HostSettings } from '../shared/types';
import { HostSettingsPanel } from './HostSettingsPanel';
import {
  AlertTriangle,
  Check,
  Copy,
  Crown,
  History,
  LogOut,
  Play,
  Shield,
  Sliders,
  UserMinus,
  Users,
} from 'lucide-react';

interface LobbyViewProps {
  gameView: ClientGameView;
  clockOffsetMs?: number;
  errorMsg: string | null;
  onStartGame: () => void;
  onKickPlayer: (targetId: string) => void;
  onUpdateSettings: (patch: Partial<HostSettings> & { pin?: string; isModerator?: boolean }) => void;
  onCloseRoom: () => void;
  onLeave: () => void;
  onOpenHistory: () => void;
}

function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const LobbyView: React.FC<LobbyViewProps> = ({
  gameView,
  clockOffsetMs = 0,
  errorMsg,
  onStartGame,
  onKickPlayer,
  onUpdateSettings,
  onCloseRoom,
  onLeave,
  onOpenHistory,
}) => {
  const [copied, setCopied] = useState(false);
  const [showMobileSettings, setShowMobileSettings] = useState(false);
  const [lowPlayerSecondsLeft, setLowPlayerSecondsLeft] = useState<number | null>(null);
  const me = gameView.me;
  const isHost = Boolean(me?.isHost);
  const participants = gameView.players.filter((p) => !p.isModerator);
  const canStart = participants.length >= 7 && participants.length <= 12;

  useEffect(() => {
    const closeAt = gameView.lowPlayerCloseAt;
    if (!closeAt) {
      setLowPlayerSecondsLeft(null);
      return;
    }
    const update = () => {
      const remaining = Math.max(0, Math.ceil((closeAt - (Date.now() + clockOffsetMs)) / 1000));
      setLowPlayerSecondsLeft(remaining);
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [gameView.lowPlayerCloseAt, clockOffsetMs]);

  const copyInvite = async () => {
    const roomQuery = gameView.roomCode ? `?room=${encodeURIComponent(gameView.roomCode)}` : '';
    const inviteUrl = `${window.location.origin}${roomQuery}`;
    const details = [
      'NIGHTFALL — Kölgələr Kəndi otağına qoşul!',
      `Link: ${inviteUrl}`,
      gameView.roomCode ? `Otaq Kodu: ${gameView.roomCode}` : '',
      gameView.hostPin ? `PIN: ${gameView.hostPin}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(details);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked in some contexts
    }
  };

  return (
    <div className="min-h-screen bg-[#101A18] text-[#E8EFEA] flex flex-col">
      {/* Compact Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#284C3F]/70 bg-[#101A18]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-display text-lg font-bold text-[#C6A45C] whitespace-nowrap">
              NIGHTFALL
            </span>
            <span className="text-xs text-[#E8EFEA]/60 hidden sm:inline whitespace-nowrap">
              · Gözləmə Otağı
            </span>
            {gameView.roomCode && (
              <span className="text-xs font-mono tabular-nums text-[#C6A45C] bg-[#102D25] border border-[#284C3F] px-2 py-0.5 rounded-md whitespace-nowrap">
                {gameView.roomCode}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenHistory}
              className="min-h-[40px] px-3 rounded-lg border border-[#284C3F] text-xs font-medium text-[#E8EFEA]/80 hover:text-[#E8EFEA] flex items-center gap-1.5 whitespace-nowrap"
            >
              <History className="w-3.5 h-3.5 text-[#C6A45C]" />
              <span className="hidden sm:inline">Tarixçə</span>
            </button>

            {isHost && (
              <button
                type="button"
                onClick={() => setShowMobileSettings(!showMobileSettings)}
                className="lg:hidden min-h-[40px] px-3 rounded-lg border border-[#284C3F] text-xs font-medium text-[#C6A45C] flex items-center gap-1.5 whitespace-nowrap"
              >
                <Sliders className="w-3.5 h-3.5" />
                Ayarlar
              </button>
            )}

            <button
              type="button"
              onClick={onLeave}
              className="min-h-[40px] px-3 rounded-lg border border-[#284C3F] text-xs font-medium text-[#E8EFEA]/75 hover:text-[#A83E46] flex items-center gap-1.5 whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Çıx</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto w-full flex-1 px-4 sm:px-6 py-6 sm:py-8 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Invite & Player Roster */}
        <div className="lg:col-span-7 space-y-6">
          {/* Invite Banner */}
          <div className="rounded-2xl border border-[#284C3F] bg-[#102D25]/75 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-medium text-[#C6A45C]">
                Şəxsi Otaq · Yalnız Dəvətlilər Üçün
              </p>
              <h1 className="font-display text-2xl font-bold text-[#E8EFEA]">
                Kölgələr Kəndi Hazırlaşır
              </h1>
              <p className="text-xs text-[#E8EFEA]/70">
                Başlamaq üçün minimum <span className="font-mono tabular-nums text-[#E8EFEA]">7</span>, maksimum{' '}
                <span className="font-mono tabular-nums text-[#E8EFEA]">12</span> oyunçu lazımdır.
                {gameView.roomCode && (
                  <>
                    {' '}· Otaq Kodu:{' '}
                    <span className="font-mono tabular-nums font-bold text-[#E8EFEA]">
                      {gameView.roomCode}
                    </span>
                  </>
                )}
                {gameView.hostPin && (
                  <>
                    {' '}· Otaq PIN:{' '}
                    <span className="font-mono tabular-nums font-bold text-[#C6A45C]">
                      {gameView.hostPin}
                    </span>
                  </>
                )}
              </p>
              {me?.reconnectCode && (
                <p className="text-xs text-[#E8EFEA]/70">
                  Şəxsi Bərpa Kodun:{' '}
                  <span className="font-mono tabular-nums font-bold text-[#0B8F62]">
                    {me.reconnectCode}
                  </span>{' '}
                  <span className="text-[#E8EFEA]/50">
                    (bağlantı kəsilsə qayıtmaq üçün saxla)
                  </span>
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={copyInvite}
              className="min-h-[44px] px-4 rounded-xl bg-[#101A18] border border-[#C6A45C]/50 hover:border-[#C6A45C] text-xs font-semibold text-[#C6A45C] flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
            >
              {copied ? <Check className="w-4 h-4 text-[#0B8F62]" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Link Kopyalandı' : 'Dəvət Linkini Kopyala'}</span>
            </button>
          </div>

          {lowPlayerSecondsLeft !== null && (
            <div className="rounded-xl border border-[#C6A45C]/50 bg-[#C6A45C]/10 px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-[#E8EFEA]/90 leading-relaxed">
                <AlertTriangle className="w-4 h-4 text-[#C6A45C] shrink-0 mt-0.5" />
                <span>
                  Otaqda 4-dən çox oyunçu yoxdur (hazırda {participants.length}/4).
                  5-ci oyunçu qoşulmasa otaq avtomatik bağlanacaq.
                </span>
              </div>
              <span className="font-mono tabular-nums text-sm font-bold text-[#C6A45C] shrink-0">
                {formatCountdown(lowPlayerSecondsLeft)}
              </span>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-[#A83E46]/70 bg-[#A83E46]/15 px-4 py-3 text-sm text-[#E8EFEA]">
              {errorMsg}
            </div>
          )}

          {/* Player Roster */}
          <div className="rounded-2xl border border-[#284C3F] bg-[#102D25]/45 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#284C3F]/70 pb-3">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#0B8F62]" />
                <h2 className="font-display text-lg font-semibold text-[#E8EFEA]">
                  Qoşulan Oyunçular
                </h2>
              </div>
              <span className="font-mono tabular-nums text-sm font-semibold text-[#C6A45C]">
                {participants.length} / 12
              </span>
            </div>

            <div className="divide-y divide-[#284C3F]/50">
              {gameView.players.map((p, index) => (
                <div
                  key={p.id}
                  className="py-3 flex items-center justify-between gap-3 min-h-[52px]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-[#101A18] border border-[#284C3F] flex items-center justify-center text-xs font-mono tabular-nums text-[#E8EFEA]/70 shrink-0">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#E8EFEA] truncate flex items-center gap-2">
                        <span>{p.name}</span>
                        {p.id === me?.id && (
                          <span className="text-xs font-normal text-[#0B8F62]">(Sən)</span>
                        )}
                      </p>
                      <p className="text-xs text-[#E8EFEA]/55">
                        {p.isHost ? 'Host' : 'Oyunçu'}
                        {p.isModerator ? ' · Moderator Rejimi' : ''}
                        {' · '}
                        {p.connected ? 'Onlayn' : 'Əlaqə gözlənilir'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {p.isHost && (
                      <span title="Host" className="text-[#C6A45C]">
                        {p.isModerator ? (
                          <Shield className="w-4 h-4" />
                        ) : (
                          <Crown className="w-4 h-4" />
                        )}
                      </span>
                    )}
                    {isHost && !p.isHost && (
                      <button
                        type="button"
                        onClick={() => onKickPlayer(p.id)}
                        className="min-h-[40px] px-3 rounded-lg border border-[#A83E46]/40 text-xs text-[#A83E46] hover:bg-[#A83E46]/15 flex items-center gap-1 transition-colors"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Çıxar</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Start Game Action */}
            {isHost ? (
              <div className="pt-3 border-t border-[#284C3F]/70 space-y-2">
                <button
                  type="button"
                  disabled={!canStart}
                  onClick={onStartGame}
                  className="w-full min-h-[48px] py-2.5 px-4 rounded-xl bg-[#0B8F62] hover:bg-[#0B8F62]/90 disabled:opacity-40 text-sm font-semibold text-[#E8EFEA] flex items-center justify-center gap-2 text-center leading-snug transition-colors"
                >
                  <Play className="w-4 h-4 shrink-0" />
                  <span>
                    {canStart
                      ? `Oyunu Başlat (${participants.length} Oyunçu)`
                      : `Oyunu Başlatmaq Üçün Daha ${Math.max(0, 7 - participants.length)} Oyunçu Lazımdır`}
                  </span>
                </button>
              </div>
            ) : (
              <div className="pt-3 border-t border-[#284C3F]/70 text-center text-xs text-[#E8EFEA]/65">
                Host oyunu başlatdıqda gizli rolunuz avtomatik açılacaq.
              </div>
            )}
          </div>
        </div>

        {/* Right: Host Settings or Current Room Rules Summary */}
        <div className={`lg:col-span-5 ${showMobileSettings ? 'block' : 'hidden lg:block'}`}>
          {isHost ? (
            <HostSettingsPanel
              settings={gameView.settings}
              currentPin={gameView.hostPin}
              isModerator={Boolean(me?.isModerator)}
              canEditStructural={true}
              onSaveSettings={onUpdateSettings}
              onCloseRoom={onCloseRoom}
              onClosePanel={() => setShowMobileSettings(false)}
            />
          ) : (
            <div className="rounded-xl border border-[#284C3F] bg-[#102D25]/60 p-5 space-y-4">
              <h3 className="font-display text-base font-semibold text-[#C6A45C] border-b border-[#284C3F]/70 pb-3">
                Aktiv Otaq Qaydaları
              </h3>
              <dl className="space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <dt className="text-[#E8EFEA]/65">Gündüz müddəti</dt>
                  <dd className="font-mono tabular-nums">{gameView.settings.dayDurationSec} san</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#E8EFEA]/65">Gecə müddəti</dt>
                  <dd className="font-mono tabular-nums">{gameView.settings.nightDurationSec} san</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#E8EFEA]/65">Səsvermə müddəti</dt>
                  <dd className="font-mono tabular-nums">{gameView.settings.votingDurationSec} san</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#E8EFEA]/65">Heç-heçə qaydası</dt>
                  <dd>
                    {gameView.settings.tieRule === 'revote'
                      ? '2-ci tur səsvermə'
                      : 'Heç kim asılmır'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#E8EFEA]/65">Öləndə rol açıqlanması</dt>
                  <dd>{gameView.settings.revealRoleOnDeath ? 'Açıq' : 'Gizli'}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#E8EFEA]/65">Ghost Chat</dt>
                  <dd>{gameView.settings.ghostChatEnabled ? 'Aktiv' : 'Bağlı'}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#E8EFEA]/65">Aşiq qələbəsi</dt>
                  <dd>
                    {gameView.settings.loverWinRule === 'coexist'
                      ? 'Müştərək Xüsusi'
                      : 'Yalnız Aşiqlər Finalı'}
                  </dd>
                </div>
              </dl>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
