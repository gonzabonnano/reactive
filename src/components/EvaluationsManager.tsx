import React, { useEffect, useMemo, useState } from 'react';
import { Activity, Plus, Trash2, TrendingUp } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { isProvisoryDni } from '../data/decemberRosterImport';
import {
  EVALUATION_PRESETS,
  loadClientEvaluations,
  saveClientEvaluations,
} from '../lib/adminStore';
import { formatDateEs } from '../lib/utils';
import { ClientProfile, EvaluationRecord } from '../types';

interface EvaluationsManagerProps {
  clients: ClientProfile[];
  onPreviewClient?: (dni: string) => void;
}

const CUSTOM_OPTION = '__custom__';

export const EvaluationsManager: React.FC<EvaluationsManagerProps> = ({
  clients,
  onPreviewClient,
}) => {
  const [selectedDni, setSelectedDni] = useState(clients[0]?.dni || '');
  const [records, setRecords] = useState<EvaluationRecord[]>([]);
  const [activeChartTest, setActiveChartTest] = useState<string>('Salto CMJ');

  // Add record form state
  const [testChoice, setTestChoice] = useState<string>('Salto CMJ');
  const [customTestName, setCustomTestName] = useState('');
  const [unit, setUnit] = useState('cm');
  const [valueInput, setValueInput] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [notes, setNotes] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const selectedClient = useMemo(
    () => clients.find((c) => c.dni === selectedDni) || clients[0],
    [clients, selectedDni],
  );

  useEffect(() => {
    if (!selectedClient) return;
    const loaded = loadClientEvaluations(selectedClient.dni);
    setRecords(loaded);
    const availableTests = Array.from(new Set(loaded.map((r) => r.testName)));
    if (availableTests.length > 0 && !availableTests.includes(activeChartTest)) {
      setActiveChartTest(availableTests[0]);
    } else if (availableTests.length === 0) {
      setActiveChartTest('Salto CMJ');
    }
    setFeedback(null);
  }, [selectedClient]);

  const recordedTests = useMemo(() => {
    const set = new Set<string>(records.map((r) => r.testName));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [records]);

  const handleTestChoiceChange = (val: string) => {
    setTestChoice(val);
    if (val !== CUSTOM_OPTION) {
      const preset = EVALUATION_PRESETS.find((p) => p.name === val);
      if (preset) setUnit(preset.unit);
    }
  };

  const handleAddEvaluation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient) return;

    const finalTestName = (testChoice === CUSTOM_OPTION ? customTestName : testChoice).trim();
    const numericVal = parseFloat(valueInput.replace(',', '.'));
    if (!finalTestName || Number.isNaN(numericVal)) return;

    const newRecord: EvaluationRecord = {
      id: `ev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      dni: selectedClient.dni,
      testName: finalTestName,
      unit: unit.trim() || 'cm',
      value: numericVal,
      date: date || new Date().toISOString().split('T')[0],
      notes: notes.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    const next = [...records, newRecord].sort((a, b) => a.date.localeCompare(b.date));
    setRecords(next);
    saveClientEvaluations(selectedClient.dni, next);
    setActiveChartTest(finalTestName);
    setValueInput('');
    setNotes('');
    if (testChoice === CUSTOM_OPTION) setCustomTestName('');
    setFeedback(`Evaluación "${finalTestName}" (${numericVal} ${newRecord.unit}) guardada para ${selectedClient.fullName}.`);
  };

  const handleDeleteRecord = (id: string) => {
    if (!selectedClient) return;
    const next = records.filter((r) => r.id !== id);
    setRecords(next);
    saveClientEvaluations(selectedClient.dni, next);
    setFeedback('Registro eliminado del historial.');
  };

  const chartSeries = useMemo(() => {
    return records
      .filter((r) => r.testName.toLowerCase() === activeChartTest.toLowerCase())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((r) => ({
        ...r,
        dateLabel: formatDateEs(r.date).slice(0, 5), // DD/MM
      }));
  }, [records, activeChartTest]);

  const activeUnit = chartSeries[0]?.unit || EVALUATION_PRESETS.find((p) => p.name === activeChartTest)?.unit || 'cm';
  const latest = chartSeries[chartSeries.length - 1];
  const first = chartSeries[0];
  const best = chartSeries.reduce<EvaluationRecord | null>((acc, item) => {
    if (!acc) return item;
    // For time tests (s), lower is better; otherwise higher is better
    if (activeUnit.toLowerCase() === 's') return item.value < acc.value ? item : acc;
    return item.value > acc.value ? item : acc;
  }, null);

  const delta = latest && first && chartSeries.length > 1 ? +(latest.value - first.value).toFixed(2) : 0;
  const deltaPct =
    latest && first && first.value !== 0 && chartSeries.length > 1
      ? +(((latest.value - first.value) / first.value) * 100).toFixed(1)
      : 0;

  if (clients.length === 0) {
    return (
      <div className="bg-white border border-neutral-200 p-8 text-center text-sm text-neutral-500">
        Primero creá o cargá al menos un alumno en la pestaña Caja y Cuotas.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Selector Bar */}
      <section className="bg-white border border-neutral-200 p-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="flex-1 max-w-md">
          <label
            htmlFor="eval-client-select"
            className="block text-xs font-semibold text-neutral-600 mb-1.5"
          >
            Elegir alumno para ver y cargar evaluaciones
          </label>
          <select
            id="eval-client-select"
            value={selectedDni}
            onChange={(e) => setSelectedDni(e.target.value)}
            className="w-full h-11 px-3 border border-neutral-300 text-sm font-medium bg-white focus:outline-none focus:border-[#005cf8]"
          >
            {clients.map((c) => (
              <option key={c.dni} value={c.dni}>
                {isProvisoryDni(c.dni) ? c.fullName : `${c.fullName} · DNI ${c.dni}`}
              </option>
            ))}
          </select>
        </div>

        {selectedClient && onPreviewClient && (
          <button
            type="button"
            onClick={() => onPreviewClient(selectedClient.dni)}
            className="px-3.5 py-2.5 border border-neutral-300 bg-white text-xs font-semibold text-[#111315] hover:border-[#005cf8] hover:text-[#005cf8] whitespace-nowrap"
          >
            Ver ficha del alumno
          </button>
        )}
      </section>

      {feedback && (
        <div className="px-4 py-2.5 bg-[#F0FDF4] border border-[#BBF7D0] text-xs font-medium text-[#15803D]">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Add New Evaluation Record */}
        <form
          onSubmit={handleAddEvaluation}
          className="lg:col-span-4 bg-white border border-neutral-200 p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#005cf8]" />
            <h3 className="font-sheet italic text-lg font-extrabold uppercase tracking-wide text-[#111315]">
              Cargar evaluación
            </h3>
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-600 mb-1">
              Ejercicio / test evaluado
            </label>
            <select
              value={testChoice}
              onChange={(e) => handleTestChoiceChange(e.target.value)}
              className="w-full h-10 px-3 border border-neutral-300 text-sm bg-white focus:outline-none focus:border-[#005cf8]"
            >
              {EVALUATION_PRESETS.map((p) => (
                <option key={p.name} value={p.name}>
                  {p.name} ({p.unit})
                </option>
              ))}
              <option value={CUSTOM_OPTION}>+ Otro test personalizado...</option>
            </select>
          </div>

          {testChoice === CUSTOM_OPTION && (
            <div>
              <label className="block text-xs font-medium text-neutral-600 mb-1">
                Nombre del test
              </label>
              <input
                type="text"
                required
                value={customTestName}
                onChange={(e) => setCustomTestName(e.target.value)}
                placeholder="Ej: Salto horizontal, Plancha lateral"
                className="w-full h-10 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-[#005cf8]"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-neutral-600 mb-1">Resultado</label>
              <input
                type="number"
                step="0.01"
                required
                value={valueInput}
                onChange={(e) => setValueInput(e.target.value)}
                placeholder="Ej: 34.5"
                className="w-full h-10 px-3 border border-neutral-300 text-sm font-mono focus:outline-none focus:border-[#005cf8]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-600 mb-1">Unidad</label>
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="cm, kg, s..."
                className="w-full h-10 px-3 border border-neutral-300 text-sm font-mono focus:outline-none focus:border-[#005cf8]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-600 mb-1">Fecha</label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full h-10 px-3 border border-neutral-300 text-sm font-mono focus:outline-none focus:border-[#005cf8]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-600 mb-1">
              Observaciones (opcional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej: Sin brazos, superficie firme, RIR 1"
              className="w-full h-10 px-3 border border-neutral-300 text-xs focus:outline-none focus:border-[#005cf8]"
            />
          </div>

          <button
            type="submit"
            className="w-full h-10 inline-flex items-center justify-center gap-1.5 bg-[#005cf8] text-white text-xs font-semibold hover:bg-[#004ad1] transition-colors"
          >
            <Plus className="w-4 h-4" />
            Registrar medición
          </button>
        </form>

        {/* Right: Progression Chart + Metrics */}
        <section className="lg:col-span-8 bg-white border border-neutral-200 overflow-hidden">
          <div className="bg-[#0A0A0C] text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#6EA8FF]" />
              <h3 className="font-sheet italic text-lg font-extrabold uppercase tracking-wider">
                Progresión · {activeChartTest}
              </h3>
            </div>
            <span className="text-[11px] font-mono text-neutral-400">
              {selectedClient?.fullName}
            </span>
          </div>

          {/* Test switcher tabs */}
          {recordedTests.length > 0 && (
            <div className="px-5 py-3 border-b border-neutral-200 flex items-center gap-1.5 overflow-x-auto bg-[#FAFAFA]">
              {recordedTests.map((testName) => (
                <button
                  key={testName}
                  type="button"
                  onClick={() => setActiveChartTest(testName)}
                  className={`px-3 py-1.5 text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                    activeChartTest.toLowerCase() === testName.toLowerCase()
                      ? 'bg-[#005cf8] text-white border-[#005cf8]'
                      : 'bg-white text-neutral-700 border-neutral-300 hover:border-[#005cf8]'
                  }`}
                >
                  {testName}
                </button>
              ))}
            </div>
          )}

          <div className="p-5 space-y-5">
            {/* KPI Summary Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-4 border-b border-neutral-200">
              <div>
                <p className="text-[11px] text-neutral-500">Último registro</p>
                <p className="mt-0.5 font-mono tabular-nums text-xl font-bold text-[#111315]">
                  {latest ? `${latest.value} ${latest.unit}` : '—'}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-neutral-500">Mejor marca</p>
                <p className="mt-0.5 font-mono tabular-nums text-xl font-bold text-[#005cf8]">
                  {best ? `${best.value} ${best.unit}` : '—'}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-neutral-500">Evolución total</p>
                <p
                  className={`mt-0.5 font-mono tabular-nums text-xl font-bold ${
                    chartSeries.length < 2
                      ? 'text-neutral-400'
                      : delta >= 0
                      ? 'text-[#15803D]'
                      : 'text-[#B91C1C]'
                  }`}
                >
                  {chartSeries.length < 2
                    ? '—'
                    : `${delta >= 0 ? '+' : ''}${delta} ${activeUnit} (${deltaPct >= 0 ? '+' : ''}${deltaPct}%)`}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-neutral-500">Mediciones</p>
                <p className="mt-0.5 font-mono tabular-nums text-xl font-bold text-[#111315]">
                  {chartSeries.length}
                </p>
              </div>
            </div>

            {/* Area Chart */}
            {chartSeries.length > 0 ? (
              <div className="h-[240px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartSeries} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                    <defs>
                      <linearGradient id="evalGradBlue" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#005cf8" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#005cf8" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                    <XAxis
                      dataKey="dateLabel"
                      tick={{ fontSize: 11, fill: '#6B7280' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#6B7280' }}
                      axisLine={false}
                      tickLine={false}
                      domain={['auto', 'auto']}
                      unit={` ${activeUnit}`}
                    />
                    <Tooltip
                      contentStyle={{
                        border: '1px solid #E5E7EB',
                        borderRadius: 0,
                        fontSize: 12,
                        backgroundColor: '#FFFFFF',
                      }}
                      formatter={(val: unknown) => [`${val} ${activeUnit}`, activeChartTest]}
                    />
                    <Area
                      type="monotone"
                      dataKey="value"
                      stroke="#005cf8"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#evalGradBlue)"
                      dot={{ r: 4.5, fill: '#005cf8', stroke: '#FFFFFF', strokeWidth: 2 }}
                      activeDot={{ r: 6.5, fill: '#0A0A0C' }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-[180px] bg-[#FAFAFA] border border-dashed border-neutral-300 flex flex-col items-center justify-center p-6 text-center">
                <p className="text-sm font-semibold text-neutral-700">
                  Sin evaluaciones registradas todavía
                </p>
                <p className="text-xs text-neutral-500 mt-1">
                  Cargá una medición como <strong>Salto CMJ</strong> a la izquierda para empezar a ver el gráfico de evolución.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* History Table */}
      <section className="bg-white border border-neutral-200 overflow-hidden">
        <div className="px-5 py-3 bg-[#F8F9FA] border-b border-neutral-200 flex items-center justify-between">
          <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-700">
            Historial completo de evaluaciones ({records.length})
          </h4>
        </div>

        {records.length === 0 ? (
          <div className="p-6 text-center text-xs text-neutral-500">
            Todavía no hay registros en el historial de {selectedClient?.fullName}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-white border-b border-neutral-200 text-neutral-500">
                  <th className="py-2.5 px-4 font-semibold">Fecha</th>
                  <th className="py-2.5 px-4 font-semibold">Evaluación</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Resultado</th>
                  <th className="py-2.5 px-4 font-semibold">Notas</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {[...records]
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .map((rec) => (
                    <tr key={rec.id} className="hover:bg-[#FAFAFA]">
                      <td className="py-2.5 px-4 font-mono tabular-nums text-neutral-600 whitespace-nowrap">
                        {formatDateEs(rec.date)}
                      </td>
                      <td className="py-2.5 px-4">
                        <button
                          type="button"
                          onClick={() => setActiveChartTest(rec.testName)}
                          className="font-semibold text-[#111315] hover:text-[#005cf8]"
                        >
                          {rec.testName}
                        </button>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-[#005cf8] whitespace-nowrap">
                        {rec.value} {rec.unit}
                      </td>
                      <td className="py-2.5 px-4 text-neutral-600 max-w-xs truncate">
                        {rec.notes || '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteRecord(rec.id)}
                          aria-label={`Eliminar evaluación ${rec.testName}`}
                          className="p-1 text-neutral-400 hover:text-[#B91C1C]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
