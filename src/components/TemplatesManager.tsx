import React, { useState } from 'react';
import {
  Check,
  Folder,
  FolderPlus,
  Layers,
  Plus,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { SEED_ROUTINES } from '../data/seedData';
import {
  buildDefaultCover,
  savePlanRecord,
  saveTemplateFolders,
} from '../lib/adminStore';
import {
  saveClientPlanToD1,
  saveClientRoutineDaysToD1,
} from '../lib/gymService';
import {
  BaseTemplatePlan,
  ClientProfile,
  RoutineDay,
  SavedPlanRecord,
  TemplateFolder,
} from '../types';

interface TemplatesManagerProps {
  folders: TemplateFolder[];
  onChangeFolders: (next: TemplateFolder[]) => void;
  clients: ClientProfile[];
  onAssignedToClient: (dni: string, message: string) => void;
}

export const TemplatesManager: React.FC<TemplatesManagerProps> = ({
  folders,
  onChangeFolders,
  clients,
  onAssignedToClient,
}) => {
  const [selectedFolderId, setSelectedFolderId] = useState(folders[0]?.id || '');
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderDesc, setNewFolderDesc] = useState('');
  const [showNewFolder, setShowNewFolder] = useState(false);

  const [newTplName, setNewTplName] = useState('');
  const [newTplMonth, setNewTplMonth] = useState('');
  const [showNewTpl, setShowNewTpl] = useState(false);

  // Assign modal
  const [assignPayload, setAssignPayload] = useState<{
    title: string;
    templates: BaseTemplatePlan[];
  } | null>(null);
  const [targetDni, setTargetDni] = useState(clients[0]?.dni || '');
  const [notice, setNotice] = useState<string | null>(null);

  const activeFolder = folders.find((f) => f.id === selectedFolderId) || folders[0];

  const persist = (next: TemplateFolder[]) => {
    saveTemplateFolders(next);
    onChangeFolders(next);
  };

  const handleCreateFolder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    const folder: TemplateFolder = {
      id: `folder_${Date.now().toString(36)}`,
      name: newFolderName.trim(),
      description: newFolderDesc.trim() || 'Carpeta de planificaciones base.',
      templates: [],
    };
    const next = [...folders, folder];
    persist(next);
    setSelectedFolderId(folder.id);
    setNewFolderName('');
    setNewFolderDesc('');
    setShowNewFolder(false);
    setNotice(`Carpeta "${folder.name}" creada.`);
  };

  const handleDeleteFolder = (folderId: string) => {
    const target = folders.find((f) => f.id === folderId);
    if (!target) return;
    const next = folders.filter((f) => f.id !== folderId);
    persist(next);
    if (selectedFolderId === folderId) setSelectedFolderId(next[0]?.id || '');
    setNotice(`Carpeta "${target.name}" eliminada.`);
  };

  const handleAddTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFolder || !newTplName.trim()) return;
    const baseDays = SEED_ROUTINES['40123456'] || [];
    const fallbackClient = clients[0];
    const tpl: BaseTemplatePlan = {
      id: `tpl_${Date.now().toString(36)}`,
      name: newTplName.trim(),
      monthLabel: newTplMonth.trim() || `Mes ${activeFolder.templates.length + 1}`,
      days: JSON.parse(JSON.stringify(baseDays)).map((d: RoutineDay) => ({
        ...d,
        dni: 'template',
        planLabel: newTplName.trim().toUpperCase(),
      })),
      cover: fallbackClient
        ? buildDefaultCover(fallbackClient)
        : {
            dni: 'template',
            weightKg: '',
            musclePct: '',
            adiposePct: '',
            notes: '',
            stageLabel: 'BASES DEL MOVIMIENTO',
            frequencyText: '3 veces por semana',
            programNumber: String(activeFolder.templates.length + 1),
            startDate: '',
            endDate: '',
            prepTitle: 'PREPARACIÓN PARA EL MOVIMIENTO',
            prepDescription:
              'En cada sesión realizaremos ejercicios de movilidad/estabilidad y conectores.',
            prepMobilityItems: [],
            prepActivatorItems: [],
          },
      updatedAt: new Date().toISOString(),
    };
    const next = folders.map((f) =>
      f.id === activeFolder.id ? { ...f, templates: [...f.templates, tpl] } : f,
    );
    persist(next);
    setNewTplName('');
    setNewTplMonth('');
    setShowNewTpl(false);
    setNotice(`Plantilla "${tpl.name}" agregada a ${activeFolder.name}.`);
  };

  const handleDeleteTemplate = (tplId: string) => {
    if (!activeFolder) return;
    const next = folders.map((f) =>
      f.id === activeFolder.id
        ? { ...f, templates: f.templates.filter((t) => t.id !== tplId) }
        : f,
    );
    persist(next);
  };

  const handleConfirmAssign = async () => {
    if (!assignPayload || assignPayload.templates.length === 0) return;
    const target = clients.find((c) => c.dni === targetDni);
    if (!target) {
      setNotice('Solo podés asignar plantillas a alumnos cargados en el sistema.');
      return;
    }

    const today = new Date().toISOString().split('T')[0];

    // Copy in reverse so index 0 ends up first ("Mes 1" active / "en progreso", rest queued as "archivada")
    const reversed = [...assignPayload.templates].reverse();
    let activeDays: RoutineDay[] = [];
    for (let revIdx = 0; revIdx < reversed.length; revIdx += 1) {
      const tpl = reversed[revIdx];
      const isFirstMonth = revIdx === reversed.length - 1;
      const clonedDays: RoutineDay[] = JSON.parse(JSON.stringify(tpl.days)).map(
        (d: RoutineDay) => ({
          ...d,
          id: `day_${target.dni}_${d.dayCode}`,
          dni: target.dni,
          planLabel: `${tpl.name.toUpperCase()} - ${target.fullName.toUpperCase()}`,
        }),
      );
      const record: SavedPlanRecord = {
        id: `plan_${target.dni}_${Date.now().toString(36)}_${revIdx}`,
        dni: target.dni,
        name: tpl.name,
        assignedDate: today,
        status: isFirstMonth ? 'en_progreso' : 'archivada',
        days: clonedDays,
        cover: { ...JSON.parse(JSON.stringify(tpl.cover)), dni: target.dni },
      };
      savePlanRecord(record, isFirstMonth);
      await saveClientPlanToD1(target.dni, record, isFirstMonth, target).catch(() => null);
      if (isFirstMonth) {
        activeDays = clonedDays;
      }
    }

    if (activeDays.length > 0) {
      await saveClientRoutineDaysToD1(target.dni, activeDays, target).catch(() => false);
    }

    const msg =
      assignPayload.templates.length > 1
        ? `Programa de ${assignPayload.templates.length} meses guardado en D1 para ${target.fullName}. Solo el primer mes quedó "en progreso" visible para el alumno.`
        : `Plantilla "${assignPayload.templates[0].name}" guardada en D1 para ${target.fullName} como "en progreso".`;
    setAssignPayload(null);
    setNotice(msg);
    onAssignedToClient(target.dni, msg);
  };

  return (
    <div className="space-y-5">
      <section className="bg-white border border-neutral-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="font-sheet italic text-2xl font-extrabold uppercase tracking-wide text-[#111315]">
            Carpetas de Plantillas BASE
          </h3>
          <p className="text-xs text-neutral-500 mt-0.5">
            Guardá programas de uno o varios meses y copialos rápido a cualquier alumno (solo verá el asignado como &ldquo;en progreso&rdquo;).
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowNewFolder((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#005cf8] text-white text-xs font-semibold hover:bg-[#004ad1] whitespace-nowrap"
        >
          <FolderPlus className="w-3.5 h-3.5" />
          Nueva carpeta
        </button>
      </section>

      {notice && (
        <div className="px-4 py-2.5 bg-[#F0FDF4] border border-[#BBF7D0] text-xs font-medium text-[#15803D]">
          {notice}
        </div>
      )}

      {showNewFolder && (
        <form
          onSubmit={handleCreateFolder}
          className="bg-white border border-neutral-900 p-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
        >
          <div className="sm:col-span-4">
            <label className="block text-xs font-medium text-neutral-600 mb-1">
              Nombre de la carpeta
            </label>
            <input
              type="text"
              required
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Ej: Hipertrofia · 3 meses"
              className="w-full h-10 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-[#005cf8]"
            />
          </div>
          <div className="sm:col-span-6">
            <label className="block text-xs font-medium text-neutral-600 mb-1">
              Descripción
            </label>
            <input
              type="text"
              value={newFolderDesc}
              onChange={(e) => setNewFolderDesc(e.target.value)}
              placeholder="Nivel, objetivo o frecuencia..."
              className="w-full h-10 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-[#005cf8]"
            />
          </div>
          <div className="sm:col-span-2 flex gap-2">
            <button
              type="submit"
              className="w-full h-10 bg-[#005cf8] text-white text-xs font-semibold hover:bg-[#004ad1]"
            >
              Crear
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Folders list */}
        <aside className="lg:col-span-4 bg-white border border-neutral-200 divide-y divide-neutral-200">
          {folders.map((folder) => {
            const active = activeFolder?.id === folder.id;
            return (
              <div
                key={folder.id}
                className={`p-4 flex items-start justify-between gap-2 cursor-pointer transition-colors ${
                  active ? 'bg-[#EEF4FF] border-l-4 border-l-[#005cf8]' : 'hover:bg-[#FAFAFA]'
                }`}
                onClick={() => setSelectedFolderId(folder.id)}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Folder
                      className={`w-4 h-4 shrink-0 ${active ? 'text-[#005cf8]' : 'text-neutral-500'}`}
                    />
                    <span className="text-sm font-bold text-[#111315] truncate">
                      {folder.name}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-500 mt-1 line-clamp-2">
                    {folder.description}
                  </p>
                  <p className="text-[11px] font-mono text-[#005cf8] font-semibold mt-1.5">
                    {folder.templates.length} {folder.templates.length === 1 ? 'mes' : 'meses'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteFolder(folder.id);
                  }}
                  aria-label={`Eliminar carpeta ${folder.name}`}
                  className="p-1 text-neutral-400 hover:text-[#B91C1C]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </aside>

        {/* Active Folder Templates */}
        <div className="lg:col-span-8 space-y-4">
          {activeFolder ? (
            <section className="bg-white border border-neutral-200 overflow-hidden">
              <div className="bg-[#0A0A0C] text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="font-sheet italic text-lg font-extrabold uppercase tracking-wider">
                    {activeFolder.name}
                  </h4>
                  <p className="text-[11px] text-neutral-400">{activeFolder.description}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {activeFolder.templates.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        setTargetDni(clients[0]?.dni || '');
                        setAssignPayload({
                          title: `Programa completo (${activeFolder.templates.length} meses) · ${activeFolder.name}`,
                          templates: activeFolder.templates,
                        });
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#005cf8] text-white text-xs font-semibold hover:bg-[#004ad1] whitespace-nowrap"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      Asignar todos los meses
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowNewTpl((v) => !v)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-white text-[#111315] text-xs font-semibold hover:bg-neutral-200 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Agregar mes
                  </button>
                </div>
              </div>

              {showNewTpl && (
                <form
                  onSubmit={handleAddTemplate}
                  className="p-4 bg-[#FAFAFA] border-b border-neutral-200 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
                >
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-medium text-neutral-600 mb-1">
                      Etiqueta
                    </label>
                    <input
                      type="text"
                      value={newTplMonth}
                      onChange={(e) => setNewTplMonth(e.target.value)}
                      placeholder="Mes 4"
                      className="w-full h-9 px-2.5 border border-neutral-300 text-xs bg-white"
                    />
                  </div>
                  <div className="sm:col-span-6">
                    <label className="block text-[11px] font-medium text-neutral-600 mb-1">
                      Nombre de la plantilla
                    </label>
                    <input
                      type="text"
                      required
                      value={newTplName}
                      onChange={(e) => setNewTplName(e.target.value)}
                      placeholder="Ej: Mes 4 · Potencia y transferencia"
                      className="w-full h-9 px-2.5 border border-neutral-300 text-xs bg-white"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <button
                      type="submit"
                      className="w-full h-9 bg-[#005cf8] text-white text-xs font-semibold hover:bg-[#004ad1]"
                    >
                      Guardar mes
                    </button>
                  </div>
                </form>
              )}

              <div className="divide-y divide-neutral-200">
                {activeFolder.templates.length === 0 ? (
                  <p className="p-8 text-center text-xs text-neutral-500">
                    Esta carpeta no tiene plantillas todavía. Tocá &ldquo;Agregar mes&rdquo; o guardá desde el Planificador.
                  </p>
                ) : (
                  activeFolder.templates.map((tpl) => (
                    <div
                      key={tpl.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAFAFA]"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 bg-[#EEF4FF] text-[#005cf8] border border-[#005cf8]/30">
                            {tpl.monthLabel || 'Base'}
                          </span>
                          <span className="text-sm font-bold text-[#111315]">{tpl.name}</span>
                        </div>
                        <p className="text-xs text-neutral-500 mt-1">
                          {tpl.days.length} días ({tpl.days.map((d) => d.dayCode).join(', ')}) ·{' '}
                          {tpl.cover.stageLabel}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setTargetDni(clients[0]?.dni || '');
                            setAssignPayload({
                              title: tpl.name,
                              templates: [tpl],
                            });
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0A0A0C] text-white text-xs font-semibold hover:bg-neutral-800 whitespace-nowrap"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          Asignar a alumno
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTemplate(tpl.id)}
                          aria-label={`Eliminar ${tpl.name}`}
                          className="p-1.5 text-neutral-400 hover:text-[#B91C1C]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          ) : (
            <div className="bg-white border border-neutral-200 p-8 text-center text-xs text-neutral-500">
              Creá tu primera carpeta de Plantillas BASE para organizar planes de varios meses.
            </div>
          )}
        </div>
      </div>

      {/* Assign Modal */}
      {assignPayload && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4"
          onClick={() => setAssignPayload(null)}
        >
          <div
            className="w-full max-w-md bg-white border border-neutral-300 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#0A0A0C] text-white px-5 py-3.5 flex items-center justify-between">
              <h4 className="font-sheet italic text-lg font-extrabold uppercase">
                Asignar a alumno
              </h4>
              <button
                type="button"
                onClick={() => setAssignPayload(null)}
                className="text-neutral-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-neutral-600">
                Vas a copiar <strong className="text-[#111315]">{assignPayload.title}</strong> al
                historial del alumno. Solo el primer mes quedará marcado como{' '}
                <strong className="text-[#005cf8]">En progreso</strong> (visible para el alumno).
              </p>
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Alumno destino (cargados en sistema)
                </label>
                {clients.length === 0 ? (
                  <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] px-3 py-2">
                    No hay alumnos cargados en el sistema. Creá un alumno primero desde Caja y Cuotas.
                  </p>
                ) : (
                  <select
                    value={targetDni}
                    onChange={(e) => setTargetDni(e.target.value)}
                    className="w-full h-10 px-3 border border-neutral-300 text-sm bg-white"
                  >
                    {clients.map((c) => (
                      <option key={c.dni} value={c.dni}>
                        {c.fullName} · DNI {c.dni}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setAssignPayload(null)}
                  className="px-3.5 py-2 text-xs font-medium text-neutral-600 hover:text-[#111315]"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={clients.length === 0}
                  onClick={handleConfirmAssign}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#005cf8] text-white text-xs font-semibold hover:bg-[#004ad1] disabled:opacity-50"
                >
                  <Check className="w-3.5 h-3.5" />
                  Confirmar asignación
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
