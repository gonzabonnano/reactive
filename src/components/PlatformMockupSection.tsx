import React, { useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  ClipboardList,
  Play,
  TrendingUp,
  User,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts';

type MockupScreen = 'perfil' | 'planificacion' | 'progresos';

const CMJ_PREVIEW_DATA = [
  { mes: 'Sep', val: 29.4 },
  { mes: 'Oct', val: 31.1 },
  { mes: 'Nov', val: 32.8 },
  { mes: 'Dic', val: 34.2 },
];

const SCREENS: {
  id: MockupScreen;
  label: string;
  desc: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  {
    id: 'perfil',
    label: 'Perfil y Membresía',
    desc: 'Tu credencial digital REACTIVE con foto, plan activo, vencimiento y estado de cuota siempre al día.',
    icon: User,
  },
  {
    id: 'planificacion',
    label: 'Planificación diaria',
    desc: 'Preparación para el movimiento, días A, B y C por bloques, cargas en kg y video de cada ejercicio.',
    icon: ClipboardList,
  },
  {
    id: 'progresos',
    label: 'Progresos y Evaluaciones',
    desc: 'Seguimiento real de tus kilos levantados y tests como Salto CMJ con gráficos claros mes a mes.',
    icon: TrendingUp,
  },
];

const SCREEN_ORDER: MockupScreen[] = ['perfil', 'planificacion', 'progresos'];

export const PlatformMockupSection: React.FC = () => {
  const [screen, setScreen] = useState<MockupScreen>('perfil');
  const [cycleKey, setCycleKey] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setScreen((prev) => {
        const idx = SCREEN_ORDER.indexOf(prev);
        return SCREEN_ORDER[(idx + 1) % SCREEN_ORDER.length];
      });
    }, 4000);
    return () => window.clearInterval(timer);
  }, [cycleKey]);

  const handleManualSelect = (next: MockupScreen) => {
    setScreen(next);
    setCycleKey((k) => k + 1);
  };

  return (
    <section
      id="plataforma"
      className="bg-[#0A0A0C] text-[#F7F5F2] py-16 lg:py-24 overflow-hidden"
    >
      <div className="max-w-6xl mx-auto px-5 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
        {/* Left copy & interactive screen tabs */}
        <div className="lg:col-span-6 space-y-8">
          <div>
            <p className="text-xs font-semibold text-[#6EA8FF] mb-2">
              Plataforma de alumnos
            </p>
            <h2 className="font-sheet italic text-4xl sm:text-5xl font-extrabold uppercase tracking-tight leading-[0.95] text-white text-balance">
              Tu proceso entero en tu celular.
            </h2>
            <p className="mt-4 text-sm sm:text-base text-neutral-300 leading-relaxed max-w-lg">
              Cada alumno accede con su DNI a una plataforma pensada para entrenar mejor:
              rutina en bloques, videos técnicos, control de cargas y evolución de evaluaciones.
            </p>
          </div>

          <div className="space-y-2.5">
            {SCREENS.map((item) => {
              const Icon = item.icon;
              const isActive = screen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleManualSelect(item.id)}
                  className={`w-full text-left p-4 border transition-colors flex items-start gap-3.5 ${
                    isActive
                      ? 'bg-[#14171D] border-[#005cf8] text-white'
                      : 'bg-white/[0.02] border-white/10 text-neutral-300 hover:border-white/30'
                  }`}
                >
                  <div
                    className={`w-9 h-9 flex items-center justify-center shrink-0 ${
                      isActive ? 'bg-[#005cf8] text-white' : 'bg-white/10 text-neutral-300'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-bold leading-snug">{item.label}</p>
                    <p className="mt-1 text-xs text-neutral-400 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Realistic Smartphone Mockup */}
        <div className="lg:col-span-6 flex justify-center">
          <div className="relative w-full max-w-[330px]">
            {/* Ambient subtle blue glow */}
            <div
              aria-hidden="true"
              className="absolute -inset-6 bg-[#005cf8]/15 blur-3xl rounded-full pointer-events-none"
            />

            {/* Phone bezel */}
            <div className="relative bg-[#111317] border-[6px] border-[#262A33] rounded-[38px] shadow-2xl overflow-hidden">
              {/* Top Speaker / Dynamic Notch */}
              <div className="bg-[#0A0A0C] pt-3 pb-2.5 px-5 flex items-center justify-between text-[10px] font-mono text-neutral-400">
                <span>9:41</span>
                <div className="w-16 h-3.5 bg-[#1D2027] rounded-full" />
                <span>100%</span>
              </div>

              {/* Phone App Header */}
              <div className="bg-[#0A0A0C] border-b border-white/10 px-4 py-2.5 flex items-center justify-between">
                <img
                  src="/assets/brand/reactive_logo_white.png"
                  alt="REACTIVE"
                  className="h-4 w-auto object-contain"
                />
                <img
                  src="/assets/brand/reactive_isotipo_white.png"
                  alt=""
                  className="h-5 w-5 object-contain opacity-90"
                />
              </div>

              {/* Live App Screen Viewport */}
              <div className="bg-[#F4F5F6] min-h-[430px] p-3.5 text-[#111315] flex flex-col justify-between">
                {screen === 'perfil' && (
                  <div className="space-y-3">
                    {/* Membership card replica */}
                    <div className="bg-gradient-to-br from-[#0B0E14] via-[#131926] to-[#0B0E14] text-white p-4 border border-white/10 relative overflow-hidden">
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-[9px] font-mono uppercase tracking-widest text-[#6EA8FF]">
                          Membresía activa
                        </span>
                        <span className="text-[9px] font-mono px-1.5 py-0.5 bg-[#15803D] text-white font-bold">
                          AL DÍA
                        </span>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-full bg-[#005cf8] border-2 border-white/80 flex items-center justify-center font-sheet italic text-lg font-extrabold shrink-0">
                          VG
                        </div>
                        <div className="min-w-0">
                          <p className="font-sheet italic text-lg font-extrabold uppercase leading-none truncate">
                            Valentina Gómez
                          </p>
                          <p className="text-[10px] font-mono text-neutral-300 mt-1">
                            DNI 40.123.456
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-[10px]">
                        <div>
                          <p className="text-neutral-400">Plan actual</p>
                          <p className="font-semibold text-white">Semipersonalizado 3x</p>
                        </div>
                        <div className="text-right">
                          <p className="text-neutral-400">Vencimiento</p>
                          <p className="font-mono font-bold text-[#6EA8FF]">Día 10</p>
                        </div>
                      </div>
                    </div>

                    <div className="bg-white border border-neutral-200 p-3 space-y-2.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                        Resumen del mes
                      </p>
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="bg-[#FAFAFA] border border-neutral-200 p-2.5">
                          <p className="text-[9px] text-neutral-500">Sesiones hechas</p>
                          <p className="font-mono text-lg font-bold text-[#111315]">11 / 12</p>
                        </div>
                        <div className="bg-[#FAFAFA] border border-neutral-200 p-2.5">
                          <p className="text-[9px] text-neutral-500">Salto CMJ</p>
                          <p className="font-mono text-lg font-bold text-[#005cf8]">34.2 cm</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 text-[10px] text-[#15803D] pt-1">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Cuota de diciembre al día</span>
                      </div>
                    </div>
                  </div>
                )}

                {screen === 'planificacion' && (
                  <div className="space-y-2.5">
                    {/* Stacked warm-up tab */}
                    <div className="bg-[#005cf8] text-white px-2.5 py-1.5 text-center font-sheet italic text-[11px] font-extrabold uppercase tracking-wider">
                      Preparación para el movimiento
                    </div>

                    {/* Day tabs below */}
                    <div className="grid grid-cols-3 gap-1">
                      <div className="bg-[#111315] text-white py-1 text-center font-sheet italic text-[11px] font-extrabold">
                        DÍA "A"
                      </div>
                      <div className="bg-white border border-neutral-200 text-neutral-600 py-1 text-center font-sheet italic text-[11px] font-extrabold">
                        DÍA "B"
                      </div>
                      <div className="bg-white border border-neutral-200 text-neutral-600 py-1 text-center font-sheet italic text-[11px] font-extrabold">
                        DÍA "C"
                      </div>
                    </div>

                    {/* B1 Block */}
                    <div className="bg-white border border-neutral-200 overflow-hidden">
                      <div className="bg-[#C2184C] text-white px-2.5 py-1 flex items-center justify-between text-[10px] font-sheet italic font-extrabold uppercase">
                        <span>B1 · Fuerza base</span>
                        <span>RIR 2</span>
                      </div>
                      <div className="p-2.5 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-[11px] font-bold text-[#111315] leading-tight">
                              01 · Hip Thrust con barra
                            </p>
                            <p className="text-[9px] text-neutral-500 mt-0.5">
                              4 × 8 · Pausa 1s arriba · 2&apos;
                            </p>
                          </div>
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-[#EEF4FF] text-[#005cf8] text-[9px] font-bold shrink-0">
                            <Play className="w-2.5 h-2.5 fill-current" />
                            Video
                          </span>
                        </div>
                        <div className="grid grid-cols-4 gap-1 text-center font-mono text-[10px]">
                          {['80 kg', '85 kg', '85 kg', '90 kg'].map((kg, idx) => (
                            <div
                              key={idx}
                              className="bg-[#F4F5F6] border border-neutral-200 py-1 font-semibold text-[#111315]"
                            >
                              {kg}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* B2 Block */}
                    <div className="bg-white border border-neutral-200 overflow-hidden">
                      <div className="bg-[#4E744B] text-white px-2.5 py-1 flex items-center justify-between text-[10px] font-sheet italic font-extrabold uppercase">
                        <span>B2 · Complementario</span>
                        <span>RIR 2</span>
                      </div>
                      <div className="p-2.5 flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[11px] font-bold text-[#111315] leading-tight">
                            02 · Estocada búlgara mancuerna
                          </p>
                          <p className="text-[9px] text-neutral-500 mt-0.5">
                            3 × 10 c/u · Control excéntrico
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-[#EEF4FF] text-[#005cf8] text-[9px] font-bold shrink-0">
                          <Play className="w-2.5 h-2.5 fill-current" />
                          Video
                        </span>
                      </div>
                    </div>

                    {/* B3 Block */}
                    <div className="bg-white border border-neutral-200 overflow-hidden">
                      <div className="bg-[#356299] text-white px-2.5 py-1 flex items-center justify-between text-[10px] font-sheet italic font-extrabold uppercase">
                        <span>B3 · Auxiliar / Core</span>
                      </div>
                      <div className="px-2.5 py-2 flex items-center justify-between">
                        <p className="text-[11px] font-bold text-[#111315]">
                          03 · Plancha con desplazamiento
                        </p>
                        <span className="text-[9px] font-mono text-neutral-500">3 × 30&quot;</span>
                      </div>
                    </div>
                  </div>
                )}

                {screen === 'progresos' && (
                  <div className="space-y-3">
                    <div className="bg-white border border-neutral-200 p-3">
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-1.5">
                          <Activity className="w-3.5 h-3.5 text-[#005cf8]" />
                          <span className="text-[11px] font-bold text-[#111315]">
                            Evaluación · Salto CMJ
                          </span>
                        </div>
                        <span className="text-[10px] font-mono font-bold text-[#15803D]">
                          +16.3%
                        </span>
                      </div>

                      <div className="h-[145px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart
                            data={CMJ_PREVIEW_DATA}
                            margin={{ top: 6, right: 6, left: -24, bottom: 0 }}
                          >
                            <defs>
                              <linearGradient id="mockCmjGrad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#005cf8" stopOpacity={0.28} />
                                <stop offset="95%" stopColor="#005cf8" stopOpacity={0.02} />
                              </linearGradient>
                            </defs>
                            <XAxis
                              dataKey="mes"
                              tick={{ fontSize: 10, fill: '#6B7280' }}
                              axisLine={false}
                              tickLine={false}
                            />
                            <YAxis
                              domain={[27, 36]}
                              tick={{ fontSize: 9, fill: '#6B7280' }}
                              axisLine={false}
                              tickLine={false}
                            />
                            <Area
                              type="monotone"
                              dataKey="val"
                              stroke="#005cf8"
                              strokeWidth={2.5}
                              fill="url(#mockCmjGrad)"
                              isAnimationActive={false}
                              dot={{ r: 3.5, fill: '#005cf8', stroke: '#fff', strokeWidth: 1.5 }}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-neutral-100 mt-1">
                        <div>
                          <p className="text-[9px] text-neutral-500">Inicial</p>
                          <p className="font-mono text-sm font-bold text-neutral-700">29.4 cm</p>
                        </div>
                        <div className="text-right">
                          <p className="text-[9px] text-neutral-500">Actual (PR)</p>
                          <p className="font-mono text-sm font-bold text-[#005cf8]">34.2 cm</p>
                        </div>
                      </div>
                    </div>

                    <div className="bg-white border border-neutral-200 p-3 space-y-2">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                        Récords personales
                      </p>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#111315]">Hip Thrust RM</span>
                        <span className="font-mono font-bold text-[#C2184C]">112 kg</span>
                      </div>
                      <div className="flex items-center justify-between text-xs pt-1.5 border-t border-neutral-100">
                        <span className="font-medium text-[#111315]">Sentadilla Goblet</span>
                        <span className="font-mono font-bold text-[#4E744B]">36 kg</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Bottom App Nav inside mockup */}
                <div className="mt-3 pt-2 border-t border-neutral-300 grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'perfil', label: 'Perfil', icon: User },
                      { id: 'planificacion', label: 'Rutina', icon: ClipboardList },
                      { id: 'progresos', label: 'Progreso', icon: TrendingUp },
                    ] as const
                  ).map((nav) => {
                    const NavIcon = nav.icon;
                    const active = screen === nav.id;
                    return (
                      <button
                        key={nav.id}
                        type="button"
                        onClick={() => handleManualSelect(nav.id)}
                        className={`flex flex-col items-center gap-0.5 py-1 text-[9px] font-semibold transition-colors ${
                          active ? 'text-[#005cf8]' : 'text-neutral-400 hover:text-neutral-700'
                        }`}
                      >
                        <NavIcon className="w-3.5 h-3.5" />
                        <span>{nav.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
