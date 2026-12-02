import React, { useState } from 'react';
import { HostSettings } from '../shared/types';
import { KeyRound, Shield, Sliders, X } from 'lucide-react';

interface HostSettingsPanelProps {
  settings: HostSettings;
  currentPin?: string;
  isModerator: boolean;
  canEditStructural: boolean; // true in LOBBY
  onSaveSettings: (patch: Partial<HostSettings> & { pin?: string; isModerator?: boolean }) => void;
  onCloseRoom: () => void;
  onClosePanel?: () => void;
}

export const HostSettingsPanel: React.FC<HostSettingsPanelProps> = ({
  settings,
  currentPin = '',
  isModerator,
  canEditStructural,
  onSaveSettings,
  onCloseRoom,
  onClosePanel,
}) => {
  const [pinInput, setPinInput] = useState(currentPin);
  const [confirmClose, setConfirmClose] = useState(false);

  return (
    <div className="rounded-xl border border-[#284C3F] bg-[#102D25]/90 p-5 space-y-5">
      <div className="flex items-center justify-between border-b border-[#284C3F] pb-3">
        <div className="flex items-center gap-2.5">
          <Sliders className="w-4 h-4 text-[#C6A45C]" />
          <h3 className="font-display text-base font-semibold text-[#E8EFEA]">
            Host İdarəetmə Ayarları
          </h3>
        </div>
        {onClosePanel && (
          <button
            type="button"
            onClick={onClosePanel}
            aria-label="Bağla"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#E8EFEA]/70 hover:text-[#E8EFEA] hover:bg-[#284C3F]/50 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* PIN Change */}
      <div className="space-y-2">
        <label className="block text-xs font-medium text-[#E8EFEA]/75">
          Otaq PIN Kodu (4–8 rəqəm)
        </label>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <KeyRound className="w-4 h-4 text-[#C6A45C] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              inputMode="numeric"
              maxLength={8}
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
              className="w-full h-11 pl-9 pr-3 rounded-lg bg-[#101A18] border border-[#284C3F] text-sm font-mono tabular-nums text-[#E8EFEA] focus:outline-none focus:border-[#0B8F62]"
              placeholder="4729"
            />
          </div>
          <button
            type="button"
            disabled={pinInput.length < 4 || pinInput === currentPin}
            onClick={() => onSaveSettings({ pin: pinInput })}
            className="px-4 h-11 rounded-lg bg-[#0B8F62] hover:bg-[#0B8F62]/90 disabled:opacity-40 text-xs font-semibold text-[#E8EFEA] whitespace-nowrap shrink-0 transition-colors"
          >
            PIN-i Yenilə
          </button>
        </div>
      </div>

      {/* Moderator Mode (Lobby only) */}
      {canEditStructural && (
        <div className="flex items-center justify-between gap-4 py-2 border-t border-[#284C3F]/60">
          <div>
            <p className="text-sm font-medium text-[#E8EFEA] flex items-center gap-1.5">
              <Shield className="w-4 h-4 text-[#C6A45C]" />
              Moderator Rejimi
            </p>
            <p className="text-xs text-[#E8EFEA]/65 mt-0.5">
              Aktiv olduqda Host gizli rol almır, yalnız oyunu izləyir və idarə edir.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSaveSettings({ isModerator: !isModerator })}
            className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
              isModerator
                ? 'bg-[#C6A45C] text-[#101A18] border-[#C6A45C]'
                : 'bg-[#101A18] text-[#E8EFEA]/80 border-[#284C3F] hover:border-[#C6A45C]/50'
            }`}
          >
            {isModerator ? 'Aktivdir' : 'Oyunçu Kimi'}
          </button>
        </div>
      )}

      {/* Durations */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-[#284C3F]/60 pt-3">
        <div>
          <label className="block text-xs text-[#E8EFEA]/70 mb-1">Gündüz (san)</label>
          <select
            value={settings.dayDurationSec}
            onChange={(e) => onSaveSettings({ dayDurationSec: Number(e.target.value) })}
            className="w-full h-11 px-3 rounded-lg bg-[#101A18] border border-[#284C3F] text-sm font-mono tabular-nums text-[#E8EFEA] focus:outline-none focus:border-[#0B8F62]"
          >
            <option value={60}>60 san</option>
            <option value={90}>90 san</option>
            <option value={120}>120 san</option>
            <option value={180}>180 san</option>
            <option value={240}>240 san</option>
          </select>
        </div>
        <div>
          <label className="block text-xs text-[#E8EFEA]/70 mb-1">Gecə (san)</label>
          <select
            value={settings.nightDurationSec}
            onChange={(e) => onSaveSettings({ nightDurationSec: Number(e.target.value) })}
            className="w-full h-11 px-3 rounded-lg bg-[#101A18] border border-[#284C3F] text-sm font-mono tabular-nums text-[#E8EFEA] focus:outline-none focus:border-[#0B8F62]"
          >
            <option value={30}>30 san</option>
            <option value={45}>45 san</option>
            <option value={60}>60 san</option>
            <option value={90}>90 san</option>
            <option value={120}>120 san</option>
          </select>
        </div>
        <div>
          <label className="block text-xs text-[#E8EFEA]/70 mb-1">Səsvermə (san)</label>
          <select
            value={settings.votingDurationSec}
            onChange={(e) => onSaveSettings({ votingDurationSec: Number(e.target.value) })}
            className="w-full h-11 px-3 rounded-lg bg-[#101A18] border border-[#284C3F] text-sm font-mono tabular-nums text-[#E8EFEA] focus:outline-none focus:border-[#0B8F62]"
          >
            <option value={30}>30 san</option>
            <option value={45}>45 san</option>
            <option value={60}>60 san</option>
            <option value={90}>90 san</option>
          </select>
        </div>
      </div>

      {/* Rules Selectors */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-[#E8EFEA]/70 mb-1">Heç-heçə Qaydası</label>
          <select
            value={settings.tieRule}
            onChange={(e) =>
              onSaveSettings({ tieRule: e.target.value as 'revote' | 'no_lynch' })
            }
            className="w-full h-11 px-3 rounded-lg bg-[#101A18] border border-[#284C3F] text-sm text-[#E8EFEA] focus:outline-none focus:border-[#0B8F62]"
          >
            <option value="revote">İkinci səsvermə (2-ci tur)</option>
            <option value="no_lynch">Heç kim öldürülmür</option>
          </select>
        </div>
        <div>
          <label className="block text-xs text-[#E8EFEA]/70 mb-1">Aşiq Qələbə Qaydası</label>
          <select
            value={settings.loverWinRule}
            onChange={(e) =>
              onSaveSettings({
                loverWinRule: e.target.value as 'coexist' | 'sole_survivors',
              })
            }
            className="w-full h-11 px-3 rounded-lg bg-[#101A18] border border-[#284C3F] text-sm text-[#E8EFEA] focus:outline-none focus:border-[#0B8F62]"
          >
            <option value="coexist">Müştərək Xüsusi Qələbə</option>
            <option value="sole_survivors">Yalnız Aşiqlər Finalı</option>
          </select>
        </div>
      </div>

      {/* Toggles */}
      <div className="space-y-2.5 border-t border-[#284C3F]/60 pt-3">
        <label className="flex items-center justify-between gap-3 cursor-pointer min-h-[40px]">
          <span className="text-sm text-[#E8EFEA]/85">Ölən oyunçunun rolunu açıqla</span>
          <input
            type="checkbox"
            checked={settings.revealRoleOnDeath}
            onChange={(e) => onSaveSettings({ revealRoleOnDeath: e.target.checked })}
            className="w-5 h-5 accent-[#0B8F62] rounded cursor-pointer"
          />
        </label>
        <label className="flex items-center justify-between gap-3 cursor-pointer min-h-[40px]">
          <span className="text-sm text-[#E8EFEA]/85">Ghost Chat (Ölülər çatı) aktiv olsun</span>
          <input
            type="checkbox"
            checked={settings.ghostChatEnabled}
            onChange={(e) => onSaveSettings({ ghostChatEnabled: e.target.checked })}
            className="w-5 h-5 accent-[#0B8F62] rounded cursor-pointer"
          />
        </label>
        <label className="flex items-center justify-between gap-3 cursor-pointer min-h-[40px]">
          <span className="text-sm text-[#E8EFEA]/85">
            Detektiv eyni şəxsi ardıcıl yoxlaya bilməsin
          </span>
          <input
            type="checkbox"
            checked={settings.preventConsecutiveDetective}
            onChange={(e) =>
              onSaveSettings({ preventConsecutiveDetective: e.target.checked })
            }
            className="w-5 h-5 accent-[#0B8F62] rounded cursor-pointer"
          />
        </label>
      </div>

      {/* Close Room Danger Zone */}
      <div className="border-t border-[#284C3F]/60 pt-3">
        {!confirmClose ? (
          <button
            type="button"
            onClick={() => setConfirmClose(true)}
            className="w-full h-11 rounded-lg border border-[#A83E46]/50 text-[#A83E46] hover:bg-[#A83E46]/15 text-xs font-semibold transition-colors"
          >
            Otağı Tamamilə Bağla
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCloseRoom}
              className="flex-1 h-11 rounded-lg bg-[#A83E46] text-[#E8EFEA] text-xs font-semibold hover:bg-[#A83E46]/90 transition-colors"
            >
              Bəli, Otağı Bağla
            </button>
            <button
              type="button"
              onClick={() => setConfirmClose(false)}
              className="flex-1 h-11 rounded-lg border border-[#284C3F] text-[#E8EFEA]/80 text-xs font-semibold hover:bg-[#284C3F]/40 transition-colors"
            >
              Ləğv Et
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
