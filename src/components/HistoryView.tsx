import React from 'react';
import { GameResultSummary, ROLE_DEFINITIONS } from '../shared/types';
import { ArrowLeft, Heart, Trophy } from 'lucide-react';

interface HistoryViewProps {
  history: GameResultSummary[];
  onBack: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({ history, onBack }) => {
  return (
    <div className="min-h-screen bg-[#101A18] text-[#E8EFEA] flex flex-col">
      <header className="sticky top-0 z-30 border-b border-[#284C3F]/70 bg-[#101A18]/90 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[40px] px-3 rounded-lg text-sm font-medium text-[#E8EFEA]/80 hover:text-[#E8EFEA] flex items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Geri Qayıt</span>
          </button>
          <span className="font-display text-base font-bold text-[#C6A45C]">
            Oyun Tarixçəsi
          </span>
          <div className="w-20" />
        </div>
      </header>

      <main className="max-w-5xl mx-auto w-full px-4 sm:px-6 py-8 space-y-5">
        {history.length === 0 ? (
          <div className="rounded-2xl border border-[#284C3F] bg-[#102D25]/40 p-10 text-center space-y-2">
            <Trophy className="w-8 h-8 text-[#C6A45C]/60 mx-auto" />
            <h2 className="font-display text-lg font-semibold text-[#E8EFEA]">
              Hələ Bitmiş Oyun Yoxdur
            </h2>
            <p className="text-sm text-[#E8EFEA]/65">
              İlk oyun başa çatdıqda nəticələr və rol açıqlamaları burada saxlanılacaq.
            </p>
          </div>
        ) : (
          history.map((item) => (
            <article
              key={`${item.gameNumber}-${item.endedAt}`}
              className="rounded-2xl border border-[#284C3F] bg-[#102D25]/55 p-5 sm:p-6 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#284C3F]/60 pb-3">
                <div className="space-y-0.5">
                  <p className="text-xs text-[#E8EFEA]/60 font-mono tabular-nums">
                    Oyun #{item.gameNumber} · {new Date(item.endedAt).toLocaleString('az-AZ')}
                  </p>
                  <h3 className="font-display text-lg font-bold text-[#C6A45C]">
                    Qalib: {item.winningTeams.join(' + ')}
                  </h3>
                </div>
                <p className="text-xs text-[#E8EFEA]/80">{item.reasonText}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                {item.players.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-lg border border-[#284C3F]/70 bg-[#101A18]/70 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#E8EFEA] truncate flex items-center gap-1.5">
                        <span>{p.name}</span>
                        {p.isLover && <Heart className="w-3 h-3 text-[#C6A45C] shrink-0" />}
                      </p>
                      <p className="text-[#E8EFEA]/60">
                        {ROLE_DEFINITIONS[p.role]?.name ?? p.role}
                      </p>
                    </div>
                    <span
                      className={`font-medium shrink-0 ${
                        p.isAlive ? 'text-[#0B8F62]' : 'text-[#A83E46]'
                      }`}
                    >
                      {p.isAlive ? 'Sağ' : 'Ölü'}
                    </span>
                  </div>
                ))}
              </div>
            </article>
          ))
        )}
      </main>
    </div>
  );
};
