import React, { useEffect, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { VisualTechniqueId } from '../types';

interface ExerciseVisualProps {
  visualId: VisualTechniqueId;
  accentHex?: string;
  compact?: boolean;
  title?: string;
}

interface PoseSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  highlight?: boolean;
}

interface JointPose {
  head: [number, number];
  segments: PoseSegment[];
  prop?: React.ReactNode;
  arrow?: string;
  label?: string;
}

function getPoses(visualId: VisualTechniqueId, phase: 0 | 1, accent: string): JointPose {
  const isEnd = phase === 1;

  switch (visualId) {
    case 'hip_thrust': {
      // Bench on left, feet planted on right, barbell across hips
      const hipY = isEnd ? 84 : 118;
      const hipX = 114;
      const shoulderX = 64;
      const shoulderY = 82;
      const kneeX = 166;
      const kneeY = isEnd ? 84 : 92;
      return {
        label: isEnd ? 'Extensión total · Apretar glúteo' : 'Descenso controlado · Cadera abajo',
        head: [shoulderX - 18, shoulderY - 12],
        segments: [
          { x1: shoulderX, y1: shoulderY, x2: hipX, y2: hipY, highlight: true },
          { x1: hipX, y1: hipY, x2: kneeX, y2: kneeY, highlight: true },
          { x1: kneeX, y1: kneeY, x2: 170, y2: 138 },
          { x1: shoulderX, y1: shoulderY, x2: hipX - 6, y2: hipY - 4 },
        ],
        arrow: isEnd ? 'M 114 70 L 114 52' : 'M 114 96 L 114 114',
        prop: (
          <g>
            {/* Bench */}
            <rect x="24" y="84" width="44" height="54" rx="2" fill="#E5E7EB" stroke="#9CA3AF" strokeWidth="1.5" />
            <line x1="20" y1="138" x2="220" y2="138" stroke="#CBD5E1" strokeWidth="2" />
            {/* Barbell plate over hip */}
            <circle cx={hipX} cy={hipY - 8} r="14" fill="#111315" opacity="0.92" />
            <circle cx={hipX} cy={hipY - 8} r="6" fill={accent} />
            <circle cx={hipX} cy={hipY - 8} r="2.2" fill="#FFFFFF" />
          </g>
        ),
      };
    }

    case 'split_iso_trx': {
      // Split squat ISO stance with tubular band/arm extension & TRX angle
      const armX = isEnd ? 156 : 118;
      const armY = isEnd ? 64 : 76;
      return {
        label: isEnd ? 'Apertura / Curl en TRX' : 'Estocada isométrica firme',
        head: [108, 46],
        segments: [
          { x1: 108, y1: 58, x2: 104, y2: 96 }, // torso
          { x1: 104, y1: 96, x2: 140, y2: 104, highlight: true }, // front thigh
          { x1: 140, y1: 104, x2: 142, y2: 138, highlight: true }, // front shin
          { x1: 104, y1: 96, x2: 74, y2: 118, highlight: true }, // back thigh
          { x1: 74, y1: 118, x2: 52, y2: 138 }, // back shin
          { x1: 108, y1: 68, x2: armX, y2: armY, highlight: true }, // arm
        ],
        arrow: isEnd ? 'M 142 54 L 166 54' : 'M 136 80 L 116 80',
        prop: (
          <g>
            <line x1="20" y1="138" x2="220" y2="138" stroke="#CBD5E1" strokeWidth="2" />
            {/* Anchor band */}
            <line x1="200" y1="30" x2={armX} y2={armY} stroke={accent} strokeWidth="2.5" strokeDasharray="4 2" />
            <circle cx="200" cy="30" r="4" fill="#111315" />
          </g>
        ),
      };
    }

    case 'burpee_push': {
      if (!isEnd) {
        return {
          label: 'Plancha alta · Core firme',
          head: [164, 96],
          segments: [
            { x1: 152, y1: 104, x2: 102, y2: 112, highlight: true },
            { x1: 102, y1: 112, x2: 56, y2: 136 },
            { x1: 150, y1: 106, x2: 146, y2: 138 },
          ],
          arrow: 'M 94 98 L 138 78',
          prop: <line x1="20" y1="138" x2="220" y2="138" stroke="#CBD5E1" strokeWidth="2" />,
        };
      }
      return {
        label: 'Bisagra y empuje vertical',
        head: [118, 42],
        segments: [
          { x1: 118, y1: 54, x2: 116, y2: 94 },
          { x1: 116, y1: 94, x2: 104, y2: 138 },
          { x1: 116, y1: 94, x2: 130, y2: 138 },
          { x1: 118, y1: 62, x2: 118, y2: 24, highlight: true },
        ],
        arrow: 'M 138 66 L 138 30',
        prop: (
          <g>
            <line x1="20" y1="138" x2="220" y2="138" stroke="#CBD5E1" strokeWidth="2" />
            <circle cx="118" cy="20" r="6" fill={accent} />
          </g>
        ),
      };
    }

    case 'lateral_throw_press': {
      const shoulderX = 86;
      const shoulderY = 82;
      const hipX = 128;
      const hipY = isEnd ? 84 : 96;
      return {
        label: isEnd ? 'Press unilateral + puente firme' : 'Control escapular y rotación',
        head: [shoulderX - 18, shoulderY - 12],
        segments: [
          { x1: shoulderX, y1: shoulderY, x2: hipX, y2: hipY, highlight: true },
          { x1: hipX, y1: hipY, x2: 174, y2: 88 },
          { x1: 174, y1: 88, x2: 176, y2: 138 },
          { x1: shoulderX + 6, y1: shoulderY, x2: shoulderX + 6, y2: isEnd ? 34 : 66, highlight: true },
        ],
        arrow: isEnd ? 'M 110 66 L 110 38' : 'M 110 42 L 110 68',
        prop: (
          <g>
            <rect x="44" y="84" width="46" height="54" rx="2" fill="#E5E7EB" stroke="#9CA3AF" strokeWidth="1.5" />
            <line x1="20" y1="138" x2="220" y2="138" stroke="#CBD5E1" strokeWidth="2" />
            <rect x={shoulderX - 2} y={isEnd ? 28 : 60} width="16" height="9" rx="2" fill="#111315" />
            <circle cx={shoulderX + 6} cy={isEnd ? 32.5 : 64.5} r="2.2" fill={accent} />
          </g>
        ),
      };
    }

    case 'front_raise_abs': {
      const armEndX = isEnd ? 168 : 132;
      const armEndY = isEnd ? 56 : 92;
      return {
        label: isEnd ? 'Elevación frontal cruzada' : 'Posición base · Hombros bajos',
        head: [108, 40],
        segments: [
          { x1: 108, y1: 52, x2: 108, y2: 96, highlight: true },
          { x1: 108, y1: 96, x2: 96, y2: 138 },
          { x1: 108, y1: 96, x2: 122, y2: 138 },
          { x1: 108, y1: 60, x2: armEndX, y2: armEndY, highlight: true },
        ],
        arrow: isEnd ? 'M 140 88 Q 160 76 164 62' : 'M 160 66 Q 152 80 138 88',
        prop: (
          <g>
            <line x1="20" y1="138" x2="220" y2="138" stroke="#CBD5E1" strokeWidth="2" />
            <circle cx={armEndX} cy={armEndY} r="5.5" fill="#111315" />
            <circle cx={armEndX} cy={armEndY} r="2.2" fill={accent} />
          </g>
        ),
      };
    }

    case 'squat': {
      const hipY = isEnd ? 104 : 78;
      const hipX = isEnd ? 92 : 112;
      const kneeX = isEnd ? 142 : 118;
      const kneeY = isEnd ? 106 : 110;
      return {
        label: isEnd ? 'Profundidad controlada' : 'Inicio · Pecho erguido',
        head: [isEnd ? 124 : 114, isEnd ? 56 : 36],
        segments: [
          { x1: isEnd ? 120 : 112, y1: isEnd ? 68 : 48, x2: hipX, y2: hipY },
          { x1: hipX, y1: hipY, x2: kneeX, y2: kneeY, highlight: true },
          { x1: kneeX, y1: kneeY, x2: 122, y2: 138, highlight: true },
          { x1: isEnd ? 120 : 112, y1: isEnd ? 72 : 54, x2: isEnd ? 146 : 134, y2: isEnd ? 78 : 66 },
        ],
        arrow: isEnd ? 'M 80 76 L 80 104' : 'M 80 104 L 80 76',
        prop: (
          <g>
            <line x1="20" y1="138" x2="220" y2="138" stroke="#CBD5E1" strokeWidth="2" />
            <circle cx={isEnd ? 146 : 134} cy={isEnd ? 78 : 66} r="6.5" fill={accent} />
          </g>
        ),
      };
    }

    case 'deadlift': {
      const torsoTopX = isEnd ? 148 : 118;
      const torsoTopY = isEnd ? 78 : 50;
      const handY = isEnd ? 114 : 92;
      return {
        label: isEnd ? 'Bisagra profunda · Espalda neutra' : 'Extensión de cadera arriba',
        head: [torsoTopX + (isEnd ? 12 : 0), torsoTopY - 12],
        segments: [
          { x1: torsoTopX, y1: torsoTopY, x2: isEnd ? 98 : 114, y2: 88, highlight: true },
          { x1: isEnd ? 98 : 114, y1: 88, x2: 118, y2: 114, highlight: true },
          { x1: 118, y1: 114, x2: 114, y2: 138 },
          { x1: torsoTopX - 4, y1: torsoTopY + 4, x2: isEnd ? 136 : 124, y2: handY },
        ],
        arrow: isEnd ? 'M 72 86 L 94 86' : 'M 94 86 L 72 86',
        prop: (
          <g>
            <line x1="20" y1="138" x2="220" y2="138" stroke="#CBD5E1" strokeWidth="2" />
            <circle cx={isEnd ? 136 : 124} cy={handY + 4} r="7" fill="#111315" />
            <circle cx={isEnd ? 136 : 124} cy={handY + 4} r="2.8" fill={accent} />
          </g>
        ),
      };
    }

    case 'press': {
      const barY = isEnd ? 34 : 70;
      return {
        label: isEnd ? 'Empuje completo controlado' : 'Descenso con codos a 45°',
        head: [118, 42],
        segments: [
          { x1: 118, y1: 54, x2: 118, y2: 96 },
          { x1: 118, y1: 96, x2: 102, y2: 138 },
          { x1: 118, y1: 96, x2: 134, y2: 138 },
          { x1: 118, y1: 62, x2: 140, y2: barY, highlight: true },
        ],
        arrow: isEnd ? 'M 164 68 L 164 34' : 'M 164 34 L 164 68',
        prop: (
          <g>
            <line x1="20" y1="138" x2="220" y2="138" stroke="#CBD5E1" strokeWidth="2" />
            <rect x="130" y={barY - 5} width="20" height="9" rx="2" fill="#111315" />
            <circle cx="140" cy={barY - 0.5} r="2.5" fill={accent} />
          </g>
        ),
      };
    }

    case 'row_pull': {
      const elbowX = isEnd ? 108 : 142;
      const elbowY = isEnd ? 78 : 108;
      return {
        label: isEnd ? 'Tracción · Codo a la cadera' : 'Estiramiento escapular controlado',
        head: [148, 60],
        segments: [
          { x1: 138, y1: 72, x2: 92, y2: 88 },
          { x1: 92, y1: 88, x2: 94, y2: 138 },
          { x1: 92, y1: 88, x2: 120, y2: 138 },
          { x1: 132, y1: 76, x2: elbowX, y2: elbowY, highlight: true },
        ],
        arrow: isEnd ? 'M 142 104 L 112 80' : 'M 112 80 L 142 104',
        prop: (
          <g>
            <rect x="52" y="96" width="84" height="8" fill="#CBD5E1" />
            <line x1="20" y1="138" x2="220" y2="138" stroke="#CBD5E1" strokeWidth="2" />
            <circle cx={elbowX} cy={elbowY + 6} r="6.5" fill="#111315" />
            <circle cx={elbowX} cy={elbowY + 6} r="2.4" fill={accent} />
          </g>
        ),
      };
    }

    case 'plank_core':
    default: {
      return {
        label: isEnd ? 'Toque de hombro sin rotar cadera' : 'Plancha alineada · Glúteo activo',
        head: [164, 96],
        segments: [
          { x1: 150, y1: 104, x2: 98, y2: 108, highlight: true },
          { x1: 98, y1: 108, x2: 48, y2: 136 },
          { x1: 148, y1: 106, x2: 146, y2: 138 },
          isEnd
            ? { x1: 148, y1: 106, x2: 156, y2: 100, highlight: true }
            : { x1: 148, y1: 106, x2: 158, y2: 138 },
        ],
        arrow: isEnd ? 'M 164 128 L 160 108' : undefined,
        prop: <line x1="20" y1="138" x2="220" y2="138" stroke="#CBD5E1" strokeWidth="2" />,
      };
    }
  }
}

export const ExerciseVisual: React.FC<ExerciseVisualProps> = ({
  visualId,
  accentHex = '#C2184C',
  compact = false,
  title,
}) => {
  const [phase, setPhase] = useState<0 | 1>(0);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    if (!playing) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const timer = window.setInterval(() => {
      setPhase((prev) => (prev === 0 ? 1 : 0));
    }, 1250);
    return () => window.clearInterval(timer);
  }, [playing]);

  const pose = getPoses(visualId, phase, accentHex);

  if (compact) {
    return (
      <div
        className="w-16 h-12 bg-[#F8F9FA] border border-neutral-200 flex items-center justify-center shrink-0 overflow-hidden"
        title={title || 'Ver técnica'}
      >
        <svg viewBox="0 0 240 156" className="w-full h-full" aria-hidden="true">
          {pose.prop}
          {pose.segments.map((seg, i) => (
            <line
              key={i}
              x1={seg.x1}
              y1={seg.y1}
              x2={seg.x2}
              y2={seg.y2}
              stroke={seg.highlight ? accentHex : '#111315'}
              strokeWidth={seg.highlight ? 7 : 6}
              strokeLinecap="round"
            />
          ))}
          <circle cx={pose.head[0]} cy={pose.head[1]} r="9" fill="#111315" />
        </svg>
      </div>
    );
  }

  return (
    <div className="bg-[#F8F9FA] border border-neutral-200 overflow-hidden">
      <div className="relative aspect-[16/10] w-full flex items-center justify-center px-2">
        <svg viewBox="0 0 240 156" className="w-full h-full max-h-[220px]" role="img" aria-label={title || pose.label}>
          <defs>
            <marker
              id={`arrow-${visualId}`}
              markerWidth="6"
              markerHeight="6"
              refX="5"
              refY="3"
              orient="auto"
            >
              <path d="M0,0 L6,3 L0,6 Z" fill={accentHex} />
            </marker>
          </defs>
          {/* Subtle grid lines for biomechanical sheet aesthetic */}
          <line x1="20" y1="40" x2="220" y2="40" stroke="#E5E7EB" strokeWidth="0.7" strokeDasharray="3 4" />
          <line x1="20" y1="80" x2="220" y2="80" stroke="#E5E7EB" strokeWidth="0.7" strokeDasharray="3 4" />
          <line x1="20" y1="120" x2="220" y2="120" stroke="#E5E7EB" strokeWidth="0.7" strokeDasharray="3 4" />

          {pose.prop}

          {pose.arrow && (
            <path
              d={pose.arrow}
              fill="none"
              stroke={accentHex}
              strokeWidth="2.5"
              markerEnd={`url(#arrow-${visualId})`}
            />
          )}

          {pose.segments.map((seg, i) => (
            <line
              key={i}
              x1={seg.x1}
              y1={seg.y1}
              x2={seg.x2}
              y2={seg.y2}
              stroke={seg.highlight ? accentHex : '#111315'}
              strokeWidth={seg.highlight ? 7.5 : 6.5}
              strokeLinecap="round"
              style={{ transition: 'all 420ms cubic-bezier(0.16, 1, 0.3, 1)' }}
            />
          ))}

          <circle
            cx={pose.head[0]}
            cy={pose.head[1]}
            r="9.5"
            fill="#111315"
            style={{ transition: 'all 420ms cubic-bezier(0.16, 1, 0.3, 1)' }}
          />
          <circle
            cx={pose.head[0] + 2.5}
            cy={pose.head[1] - 1.5}
            r="1.5"
            fill="#FFFFFF"
            opacity="0.7"
          />
        </svg>

        <div className="absolute bottom-2 left-3 right-3 flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-neutral-700 truncate">{pose.label}</span>
          <span className="font-mono text-[11px] text-neutral-500 whitespace-nowrap shrink-0">
            Fase {phase + 1}/2
          </span>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 px-3 py-2 border-t border-neutral-200 bg-white">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              setPhase(0);
            }}
            className={`px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              phase === 0
                ? 'bg-[#111315] text-white'
                : 'text-neutral-600 hover:bg-neutral-100'
            }`}
          >
            Fase 1 · Inicio
          </button>
          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              setPhase(1);
            }}
            className={`px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              phase === 1
                ? 'bg-[#111315] text-white'
                : 'text-neutral-600 hover:bg-neutral-100'
            }`}
          >
            Fase 2 · Final
          </button>
        </div>
        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-100 transition-colors whitespace-nowrap shrink-0"
        >
          {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          {playing ? 'Pausar' : 'Reproducir'}
        </button>
      </div>
    </div>
  );
};
