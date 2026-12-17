import React from "react";

/**
 * Papai Noel de kimono (faixa preta), acenando e segurando um presente.
 * Usado no aviso de manutenção de fim de ano da tela de login.
 */
export const SantaGi: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 200 236"
    className={className}
    role="img"
    aria-label="Papai Noel de kimono acenando"
  >
    <style>{`
      .santa-wave {
        transform-box: view-box;
        transform-origin: 134px 122px;
        animation: santa-wave 1.8s ease-in-out infinite;
      }
      .santa-snow { animation: santa-snow 3s ease-in-out infinite; }
      .santa-snow:nth-of-type(2n) { animation-delay: -1.5s; }
      @keyframes santa-wave {
        0%, 100% { transform: rotate(0deg); }
        50% { transform: rotate(-14deg); }
      }
      @keyframes santa-snow {
        0%, 100% { opacity: 0.35; }
        50% { opacity: 1; }
      }
      @media (prefers-reduced-motion: reduce) {
        .santa-wave, .santa-snow { animation: none; }
      }
    `}</style>

    {/* Flocos de neve */}
    <g fill="#cbd5e1">
      <circle className="santa-snow" cx="24" cy="40" r="3" />
      <circle className="santa-snow" cx="176" cy="34" r="2.5" />
      <circle className="santa-snow" cx="16" cy="112" r="2" />
      <circle className="santa-snow" cx="186" cy="140" r="3" />
      <circle className="santa-snow" cx="30" cy="200" r="2.5" />
      <circle className="santa-snow" cx="172" cy="196" r="2" />
    </g>

    {/* Sombra no chão */}
    <ellipse cx="100" cy="226" rx="54" ry="5" fill="#000" opacity="0.08" />

    {/* Calça do kimono */}
    <path
      d="M66 166 L63 213 L97 213 L100 182 L103 213 L137 213 L134 166 Z"
      fill="#fff"
      stroke="#d1d5db"
      strokeWidth="2"
      strokeLinejoin="round"
    />

    {/* Botas */}
    <rect x="58" y="208" width="42" height="16" rx="7" fill="#0b0f17" stroke="#64748b" strokeWidth="1.5" />
    <rect x="100" y="208" width="42" height="16" rx="7" fill="#0b0f17" stroke="#64748b" strokeWidth="1.5" />
    <rect x="61" y="204" width="35" height="7" rx="3.5" fill="#fff" stroke="#e5e7eb" />
    <rect x="104" y="204" width="35" height="7" rx="3.5" fill="#fff" stroke="#e5e7eb" />

    {/* Braço esquerdo (segurando o presente) */}
    <path d="M68 124 L52 158" stroke="#d1d5db" strokeWidth="21" strokeLinecap="round" />
    <path d="M68 124 L52 158" stroke="#fff" strokeWidth="17" strokeLinecap="round" />

    {/* Paletó do kimono */}
    <path
      d="M64 120 C70 110 84 108 100 110 C116 108 130 110 136 120 L138 168 L62 168 Z"
      fill="#fff"
      stroke="#d1d5db"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    {/* Gola cruzada */}
    <path d="M112 112 L101 134" stroke="#e5e7eb" strokeWidth="7" strokeLinecap="round" />
    <path d="M87 112 L110 160" stroke="#e5e7eb" strokeWidth="7" strokeLinecap="round" />
    {/* Patch vermelho no peito */}
    <rect x="114" y="130" width="13" height="9" rx="2" fill="#D10A11" />

    {/* Faixa preta com ponteira vermelha */}
    <rect x="61" y="155" width="78" height="11" rx="2" fill="#111827" />
    <path d="M98 165 L90 190 L97 191 L103 166 Z" fill="#111827" />
    <path d="M102 165 L111 189 L118 187 L107 165 Z" fill="#111827" />
    <polygon points="93.6,179.5 99.8,180.4 98.3,186.4 91.6,185.6" fill="#D10A11" />
    <rect x="93" y="152" width="15" height="16" rx="3" fill="#1f2937" />

    {/* Braço direito acenando */}
    <g className="santa-wave">
      <path d="M134 122 L156 98" stroke="#d1d5db" strokeWidth="21" strokeLinecap="round" />
      <path d="M134 122 L156 98" stroke="#fff" strokeWidth="17" strokeLinecap="round" />
      <circle cx="160" cy="92" r="8.5" fill="#F5C9A6" />
    </g>

    {/* Rosto */}
    <circle cx="100" cy="74" r="22" fill="#F5C9A6" />
    <path
      d="M88 72 q4 -4.5 8 0 M104 72 q4 -4.5 8 0"
      stroke="#3b2a20"
      strokeWidth="2.4"
      strokeLinecap="round"
      fill="none"
    />
    <circle cx="85" cy="80" r="4" fill="#F28B82" opacity="0.7" />
    <circle cx="115" cy="80" r="4" fill="#F28B82" opacity="0.7" />

    {/* Barba e bigode */}
    <path
      d="M76 78 C70 102 84 126 100 130 C116 126 130 102 124 78 C118 88 110 91 100 91 C90 91 82 88 76 78 Z"
      fill="#fff"
      stroke="#e5e7eb"
      strokeWidth="1.5"
    />
    <path
      d="M100 85 C94 79 83 81 81 88 C88 91 95 91 100 87 C105 91 112 91 119 88 C117 81 106 79 100 85 Z"
      fill="#fff"
      stroke="#e5e7eb"
      strokeWidth="1.5"
    />
    <circle cx="100" cy="82" r="4.2" fill="#E89A7A" />

    {/* Gorro */}
    <path
      d="M74 58 C76 32 98 18 122 21 C135 23 144 31 147 40 C134 34 121 36 116 44 C122 48 125 53 126 58 Z"
      fill="#D10A11"
    />
    <rect x="69" y="52" width="62" height="12" rx="6" fill="#fff" stroke="#e5e7eb" />
    <circle cx="148" cy="42" r="7" fill="#fff" stroke="#e5e7eb" />

    {/* Presente */}
    <rect x="34" y="156" width="32" height="25" rx="3" fill="#D10A11" />
    <rect x="47" y="156" width="6" height="25" fill="#FCD34D" />
    <rect x="34" y="165" width="32" height="5" fill="#FCD34D" />
    <ellipse cx="45" cy="153" rx="5" ry="3.5" fill="#FCD34D" />
    <ellipse cx="55" cy="153" rx="5" ry="3.5" fill="#FCD34D" />
    <circle cx="54" cy="160" r="8" fill="#F5C9A6" />
  </svg>
);
