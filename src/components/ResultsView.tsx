import React from 'react';
import { ClientGameView, ROLE_DEFINITIONS } from '../shared/types';
import { RoleVisual } from './RoleVisual';
import { Heart, History, RotateCcw, Trophy } from 'lucide-react';

interface ResultsViewProps {
  gameView: ClientGameView;
  onNewGame: () => void;
  onOpenHistory: () => void;
  onLeave: () => void;
}

export const ResultsView: React.FC<ResultsViewProps> = ({
  gameView,
  onNewGame,
  onOpenHistory,
  onLeave,
}) => {
  const result = gameView.result;
  const isHost = Boolean(gameView.me?.isHost);
  if (!result) return null;

  return (
    <div className="min-h-screen bg-[#101A18] text-[#E8EFEA] px-4 py-8">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Victory Banner */}
        <div className="rounded-2xl border border-[#C6A45C]/50 bg-gradient-to-b from-[#102D25] to-[#101A18] p-6 sm:p-8 text-center space-y-4">
          <Trophy className="w-10 h-10 text-[#C6A45C] mx-auto" />
          <p className="text-xs font-mono tabular-nums text-[#E8EFEA]/65">
            Oyun #{result.gameNumber} Başa Çatdı
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#C6A45C] [text-wrap:balance]">
            Qalib: {result.winningTeams.join(' · ')}
          </h1>
          <p className="text-sm sm:text-base text-[#E8EFEA]/85 max-w-2xl mx-auto">
            {result.reasonText}
          </p>

          {(result.loversWon || result.erosWon || result.gamblerWon || result.falciWon) && (
            <div className="pt-2 flex flex-wrap items-center justify-center gap-4 text-xs text-[#C6A45C]">
              {result.loversWon && <span>Aşiqlər Xüsusi Qələbə Qazandı</span>}
              {result.erosWon && <span>· Eros Öz Hədəfinə Çatdı</span>}
              {result.gamblerWon && <span>· Qumarbaz Donu Tapdı</span>}
              {result.falciWon && <span>· Falçı Son 2-yə Qalaraq Qalib Gəldi</span>}
            </div>
          )}

          <div className="pt-4 flex flex-wrap items-center justify-center gap-3">
            {isHost ? (
              <button
                type="button"
                onClick={onNewGame}
                className="min-h-[44px] px-6 rounded-xl bg-[#0B8F62] hover:bg-[#0B8F62]/90 text-sm font-semibold text-[#E8EFEA] flex items-center gap-2 transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Yeni Oyun Başlat (New Game)</span>
              </button>
            ) : (
              <span className="text-xs text-[#E8EFEA]/65 px-4 py-2">
                Host &ldquo;New Game&rdquo; düyməsini basdıqda eyni otaqda yeni oyun başlayacaq.
              </span>
            )}
            <button
              type="button"
              onClick={onOpenHistory}
              className="min-h-[44px] px-4 rounded-xl border border-[#284C3F] hover:border-[#C6A45C]/50 text-xs font-semibold text-[#E8EFEA]/85 flex items-center gap-2 transition-colors"
            >
              <History className="w-4 h-4 text-[#C6A45C]" />
              <span>Tarixçə</span>
            </button>
            <button
              type="button"
              onClick={onLeave}
              className="min-h-[44px] px-4 rounded-xl border border-[#284C3F] text-xs font-semibold text-[#E8EFEA]/65 hover:text-[#A83E46] transition-colors"
            >
              Otaqdan Çıx
            </button>
          </div>
        </div>

        {/* Full Role Cast Reveal */}
        <section className="space-y-4">
          <h2 className="font-display text-xl font-bold text-[#E8EFEA]">
            Bütün Rolların Açıqlanması
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {result.players.map((p) => {
              const def = ROLE_DEFINITIONS[p.role];
              return (
                <div
                  key={p.id}
                  className="rounded-xl border border-[#284C3F] bg-[#102D25]/60 p-4 flex items-center gap-3.5"
                >
                  <RoleVisual role={p.role} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[#E8EFEA] truncate flex items-center gap-1.5">
                      <span>{p.name}</span>
                      {p.isLover && (
                        <Heart className="w-3.5 h-3.5 text-[#C6A45C] shrink-0" />
                      )}
                    </p>
                    <p className="text-xs text-[#C6A45C]">
                      {def.name} · {def.teamLabel}
                    </p>
                    {p.gamblerAttempts !== undefined && (
                      <p className="text-xs font-mono tabular-nums text-[#E8EFEA]/70">
                        Qumarbaz: {p.gamblerFoundDon ? 'Donu tapdı' : `${p.gamblerAttempts}/3 cəhd`}
                      </p>
                    )}
                  </div>
                  <span
                    className={`text-xs font-semibold shrink-0 ${
                      p.isAlive ? 'text-[#0B8F62]' : 'text-[#A83E46]'
                    }`}
                  >
                    {p.isAlive ? 'Sağ' : 'Ölü'}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
