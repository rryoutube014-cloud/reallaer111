import React, { useEffect, useState } from 'react';
import { ClientGameView, ROLE_DEFINITIONS } from '../shared/types';
import { RoleVisual } from './RoleVisual';
import { CheckCircle2, Eye, EyeOff } from 'lucide-react';

interface RoleRevealViewProps {
  gameView: ClientGameView;
  clockOffsetMs?: number;
  onReady: () => void;
  onHostAdvance: () => void;
}

export const RoleRevealView: React.FC<RoleRevealViewProps> = ({
  gameView,
  clockOffsetMs = 0,
  onReady,
  onHostAdvance,
}) => {
  const [hidden, setHidden] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(15);

  useEffect(() => {
    const tick = () => {
      if (!gameView.phaseEndsAt) return;
      const diff = Math.max(
        0,
        Math.ceil((gameView.phaseEndsAt - (Date.now() + clockOffsetMs)) / 1000)
      );
      setSecondsLeft(diff);
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [gameView.phaseEndsAt, clockOffsetMs]);

  const me = gameView.me;
  if (!me) return null;

  const roleDef = me.role ? ROLE_DEFINITIONS[me.role] : null;
  const mafiaTeammates = gameView.players.filter((p) => p.isKnownMafiaTeammate);

  return (
    <div className="min-h-screen bg-[#101A18] text-[#E8EFEA] flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-lg rounded-2xl border border-[#C6A45C]/40 bg-[#102D25]/90 p-6 sm:p-8 space-y-6 text-center">
        <div className="flex items-center justify-between text-xs text-[#E8EFEA]/65">
          <span>Oyun #{gameView.gameNumber} · Gizli Rol Təyinatı</span>
          <span className="font-mono tabular-nums text-[#C6A45C] font-semibold">
            {secondsLeft}s
          </span>
        </div>

        {me.isModerator ? (
          <div className="space-y-4 py-6">
            <h1 className="font-display text-2xl font-bold text-[#C6A45C]">
              Moderator Rejimi Aktivdir
            </h1>
            <p className="text-sm text-[#E8EFEA]/80">
              Siz bu oyunda gizli rol almadınız. Bütün mərhələləri və oyunçuların
              rollarını kənardan izləyə bilərsiniz.
            </p>
          </div>
        ) : roleDef ? (
          <>
            {!hidden ? (
              <div className="space-y-5 flex flex-col items-center">
                <RoleVisual role={roleDef.id} size="lg" />
                <div className="space-y-1.5">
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
                  <h1 className="font-display text-3xl font-bold text-[#E8EFEA]">
                    {roleDef.name}
                  </h1>
                </div>

                <p className="text-sm text-[#E8EFEA]/85 leading-relaxed max-w-md">
                  {roleDef.fullDescription}
                </p>

                {mafiaTeammates.length > 0 && (
                  <div className="w-full rounded-xl border border-[#A83E46]/45 bg-[#101A18]/80 p-3.5 text-left space-y-1">
                    <p className="text-xs font-semibold text-[#A83E46]">
                      Vampir Mafiyası Komanda Yoldaşların
                    </p>
                    <p className="text-sm text-[#E8EFEA]">
                      {mafiaTeammates
                        .map(
                          (m) =>
                            `${m.name}${m.revealedRole === 'DON' ? ' (Don)' : ''}`
                        )
                        .join(' · ')}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="py-12 space-y-2">
                <p className="font-display text-xl font-semibold text-[#C6A45C]">
                  Rol Kartı Gizlədildi
                </p>
                <p className="text-xs text-[#E8EFEA]/65">
                  Yanınızdakıların görməməsi üçün kart bağlıdır.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setHidden(!hidden)}
              className="w-full h-11 rounded-xl border border-[#284C3F] bg-[#101A18]/60 hover:bg-[#101A18] text-xs font-medium text-[#E8EFEA]/80 flex items-center justify-center gap-2 transition-colors"
            >
              {hidden ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              <span>{hidden ? 'Rolumu Göstər' : 'Ekranı Gizlət'}</span>
            </button>
          </>
        ) : null}

        <div className="space-y-2.5 pt-2">
          {!me.isModerator && (
            <button
              type="button"
              disabled={confirmed}
              onClick={() => {
                setConfirmed(true);
                onReady();
              }}
              className="w-full h-12 rounded-xl bg-[#0B8F62] hover:bg-[#0B8F62]/90 disabled:opacity-60 text-sm font-semibold text-[#E8EFEA] flex items-center justify-center gap-2 transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{confirmed ? 'Digər oyunçular gözlənilir...' : 'Rolumu Öyrəndim, Hazıram'}</span>
            </button>
          )}

          {me.isHost && (
            <button
              type="button"
              onClick={onHostAdvance}
              className="w-full h-10 rounded-xl border border-[#C6A45C]/45 text-xs font-semibold text-[#C6A45C] hover:bg-[#C6A45C]/10 transition-colors"
            >
              Host: 1-ci Gecəyə Keç
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
