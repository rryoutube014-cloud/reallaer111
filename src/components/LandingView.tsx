import React, { useEffect, useState } from 'react';
import { ClientGameView, ROLE_DEFINITIONS, RoleId } from '../shared/types';
import { RoleVisual } from './RoleVisual';
import { ArrowRight, KeyRound, RotateCcw, Shield, UserPlus, Users } from 'lucide-react';

interface LandingViewProps {
  gameView: ClientGameView;
  initialRoomCode?: string;
  errorMsg: string | null;
  loading: boolean;
  onJoin: (name: string, pin: string, roomCode?: string) => void;
  onRejoin: (name: string, pin: string, reconnectCode: string, roomCode?: string) => void;
  onActivateHost: (name: string, pin: string, isModerator: boolean) => void;
  onOpenHistory: () => void;
}

const ROLE_ORDER: RoleId[] = [
  'DON',
  'VAMPIR',
  'DETEKTIV',
  'HEKIM',
  'CASUS',
  'KAHIN',
  'OVCU',
  'MESUQE',
  'FALCI',
  'EROS',
  'QUMARBAZ',
  'KENDLI',
];

export const LandingView: React.FC<LandingViewProps> = ({
  gameView,
  initialRoomCode = '',
  errorMsg,
  loading,
  onJoin,
  onRejoin,
  onActivateHost,
  onOpenHistory,
}) => {
  const [mode, setMode] = useState<'join' | 'host'>(
    initialRoomCode || gameView.activeRoomCount > 0 ? 'join' : 'host'
  );
  const [userPickedMode, setUserPickedMode] = useState(Boolean(initialRoomCode));
  const [isRejoinMode, setIsRejoinMode] = useState(false);
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [roomCode, setRoomCode] = useState(initialRoomCode);
  const [reconnectCode, setReconnectCode] = useState('');
  const [isModerator, setIsModerator] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [factionFilter, setFactionFilter] = useState<'ALL' | 'KENDLILER' | 'VAMPIR_MAFIYASI' | 'TEREFSIZLER'>('ALL');

  // Default to Join when an active room exists until user explicitly switches tabs
  useEffect(() => {
    if (!userPickedMode) {
      setMode(initialRoomCode || gameView.activeRoomCount > 0 ? 'join' : 'host');
    }
    if (gameView.activeRoomCount === 0) {
      setIsRejoinMode(false);
    }
  }, [gameView.activeRoomCount, initialRoomCode, userPickedMode]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = roomCode.trim().toUpperCase() || undefined;
    if (mode === 'join') {
      if (isRejoinMode) {
        onRejoin(name, pin, reconnectCode, cleanCode);
      } else {
        onJoin(name, pin, cleanCode);
      }
    } else {
      onActivateHost(name, pin, isModerator);
    }
  };

  const filteredRoles = ROLE_ORDER.filter((r) => {
    if (factionFilter === 'ALL') return true;
    return ROLE_DEFINITIONS[r].team === factionFilter;
  });

  return (
    <div className="min-h-screen bg-[#101A18] text-[#E8EFEA] flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-[#284C3F]/70 bg-[#101A18]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-wider text-[#C6A45C] whitespace-nowrap shrink-0"
          >
            NIGHTFALL
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#E8EFEA]/75">
            <a
              href="#join-panel"
              className="hover:text-[#E8EFEA] transition-colors whitespace-nowrap shrink-0"
            >
              Otaq
            </a>
            <a
              href="#roles-codex"
              className="hover:text-[#E8EFEA] transition-colors whitespace-nowrap shrink-0"
            >
              Rollar
            </a>
            <a
              href="#rules-summary"
              className="hover:text-[#E8EFEA] transition-colors whitespace-nowrap shrink-0"
            >
              Qaydalar
            </a>
            <button
              type="button"
              onClick={onOpenHistory}
              className="hover:text-[#E8EFEA] transition-colors whitespace-nowrap shrink-0"
            >
              Oyun Tarixçəsi
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <a
              href="#join-panel"
              className="px-4 py-2 min-h-[40px] flex items-center justify-center rounded-lg bg-[#0B8F62] hover:bg-[#0B8F62]/90 text-xs font-semibold text-[#E8EFEA] whitespace-nowrap shrink-0 transition-colors"
            >
              Oyuna Qoşul
            </a>
          </div>
        </div>
      </header>

      {/* Atmospheric Hero + Join / Activate Split */}
      <section id="top" className="relative overflow-hidden border-b border-[#284C3F]/60">
        {!heroImgFailed ? (
          <img
            src="/src/assets/images/nightfall_village_hero_1796225018965.jpg"
            alt="Kölgələr Kəndi"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-35"
          />
        ) : (
          <div
            className="absolute inset-0 bg-gradient-to-b from-[#102D25] via-[#101A18] to-[#101A18]"
            aria-hidden="true"
          />
        )}
        <div
          className="absolute inset-0 bg-gradient-to-b from-[#101A18]/65 via-[#101A18]/80 to-[#101A18]"
          aria-hidden="true"
        />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          {/* Left Hero Copy */}
          <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
            <p className="text-xs font-medium tracking-wide text-[#C6A45C]">
              7–12 Oyunçu · Real Vaxt · Gizli Rollar · Hesabsız Giriş
            </p>
            <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-[#E8EFEA] leading-tight max-w-2xl [text-wrap:balance]">
              Kölgələr Kəndi: Gecənin Pərdəsi Altında Kimlər Gizlənir?
            </h1>
            <p className="text-base text-[#E8EFEA]/80 max-w-xl leading-relaxed">
              Vampir Mafiyası kəndi ələ keçirməyə çalışarkən Detektiv, Həkim, Casus,
              Kahin və Ovçu kəndi qorumağa çalışır. Erosun seçdiyi iki aşiq və
              Qumarbaz isə öz taleyini yazır.
            </p>

            {/* Unboxed Clean Telemetry Strip */}
            <div className="pt-2 grid grid-cols-3 gap-4 max-w-lg border-t border-[#284C3F]/70">
              <div className="pt-3">
                <div className="text-xl font-mono tabular-nums font-semibold text-[#C6A45C]">
                  {gameView.activeRoomCount}
                </div>
                <div className="text-xs text-[#E8EFEA]/65 mt-0.5">Aktiv Otaqlar</div>
              </div>
              <div className="pt-3">
                <div className="text-xl font-mono tabular-nums font-semibold text-[#E8EFEA]">
                  12 Rol
                </div>
                <div className="text-xs text-[#E8EFEA]/65 mt-0.5">3 Komanda</div>
              </div>
              <div className="pt-3">
                <div className="text-xl font-mono tabular-nums font-semibold text-[#0B8F62]">
                  {gameView.history.length}
                </div>
                <div className="text-xs text-[#E8EFEA]/65 mt-0.5">Oyun Tarixçəsi</div>
              </div>
            </div>
          </div>

          {/* Right Join / Host Activate Card */}
          <div id="join-panel" className="lg:col-span-5 flex flex-col justify-center">
            <div className="rounded-2xl border border-[#284C3F] bg-[#102D25]/90 backdrop-blur-md p-6 sm:p-7 space-y-5">
              {/* Segmented Mode Switch */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#101A18] border border-[#284C3F]/70">
                <button
                  type="button"
                  onClick={() => {
                    setUserPickedMode(true);
                    setMode('join');
                  }}
                  className={`min-h-[44px] px-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                    mode === 'join'
                      ? 'bg-[#0B8F62] text-[#E8EFEA]'
                      : 'text-[#E8EFEA]/70 hover:text-[#E8EFEA]'
                  }`}
                >
                  <UserPlus className="w-4 h-4 shrink-0" />
                  <span>Oyuna Qoşul</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUserPickedMode(true);
                    setMode('host');
                  }}
                  className={`min-h-[44px] px-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                    mode === 'host'
                      ? 'bg-[#C6A45C] text-[#101A18]'
                      : 'text-[#E8EFEA]/70 hover:text-[#E8EFEA]'
                  }`}
                >
                  <Shield className="w-4 h-4 shrink-0" />
                  <span>Host Aktivləşdir</span>
                </button>
              </div>

              {mode === 'join' && gameView.activeRoomCount === 0 && (
                <div className="rounded-xl border border-[#C6A45C]/35 bg-[#101A18]/70 p-3.5 text-xs text-[#C6A45C] leading-relaxed">
                  Hazırda aktiv otaq yoxdur. Host əvvəlcə &ldquo;Host Aktivləşdir&rdquo;
                  bölməsindən PIN təyin edərək yeni otaq açmalıdır.
                </div>
              )}

              {mode === 'host' && (
                <div className="rounded-xl border border-[#0B8F62]/40 bg-[#101A18]/70 p-3.5 text-xs text-[#E8EFEA]/80 leading-relaxed">
                  {gameView.activeRoomCount > 0
                    ? `Hazırda ${gameView.activeRoomCount} aktiv otaq var. Yeni şəxsi otaq yarada bilərsiniz. `
                    : ''}
                  Qeyd: Otaqda oyunçu sayı 4-dən çox olmasa, 5 dəqiqə ərzində avtomatik bağlanır.
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#E8EFEA]/80 mb-1.5">
                    Oyunçu Adınız
                  </label>
                  <div className="relative">
                    <Users className="w-4 h-4 text-[#C6A45C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={24}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Məs: Murad"
                      className="w-full h-12 pl-10 pr-4 rounded-xl bg-[#101A18] border border-[#284C3F] text-sm text-[#E8EFEA] placeholder:text-[#E8EFEA]/35 focus:outline-none focus:border-[#0B8F62]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#E8EFEA]/80 mb-1.5">
                    {mode === 'host' ? 'Yeni Otaq PIN Kodu (4–8 rəqəm)' : 'Otaq PIN Kodu'}
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-[#C6A45C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      minLength={4}
                      maxLength={8}
                      value={pin}
                      onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                      placeholder={mode === 'host' ? '4729' : 'Hostdan aldığınız PIN'}
                      className="w-full h-12 pl-10 pr-4 rounded-xl bg-[#101A18] border border-[#284C3F] text-sm font-mono tabular-nums tracking-widest text-[#E8EFEA] placeholder:text-[#E8EFEA]/35 placeholder:tracking-normal focus:outline-none focus:border-[#0B8F62]"
                    />
                  </div>
                </div>

                {mode === 'join' && (
                  <div>
                    <label className="block text-xs font-medium text-[#E8EFEA]/80 mb-1.5">
                      Otaq Kodu {gameView.activeRoomCount > 1 ? '(çoxlu otaq üçün)' : '(istəyə bağlı)'}
                    </label>
                    <input
                      type="text"
                      maxLength={8}
                      value={roomCode}
                      onChange={(e) => setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                      placeholder="Məs: X7K2M (dəvət linkində göstərilir)"
                      className="w-full h-12 px-4 rounded-xl bg-[#101A18] border border-[#284C3F] text-sm font-mono tracking-widest uppercase text-[#C6A45C] placeholder:text-[#E8EFEA]/35 placeholder:tracking-normal focus:outline-none focus:border-[#0B8F62]"
                    />
                  </div>
                )}

                {mode === 'join' && gameView.activeRoomCount > 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#E8EFEA]/65">
                        {isRejoinMode
                          ? 'Əvvəlki rolunuza qayıtmaq üçün bərpa kodunu daxil edin'
                          : 'Yeni qoşulursunuz? Ad və PIN yazın'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsRejoinMode(!isRejoinMode)}
                        className="text-[#C6A45C] hover:underline font-medium flex items-center gap-1 whitespace-nowrap shrink-0"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>{isRejoinMode ? 'Yeni giriş' : 'Bərpa et'}</span>
                      </button>
                    </div>

                    {isRejoinMode && (
                      <div>
                        <label className="block text-xs font-medium text-[#E8EFEA]/80 mb-1.5">
                          Şəxsi Bərpa Kodu (4 simvol)
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={6}
                          value={reconnectCode}
                          onChange={(e) => setReconnectCode(e.target.value.toUpperCase())}
                          placeholder="Məs: A7K2"
                          className="w-full h-12 px-4 rounded-xl bg-[#101A18] border border-[#284C3F] text-sm font-mono tracking-widest uppercase text-[#C6A45C] placeholder:text-[#E8EFEA]/35 placeholder:tracking-normal focus:outline-none focus:border-[#0B8F62]"
                        />
                      </div>
                    )}
                  </div>
                )}

                {mode === 'host' && (
                  <label className="flex items-start gap-3 p-3 rounded-xl bg-[#101A18]/60 border border-[#284C3F]/70 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isModerator}
                      onChange={(e) => setIsModerator(e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-[#C6A45C] cursor-pointer"
                    />
                    <span className="text-xs text-[#E8EFEA]/80 leading-relaxed">
                      <strong className="text-[#C6A45C] block">Moderator Rejimi</strong>
                      Yalnız idarə etmək istəyirsinizsə işarələyin. İşarələməsəniz,
                      digər oyunçular kimi gizli rol alacaqsınız.
                    </span>
                  </label>
                )}

                {errorMsg && (
                  <div className="rounded-xl border border-[#A83E46]/70 bg-[#A83E46]/15 px-3.5 py-2.5 text-xs text-[#E8EFEA]">
                    {errorMsg}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading || (mode === 'join' && gameView.activeRoomCount === 0)}
                  className="w-full h-12 rounded-xl bg-[#0B8F62] hover:bg-[#0B8F62]/90 disabled:opacity-45 text-sm font-semibold text-[#E8EFEA] flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <span>
                    {loading
                      ? 'Qoşulur...'
                      : mode === 'join'
                      ? isRejoinMode
                        ? 'Sessiyanı Bərpa Et'
                        : 'Kəndə Daxil Ol'
                      : 'Yeni Otağı Aktivləşdir'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              <div className="pt-2 border-t border-[#284C3F]/60 flex items-center justify-between text-xs text-[#E8EFEA]/60">
                <span>Daimi otaq linki · Qeydiyyatsız</span>
                <button
                  type="button"
                  onClick={onOpenHistory}
                  className="text-[#C6A45C] hover:underline font-medium"
                >
                  Tarixçəyə bax
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Role Almanac */}
      <section id="roles-codex" className="max-w-7xl mx-auto w-full px-4 sm:px-6 py-14 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#284C3F]/60 pb-5">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#E8EFEA]">
              Kölgələr Kəndinin Rolları
            </h2>
            <p className="text-sm text-[#E8EFEA]/70 mt-1">
              Oyunçu sayına görə (7–12 nəfər) rollar avtomatik və ədalətli paylanır.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#102D25] border border-[#284C3F] self-start overflow-x-auto">
            {(
              [
                ['ALL', 'Hamısı'],
                ['KENDLILER', 'Kəndlilər'],
                ['VAMPIR_MAFIYASI', 'Vampir Mafiyası'],
                ['TEREFSIZLER', 'Tərəfsizlər'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFactionFilter(key)}
                className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  factionFilter === key
                    ? 'bg-[#0B8F62] text-[#E8EFEA]'
                    : 'text-[#E8EFEA]/70 hover:text-[#E8EFEA]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredRoles.map((roleId) => {
            const def = ROLE_DEFINITIONS[roleId];
            const teamTone =
              def.team === 'VAMPIR_MAFIYASI'
                ? 'text-[#A83E46]'
                : def.team === 'TEREFSIZLER'
                ? 'text-[#C6A45C]'
                : 'text-[#0B8F62]';

            return (
              <article
                key={roleId}
                className="rounded-xl border border-[#284C3F]/80 bg-[#102D25]/60 p-5 flex gap-4 items-start"
              >
                <RoleVisual role={roleId} size="md" />
                <div className="min-w-0 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs">
                    <span className={`font-semibold ${teamTone}`}>{def.teamLabel}</span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-[#E8EFEA]">
                    {def.name}
                  </h3>
                  <p className="text-xs text-[#E8EFEA]/75 leading-relaxed">
                    {def.fullDescription}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Rules Summary */}
      <section
        id="rules-summary"
        className="border-t border-[#284C3F]/60 bg-[#102D25]/30 py-14"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="space-y-2">
            <h3 className="font-display text-lg font-semibold text-[#C6A45C]">
              01. Gecə Əməliyyatları
            </h3>
            <p className="text-sm text-[#E8EFEA]/75 leading-relaxed">
              Gecə ümumi çat bağlanır. Vampir Mafiyası gizli çatda bir ümumi hədəf seçir,
              Həkim qoruyur, Detektiv araşdırır, Kahin hücumu hiss edir, Casus isə
              izlədiyi şəxsin ziyarətçilərini görür.
            </p>
          </div>
          <div className="space-y-2">
            <h3 className="font-display text-lg font-semibold text-[#C6A45C]">
              02. Gündüz və Gizli Səsvermə
            </h3>
            <p className="text-sm text-[#E8EFEA]/75 leading-relaxed">
              Səhər xəbərləri açıqlandıqdan sonra sağ oyunçular ümumi çatda müzakirə
              aparır və gizli səsvermədə şübhəlini seçirlər. Ölən oyunçular Ghost
              Chat-a keçir.
            </p>
          </div>
          <div className="space-y-2">
            <h3 className="font-display text-lg font-semibold text-[#C6A45C]">
              03. Aşiqlər, Ovçu, Falçı və Qumarbaz
            </h3>
            <p className="text-sm text-[#E8EFEA]/75 leading-relaxed">
              Erosun birləşdirdiyi iki aşiqdən biri ölərsə, digəri də dərhal ölür.
              Ovçu öləndə özü ilə bir nəfəri aparır. Falçı rol təxmini ilə hədəfi (səhv
              olsa özünü) öldürür, Qumarbaz isə 3 cəhddə Donu taparsa 1 nəfəri öldürə bilir.
            </p>
          </div>
        </div>
      </section>

      <footer className="border-t border-[#284C3F]/60 py-6 text-center text-xs text-[#E8EFEA]/50">
        NIGHTFALL — Kölgələr Kəndi · Şəxsi Dəvətli Multiplayer Sosial Deduksiya Oyunu
      </footer>
    </div>
  );
};
