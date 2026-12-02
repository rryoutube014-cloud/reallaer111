import React, { useState } from 'react';
import { ROLE_DEFINITIONS, RoleId } from '../shared/types';

interface RoleVisualProps {
  role: RoleId;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

function RoleEmblemSvg({ role }: { role: RoleId }) {
  const accent =
    role === 'DON' || role === 'VAMPIR'
      ? '#A83E46'
      : role === 'EROS' || role === 'QUMARBAZ' || role === 'FALCI'
      ? '#C6A45C'
      : '#0B8F62';

  return (
    <svg
      viewBox="0 0 120 120"
      className="w-full h-full"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`bg-${role}`} cx="50%" cy="40%" r="65%">
          <stop offset="0%" stopColor={accent} stopOpacity="0.28" />
          <stop offset="100%" stopColor="#101A18" stopOpacity="0.96" />
        </radialGradient>
      </defs>
      <rect width="120" height="120" fill={`url(#bg-${role})`} />
      <circle
        cx="60"
        cy="60"
        r="46"
        fill="none"
        stroke="#C6A45C"
        strokeOpacity="0.45"
        strokeWidth="1.2"
      />
      <circle
        cx="60"
        cy="60"
        r="39"
        fill="none"
        stroke={accent}
        strokeOpacity="0.55"
        strokeWidth="1"
        strokeDasharray="3 3"
      />

      {role === 'VAMPIR' && (
        <g stroke="#E8EFEA" strokeWidth="2" fill="none" strokeLinecap="round">
          <path d="M26 54 C38 36, 52 44, 60 54 C68 44, 82 36, 94 54 C80 56, 70 68, 60 80 C50 68, 40 56, 26 54 Z" fill="#A83E46" fillOpacity="0.35" />
          <path d="M51 58 L54 69 L57 58 M63 58 L66 69 L69 58" stroke="#E8EFEA" />
        </g>
      )}

      {role === 'KENDLI' && (
        <g stroke="#C6A45C" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M46 78 L46 52 L60 36 L74 52 L74 78 Z" fill="#0B8F62" fillOpacity="0.25" />
          <path d="M54 78 L54 62 L66 62 L66 78" />
          <circle cx="60" cy="48" r="3" fill="#C6A45C" />
        </g>
      )}

      {role === 'OVCU' && (
        <g stroke="#C6A45C" strokeWidth="2" fill="none" strokeLinecap="round">
          <circle cx="60" cy="60" r="22" stroke="#E8EFEA" strokeOpacity="0.7" />
          <path d="M60 30 L60 90 M30 60 L90 60" stroke="#0B8F62" />
          <circle cx="60" cy="60" r="5" fill="#A83E46" stroke="#C6A45C" />
        </g>
      )}

      {role === 'KAHIN' && (
        <g stroke="#C6A45C" strokeWidth="2" fill="none" strokeLinecap="round">
          <path d="M28 60 Q60 34 92 60 Q60 86 28 60 Z" fill="#0B8F62" fillOpacity="0.24" />
          <circle cx="60" cy="60" r="10" stroke="#E8EFEA" />
          <circle cx="60" cy="60" r="3.5" fill="#C6A45C" />
        </g>
      )}

      {role === 'QUMARBAZ' && (
        <g stroke="#C6A45C" strokeWidth="2" fill="none" strokeLinejoin="round">
          <rect x="38" y="34" width="32" height="44" rx="4" transform="rotate(-10 54 56)" fill="#102D25" />
          <rect x="50" y="40" width="32" height="44" rx="4" transform="rotate(10 66 62)" fill="#101A18" />
          <path d="M66 54 L72 62 L66 70 L60 62 Z" fill="#C6A45C" />
        </g>
      )}

      {role === 'FALCI' && (
        <g stroke="#C6A45C" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="60" cy="54" r="17" fill="#0B8F62" fillOpacity="0.22" stroke="#E8EFEA" />
          <path d="M46 78 Q60 71 74 78 L70 83 L50 83 Z" fill="#102D25" stroke="#C6A45C" />
          <path d="M55 48 A7 7 0 1 0 65 58 A5.5 5.5 0 1 1 55 48 Z" fill="#C6A45C" stroke="none" />
          <circle cx="66" cy="48" r="1.8" fill="#E8EFEA" stroke="none" />
        </g>
      )}

      {role === 'MESUQE' && (
        <g stroke="#C6A45C" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M36 58 C44 46, 54 48, 60 54 C66 48, 76 46, 84 58 C76 70, 68 74, 60 74 C52 74, 44 70, 36 58 Z"
            fill="#A83E46"
            fillOpacity="0.55"
            stroke="#E8EFEA"
          />
          <path d="M39 58 Q60 64 81 58" stroke="#C6A45C" />
        </g>
      )}

      {(role === 'DON' ||
        role === 'DETEKTIV' ||
        role === 'HEKIM' ||
        role === 'CASUS' ||
        role === 'EROS') && (
        <text
          x="60"
          y="67"
          textAnchor="middle"
          fill="#C6A45C"
          fontSize="24"
          fontFamily="Cinzel, Georgia, serif"
          fontWeight="700"
        >
          {ROLE_DEFINITIONS[role].name.slice(0, 2).toUpperCase()}
        </text>
      )}
    </svg>
  );
}

export const RoleVisual: React.FC<RoleVisualProps> = ({
  role,
  size = 'md',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const def = ROLE_DEFINITIONS[role];

  const sizeClass =
    size === 'sm'
      ? 'w-12 h-12 rounded-lg'
      : size === 'lg'
      ? 'w-36 h-36 sm:w-44 sm:h-44 rounded-xl'
      : 'w-20 h-20 rounded-xl';

  const borderTone =
    def.team === 'VAMPIR_MAFIYASI'
      ? 'border-[#A83E46]/60'
      : def.team === 'TEREFSIZLER'
      ? 'border-[#C6A45C]/60'
      : 'border-[#0B8F62]/50';

  return (
    <div
      className={`relative overflow-hidden border bg-[#102D25] shrink-0 ${sizeClass} ${borderTone} ${className}`}
    >
      {def.portraitUrl && !imgFailed ? (
        <img
          src={def.portraitUrl}
          alt={def.name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <RoleEmblemSvg role={role} />
      )}
      <div
        className="pointer-events-none absolute inset-0 border border-[#C6A45C]/20 rounded-[inherit]"
        aria-hidden="true"
      />
    </div>
  );
};
