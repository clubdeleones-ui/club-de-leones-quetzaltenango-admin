import React, { useState, useMemo } from 'react';
import { 
  Plus, Calendar, Search, Filter, Edit, Trash2, Gift, Building, X, Loader2, Users, Check, Upload, ChevronLeft, ChevronRight, Phone, Printer, Sparkles, FileSpreadsheet, Globe, MapPin, HeartHandshake, UserCheck, AlertTriangle, RefreshCw, Download, Copy, MessageCircle, LayoutGrid, List, CheckCircle2, Clock
} from 'lucide-react';
import { Actividad, SolicitudVoluntario, RegistroParticipacion } from '../../types';
import { firebaseService } from '../../services/firebaseService';
import { useClubData } from '../../context/ClubDataContext';
import { useModal } from '../../context/ModalContext';
import { compressImageFile, validateImageFile } from '../../utils/imageCompressor';
import { formatDisplayDate, safeGetTime } from '../../utils/dateSpanishFormatter';
import { GoogleSheetsImporterModal } from '../../components/GoogleSheetsImporterModal';

export const AdminCalendario: React.FC = () => {
  const { 
    actividades: dbActividades, 
    voluntarios: dbVoluntarios,
    solicitudes: dbSolicitudes 
  } = useClubData();

  const { showAlert, showConfirm } = useModal();

  const [actividades, setActividades] = useState<Actividad[]>(dbActividades);
  const [voluntarios, setVoluntarios] = useState<SolicitudVoluntario[]>(dbVoluntarios);
  const [participaciones, setParticipaciones] = useState<RegistroParticipacion[]>([]);
  const [loadingParticipaciones, setLoadingParticipaciones] = useState(false);

  React.useEffect(() => {
    setActividades(dbActividades);
  }, [dbActividades]);

  React.useEffect(() => {
    setVoluntarios(dbVoluntarios);
  }, [dbVoluntarios]);

  const fetchParticipaciones = async () => {
    setLoadingParticipaciones(true);
    try {
      const list = await firebaseService.getRegistroParticipaciones();
      setParticipaciones(list);
    } catch (error) {
      console.error("Error loading participations:", error);
    } finally {
      setLoadingParticipaciones(false);
    }
  };

  React.useEffect(() => {
    fetchParticipaciones();
  }, []);

  const [calendarioSubTab, setCalendarioSubTab] = useState<'lista' | 'voluntarios' | 'asistentes' | 'salon'>('lista');
  const [showSheetsModal, setShowSheetsModal] = useState(false);

  // Salon Management State & Helpers
  const [salonFilterStatus, setSalonFilterStatus] = useState<'Todos' | 'Pendiente' | 'Aprobada' | 'Rechazada'>('Todos');
  const [salonSearchTerm, setSalonSearchTerm] = useState('');

  const salonSolicitudes = useMemo(() => {
    return dbSolicitudes.filter(s => s.tipo === 'salon' && !s.archivada);
  }, [dbSolicitudes]);

  const filteredSalonSolicitudes = useMemo(() => {
    return salonSolicitudes.filter(sol => {
      const matchesStatus = salonFilterStatus === 'Todos' || sol.estado === salonFilterStatus;
      const term = salonSearchTerm.toLowerCase();
      const matchesSearch = !term || 
        (sol.nombre || '').toLowerCase().includes(term) ||
        (sol.salonNombreSolicitante || '').toLowerCase().includes(term) ||
        (sol.usuarioCreador || '').toLowerCase().includes(term) ||
        (sol.salonDia || '').includes(term);
      return matchesStatus && matchesSearch;
    });
  }, [salonSolicitudes, salonFilterStatus, salonSearchTerm]);

  const handleUpdateSalonStatus = async (solicitudId: string, nuevoEstado: 'Aprobada' | 'Rechazada') => {
    const sol = dbSolicitudes.find(s => s.id === solicitudId);
    if (!sol) return;
    try {
      await firebaseService.saveSolicitud({
        ...sol,
        estado: nuevoEstado,
        faseTracking: 'resolucion',
        fechaResolucion: new Date().toISOString().split('T')[0]
      });
      showAlert("Estado Actualizado", `La reservación de salón ha sido ${nuevoEstado === 'Aprobada' ? 'confirmada' : 'rechazada'} exitosamente.`);
    } catch (e) {
      console.error("Error al actualizar estado del salón:", e);
      showAlert("Error", "No se pudo actualizar la reservación.");
    }
  };

  const handleDeleteSalonSolicitud = async (solicitudId: string) => {
    const confirm = await showConfirm(
      "Eliminar Reservación",
      "¿Está seguro de eliminar esta reservación de salón? La fecha quedará disponible en el calendario."
    );
    if (!confirm) return;

    try {
      await firebaseService.deleteSolicitud(solicitudId);
      showAlert("Reservación Eliminada", "La reservación ha sido eliminada.");
    } catch (e) {
      console.error("Error al eliminar reservación:", e);
      showAlert("Error", "No se pudo eliminar la reservación.");
    }
  };

  const [showAddActividad, setShowAddActividad] = useState(false);
  const [showEditActividad, setShowEditActividad] = useState(false);
  const [editingActividad, setEditingActividad] = useState<Actividad | null>(null);
  const [showEditParticipacion, setShowEditParticipacion] = useState(false);
  const [editingParticipacion, setEditingParticipacion] = useState<RegistroParticipacion | null>(null);
  const [isSavingParticipacion, setIsSavingParticipacion] = useState(false);
  const [newActividad, setNewActividad] = useState({ 
    titulo: '', 
    descripcion: '', 
    fecha: '', 
    lugar: '', 
    publica: true,
    conBotonDonacion: false,
    donacionUrl: '',
    conBotonVoluntariado: true,
    conBotonAsistencia: false,
    costoSocio: '',
    costoInvitado: '',
    vestimenta: 'libre',
    imagen: ''
  });

  const [newActividadImageFile, setNewActividadImageFile] = useState<File | null>(null);
  const [editActividadImageFile, setEditActividadImageFile] = useState<File | null>(null);
  const [newActividadImagePreview, setNewActividadImagePreview] = useState<string | null>(null);
  const [editActividadImagePreview, setEditActividadImagePreview] = useState<string | null>(null);
  const [isSavingActividad, setIsSavingActividad] = useState(false);

  // Search & Filter
  const [actividadSearch, setActividadSearch] = useState('');
  const [actividadSort, setActividadSort] = useState<'recientes' | 'antiguas' | 'az' | 'za'>('recientes');
  const [actividadFilter, setActividadFilter] = useState<'Todas' | 'Publicas' | 'Privadas'>('Todas');

  const [voluntarioSearch, setVoluntarioSearch] = useState('');
  const [voluntarioFilterActividad, setVoluntarioFilterActividad] = useState('Todas');
  const [voluntarioFilterEstado, setVoluntarioFilterEstado] = useState('Todos');

  const [participacionSearch, setParticipacionSearch] = useState('');
  const [participacionFilterActividad, setParticipacionFilterActividad] = useState('Todas');
  const [participacionFilterTipo, setParticipacionFilterTipo] = useState<'todos' | 'socio' | 'leo' | 'externo' | 'presentes' | 'ausentes' | 'duplicados'>('todos');
  const [participacionSort, setParticipacionSort] = useState<'fechaDesc' | 'fechaAsc' | 'nombreAsc' | 'nombreDesc'>('fechaDesc');
  const [participacionViewMode, setParticipacionViewMode] = useState<'tarjetas' | 'tabla'>('tarjetas');
  const [participacionesPage, setParticipacionesPage] = useState(1);
  const [isMergingDuplicates, setIsMergingDuplicates] = useState(false);
  const [showManualAsistenteModal, setShowManualAsistenteModal] = useState(false);
  const [isSavingManualAsistente, setIsSavingManualAsistente] = useState(false);
  const [manualAsistenteForm, setManualAsistenteForm] = useState({
    actividadId: '',
    nombre: '',
    telefonoDigitos: '',
    esSocio: true,
    esSocioLeo: false,
    llevaInvitados: false,
    cantidadInvitados: 1,
    asistio: false
  });

  React.useEffect(() => {
    setParticipacionesPage(1);
  }, [participacionSearch, participacionFilterActividad, participacionFilterTipo, participacionSort]);

  // Pagination
  const [actividadesPage, setActividadesPage] = useState(1);
  const actividadesPerPage = 6;

  React.useEffect(() => {
    setActividadesPage(1);
  }, [actividadSearch, actividadSort, actividadFilter]);

  const filteredAndSortedActividades = useMemo(() => {
    let result = [...actividades];

    // Search filter
    if (actividadSearch.trim()) {
      const q = actividadSearch.toLowerCase();
      result = result.filter(act => 
        act.titulo.toLowerCase().includes(q) || 
        (act.descripcion && act.descripcion.toLowerCase().includes(q)) || 
        act.lugar.toLowerCase().includes(q)
      );
    }

    // Category filter
    if (actividadFilter === 'Publicas') {
      result = result.filter(act => act.publica);
    } else if (actividadFilter === 'Privadas') {
      result = result.filter(act => !act.publica);
    }

    // Sort
    if (actividadSort === 'recientes') {
      result.sort((a, b) => safeGetTime(b.fecha) - safeGetTime(a.fecha));
    } else if (actividadSort === 'antiguas') {
      result.sort((a, b) => safeGetTime(a.fecha) - safeGetTime(b.fecha));
    } else if (actividadSort === 'az') {
      result.sort((a, b) => a.titulo.localeCompare(b.titulo));
    } else if (actividadSort === 'za') {
      result.sort((a, b) => b.titulo.localeCompare(a.titulo));
    }

    return result;
  }, [actividades, actividadSearch, actividadSort, actividadFilter]);

  const paginatedActividades = useMemo(() => {
    const startIndex = (actividadesPage - 1) * actividadesPerPage;
    return filteredAndSortedActividades.slice(startIndex, startIndex + actividadesPerPage);
  }, [filteredAndSortedActividades, actividadesPage]);

  const totalActividadesPages = useMemo(() => {
    return Math.ceil(filteredAndSortedActividades.length / actividadesPerPage);
  }, [filteredAndSortedActividades]);

  const filteredVoluntarios = useMemo(() => {
    let result = [...voluntarios];

    // Search filter
    if (voluntarioSearch.trim()) {
      const q = voluntarioSearch.toLowerCase();
      result = result.filter(v => 
        v.nombre.toLowerCase().includes(q) || 
        v.correo.toLowerCase().includes(q)
      );
    }

    // Activity filter
    if (voluntarioFilterActividad !== 'Todas') {
      result = result.filter(v => v.actividadId === voluntarioFilterActividad);
    }

    // Status filter
    if (voluntarioFilterEstado !== 'Todos') {
      result = result.filter(v => v.estado === voluntarioFilterEstado);
    }

    // Sort by registration date descending
    result.sort((a, b) => safeGetTime(b.fechaRegistro) - safeGetTime(a.fechaRegistro));

    return result;
  }, [voluntarios, voluntarioSearch, voluntarioFilterActividad, voluntarioFilterEstado]);

  // Escáner Anti-Redundancia: detecta fichas duplicadas dentro de la misma actividad (por teléfono 8 dígitos o nombre normalizado)
  const duplicateInfo = useMemo(() => {
    const scopeList = participacionFilterActividad === 'Todas'
      ? participaciones
      : participaciones.filter(p => p.actividadId === participacionFilterActividad);

    const normalizeName = (s: string) =>
      (s || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
    const normalizePhone = (s: string) => (s || '').replace(/\D/g, '').slice(-8);

    const parent = new Map<string, string>();
    const find = (id: string): string => {
      const p = parent.get(id);
      if (!p || p === id) return id;
      const root = find(p);
      parent.set(id, root);
      return root;
    };
    const union = (a: string, b: string) => {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) parent.set(ra, rb);
    };

    const byPhone = new Map<string, string>();
    const byName = new Map<string, string>();

    for (const p of scopeList) {
      parent.set(p.id, p.id);
      const phone = normalizePhone(p.telefono);
      if (phone.length === 8) {
        const key = `${p.actividadId}::tel::${phone}`;
        if (byPhone.has(key)) {
          union(p.id, byPhone.get(key)!);
        } else {
          byPhone.set(key, p.id);
        }
      }
      const name = normalizeName(p.nombre);
      if (name.length >= 5) {
        const key = `${p.actividadId}::name::${name}`;
        if (byName.has(key)) {
          union(p.id, byName.get(key)!);
        } else {
          byName.set(key, p.id);
        }
      }
    }

    const groupsMap = new Map<string, RegistroParticipacion[]>();
    for (const p of scopeList) {
      const root = find(p.id);
      const arr = groupsMap.get(root) || [];
      arr.push(p);
      groupsMap.set(root, arr);
    }

    const duplicateGroups: RegistroParticipacion[][] = [];
    const duplicateIds = new Set<string>();
    let redundantCount = 0;

    groupsMap.forEach((group) => {
      if (group.length > 1) {
        // Ordenar más reciente primero
        group.sort((a, b) => safeGetTime(b.fechaRegistro) - safeGetTime(a.fechaRegistro));
        duplicateGroups.push(group);
        redundantCount += group.length - 1;
        group.forEach(item => duplicateIds.add(item.id));
      }
    });

    return { duplicateGroups, duplicateIds, redundantCount };
  }, [participaciones, participacionFilterActividad]);

  const filteredParticipaciones = useMemo(() => {
    let result = [...participaciones];
    if (participacionSearch.trim()) {
      const q = participacionSearch.toLowerCase();
      result = result.filter(p => 
        p.nombre.toLowerCase().includes(q) || 
        p.telefono.includes(q) ||
        p.actividadTitulo.toLowerCase().includes(q)
      );
    }
    if (participacionFilterActividad !== 'Todas') {
      result = result.filter(p => p.actividadId === participacionFilterActividad);
    }

    if (participacionFilterTipo === 'socio') {
      result = result.filter(p => p.esSocio);
    } else if (participacionFilterTipo === 'leo') {
      result = result.filter(p => p.esSocioLeo);
    } else if (participacionFilterTipo === 'externo') {
      result = result.filter(p => !p.esSocio && !p.esSocioLeo);
    } else if (participacionFilterTipo === 'presentes') {
      result = result.filter(p => !!p.asistio);
    } else if (participacionFilterTipo === 'ausentes') {
      result = result.filter(p => !p.asistio);
    } else if (participacionFilterTipo === 'duplicados') {
      result = result.filter(p => duplicateInfo.duplicateIds.has(p.id));
    }

    // Sort participaciones
    result.sort((a, b) => {
      if (participacionSort === 'fechaDesc') {
        return safeGetTime(b.fechaRegistro) - safeGetTime(a.fechaRegistro);
      } else if (participacionSort === 'fechaAsc') {
        return safeGetTime(a.fechaRegistro) - safeGetTime(b.fechaRegistro);
      } else if (participacionSort === 'nombreAsc') {
        return a.nombre.localeCompare(b.nombre);
      } else {
        return b.nombre.localeCompare(a.nombre);
      }
    });

    return result;
  }, [participaciones, participacionSearch, participacionFilterActividad, participacionFilterTipo, participacionSort, duplicateInfo.duplicateIds]);

  const paginatedParticipaciones = useMemo(() => {
    const perPage = participacionViewMode === 'tabla' ? 25 : 12;
    const start = (participacionesPage - 1) * perPage;
    return filteredParticipaciones.slice(start, start + perPage);
  }, [filteredParticipaciones, participacionesPage, participacionViewMode]);

  const totalParticipacionesPages = useMemo(() => {
    const perPage = participacionViewMode === 'tabla' ? 25 : 12;
    return Math.ceil(filteredParticipaciones.length / perPage);
  }, [filteredParticipaciones, participacionViewMode]);

  const totalInvitados = useMemo(() => {
    return participaciones.reduce((sum, p) => sum + (p.cantidadInvitados || 0), 0);
  }, [participaciones]);

  const filteredTotalInvitados = useMemo(() => {
    return filteredParticipaciones.reduce((sum, p) => sum + (p.cantidadInvitados || 0), 0);
  }, [filteredParticipaciones]);

  const participacionStats = useMemo(() => {
    const leones = filteredParticipaciones.filter(p => p.esSocio).length;
    const leos = filteredParticipaciones.filter(p => p.esSocioLeo).length;
    const externos = filteredParticipaciones.filter(p => !p.esSocio && !p.esSocioLeo).length;
    const presentes = filteredParticipaciones.filter(p => !!p.asistio).length;
    const presentesPersonas = filteredParticipaciones
      .filter(p => !!p.asistio)
      .reduce((sum, p) => sum + 1 + (p.cantidadInvitados || 0), 0);
    return { leones, leos, externos, presentes, presentesPersonas };
  }, [filteredParticipaciones]);

  const handleToggleCheckIn = async (p: RegistroParticipacion) => {
    const nextAsistio = !p.asistio;
    const updated: RegistroParticipacion = {
      ...p,
      asistio: nextAsistio,
      horaCheckIn: nextAsistio ? new Date().toISOString() : undefined
    };
    setParticipaciones(prev => prev.map(item => item.id === p.id ? updated : item));
    try {
      await firebaseService.saveRegistroParticipacion(updated);
    } catch (err) {
      console.error("Error updating check-in:", err);
      setParticipaciones(prev => prev.map(item => item.id === p.id ? p : item));
      showAlert("No se pudo actualizar el Check-in", "error");
    }
  };

  const handleMergeDuplicates = async () => {
    if (duplicateInfo.duplicateGroups.length === 0) return;
    const ok = await showConfirm(
      "Fusionar y Limpiar Fichas Duplicadas",
      `Se conservará la ficha más reciente de cada persona (${duplicateInfo.duplicateGroups.length} personas) preservando su Check-in si aplica, y se eliminarán ${duplicateInfo.redundantCount} fichas redundantes de Firestore. ¿Continuar?`,
      { type: 'danger', confirmText: `Limpiar ${duplicateInfo.redundantCount} duplicados`, cancelText: 'Cancelar' }
    );
    if (!ok) return;

    setIsMergingDuplicates(true);
    try {
      const idsToDelete: string[] = [];
      const updatedKeepMap = new Map<string, RegistroParticipacion>();

      for (const group of duplicateInfo.duplicateGroups) {
        const [keep, ...redundants] = group;
        const anyAsistio = group.some(item => !!item.asistio);
        const firstCheckIn = group.find(item => item.horaCheckIn)?.horaCheckIn;
        const mergedKeep: RegistroParticipacion = {
          ...keep,
          asistio: anyAsistio || undefined,
          horaCheckIn: anyAsistio ? (firstCheckIn || keep.horaCheckIn) : undefined
        };

        if (anyAsistio && !keep.asistio) {
          await firebaseService.saveRegistroParticipacion(mergedKeep);
        }
        updatedKeepMap.set(mergedKeep.id, mergedKeep);

        for (const r of redundants) {
          await firebaseService.deleteRegistroParticipacion(r.id);
          idsToDelete.push(r.id);
        }
      }

      const deletedSet = new Set(idsToDelete);
      setParticipaciones(prev =>
        prev
          .filter(p => !deletedSet.has(p.id))
          .map(p => updatedKeepMap.get(p.id) || p)
      );
      if (participacionFilterTipo === 'duplicados') {
        setParticipacionFilterTipo('todos');
      }
      showAlert(`✅ Limpieza completada: se eliminaron ${idsToDelete.length} fichas redundantes.`, "success");
    } catch (err) {
      console.error("Error merging duplicates:", err);
      showAlert("Ocurrió un error al depurar las fichas duplicadas.", "error");
    } finally {
      setIsMergingDuplicates(false);
    }
  };

  const handleSaveManualAsistente = async (e: React.FormEvent) => {
    e.preventDefault();
    const actId = manualAsistenteForm.actividadId || (participacionFilterActividad !== 'Todas' ? participacionFilterActividad : actividades[0]?.id || '');
    const cleanPhone = manualAsistenteForm.telefonoDigitos.replace(/\D/g, '');
    if (!actId || !manualAsistenteForm.nombre.trim() || cleanPhone.length !== 8) {
      showAlert("Completa actividad, nombre y teléfono de 8 dígitos.", "error");
      return;
    }

    setIsSavingManualAsistente(true);
    try {
      const selectedAct = actividades.find(a => a.id === actId);
      const existing = await firebaseService.findExistingRegistroParticipacion(actId, cleanPhone, manualAsistenteForm.nombre.trim());

      const targetId = existing ? existing.id : `rsvp_${actId}_${cleanPhone}`;
      const record: RegistroParticipacion = {
        ...(existing || {}),
        id: targetId,
        actividadId: actId,
        actividadTitulo: selectedAct?.titulo || existing?.actividadTitulo || 'Actividad del Club',
        nombre: manualAsistenteForm.nombre.trim(),
        esSocio: manualAsistenteForm.esSocio,
        esSocioLeo: manualAsistenteForm.esSocioLeo,
        telefono: `+502${cleanPhone}`,
        llevaInvitados: manualAsistenteForm.llevaInvitados,
        cantidadInvitados: manualAsistenteForm.llevaInvitados ? Math.max(1, manualAsistenteForm.cantidadInvitados) : 0,
        fechaRegistro: existing?.fechaRegistro || new Date().toISOString(),
        asistio: manualAsistenteForm.asistio,
        horaCheckIn: manualAsistenteForm.asistio ? (existing?.horaCheckIn || new Date().toISOString()) : undefined
      };

      await firebaseService.saveRegistroParticipacion(record);
      setParticipaciones(prev => {
        const existsInState = prev.some(p => p.id === record.id);
        return existsInState ? prev.map(p => p.id === record.id ? record : p) : [record, ...prev];
      });
      showAlert(
        existing
          ? `✅ Se actualizó la ficha existente de ${record.nombre} (sin crear duplicado).`
          : `✅ Asistente ${record.nombre} registrado exitosamente.`,
        "success"
      );
      setShowManualAsistenteModal(false);
      setManualAsistenteForm({
        actividadId: participacionFilterActividad !== 'Todas' ? participacionFilterActividad : (actividades[0]?.id || ''),
        nombre: '',
        telefonoDigitos: '',
        esSocio: true,
        esSocioLeo: false,
        llevaInvitados: false,
        cantidadInvitados: 1,
        asistio: false
      });
    } catch (err) {
      console.error("Error saving manual attendee:", err);
      showAlert("No se pudo guardar el registro manual.", "error");
    } finally {
      setIsSavingManualAsistente(false);
    }
  };

  const handleExportAsistentesCSV = () => {
    if (filteredParticipaciones.length === 0) return;
    const headers = ['Nombre', 'Tipo', 'Telefono', 'Actividad', 'Invitados', 'Total Personas', 'Check-In', 'Fecha Registro'];
    const rows = filteredParticipaciones.map(p => [
      `"${(p.nombre || '').replace(/"/g, '""')}"`,
      p.esSocio ? 'Socio Leon' : p.esSocioLeo ? 'Socio Leo' : 'Externo',
      `"${p.telefono || ''}"`,
      `"${(p.actividadTitulo || '').replace(/"/g, '""')}"`,
      p.cantidadInvitados || 0,
      1 + (p.cantidadInvitados || 0),
      p.asistio ? 'Presente' : 'Pendiente',
      `"${formatDisplayDate(p.fechaRegistro)}"`
    ]);
    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Asistencia_Club_Leones_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopyAsistentesWhatsApp = () => {
    if (filteredParticipaciones.length === 0) return;
    const actName = participacionFilterActividad === 'Todas'
      ? 'Todas las actividades'
      : (actividades.find(a => a.id === participacionFilterActividad)?.titulo || 'Actividad');
    const lines = filteredParticipaciones.map((p, idx) => {
      const icon = p.asistio ? '✅' : '▫️';
      const inv = p.cantidadInvitados > 0 ? ` (+${p.cantidadInvitados} inv.)` : '';
      return `${idx + 1}. ${icon} ${p.nombre}${inv}`;
    });
    const text =
      `🦁 *Control de Asistencia — ${actName}*\n` +
      `👥 Confirmados: ${filteredParticipaciones.length} (+${filteredTotalInvitados} invitados = ${filteredParticipaciones.length + filteredTotalInvitados} personas)\n` +
      `✅ Presentes (Check-in): ${participacionStats.presentes}\n\n` +
      lines.join('\n');
    navigator.clipboard.writeText(text);
    showAlert("Resumen de asistencia copiado para WhatsApp.", "success");
  };

  const openWhatsAppReminder = (p: RegistroParticipacion) => {
    const digits = (p.telefono || '').replace(/\D/g, '').slice(-8);
    if (digits.length !== 8) return;
    const act = actividades.find(a => a.id === p.actividadId);
    const fechaTxt = act?.fecha ? `\n📅 Fecha: ${formatDisplayDate(act.fecha)}` : '';
    const lugarTxt = act?.lugar ? `\n📍 Lugar: ${act.lugar}` : '';
    const msg = `🦁 Hola ${p.nombre}, te saludamos del *Club de Leones Quetzaltenango*. Te recordamos tu asistencia confirmada a *${p.actividadTitulo}*${fechaTxt}${lugarTxt}.\n\n¡Será un gusto saludarte!`;
    window.open(`https://wa.me/502${digits}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  const handleDeleteParticipacion = async (id: string) => {
    if (!(await showConfirm("Eliminar Confirmación", "¿Está seguro de eliminar esta confirmación de participación?", { type: 'danger', confirmText: 'Eliminar', cancelText: 'Cancelar' }))) return;
    try {
      await firebaseService.deleteRegistroParticipacion(id);
      setParticipaciones(participaciones.filter(p => p.id !== id));
      showAlert("Confirmación eliminada exitosamente", "success");
    } catch (error) {
      console.error("Error deleting RSVP:", error);
      showAlert("No se pudo eliminar la confirmación", "error");
    }
  };

  const handleSaveEditedParticipacion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingParticipacion || !editingParticipacion.nombre || !editingParticipacion.telefono) return;
    setIsSavingParticipacion(true);
    try {
      const selectedAct = actividades.find(a => a.id === editingParticipacion.actividadId);
      const updated: RegistroParticipacion = {
        ...editingParticipacion,
        actividadTitulo: selectedAct ? selectedAct.titulo : editingParticipacion.actividadTitulo
      };

      await firebaseService.saveRegistroParticipacion(updated);
      setParticipaciones(participaciones.map(p => p.id === updated.id ? updated : p));
      showAlert("Participación actualizada exitosamente", "success");
      setShowEditParticipacion(false);
      setEditingParticipacion(null);
    } catch (err: any) {
      console.error("Error saving updated participation in Firestore:", err);
      showAlert(err.message || "Error al actualizar la participación", "error");
    } finally {
      setIsSavingParticipacion(false);
    }
  };

  const [modoProgramacionFechas, setModoProgramacionFechas] = useState<'unico' | 'multiples'>('unico');
  const [fechasMultiples, setFechasMultiples] = useState<string[]>([]);
  const [rangoInicio, setRangoInicio] = useState('');
  const [rangoFin, setRangoFin] = useState('');
  const [rangoHora, setRangoHora] = useState('09:00');

  const handleGenerarRangoFechas = () => {
    if (!rangoInicio || !rangoFin) {
      showAlert("Por favor ingresa la fecha inicial y fecha final del rango.", "error");
      return;
    }
    const start = new Date(rangoInicio + 'T12:00:00');
    const end = new Date(rangoFin + 'T12:00:00');
    if (start > end) {
      showAlert("La fecha de inicio no puede ser posterior a la fecha final.", "error");
      return;
    }
    const list: string[] = [];
    const curr = new Date(start);
    while (curr <= end && list.length < 31) {
      const y = curr.getFullYear();
      const m = String(curr.getMonth() + 1).padStart(2, '0');
      const d = String(curr.getDate()).padStart(2, '0');
      list.push(`${y}-${m}-${d}T${rangoHora || '09:00'}`);
      curr.setDate(curr.getDate() + 1);
    }
    setFechasMultiples(list);
  };

  const handleAddFechaPersonalizada = () => {
    const last = fechasMultiples[fechasMultiples.length - 1] || newActividad.fecha || new Date().toISOString().slice(0, 16);
    const lastDate = new Date(last);
    lastDate.setDate(lastDate.getDate() + 1);
    const y = lastDate.getFullYear();
    const m = String(lastDate.getMonth() + 1).padStart(2, '0');
    const d = String(lastDate.getDate()).padStart(2, '0');
    const h = String(lastDate.getHours()).padStart(2, '0');
    const min = String(lastDate.getMinutes()).padStart(2, '0');
    setFechasMultiples([...fechasMultiples, `${y}-${m}-${d}T${h}:${min}`]);
  };

  const handleRemoveFechaPersonalizada = (index: number) => {
    if (fechasMultiples.length <= 1) return;
    setFechasMultiples(fechasMultiples.filter((_, i) => i !== index));
  };

  const handleAddActividad = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newActividad.titulo || !newActividad.lugar) return;

    const datesToSchedule = modoProgramacionFechas === 'multiples' 
      ? fechasMultiples.filter(f => Boolean(f.trim())) 
      : [newActividad.fecha];

    if (datesToSchedule.length === 0 || !datesToSchedule[0]) {
      showAlert("Por favor ingresa al menos una fecha para la actividad", "error");
      return;
    }

    setIsSavingActividad(true);
    try {
      let finalImageUrl = newActividad.imagen;
      if (newActividadImageFile) {
        const compressedBase64 = await compressImageFile(newActividadImageFile, 800, 800, 0.7);
        finalImageUrl = await firebaseService.uploadGaleriaImage(compressedBase64, 'actividad');
      }

      const baseId = `ev-${Date.now()}`;
      const isMultiple = datesToSchedule.length > 1;
      const createdList: Actividad[] = [];

      for (let i = 0; i < datesToSchedule.length; i++) {
        const currentFecha = datesToSchedule[i];
        const actId = isMultiple ? `${baseId}-${i + 1}` : baseId;

        const created: Actividad = {
          id: actId,
          titulo: newActividad.titulo,
          descripcion: newActividad.descripcion,
          fecha: currentFecha.replace('T', ' '),
          lugar: newActividad.lugar,
          imagen: finalImageUrl || 'https://images.unsplash.com/photo-1517457373958-b7bdd4587205?auto=format&fit=crop&q=80&w=800',
          publica: newActividad.publica,
          conBotonDonacion: newActividad.conBotonDonacion,
          donacionUrl: newActividad.conBotonDonacion ? (newActividad.donacionUrl || '#/donar') : '',
          conBotonVoluntariado: newActividad.conBotonVoluntariado,
          conBotonAsistencia: newActividad.conBotonAsistencia,
          costoSocio: newActividad.costoSocio ? parseFloat(newActividad.costoSocio) : 0,
          costoInvitado: newActividad.costoInvitado ? parseFloat(newActividad.costoInvitado) : 0,
          vestimenta: newActividad.vestimenta || 'libre'
        };

        await firebaseService.saveActividad(created);
        createdList.push(created);
      }

      setActividades([...createdList, ...actividades]);
      setNewActividad({ titulo: '', descripcion: '', fecha: '', lugar: '', publica: true, conBotonDonacion: false, donacionUrl: '', conBotonVoluntariado: true, conBotonAsistencia: false, costoSocio: '', costoInvitado: '', vestimenta: 'libre', imagen: '' });
      setNewActividadImageFile(null);
      setNewActividadImagePreview(null);
      setModoProgramacionFechas('unico');
      setShowAddActividad(false);
      
      if (isMultiple) {
        showAlert(`Se programaron exitosamente los ${datesToSchedule.length} días de actividad`, "success");
      } else {
        showAlert("Actividad programada exitosamente", "success");
      }
    } catch (err: any) {
      console.error("Error saving new activity in Firestore:", err);
      showAlert(err.message || "Error al guardar la actividad", "error");
    } finally {
      setIsSavingActividad(false);
    }
  };

  const handleSaveEditedActividad = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingActividad || !editingActividad.titulo || !editingActividad.fecha || !editingActividad.lugar) return;
    setIsSavingActividad(true);
    try {
      let finalImageUrl = editingActividad.imagen;
      if (editActividadImageFile) {
        const compressedBase64 = await compressImageFile(editActividadImageFile, 800, 800, 0.7);
        finalImageUrl = await firebaseService.uploadGaleriaImage(compressedBase64, 'actividad');
      }

      const updated: Actividad = {
        ...editingActividad,
        fecha: editingActividad.fecha.replace('T', ' '),
        imagen: finalImageUrl,
        donacionUrl: editingActividad.conBotonDonacion ? (editingActividad.donacionUrl || '#/donar') : ''
      };

      await firebaseService.saveActividad(updated);
      setActividades(actividades.map(a => a.id === updated.id ? updated : a));
      setEditingActividad(null);
      setEditActividadImageFile(null);
      setEditActividadImagePreview(null);
      setShowEditActividad(false);
      showAlert("Actividad actualizada exitosamente", "success");
    } catch (err: any) {
      console.error("Error saving updated activity in Firestore:", err);
      showAlert(err.message || "Error al actualizar la actividad", "error");
    } finally {
      setIsSavingActividad(false);
    }
  };

  const handleDeleteActividad = async (id: string) => {
    if (!(await showConfirm("Eliminar Actividad", "¿Está seguro de que desea eliminar esta actividad de forma permanente?", { type: 'danger', confirmText: 'Eliminar', cancelText: 'Cancelar' }))) return;
    try {
      await firebaseService.deleteActividad(id);
      setActividades(actividades.filter(a => a.id !== id));
      showAlert("Actividad eliminada exitosamente", "success");
    } catch (err: any) {
      console.error("Error deleting activity from Firestore:", err);
      showAlert("No se pudo eliminar la actividad", "error");
    }
  };

  const handleUpdateVoluntarioEstado = async (id: string, nuevoEstado: 'Aprobado' | 'Rechazado') => {
    const vol = voluntarios.find(v => v.id === id);
    if (!vol) return;
    const updated: SolicitudVoluntario = {
      ...vol,
      estado: nuevoEstado
    };
    try {
      await firebaseService.saveSolicitudVoluntario(updated);
      setVoluntarios(voluntarios.map(v => v.id === id ? updated : v));
      showAlert(`Solicitud de voluntariado ${nuevoEstado === 'Aprobado' ? 'aprobada' : 'rechazada'} con éxito.`, "success");
    } catch (err) {
      console.error("Error updating volunteer status:", err);
      showAlert("No se pudo actualizar el estado de la solicitud.", "error");
    }
  };

  const handleDeleteVoluntario = async (id: string) => {
    if (!(await showConfirm("Eliminar Solicitud", "¿Está seguro de que desea eliminar esta solicitud de voluntariado?", { type: 'danger', confirmText: 'Eliminar', cancelText: 'Cancelar' }))) return;
    try {
      await firebaseService.deleteSolicitudVoluntario(id);
      setVoluntarios(voluntarios.filter(v => v.id !== id));
      showAlert("Solicitud de voluntariado eliminada exitosamente.", "success");
    } catch (err) {
      console.error("Error deleting volunteer request:", err);
      showAlert("No se pudo eliminar la solicitud.", "error");
    }
  };

  const handlePrintVoluntarios = () => {
    const sorted = [...filteredVoluntarios].sort((a, b) =>
      a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' })
    );

    const actName = voluntarioFilterActividad === 'Todas'
      ? 'Todas las Actividades'
      : (actividades.find(a => a.id === voluntarioFilterActividad)?.titulo || 'Actividad Desconocida');

    const estadoText = voluntarioFilterEstado === 'Todos'
      ? 'Todos los Estados'
      : `Estado: ${voluntarioFilterEstado}`;

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      showAlert("No se pudo abrir la ventana de impresión. Por favor, permite las ventanas emergentes.", "error");
      return;
    }

    const todayStr = new Date().toLocaleDateString('es-ES', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });

    const rowsHtml = sorted.map((v, idx) => `
      <tr>
        <td style="text-align: center;">${idx + 1}</td>
        <td>
          <div style="font-weight: bold; color: #111827;">${v.nombre}</div>
          <div style="font-size: 8px; color: #6b7280; font-family: monospace;">${v.correo}</div>
        </td>
        <td>${v.telefono}</td>
        <td>${formatDisplayDate(v.fechaRegistro)}</td>
        <td style="text-align: center;">0</td>
        <td style="height: 25px;"></td>
      </tr>
    `).join('');

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Lista de Voluntarios - Club de Leones Quetzaltenango</title>
        <style>
          @page {
            size: letter portrait;
            margin: 12mm;
          }
          body {
            font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
            color: #1f2937;
            margin: 0;
            font-size: 10px;
            line-height: 1.4;
          }
          .header {
            text-align: center;
            margin-bottom: 20px;
            border-bottom: 2px solid #1e3a8a;
            padding-bottom: 12px;
          }
          .header h1 {
            font-size: 18px;
            margin: 0;
            color: #1e3a8a;
            text-transform: uppercase;
            font-weight: 800;
            letter-spacing: 0.5px;
          }
          .header h2 {
            font-size: 12px;
            margin: 5px 0 0 0;
            color: #4b5563;
            font-weight: 600;
            text-transform: uppercase;
          }
          .meta-info {
            display: flex;
            justify-content: space-between;
            margin-bottom: 15px;
            font-size: 9px;
            color: #4b5563;
            border-bottom: 1px solid #e5e7eb;
            padding-bottom: 8px;
            font-weight: 500;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 30px;
          }
          th {
            background-color: #f3f4f6;
            border: 1px solid #d1d5db;
            padding: 6px 8px;
            text-align: left;
            font-weight: 700;
            color: #374151;
            text-transform: uppercase;
            font-size: 8px;
            letter-spacing: 0.5px;
          }
          td {
            border: 1px solid #e5e7eb;
            padding: 5px 8px;
            font-size: 9.5px;
            vertical-align: middle;
          }
          tr:nth-child(even) {
            background-color: #f9fafb;
          }
          .footer-sig {
            margin-top: 60px;
            display: flex;
            justify-content: space-around;
            page-break-inside: avoid;
          }
          .sig-box {
            text-align: center;
            width: 200px;
          }
          .sig-line {
            border-top: 1px solid #9ca3af;
            margin-top: 45px;
            padding-top: 5px;
            font-size: 8.5px;
            color: #4b5563;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.5px;
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>Club de Leones Quetzaltenango</h1>
          <h2>Lista Oficial de Voluntarios</h2>
        </div>
        <div class="meta-info">
          <div><strong>Actividad:</strong> ${actName}</div>
          <div><strong>Filtro:</strong> ${estadoText}</div>
          <div><strong>Fecha:</strong> ${todayStr}</div>
          <div><strong>Total:</strong> ${sorted.length} voluntarios</div>
        </div>
        <table>
          <thead>
            <tr>
              <th style="width: 5%; text-align: center;">#</th>
              <th style="width: 35%;">Nombre Completo / Correo</th>
              <th style="width: 15%;">Teléfono</th>
              <th style="width: 15%;">Fecha de Inscripción</th>
              <th style="width: 10%; text-align: center;">Invitados</th>
              <th style="width: 20%; text-align: center;">Colaboración</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml || '<tr><td colspan="6" style="text-align: center; color: #9ca3af; padding: 15px;">No hay voluntarios registrados</td></tr>'}
          </tbody>
        </table>
        <div class="footer-sig">
          <div class="sig-box">
            <div class="sig-line">Secretario del Club</div>
          </div>
          <div class="sig-box">
            <div class="sig-line">Presidente del Club</div>
          </div>
        </div>
        <script>
          window.onload = function() {
            window.print();
            window.onafterprint = function() {
              window.close();
            };
          };
        </script>
      </body>
      </html>
    `);
    printWindow.document.close();
  };

  const handlePrintAsistentes = () => {
    const sorted = [...filteredParticipaciones].sort((a, b) =>
      a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' })
    );

    const actName = participacionFilterActividad === 'Todas'
      ? 'Todas las Actividades'
      : (actividades.find(a => a.id === participacionFilterActividad)?.titulo || 'Actividad Desconocida');

    const totalPersonas = sorted.length + sorted.reduce((sum, p) => sum + (p.cantidadInvitados || 0), 0);

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      showAlert("No se pudo abrir la ventana de impresión. Por favor, permite las ventanas emergentes.", "error");
      return;
    }

    const todayStr = new Date().toLocaleDateString('es-ES', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });

    const rowsHtml = sorted.map((p, idx) => {
      const invitadosVal = p.llevaInvitados ? (p.cantidadInvitados || 0) : 0;
      
      const tipoSocio = p.esSocio 
        ? 'Socio León' 
        : p.esSocioLeo 
          ? 'Socio Leo' 
          : 'Externo';

      return `
        <tr>
          <td style="text-align: center;">${idx + 1}</td>
          <td>
            <div style="font-weight: bold; color: #111827;">${p.nombre}</div>
            <div style="font-size: 8px; color: #4b5563;">Tipo: ${tipoSocio}</div>
          </td>
          <td>${p.telefono}</td>
          <td>${formatDisplayDate(p.fechaRegistro)}</td>
          <td style="text-align: center; font-weight: ${invitadosVal > 0 ? 'bold' : 'normal'};">
            ${invitadosVal}
          </td>
          <td style="height: 25px;"></td>
        </tr>
      `;
    }).join('');

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Lista de Asistentes - Club de Leones Quetzaltenango</title>
        <style>
          @page {
            size: letter portrait;
            margin: 12mm;
          }
          body {
            font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
            color: #1f2937;
            margin: 0;
            font-size: 10px;
            line-height: 1.4;
          }
          .header {
            text-align: center;
            margin-bottom: 20px;
            border-bottom: 2px solid #1e3a8a;
            padding-bottom: 12px;
          }
          .header h1 {
            font-size: 18px;
            margin: 0;
            color: #1e3a8a;
            text-transform: uppercase;
            font-weight: 800;
            letter-spacing: 0.5px;
          }
          .header h2 {
            font-size: 12px;
            margin: 5px 0 0 0;
            color: #4b5563;
            font-weight: 600;
            text-transform: uppercase;
          }
          .meta-info {
            display: flex;
            justify-content: space-between;
            margin-bottom: 15px;
            font-size: 9px;
            color: #4b5563;
            border-bottom: 1px solid #e5e7eb;
            padding-bottom: 8px;
            font-weight: 500;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 30px;
          }
          th {
            background-color: #f3f4f6;
            border: 1px solid #d1d5db;
            padding: 6px 8px;
            text-align: left;
            font-weight: 700;
            color: #374151;
            text-transform: uppercase;
            font-size: 8px;
            letter-spacing: 0.5px;
          }
          td {
            border: 1px solid #e5e7eb;
            padding: 5px 8px;
            font-size: 9.5px;
            vertical-align: middle;
          }
          tr:nth-child(even) {
            background-color: #f9fafb;
          }
          .footer-sig {
            margin-top: 60px;
            display: flex;
            justify-content: space-around;
            page-break-inside: avoid;
          }
          .sig-box {
            text-align: center;
            width: 200px;
          }
          .sig-line {
            border-top: 1px solid #9ca3af;
            margin-top: 45px;
            padding-top: 5px;
            font-size: 8.5px;
            color: #4b5563;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.5px;
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>Club de Leones Quetzaltenango</h1>
          <h2>Lista Oficial de Asistentes Confirmados</h2>
        </div>
        <div class="meta-info">
          <div><strong>Actividad:</strong> ${actName}</div>
          <div><strong>Fecha:</strong> ${todayStr}</div>
          <div><strong>Registros:</strong> ${sorted.length} personas (${totalPersonas} en total con invitados)</div>
        </div>
        <table>
          <thead>
            <tr>
              <th style="width: 5%; text-align: center;">#</th>
              <th style="width: 35%;">Nombre Completo / Tipo</th>
              <th style="width: 15%;">Teléfono</th>
              <th style="width: 15%;">Fecha de Inscripción</th>
              <th style="width: 10%; text-align: center;">Invitados</th>
              <th style="width: 20%; text-align: center;">Colaboración</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml || '<tr><td colspan="6" style="text-align: center; color: #9ca3af; padding: 15px;">No hay asistentes confirmados</td></tr>'}
          </tbody>
        </table>
        <div class="footer-sig">
          <div class="sig-box">
            <div class="sig-line">Secretario del Club</div>
          </div>
          <div class="sig-box">
            <div class="sig-line">Presidente del Club</div>
          </div>
        </div>
        <script>
          window.onload = function() {
            window.print();
            window.onafterprint = function() {
              window.close();
            };
          };
        </script>
      </body>
      </html>
    `);
    printWindow.document.close();
  };

  const handlePrintAsistentesPorActividad = (actId: string, actTitulo: string) => {
    const list = participaciones.filter(p => p.actividadId === actId);
    if (list.length === 0) {
      showAlert("No hay asistentes confirmados para esta actividad.", "info");
      return;
    }

    const sorted = [...list].sort((a, b) =>
      a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' })
    );

    const totalPersonas = sorted.length + sorted.reduce((sum, p) => sum + (p.cantidadInvitados || 0), 0);

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      showAlert("No se pudo abrir la ventana de impresión. Por favor, permite las ventanas emergentes.", "error");
      return;
    }

    const todayStr = new Date().toLocaleDateString('es-ES', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });

    const rowsHtml = sorted.map((p, idx) => {
      const invitadosVal = p.llevaInvitados ? (p.cantidadInvitados || 0) : 0;
      
      const tipoSocio = p.esSocio 
        ? 'Socio León' 
        : p.esSocioLeo 
          ? 'Socio Leo' 
          : 'Externo';

      return `
        <tr>
          <td style="text-align: center;">${idx + 1}</td>
          <td>
            <div style="font-weight: bold; color: #111827;">${p.nombre}</div>
            <div style="font-size: 8px; color: #4b5563;">Tipo: ${tipoSocio}</div>
          </td>
          <td>${p.telefono}</td>
          <td>${formatDisplayDate(p.fechaRegistro)}</td>
          <td style="text-align: center; font-weight: ${invitadosVal > 0 ? 'bold' : 'normal'};">
            ${invitadosVal}
          </td>
          <td style="height: 25px;"></td>
        </tr>
      `;
    }).join('');

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Lista de Asistentes - ${actTitulo}</title>
        <style>
          @page {
            size: letter portrait;
            margin: 12mm;
          }
          body {
            font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
            color: #1f2937;
            margin: 0;
            font-size: 10px;
            line-height: 1.4;
          }
          .header {
            text-align: center;
            margin-bottom: 20px;
            border-bottom: 2px solid #1e3a8a;
            padding-bottom: 12px;
          }
          .header h1 {
            font-size: 18px;
            margin: 0;
            color: #1e3a8a;
            text-transform: uppercase;
            font-weight: 800;
            letter-spacing: 0.5px;
          }
          .header h2 {
            font-size: 12px;
            margin: 5px 0 0 0;
            color: #4b5563;
            font-weight: 600;
            text-transform: uppercase;
          }
          .meta-info {
            display: flex;
            justify-content: space-between;
            margin-bottom: 15px;
            font-size: 9px;
            color: #4b5563;
            border-bottom: 1px solid #e5e7eb;
            padding-bottom: 8px;
            font-weight: 500;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 30px;
          }
          th {
            background-color: #f3f4f6;
            border: 1px solid #d1d5db;
            padding: 6px 8px;
            text-align: left;
            font-weight: 700;
            color: #374151;
            text-transform: uppercase;
            font-size: 8px;
            letter-spacing: 0.5px;
          }
          td {
            border: 1px solid #e5e7eb;
            padding: 5px 8px;
            font-size: 9.5px;
            vertical-align: middle;
          }
          tr:nth-child(even) {
            background-color: #f9fafb;
          }
          .footer-sig {
            margin-top: 60px;
            display: flex;
            justify-content: space-around;
            page-break-inside: avoid;
          }
          .sig-box {
            text-align: center;
            width: 200px;
          }
          .sig-line {
            border-top: 1px solid #9ca3af;
            margin-top: 45px;
            padding-top: 5px;
            font-size: 8.5px;
            color: #4b5563;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.5px;
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>Club de Leones Quetzaltenango</h1>
          <h2>Lista Oficial de Asistentes Confirmados</h2>
        </div>
        <div class="meta-info">
          <div><strong>Actividad:</strong> ${actTitulo}</div>
          <div><strong>Fecha:</strong> ${todayStr}</div>
          <div><strong>Registros:</strong> ${sorted.length} personas (${totalPersonas} en total con invitados)</div>
        </div>
        <table>
          <thead>
            <tr>
              <th style="width: 5%; text-align: center;">#</th>
              <th style="width: 35%;">Nombre Completo / Tipo</th>
              <th style="width: 15%;">Teléfono</th>
              <th style="width: 15%;">Fecha de Inscripción</th>
              <th style="width: 10%; text-align: center;">Invitados</th>
              <th style="width: 20%; text-align: center;">Colaboración</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
        <div class="footer-sig">
          <div class="sig-box">
            <div class="sig-line">Secretario del Club</div>
          </div>
          <div class="sig-box">
            <div class="sig-line">Presidente del Club</div>
          </div>
        </div>
        <script>
          window.onload = function() {
            window.print();
            window.onafterprint = function() {
              window.close();
            };
          };
        </script>
      </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-left">
        <div>
          <h3 className="text-3xl font-black text-slate-800 tracking-tight">Gestión de Actividades</h3>
          <p className="text-xs text-slate-500 font-bold uppercase tracking-wider mt-1">Crea, edita y publica los próximos eventos del club</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button 
            type="button"
            onClick={() => setShowSheetsModal(true)}
            className="bg-emerald-700 hover:bg-emerald-800 text-white font-black px-5 py-3.5 rounded-2xl flex items-center justify-center space-x-2 shadow-lg shadow-emerald-700/10 active:scale-95 transition-all text-sm"
          >
            <FileSpreadsheet size={18} />
            <span>Importar Cronograma (Sheets)</span>
          </button>
          <button 
            onClick={() => setShowAddActividad(true)}
            className="bg-blue-900 hover:bg-blue-800 text-white font-black px-6 py-3.5 rounded-2xl flex items-center justify-center space-x-2 shadow-lg shadow-blue-900/10 active:scale-95 transition-all text-sm"
          >
            <Plus size={18} />
            <span>Programar Actividad</span>
          </button>
        </div>
      </div>

      {/* Add Activity Form Modal — Compact 2-Column Executive Layout */}
      {showAddActividad && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/65 backdrop-blur-md animate-in fade-in duration-200">
          <form
            onSubmit={handleAddActividad}
            className="bg-white rounded-3xl max-w-4xl w-full shadow-2xl border border-slate-200/80 overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-200 text-left"
          >
            {/* Header */}
            <div className="bg-gradient-to-r from-blue-950 via-blue-900 to-indigo-950 px-6 py-4 flex items-center justify-between text-white shrink-0">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-yellow-400/20 border border-yellow-400/40 text-yellow-300 flex items-center justify-center shrink-0">
                  <Calendar size={20} />
                </div>
                <div>
                  <h4 className="text-lg sm:text-xl font-black tracking-tight leading-tight">Nueva Actividad</h4>
                  <p className="text-[10px] text-blue-200 font-bold uppercase tracking-widest">
                    Programación, Logística y Difusión
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAddActividad(false)}
                className="p-2 text-blue-200 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
                aria-label="Cerrar"
              >
                <X size={20} />
              </button>
            </div>

            {/* Body: 2 columnas equilibradas en escritorio, 1 en móvil */}
            <div className="p-5 sm:p-6 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Columna Izquierda: Datos principales, fechas, costos y vestimenta */}
              <div className="lg:col-span-7 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-black text-slate-500 uppercase tracking-wider mb-1.5">
                      Título de la Actividad *
                    </label>
                    <input
                      type="text"
                      required
                      value={newActividad.titulo}
                      onChange={e => setNewActividad({ ...newActividad, titulo: e.target.value })}
                      placeholder="Ej. Jornada Médica Visual"
                      className="w-full px-3.5 py-2.5 bg-slate-50 focus:bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-900 focus:border-transparent outline-none transition-all text-sm font-semibold text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-black text-slate-500 uppercase tracking-wider mb-1.5">
                      Ubicación / Lugar *
                    </label>
                    <div className="relative">
                      <MapPin size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        required
                        value={newActividad.lugar}
                        onChange={e => setNewActividad({ ...newActividad, lugar: e.target.value })}
                        placeholder="Ej. Parque Central Xela"
                        className="w-full pl-9 pr-3.5 py-2.5 bg-slate-50 focus:bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-900 focus:border-transparent outline-none transition-all text-sm font-semibold text-slate-800"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-black text-slate-500 uppercase tracking-wider mb-1.5">
                    Descripción Detallada *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={newActividad.descripcion}
                    onChange={e => setNewActividad({ ...newActividad, descripcion: e.target.value })}
                    placeholder="Propósito del evento, quiénes pueden asistir y detalles clave..."
                    className="w-full px-3.5 py-2.5 bg-slate-50 focus:bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-900 focus:border-transparent outline-none transition-all resize-none text-sm leading-relaxed text-slate-800"
                  />
                </div>

                {/* Programación de Fechas */}
                <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-2xl space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-[11px] font-black text-slate-700 uppercase tracking-wider flex items-center">
                      <Calendar size={13} className="mr-1.5 text-blue-900" />
                      Programación de Fechas *
                    </label>
                    <div className="inline-flex bg-slate-200/70 p-0.5 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setModoProgramacionFechas('unico')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-black transition-all cursor-pointer ${
                          modoProgramacionFechas === 'unico'
                            ? 'bg-white text-blue-950 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Día Único
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setModoProgramacionFechas('multiples');
                          if (fechasMultiples.length === 0) {
                            setFechasMultiples([newActividad.fecha || new Date().toISOString().slice(0, 16)]);
                          }
                        }}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-black transition-all flex items-center gap-1 cursor-pointer ${
                          modoProgramacionFechas === 'multiples'
                            ? 'bg-blue-900 text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Sparkles size={11} className="text-amber-300" />
                        <span>Múltiples ({fechasMultiples.length || 1})</span>
                      </button>
                    </div>
                  </div>

                  {modoProgramacionFechas === 'unico' ? (
                    <input
                      type="datetime-local"
                      required
                      value={newActividad.fecha}
                      onChange={e => setNewActividad({ ...newActividad, fecha: e.target.value })}
                      className="w-full px-3.5 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-900 outline-none text-xs sm:text-sm font-bold text-slate-800 bg-white"
                    />
                  ) : (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Desde</label>
                          <input
                            type="date"
                            value={rangoInicio}
                            onChange={e => setRangoInicio(e.target.value)}
                            className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-800"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Hasta</label>
                          <input
                            type="date"
                            value={rangoFin}
                            onChange={e => setRangoFin(e.target.value)}
                            className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-800"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Hora</label>
                          <input
                            type="time"
                            value={rangoHora}
                            onChange={e => setRangoHora(e.target.value)}
                            className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-800"
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleGenerarRangoFechas}
                          className="flex-1 py-1.5 bg-blue-900 hover:bg-blue-950 text-white rounded-lg text-[11px] font-black cursor-pointer"
                        >
                          Generar Rango
                        </button>
                        <button
                          type="button"
                          onClick={handleAddFechaPersonalizada}
                          className="px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-100 text-blue-900 rounded-lg text-[11px] font-black cursor-pointer"
                        >
                          + Día
                        </button>
                      </div>
                      <div className="space-y-1 max-h-28 overflow-y-auto pr-1">
                        {fechasMultiples.map((fechaItem, idx) => (
                          <div key={idx} className="flex items-center gap-2 bg-white p-1.5 border border-slate-200 rounded-lg">
                            <span className="text-[10px] font-black text-slate-400 w-10 shrink-0">Día {idx + 1}</span>
                            <input
                              type="datetime-local"
                              required
                              value={fechaItem}
                              onChange={e => {
                                const updated = [...fechasMultiples];
                                updated[idx] = e.target.value;
                                setFechasMultiples(updated);
                              }}
                              className="flex-1 px-2 py-1 border border-slate-200 rounded-md text-xs font-bold text-slate-800"
                            />
                            {fechasMultiples.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveFechaPersonalizada(idx)}
                                className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                              >
                                <X size={13} />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Costos y Vestimenta en una sola fila compacta */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-black text-slate-500 uppercase tracking-wider mb-1.5">
                      Costo Socios (Q)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={newActividad.costoSocio}
                      onChange={e => setNewActividad({ ...newActividad, costoSocio: e.target.value })}
                      placeholder="0.00"
                      className="w-full px-3 py-2.5 bg-slate-50 focus:bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-900 outline-none text-sm font-bold text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-black text-slate-500 uppercase tracking-wider mb-1.5">
                      Costo Invitados (Q)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={newActividad.costoInvitado}
                      onChange={e => setNewActividad({ ...newActividad, costoInvitado: e.target.value })}
                      placeholder="0.00"
                      className="w-full px-3 py-2.5 bg-slate-50 focus:bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-900 outline-none text-sm font-bold text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-black text-slate-500 uppercase tracking-wider mb-1.5">
                      Vestimenta
                    </label>
                    <select
                      value={newActividad.vestimenta}
                      onChange={e => setNewActividad({ ...newActividad, vestimenta: e.target.value })}
                      className="w-full px-3 py-2.5 bg-slate-50 focus:bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-900 outline-none text-xs font-bold text-slate-800"
                    >
                      <option value="libre">Libre</option>
                      <option value="chaleco leonistico">Chaleco leonístico</option>
                      <option value="casual">Casual</option>
                      <option value="formal">Formal</option>
                      <option value="ropa de trabajo">Ropa de trabajo</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Columna Derecha: Afiche Visual + Opciones en Tarjetas Táctiles 2x2 */}
              <div className="lg:col-span-5 space-y-4 flex flex-col justify-between">
                <div className="space-y-2.5">
                  <label className="block text-[11px] font-black text-slate-500 uppercase tracking-wider">
                    Imagen / Afiche Oficial
                  </label>
                  <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-slate-200 rounded-2xl cursor-pointer bg-slate-50 hover:bg-blue-50/40 hover:border-blue-400 transition-all overflow-hidden relative group">
                    {newActividadImagePreview || newActividad.imagen ? (
                      <>
                        <img
                          src={newActividadImagePreview || newActividad.imagen}
                          alt="Vista previa"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-slate-950/45 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white text-xs font-black">
                          Cambiar Afiche
                        </div>
                      </>
                    ) : (
                      <div className="flex flex-col items-center justify-center px-4 text-center">
                        <Upload className="w-6 h-6 text-slate-400 mb-1.5 group-hover:text-blue-900 transition-colors" />
                        <p className="text-xs font-black text-slate-600">Subir imagen</p>
                        <p className="text-[10px] text-slate-400">PNG, JPG o WEBP (compresión automática)</p>
                      </div>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async e => {
                        const file = e.target.files?.[0];
                        if (file) {
                          const validation = validateImageFile(file);
                          if (!validation.valid) {
                            showAlert(validation.error || 'Imagen inválida', 'error');
                            return;
                          }
                          setNewActividadImageFile(file);
                          try {
                            const compressed = await compressImageFile(file, 800, 800, 0.7);
                            setNewActividadImagePreview(compressed);
                          } catch {
                            const reader = new FileReader();
                            reader.onloadend = () => setNewActividadImagePreview(reader.result as string);
                            reader.readAsDataURL(file);
                          }
                        }
                      }}
                    />
                  </label>

                  <input
                    type="text"
                    value={newActividad.imagen}
                    onChange={e => {
                      setNewActividad({ ...newActividad, imagen: e.target.value });
                      setNewActividadImageFile(null);
                      setNewActividadImagePreview(null);
                    }}
                    placeholder="O pegar URL de imagen (opcional)"
                    className="w-full px-3 py-2 bg-slate-50 focus:bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-900 outline-none text-xs font-mono text-slate-700"
                  />
                </div>

                {/* Tarjetas Switch 2x2 — Cero desborde */}
                <div className="space-y-2">
                  <label className="block text-[11px] font-black text-slate-500 uppercase tracking-wider">
                    Visibilidad y Botones Interactivos
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    {[
                      {
                        key: 'publica' as const,
                        label: 'Pública en Web',
                        sub: 'Visible al público',
                        icon: Globe,
                        active: newActividad.publica,
                        accent: 'blue'
                      },
                      {
                        key: 'conBotonAsistencia' as const,
                        label: 'Asistencia',
                        sub: 'Confirmar cupo',
                        icon: UserCheck,
                        active: newActividad.conBotonAsistencia,
                        accent: 'emerald'
                      },
                      {
                        key: 'conBotonVoluntariado' as const,
                        label: 'Voluntariado',
                        sub: 'Sumar apoyo',
                        icon: HeartHandshake,
                        active: newActividad.conBotonVoluntariado,
                        accent: 'amber'
                      },
                      {
                        key: 'conBotonDonacion' as const,
                        label: 'Donaciones',
                        sub: 'Botón aportar',
                        icon: Gift,
                        active: newActividad.conBotonDonacion,
                        accent: 'rose'
                      }
                    ].map(opt => {
                      const Icon = opt.icon;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setNewActividad({ ...newActividad, [opt.key]: !opt.active })}
                          className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 min-w-0 ${
                            opt.active
                              ? 'bg-blue-950 text-white border-blue-900 shadow-sm'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 w-full">
                            <Icon size={16} className={opt.active ? 'text-yellow-300 shrink-0' : 'text-slate-400 shrink-0'} />
                            <span
                              className={`w-8 h-4.5 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                                opt.active ? 'bg-emerald-400 justify-end' : 'bg-slate-300 justify-start'
                              }`}
                            >
                              <span className="w-3.5 h-3.5 rounded-full bg-white shadow-xs block" />
                            </span>
                          </div>
                          <div className="min-w-0">
                            <span className="text-xs font-black block truncate">{opt.label}</span>
                            <span className={`text-[10px] block truncate ${opt.active ? 'text-blue-200' : 'text-slate-400'}`}>
                              {opt.sub}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200/80 flex items-center justify-end gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setShowAddActividad(false)}
                className="px-5 py-2.5 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-bold rounded-xl transition-colors text-xs uppercase tracking-wider cursor-pointer"
                disabled={isSavingActividad}
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSavingActividad}
                className="px-6 py-2.5 bg-blue-900 hover:bg-blue-800 disabled:bg-blue-900/50 text-white font-black rounded-xl transition-all shadow-md text-xs uppercase tracking-wider flex items-center space-x-2 cursor-pointer"
              >
                {isSavingActividad ? (
                  <>
                    <Loader2 className="animate-spin" size={15} />
                    <span>Guardando...</span>
                  </>
                ) : (
                  <>
                    <Plus size={15} />
                    <span>Crear Actividad</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Activity Form Modal — Compact 2-Column Executive Layout */}
      {showEditActividad && editingActividad && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/65 backdrop-blur-md animate-in fade-in duration-200">
          <form
            onSubmit={handleSaveEditedActividad}
            className="bg-white rounded-3xl max-w-4xl w-full shadow-2xl border border-slate-200/80 overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-200 text-left"
          >
            {/* Header */}
            <div className="bg-gradient-to-r from-blue-950 via-blue-900 to-indigo-950 px-6 py-4 flex items-center justify-between text-white shrink-0">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-yellow-400/20 border border-yellow-400/40 text-yellow-300 flex items-center justify-center shrink-0">
                  <Edit size={20} />
                </div>
                <div>
                  <h4 className="text-lg sm:text-xl font-black tracking-tight leading-tight">Editar Actividad</h4>
                  <p className="text-[10px] text-blue-200 font-bold uppercase tracking-widest">
                    Actualización de Contenido y Logística
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowEditActividad(false);
                  setEditingActividad(null);
                  setEditActividadImageFile(null);
                  setEditActividadImagePreview(null);
                }}
                className="p-2 text-blue-200 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
                aria-label="Cerrar"
              >
                <X size={20} />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 sm:p-6 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 space-y-4">
                <div>
                  <label className="block text-[11px] font-black text-slate-500 uppercase tracking-wider mb-1.5">
                    Título de la Actividad *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingActividad.titulo}
                    onChange={e => setEditingActividad({ ...editingActividad, titulo: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 focus:bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-900 outline-none text-sm font-semibold text-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-black text-slate-500 uppercase tracking-wider mb-1.5">
                    Descripción Detallada *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={editingActividad.descripcion}
                    onChange={e => setEditingActividad({ ...editingActividad, descripcion: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 focus:bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-900 outline-none resize-none text-sm leading-relaxed text-slate-800"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-black text-slate-500 uppercase tracking-wider mb-1.5">
                      Fecha y Hora *
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={editingActividad.fecha.includes(' ') ? editingActividad.fecha.replace(' ', 'T') : editingActividad.fecha}
                      onChange={e => setEditingActividad({ ...editingActividad, fecha: e.target.value })}
                      className="w-full px-3 py-2.5 bg-slate-50 focus:bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-900 outline-none text-xs sm:text-sm font-bold text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-black text-slate-500 uppercase tracking-wider mb-1.5">
                      Ubicación / Lugar *
                    </label>
                    <div className="relative">
                      <MapPin size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        required
                        value={editingActividad.lugar}
                        onChange={e => setEditingActividad({ ...editingActividad, lugar: e.target.value })}
                        className="w-full pl-9 pr-3 py-2.5 bg-slate-50 focus:bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-900 outline-none text-sm font-semibold text-slate-800"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-black text-slate-500 uppercase tracking-wider mb-1.5">
                      Costo Socios (Q)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={editingActividad.costoSocio !== undefined ? editingActividad.costoSocio : ''}
                      onChange={e => setEditingActividad({ ...editingActividad, costoSocio: e.target.value ? parseFloat(e.target.value) : 0 })}
                      className="w-full px-3 py-2.5 bg-slate-50 focus:bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-900 outline-none text-sm font-bold text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-black text-slate-500 uppercase tracking-wider mb-1.5">
                      Costo Invitados (Q)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={editingActividad.costoInvitado !== undefined ? editingActividad.costoInvitado : ''}
                      onChange={e => setEditingActividad({ ...editingActividad, costoInvitado: e.target.value ? parseFloat(e.target.value) : 0 })}
                      className="w-full px-3 py-2.5 bg-slate-50 focus:bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-900 outline-none text-sm font-bold text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-black text-slate-500 uppercase tracking-wider mb-1.5">
                      Vestimenta
                    </label>
                    <select
                      value={editingActividad.vestimenta || 'libre'}
                      onChange={e => setEditingActividad({ ...editingActividad, vestimenta: e.target.value })}
                      className="w-full px-3 py-2.5 bg-slate-50 focus:bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-900 outline-none text-xs font-bold text-slate-800"
                    >
                      <option value="libre">Libre</option>
                      <option value="chaleco leonistico">Chaleco leonístico</option>
                      <option value="casual">Casual</option>
                      <option value="formal">Formal</option>
                      <option value="ropa de trabajo">Ropa de trabajo</option>
                    </select>
                  </div>
                </div>

                {editingActividad.conBotonDonacion && (
                  <div>
                    <label className="block text-[11px] font-black text-slate-500 uppercase tracking-wider mb-1.5">
                      Enlace de Donación Personalizado (Opcional)
                    </label>
                    <input
                      type="text"
                      value={editingActividad.donacionUrl || ''}
                      onChange={e => setEditingActividad({ ...editingActividad, donacionUrl: e.target.value })}
                      placeholder="Ej. #/donar"
                      className="w-full px-3 py-2 bg-slate-50 focus:bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-900 outline-none text-xs font-mono"
                    />
                  </div>
                )}
              </div>

              {/* Columna Derecha: Afiche + Switch Cards 2x2 */}
              <div className="lg:col-span-5 space-y-4 flex flex-col justify-between">
                <div className="space-y-2.5">
                  <label className="block text-[11px] font-black text-slate-500 uppercase tracking-wider">
                    Imagen / Afiche Oficial
                  </label>
                  <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-slate-200 rounded-2xl cursor-pointer bg-slate-50 hover:bg-blue-50/40 hover:border-blue-400 transition-all overflow-hidden relative group">
                    {editActividadImagePreview || editingActividad.imagen ? (
                      <>
                        <img
                          src={editActividadImagePreview || editingActividad.imagen}
                          alt="Vista previa"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-slate-950/45 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white text-xs font-black">
                          Cambiar Afiche
                        </div>
                      </>
                    ) : (
                      <div className="flex flex-col items-center justify-center px-4 text-center">
                        <Upload className="w-6 h-6 text-slate-400 mb-1.5 group-hover:text-blue-900 transition-colors" />
                        <p className="text-xs font-black text-slate-600">Subir imagen</p>
                      </div>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async e => {
                        const file = e.target.files?.[0];
                        if (file) {
                          const validation = validateImageFile(file);
                          if (!validation.valid) {
                            showAlert(validation.error || 'Imagen inválida', 'error');
                            return;
                          }
                          setEditActividadImageFile(file);
                          try {
                            const compressed = await compressImageFile(file, 800, 800, 0.7);
                            setEditActividadImagePreview(compressed);
                          } catch {
                            const reader = new FileReader();
                            reader.onloadend = () => setEditActividadImagePreview(reader.result as string);
                            reader.readAsDataURL(file);
                          }
                        }
                      }}
                    />
                  </label>
                  <input
                    type="text"
                    value={editingActividad.imagen}
                    onChange={e => {
                      setEditingActividad({ ...editingActividad, imagen: e.target.value });
                      setEditActividadImageFile(null);
                      setEditActividadImagePreview(null);
                    }}
                    placeholder="O pegar URL de imagen (opcional)"
                    className="w-full px-3 py-2 bg-slate-50 focus:bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-900 outline-none text-xs font-mono text-slate-700"
                  />
                </div>

                <div className="space-y-2">
                  <label className="block text-[11px] font-black text-slate-500 uppercase tracking-wider">
                    Visibilidad y Botones Interactivos
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    {[
                      {
                        key: 'publica' as const,
                        label: 'Pública en Web',
                        sub: 'Visible al público',
                        icon: Globe,
                        active: !!editingActividad.publica
                      },
                      {
                        key: 'conBotonAsistencia' as const,
                        label: 'Asistencia',
                        sub: 'Confirmar cupo',
                        icon: UserCheck,
                        active: !!editingActividad.conBotonAsistencia
                      },
                      {
                        key: 'conBotonVoluntariado' as const,
                        label: 'Voluntariado',
                        sub: 'Sumar apoyo',
                        icon: HeartHandshake,
                        active: editingActividad.conBotonVoluntariado !== false
                      },
                      {
                        key: 'conBotonDonacion' as const,
                        label: 'Donaciones',
                        sub: 'Botón aportar',
                        icon: Gift,
                        active: !!editingActividad.conBotonDonacion
                      }
                    ].map(opt => {
                      const Icon = opt.icon;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setEditingActividad({ ...editingActividad, [opt.key]: !opt.active })}
                          className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 min-w-0 ${
                            opt.active
                              ? 'bg-blue-950 text-white border-blue-900 shadow-sm'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 w-full">
                            <Icon size={16} className={opt.active ? 'text-yellow-300 shrink-0' : 'text-slate-400 shrink-0'} />
                            <span
                              className={`w-8 h-4.5 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                                opt.active ? 'bg-emerald-400 justify-end' : 'bg-slate-300 justify-start'
                              }`}
                            >
                              <span className="w-3.5 h-3.5 rounded-full bg-white shadow-xs block" />
                            </span>
                          </div>
                          <div className="min-w-0">
                            <span className="text-xs font-black block truncate">{opt.label}</span>
                            <span className={`text-[10px] block truncate ${opt.active ? 'text-blue-200' : 'text-slate-400'}`}>
                              {opt.sub}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200/80 flex items-center justify-end gap-3 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setShowEditActividad(false);
                  setEditingActividad(null);
                  setEditActividadImageFile(null);
                  setEditActividadImagePreview(null);
                }}
                className="px-5 py-2.5 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-bold rounded-xl transition-colors text-xs uppercase tracking-wider cursor-pointer"
                disabled={isSavingActividad}
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSavingActividad}
                className="px-6 py-2.5 bg-blue-900 hover:bg-blue-800 disabled:bg-blue-900/50 text-white font-black rounded-xl transition-all shadow-md text-xs uppercase tracking-wider flex items-center space-x-2 cursor-pointer"
              >
                {isSavingActividad ? (
                  <>
                    <Loader2 className="animate-spin" size={15} />
                    <span>Guardando...</span>
                  </>
                ) : (
                  <>
                    <Check size={15} />
                    <span>Guardar Cambios</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Attendee Form Modal */}
      {showEditParticipacion && editingParticipacion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md overflow-y-auto animate-in fade-in duration-300">
          <form onSubmit={handleSaveEditedParticipacion} className="bg-white rounded-[2.5rem] p-6 sm:p-10 max-w-lg w-full space-y-6 shadow-2xl border border-slate-100 animate-in zoom-in-95 duration-300 my-8 text-left">
            <div className="flex justify-between items-center">
              <div>
                <h4 className="text-2xl font-black text-blue-900">Editar Asistente</h4>
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-0.5">Modificación de Datos de Participación</p>
              </div>
              <button 
                type="button" 
                onClick={() => {
                  setShowEditParticipacion(false);
                  setEditingParticipacion(null);
                }} 
                className="p-2 text-slate-400 hover:text-slate-655 hover:bg-slate-50 rounded-xl transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-2">
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Nombre Completo</label>
                <input 
                  type="text" 
                  required 
                  value={editingParticipacion.nombre} 
                  onChange={e => setEditingParticipacion({...editingParticipacion, nombre: e.target.value})}
                  className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-900 focus:border-transparent outline-none transition-all text-sm font-semibold text-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Teléfono</label>
                <input 
                  type="text" 
                  required 
                  value={editingParticipacion.telefono} 
                  onChange={e => setEditingParticipacion({...editingParticipacion, telefono: e.target.value})}
                  className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-900 focus:border-transparent outline-none transition-all text-sm font-semibold text-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Actividad Relacionada</label>
                <select
                  value={editingParticipacion.actividadId}
                  onChange={e => setEditingParticipacion({...editingParticipacion, actividadId: e.target.value})}
                  className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-900 focus:border-transparent outline-none transition-all text-sm font-semibold text-slate-800 bg-white"
                >
                  {actividades.map(act => (
                    <option key={act.id} value={act.id}>{act.titulo}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Tipo de Integrante</label>
                <select
                  value={editingParticipacion.esSocio ? 'socio' : editingParticipacion.esSocioLeo ? 'socio_leo' : 'externo'}
                  onChange={e => {
                    const val = e.target.value;
                    setEditingParticipacion({
                      ...editingParticipacion,
                      esSocio: val === 'socio',
                      esSocioLeo: val === 'socio_leo'
                    });
                  }}
                  className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-900 focus:border-transparent outline-none transition-all text-sm font-semibold text-slate-800 bg-white"
                >
                  <option value="socio">🦁 Socio León</option>
                  <option value="socio_leo">🐾 Socio Leo</option>
                  <option value="externo">👤 Externo / Invitado</option>
                </select>
              </div>

              <div className="space-y-3 pt-2">
                <div className="flex items-center space-x-3">
                  <input 
                    type="checkbox" 
                    id="edit-part-llevaInvitados" 
                    checked={editingParticipacion.llevaInvitados} 
                    onChange={e => {
                      const checked = e.target.checked;
                      setEditingParticipacion({
                        ...editingParticipacion,
                        llevaInvitados: checked,
                        cantidadInvitados: checked ? (editingParticipacion.cantidadInvitados || 1) : 0
                      });
                    }}
                    className="w-5 h-5 rounded text-blue-900 border-slate-300 focus:ring-blue-900"
                  />
                  <label htmlFor="edit-part-llevaInvitados" className="text-sm font-bold text-slate-700 select-none cursor-pointer">¿Lleva Acompañantes / Invitados?</label>
                </div>

                {editingParticipacion.llevaInvitados && (
                  <div className="animate-in fade-in slide-in-from-top-2 duration-300">
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Cantidad de Invitados</label>
                    <input 
                      type="number" 
                      min="1"
                      required
                      value={editingParticipacion.cantidadInvitados} 
                      onChange={e => setEditingParticipacion({...editingParticipacion, cantidadInvitados: parseInt(e.target.value) || 1})}
                      className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-900 focus:border-transparent outline-none transition-all text-sm font-semibold text-slate-800"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="flex space-x-3 pt-4 border-t border-slate-100">
              <button 
                type="button" 
                onClick={() => {
                  setShowEditParticipacion(false);
                  setEditingParticipacion(null);
                }}
                className="w-1/2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-3.5 rounded-2xl transition-colors text-sm"
                disabled={isSavingParticipacion}
              >
                Cancelar
              </button>
              <button 
                type="submit" 
                disabled={isSavingParticipacion}
                className="w-1/2 bg-blue-900 hover:bg-blue-800 disabled:bg-blue-900/50 text-white font-black py-3.5 rounded-2xl transition-all shadow-md hover:shadow-lg text-sm flex items-center justify-center space-x-2"
              >
                {isSavingParticipacion ? (
                  <>
                    <Loader2 className="animate-spin" size={16} />
                    <span>Guardando...</span>
                  </>
                ) : (
                  <span>Guardar Cambios</span>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Sub tabs for Calendario: Actividades vs Voluntarios vs Asistentes */}
      <div className="flex border-b border-slate-200 gap-6 mb-2">
        <button
          onClick={() => setCalendarioSubTab('lista')}
          className={`pb-4 text-sm font-extrabold transition-all relative ${
            calendarioSubTab === 'lista'
              ? 'text-blue-900 border-b-2 border-blue-900'
              : 'text-slate-400 hover:text-slate-600'
          }`}
        >
          Actividades Programadas ({actividades.length})
        </button>
        <button
          onClick={() => setCalendarioSubTab('voluntarios')}
          className={`pb-4 text-sm font-extrabold transition-all relative ${
            calendarioSubTab === 'voluntarios'
              ? 'text-blue-900 border-b-2 border-blue-900'
              : 'text-slate-400 hover:text-slate-600'
          }`}
        >
          Solicitudes de Voluntarios ({voluntarios.length})
        </button>
        <button
          onClick={() => setCalendarioSubTab('asistentes')}
          className={`pb-4 text-sm font-extrabold transition-all relative ${
            calendarioSubTab === 'asistentes'
              ? 'text-blue-900 border-b-2 border-blue-900'
              : 'text-slate-400 hover:text-slate-600'
          }`}
        >
          Asistentes Confirmados ({participaciones.length} + {totalInvitados} invitados)
        </button>
        <button
          onClick={() => setCalendarioSubTab('salon')}
          className={`pb-4 text-sm font-extrabold transition-all relative flex items-center space-x-1.5 ${
            calendarioSubTab === 'salon'
              ? 'text-amber-600 border-b-2 border-amber-600'
              : 'text-slate-400 hover:text-slate-600'
          }`}
        >
          <Building size={16} />
          <span>Gestión de Salón ({salonSolicitudes.length})</span>
        </button>
      </div>

      {calendarioSubTab === 'lista' ? (
        /* Activities Filters & List */
        <div className="space-y-6">
          {/* Filters */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col md:flex-row gap-4 items-center justify-between">
            <div className="relative w-full md:w-1/3">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              <input 
                type="text" 
                placeholder="Buscar actividad..."
                value={actividadSearch}
                onChange={e => setActividadSearch(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-900 focus:bg-white transition-all text-sm outline-none font-semibold text-slate-800"
              />
            </div>
            <div className="flex flex-col sm:flex-row w-full md:w-auto gap-3">
              <div className="flex items-center space-x-2 w-full sm:w-auto">
                <Filter size={16} className="text-slate-400 hidden sm:block" />
                <select 
                  value={actividadFilter}
                  onChange={e => setActividadFilter(e.target.value as any)}
                  className="w-full sm:w-auto bg-slate-50 border border-slate-200 text-slate-700 text-sm rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-blue-900 appearance-none cursor-pointer font-bold"
                >
                  <option value="Todas">Todas las Actividades</option>
                  <option value="Publicas">Solo Públicas</option>
                  <option value="Privadas">Solo Privadas</option>
                </select>
              </div>
              <select 
                value={actividadSort}
                onChange={e => setActividadSort(e.target.value as any)}
                className="w-full sm:w-auto bg-slate-50 border border-slate-200 text-slate-700 text-sm rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-blue-900 appearance-none cursor-pointer font-bold"
              >
                <option value="recientes">Más recientes</option>
                <option value="antiguas">Más antiguas</option>
                <option value="az">Alfabético (A-Z)</option>
                <option value="za">Alfabético (Z-A)</option>
              </select>
            </div>
          </div>

          {/* Cards Grid */}
          {filteredAndSortedActividades.length === 0 ? (
            <div className="bg-white p-10 rounded-2xl border border-slate-200/80 shadow-sm text-center">
              <Calendar className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <p className="text-slate-500 font-medium">No se encontraron actividades que coincidan con la búsqueda.</p>
            </div>
          ) : (
            <div className="space-y-6 text-left">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {paginatedActividades.map(act => (
                  <div key={act.id} className="bg-white rounded-[2rem] overflow-hidden border border-slate-200/80 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 flex flex-col group">
                    <div className="relative h-48 overflow-hidden bg-slate-100 shrink-0">
                      <img 
                        src={act.imagen || 'https://images.unsplash.com/photo-1517457373958-b7bdd4587205?auto=format&fit=crop&q=80&w=800'} 
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        alt={act.titulo}
                      />
                      <div className="absolute top-4 left-4 flex flex-col gap-2">
                        <span className={`text-[10px] font-black px-3 py-1 rounded-full uppercase shadow-sm backdrop-blur-md ${
                          act.publica ? 'bg-green-500/90 text-white' : 'bg-slate-800/90 text-white'
                        }`}>
                          {act.publica ? 'Público' : 'Solo Socios'}
                        </span>
                        {act.conBotonDonacion && (
                          <span className="text-[10px] font-black px-3 py-1 rounded-full uppercase bg-rose-500/90 text-white shadow-sm backdrop-blur-md flex items-center space-x-1">
                            <Gift size={10} />
                            <span>Donaciones</span>
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="p-6 flex-1 flex flex-col">
                      <h4 className="font-extrabold text-slate-800 text-lg leading-tight mb-3 line-clamp-2">{act.titulo}</h4>
                      
                      <div className="space-y-2 mb-4">
                        <div className="flex items-start space-x-2 text-slate-500">
                          <Calendar size={14} className="mt-0.5 shrink-0 text-blue-900/60" />
                          <span className="text-xs font-semibold">{formatDisplayDate(act.fecha)}</span>
                        </div>
                        <div className="flex items-start space-x-2 text-slate-500">
                          <Building size={14} className="mt-0.5 shrink-0 text-blue-900/60" />
                          <span className="text-xs font-medium line-clamp-2">{act.lugar}</span>
                        </div>
                      </div>
                      
                      <p className="text-sm text-slate-655 line-clamp-3 mb-6 flex-1 bg-slate-50 p-3 rounded-xl border border-slate-100">
                        {act.descripcion || "Sin descripción proporcionada."}
                      </p>

                      <div className="grid grid-cols-2 gap-3 pt-4 border-t border-slate-100 mt-auto">
                        <button 
                          onClick={() => {
                            setEditingActividad(act);
                            setShowEditActividad(true);
                          }}
                          className="flex items-center justify-center space-x-2 bg-slate-50 hover:bg-blue-50 text-slate-600 hover:text-blue-900 py-2.5 rounded-xl transition-colors text-sm font-bold shadow-sm"
                        >
                          <Edit size={16} />
                          <span>Editar</span>
                        </button>
                        <button 
                          onClick={() => handleDeleteActividad(act.id)}
                          className="flex items-center justify-center space-x-2 bg-slate-50 hover:bg-red-50 text-slate-600 hover:text-red-600 py-2.5 rounded-xl transition-colors text-sm font-bold shadow-sm"
                        >
                          <Trash2 size={16} />
                          <span>Eliminar</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Pagination Controls */}
              {totalActividadesPages > 1 && (
                <div className="flex items-center justify-between border-t border-slate-100 bg-white px-4 py-4 sm:px-6 rounded-2xl shadow-sm mt-6">
                  <div className="flex flex-1 justify-between sm:hidden">
                    <button
                      onClick={() => setActividadesPage(prev => Math.max(prev - 1, 1))}
                      disabled={actividadesPage === 1}
                      className="relative inline-flex items-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      Anterior
                    </button>
                    <button
                      onClick={() => setActividadesPage(prev => Math.min(prev + 1, totalActividadesPages))}
                      disabled={actividadesPage === totalActividadesPages}
                      className="relative ml-3 inline-flex items-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      Siguiente
                    </button>
                  </div>
                  <div className="hidden sm:flex sm:flex-1 sm:items-center sm:justify-between">
                    <div>
                      <p className="text-xs text-slate-500 font-medium">
                        Mostrando <span className="font-extrabold text-slate-800">{(actividadesPage - 1) * actividadesPerPage + 1}</span> a <span className="font-extrabold text-slate-800">{Math.min(actividadesPage * actividadesPerPage, filteredAndSortedActividades.length)}</span> de{' '}
                        <span className="font-extrabold text-slate-800">{filteredAndSortedActividades.length}</span> actividades
                      </p>
                    </div>
                    <div>
                      <nav className="isolate inline-flex -space-x-px rounded-xl shadow-sm bg-slate-50 p-1 border border-slate-200" aria-label="Pagination">
                        <button
                          type="button"
                          onClick={() => setActividadesPage(prev => Math.max(prev - 1, 1))}
                          disabled={actividadesPage === 1}
                          className="relative inline-flex items-center rounded-lg px-2 py-2 text-slate-400 hover:bg-white hover:text-blue-900 transition-colors disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-slate-400"
                        >
                          <span className="sr-only">Anterior</span>
                          <ChevronLeft size={16} />
                        </button>
                        {Array.from({ length: totalActividadesPages }).map((_, idx) => {
                          const pageNum = idx + 1;
                          const isCurrent = pageNum === actividadesPage;
                          return (
                            <button
                              type="button"
                              key={pageNum}
                              onClick={() => setActividadesPage(pageNum)}
                              className={`relative inline-flex items-center justify-center w-8 h-8 rounded-lg text-xs font-black transition-all ${
                                isCurrent
                                  ? 'bg-blue-900 text-white shadow-md'
                                  : 'text-slate-605 hover:bg-white hover:text-blue-900'
                              }`}
                            >
                              {pageNum}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => setActividadesPage(prev => Math.min(prev + 1, totalActividadesPages))}
                          disabled={actividadesPage === totalActividadesPages}
                          className="relative inline-flex items-center rounded-lg px-2 py-2 text-slate-400 hover:bg-white hover:text-blue-900 transition-colors disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-slate-400"
                        >
                          <span className="sr-only">Siguiente</span>
                          <ChevronRight size={16} />
                        </button>
                      </nav>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ) : calendarioSubTab === 'voluntarios' ? (
        /* Volunteer Requests Section */
        <div className="space-y-6 animate-in fade-in duration-300">
          {/* Filters & Search */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col md:flex-row gap-4 items-center justify-between">
            <div className="relative w-full md:w-1/3">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              <input 
                type="text" 
                placeholder="Buscar por nombre o correo..."
                value={voluntarioSearch}
                onChange={e => setVoluntarioSearch(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-900 focus:bg-white transition-all text-sm outline-none font-semibold text-slate-800"
              />
            </div>
            <div className="flex flex-col sm:flex-row w-full md:w-auto gap-3">
              {/* Activity Filter */}
              <div className="flex items-center space-x-2 w-full sm:w-auto">
                <Filter size={16} className="text-slate-400 hidden sm:block" />
                <select 
                  value={voluntarioFilterActividad}
                  onChange={e => setVoluntarioFilterActividad(e.target.value)}
                  className="w-full sm:w-auto bg-slate-50 border border-slate-200 text-slate-700 text-sm rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-blue-900 appearance-none cursor-pointer font-bold"
                >
                  <option value="Todas">Todas las Actividades</option>
                  {actividades.map(act => (
                    <option key={act.id} value={act.id}>{act.titulo}</option>
                  ))}
                </select>
              </div>

              {/* Status Filter */}
              <select 
                value={voluntarioFilterEstado}
                onChange={e => setVoluntarioFilterEstado(e.target.value)}
                className="w-full sm:w-auto bg-slate-50 border border-slate-200 text-slate-700 text-sm rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-blue-900 appearance-none cursor-pointer font-bold"
              >
                <option value="Todos">Todos los Estados</option>
                <option value="Pendiente">Pendientes</option>
                <option value="Aprobado">Aprobados</option>
                <option value="Rechazado">Rechazados</option>
              </select>

            </div>
          </div>

          {/* List / Table */}
          {filteredVoluntarios.length === 0 ? (
            <div className="bg-white p-10 rounded-[2.5rem] border border-slate-200/80 shadow-sm text-center">
              <Users className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <p className="text-slate-500 font-semibold text-base">No se encontraron solicitudes de voluntariado.</p>
              <p className="text-slate-400 text-xs mt-1">Las personas que se apunten en la web pública aparecerán aquí.</p>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Header Bar with Print Button */}
              <div className="flex flex-col sm:flex-row justify-between items-center bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm gap-4">
                <div className="text-left font-sans">
                  <p className="text-sm font-black text-slate-800 uppercase tracking-wider">Solicitudes de Voluntariado</p>
                  <p className="text-xs text-slate-450 mt-0.5">La lista a continuación está filtrada y lista para imprimir.</p>
                </div>
                <button
                  type="button"
                  onClick={handlePrintVoluntarios}
                  className="w-full sm:w-auto flex items-center justify-center gap-2 bg-blue-900 hover:bg-blue-800 text-white font-extrabold text-sm px-6 py-3.5 rounded-xl transition-all shadow-md active:scale-95 cursor-pointer"
                >
                  <Printer size={16} />
                  <span>Imprimir Lista de Voluntarios (PDF)</span>
                </button>
              </div>

              {/* Desktop Table View */}
              <div className="hidden lg:block bg-white rounded-[2.5rem] border border-slate-200/80 shadow-sm overflow-hidden text-left">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-400 font-bold text-xs uppercase tracking-wider">
                        <th className="py-6 px-6">Voluntario</th>
                        <th className="py-6 px-6">Teléfono</th>
                        <th className="py-6 px-6">Actividad</th>
                        <th className="py-6 px-6">Fecha Registro</th>
                        <th className="py-6 px-6">Mensaje / Motivación</th>
                        <th className="py-6 px-6">Estado</th>
                        <th className="py-6 px-6 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredVoluntarios.map(v => (
                        <tr key={v.id} className="hover:bg-slate-50/30 transition-colors">
                          <td className="py-5 px-6">
                            <p className="font-extrabold text-slate-800 text-sm">{v.nombre}</p>
                            <p className="text-xs text-slate-400 mt-0.5">{v.correo}</p>
                          </td>
                          <td className="py-5 px-6">
                            <span className="text-xs font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg">
                              {v.telefono}
                            </span>
                          </td>
                          <td className="py-5 px-6 text-xs font-bold text-slate-700 max-w-[150px] truncate">
                            {v.actividadTitulo}
                          </td>
                          <td className="py-5 px-6 text-xs text-slate-500 font-semibold">
                            {new Date(v.fechaRegistro).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                          </td>
                          <td className="py-5 px-6 text-xs text-slate-650 max-w-xs truncate" title={v.mensaje}>
                            {v.mensaje || <span className="text-slate-350 italic">Sin mensaje</span>}
                          </td>
                          <td className="py-5 px-6">
                            <span className={`text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-wider ${
                              v.estado === 'Aprobado' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                              v.estado === 'Rechazado' ? 'bg-red-50 text-red-750 border border-red-200' :
                              'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}>
                              {v.estado}
                            </span>
                          </td>
                          <td className="py-5 px-6 text-right">
                            <div className="flex items-center justify-end space-x-2">
                              {v.estado === 'Pendiente' && (
                                <>
                                  <button
                                    onClick={() => handleUpdateVoluntarioEstado(v.id, 'Aprobado')}
                                    className="w-8 h-8 rounded-xl bg-green-50 hover:bg-green-550 text-green-600 hover:text-white flex items-center justify-center transition-all shadow-sm active:scale-95 cursor-pointer"
                                    title="Aprobar Solicitud"
                                  >
                                    <Check size={16} />
                                  </button>
                                  <button
                                    onClick={() => handleUpdateVoluntarioEstado(v.id, 'Rechazado')}
                                    className="w-8 h-8 rounded-xl bg-red-50 hover:bg-red-500 text-red-600 hover:text-white flex items-center justify-center transition-all shadow-sm active:scale-95 cursor-pointer"
                                    title="Rechazar Solicitud"
                                  >
                                    <X size={16} />
                                  </button>
                                </>
                              )}
                              <button
                                onClick={() => handleDeleteVoluntario(v.id)}
                                className="w-8 h-8 rounded-xl bg-slate-50 hover:bg-red-50 text-slate-500 hover:text-red-650 flex items-center justify-center transition-all shadow-sm active:scale-95 cursor-pointer"
                                title="Eliminar Registro"
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Mobile Cards View */}
              <div className="lg:hidden space-y-4 text-left">
                {filteredVoluntarios.map(v => (
                  <div key={v.id} className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-sm space-y-4">
                    <div className="flex justify-between items-start">
                      <div>
                        <p className="font-extrabold text-slate-800 text-base">{v.nombre}</p>
                        <p className="text-xs text-slate-400 mt-0.5">{v.correo}</p>
                      </div>
                      <span className={`text-[9px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider ${
                        v.estado === 'Aprobado' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                        v.estado === 'Rechazado' ? 'bg-red-50 text-red-750 border border-red-200' :
                        'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}>
                        {v.estado}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs border-t border-slate-100 pt-3">
                      <div>
                        <span className="text-slate-400 font-bold uppercase tracking-wider text-[9px]">Actividad:</span>
                        <p className="text-slate-750 font-extrabold mt-0.5">{v.actividadTitulo}</p>
                      </div>
                      <div>
                        <span className="text-slate-400 font-bold uppercase tracking-wider text-[9px]">Teléfono:</span>
                        <p className="text-slate-750 font-extrabold mt-0.5">{v.telefono}</p>
                      </div>
                    </div>
                    {v.mensaje && (
                      <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 text-xs">
                        <span className="text-slate-400 font-bold uppercase tracking-wider text-[8px] block mb-1">Mensaje:</span>
                        <p className="text-slate-655 font-medium italic">{v.mensaje}</p>
                      </div>
                    )}
                    <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                      {v.estado === 'Pendiente' && (
                        <>
                          <button
                            onClick={() => handleUpdateVoluntarioEstado(v.id, 'Aprobado')}
                            className="px-3 py-1.5 rounded-xl bg-green-50 hover:bg-green-500 text-green-700 hover:text-white text-xs font-black transition-all shadow-sm active:scale-95 flex items-center gap-1 cursor-pointer"
                          >
                            <Check size={14} />
                            <span>Aprobar</span>
                          </button>
                          <button
                            onClick={() => handleUpdateVoluntarioEstado(v.id, 'Rechazado')}
                            className="px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-500 text-red-700 hover:text-white text-xs font-black transition-all shadow-sm active:scale-95 flex items-center gap-1 cursor-pointer"
                          >
                            <X size={14} />
                            <span>Rechazar</span>
                          </button>
                        </>
                      )}
                      <button
                        onClick={() => handleDeleteVoluntario(v.id)}
                        className="p-2 rounded-xl bg-slate-50 hover:bg-red-50 text-slate-550 hover:text-red-600 transition-all active:scale-95 cursor-pointer"
                        title="Eliminar"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : calendarioSubTab === 'asistentes' ? (
        /* Asistentes / RSVP Section */
        <div className="space-y-5 animate-in fade-in duration-300">
          {/* Alerta Anti-Redundancia si existen duplicados */}
          {duplicateInfo.redundantCount > 0 && (
            <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
              <div className="flex items-start space-x-3 text-left">
                <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <AlertTriangle size={20} />
                </div>
                <div>
                  <h4 className="text-sm font-black text-amber-950">
                    Detector Anti-Redundancia: {duplicateInfo.redundantCount} {duplicateInfo.redundantCount === 1 ? 'ficha duplicada' : 'fichas duplicadas'} en {duplicateInfo.duplicateGroups.length} {duplicateInfo.duplicateGroups.length === 1 ? 'persona' : 'personas'}
                  </h4>
                  <p className="text-xs text-amber-800 mt-0.5 leading-snug">
                    Se detectaron registros repetidos (mismo teléfono o nombre) en la misma actividad. Fusiónalos en 1 clic para mantener el aforo real exacto.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setParticipacionFilterTipo(participacionFilterTipo === 'duplicados' ? 'todos' : 'duplicados')}
                  className="px-3.5 py-2 rounded-xl bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-extrabold transition-all cursor-pointer"
                >
                  {participacionFilterTipo === 'duplicados' ? 'Ver Todos' : 'Revisar Duplicados'}
                </button>
                <button
                  type="button"
                  onClick={handleMergeDuplicates}
                  disabled={isMergingDuplicates}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black transition-all shadow-sm flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isMergingDuplicates ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                  <span>{isMergingDuplicates ? 'Fusionando...' : `Limpiar ${duplicateInfo.redundantCount} Duplicados`}</span>
                </button>
              </div>
            </div>
          )}

          {/* Stats Summary Dashboard (4 KPIs con desglose y Check-in real) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 text-left">
            <div className="bg-gradient-to-br from-blue-900 to-indigo-900 p-4 sm:p-5 rounded-3xl text-white shadow-md shadow-blue-900/10">
              <span className="text-[9px] font-black uppercase tracking-wider opacity-80">Confirmados (Fichas)</span>
              <p className="text-2xl font-black mt-1">{filteredParticipaciones.length}</p>
              <p className="text-[10px] text-blue-200 font-bold mt-1">
                🦁 {participacionStats.leones} • 🐾 {participacionStats.leos} • 👤 {participacionStats.externos}
              </p>
            </div>
            <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200/80 shadow-sm">
              <span className="text-[9px] font-black text-slate-400 uppercase tracking-wider">Acompañantes</span>
              <p className="text-2xl font-black text-slate-800 mt-1">{filteredTotalInvitados}</p>
              <p className="text-[10px] text-slate-400 font-bold mt-1">Invitados registrados</p>
            </div>
            <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200/80 shadow-sm">
              <span className="text-[9px] font-black text-slate-400 uppercase tracking-wider">Aforo Estimado</span>
              <p className="text-2xl font-black text-blue-900 mt-1">{filteredParticipaciones.length + filteredTotalInvitados}</p>
              <p className="text-[10px] text-slate-400 font-bold mt-1">Personas totales</p>
            </div>
            <div className="bg-emerald-50/70 p-4 sm:p-5 rounded-3xl border border-emerald-200/80 shadow-sm">
              <span className="text-[9px] font-black text-emerald-700 uppercase tracking-wider">Check-in en Puerta</span>
              <p className="text-2xl font-black text-emerald-800 mt-1">
                {participacionStats.presentes}
                <span className="text-xs font-bold text-emerald-600 ml-1">/ {filteredParticipaciones.length}</span>
              </p>
              <p className="text-[10px] text-emerald-700 font-bold mt-1">
                {participacionStats.presentesPersonas} personas presentes
              </p>
            </div>
          </div>

          {/* Barra de Acciones Principales */}
          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-sm space-y-4">
            <div className="flex flex-col xl:flex-row gap-3 items-center justify-between">
              <div className="relative w-full xl:w-1/3 text-left">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                <input 
                  type="text" 
                  placeholder="Buscar por nombre, teléfono o actividad..."
                  value={participacionSearch}
                  onChange={e => setParticipacionSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-900 focus:bg-white transition-all text-xs font-bold text-slate-800 outline-none"
                />
              </div>

              <div className="flex flex-wrap gap-2 w-full xl:w-auto items-center justify-end">
                <select
                  value={participacionFilterActividad}
                  onChange={e => setParticipacionFilterActividad(e.target.value)}
                  className="px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-900 focus:bg-white text-xs font-bold text-slate-700 outline-none max-w-full sm:max-w-[230px]"
                >
                  <option value="Todas">Todas las actividades</option>
                  {actividades.map(act => (
                    <option key={act.id} value={act.id}>{act.titulo}</option>
                  ))}
                </select>

                <select
                  value={participacionSort}
                  onChange={e => setParticipacionSort(e.target.value as any)}
                  className="px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-900 focus:bg-white text-xs font-bold text-slate-700 outline-none"
                >
                  <option value="fechaDesc">Más recientes</option>
                  <option value="fechaAsc">Más antiguos</option>
                  <option value="nombreAsc">Nombre (A - Z)</option>
                  <option value="nombreDesc">Nombre (Z - A)</option>
                </select>

                {/* Toggle Vista Tarjetas / Tabla Compacta */}
                <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setParticipacionViewMode('tabla')}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-black flex items-center gap-1 transition-all cursor-pointer ${
                      participacionViewMode === 'tabla' ? 'bg-blue-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                    title="Vista tabla compacta para pasar lista rápido"
                  >
                    <List size={14} />
                    <span className="hidden sm:inline">Lista</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setParticipacionViewMode('tarjetas')}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-black flex items-center gap-1 transition-all cursor-pointer ${
                      participacionViewMode === 'tarjetas' ? 'bg-blue-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                    title="Vista en tarjetas"
                  >
                    <LayoutGrid size={14} />
                    <span className="hidden sm:inline">Tarjetas</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Chips de Filtro Rápido por Tipo y Check-in */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-1.5">
                {([
                  { id: 'todos', label: 'Todos' },
                  { id: 'socio', label: '🦁 Leones' },
                  { id: 'leo', label: '🐾 Leos' },
                  { id: 'externo', label: '👤 Externos' },
                  { id: 'presentes', label: '✅ Presentes' },
                  { id: 'ausentes', label: '⏳ Sin Check-in' }
                ] as const).map(chip => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setParticipacionFilterTipo(chip.id)}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold transition-all cursor-pointer ${
                      participacionFilterTipo === chip.id
                        ? 'bg-blue-900 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
                {duplicateInfo.redundantCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setParticipacionFilterTipo('duplicados')}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold transition-all cursor-pointer ${
                      participacionFilterTipo === 'duplicados'
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                    }`}
                  >
                    ⚠️ Duplicados ({duplicateInfo.duplicateIds.size})
                  </button>
                )}
              </div>

              {/* Botones de Acción Rápida */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setManualAsistenteForm(prev => ({
                      ...prev,
                      actividadId: participacionFilterActividad !== 'Todas' ? participacionFilterActividad : (actividades[0]?.id || '')
                    }));
                    setShowManualAsistenteModal(true);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
                >
                  <Plus size={14} />
                  <span>Registrar Asistente</span>
                </button>
                <button
                  type="button"
                  onClick={fetchParticipaciones}
                  className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-all cursor-pointer"
                  title="Recargar registros desde Firestore"
                >
                  <RefreshCw size={14} className={loadingParticipaciones ? 'animate-spin' : ''} />
                </button>
                <button
                  type="button"
                  onClick={handleCopyAsistentesWhatsApp}
                  disabled={filteredParticipaciones.length === 0}
                  className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-extrabold text-xs flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                  title="Copiar resumen formateado para grupo de WhatsApp"
                >
                  <Copy size={13} />
                  <span className="hidden sm:inline">WhatsApp</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportAsistentesCSV}
                  disabled={filteredParticipaciones.length === 0}
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold text-xs flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                  title="Descargar hoja de cálculo CSV (Excel)"
                >
                  <Download size={13} />
                  <span className="hidden sm:inline">CSV</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrintAsistentes}
                  disabled={filteredParticipaciones.length === 0}
                  className="px-3.5 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white font-extrabold text-xs flex items-center gap-1.5 shadow-xs transition-all cursor-pointer disabled:opacity-50"
                >
                  <Printer size={14} />
                  <span>PDF</span>
                </button>
              </div>
            </div>
          </div>

          {loadingParticipaciones ? (
            <div className="flex justify-center items-center py-12">
              <Loader2 className="animate-spin text-blue-900" size={32} />
            </div>
          ) : filteredParticipaciones.length === 0 ? (
            <div className="bg-white border rounded-3xl p-12 text-center text-slate-450 font-bold italic shadow-sm">
              No se encontraron registros de asistencia con los filtros actuales.
            </div>
          ) : (
            <div className="space-y-5">
              {participacionViewMode === 'tabla' ? (
                /* VISTA TABLA COMPACTA (IDEAL PARA PASAR LISTA / CHECK-IN) */
                <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                          <th className="py-3.5 px-4">Check-in</th>
                          <th className="py-3.5 px-4">Asistente</th>
                          <th className="py-3.5 px-4">Actividad</th>
                          <th className="py-3.5 px-4">Contacto</th>
                          <th className="py-3.5 px-4 text-center">Invitados</th>
                          <th className="py-3.5 px-4 text-right">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {paginatedParticipaciones.map(p => {
                          const isDup = duplicateInfo.duplicateIds.has(p.id);
                          return (
                            <tr
                              key={p.id}
                              className={`transition-colors ${p.asistio ? 'bg-emerald-50/40' : isDup ? 'bg-amber-50/40' : 'hover:bg-slate-50/80'}`}
                            >
                              <td className="py-3 px-4 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => handleToggleCheckIn(p)}
                                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black flex items-center gap-1.5 transition-all cursor-pointer ${
                                    p.asistio
                                      ? 'bg-emerald-600 text-white shadow-xs'
                                      : 'bg-slate-100 hover:bg-emerald-100 text-slate-600 hover:text-emerald-800'
                                  }`}
                                >
                                  {p.asistio ? <CheckCircle2 size={13} /> : <Clock size={13} />}
                                  <span>{p.asistio ? 'Presente' : 'Marcar'}</span>
                                </button>
                              </td>
                              <td className="py-3 px-4">
                                <div className="font-extrabold text-slate-900 flex items-center gap-1.5 flex-wrap">
                                  <span>{p.nombre}</span>
                                  {isDup && (
                                    <span className="text-[9px] font-black uppercase bg-amber-100 text-amber-900 border border-amber-300 px-1.5 py-0.5 rounded-full">
                                      ⚠️ Duplicado
                                    </span>
                                  )}
                                </div>
                                <div className="mt-0.5">
                                  {p.esSocio ? (
                                    <span className="text-[10px] font-bold text-blue-800">🦁 Socio León</span>
                                  ) : p.esSocioLeo ? (
                                    <span className="text-[10px] font-bold text-indigo-700">🐾 Socio Leo</span>
                                  ) : (
                                    <span className="text-[10px] font-semibold text-slate-500">👤 Externo</span>
                                  )}
                                </div>
                              </td>
                              <td className="py-3 px-4 max-w-[200px]">
                                <p className="font-bold text-blue-900 truncate" title={p.actividadTitulo}>{p.actividadTitulo}</p>
                                <p className="text-[10px] text-slate-400">{formatDisplayDate(p.fechaRegistro)}</p>
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap font-mono font-bold text-slate-700">
                                {p.telefono}
                              </td>
                              <td className="py-3 px-4 text-center whitespace-nowrap">
                                {p.cantidadInvitados > 0 ? (
                                  <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-black text-[10px]">
                                    +{p.cantidadInvitados}
                                  </span>
                                ) : (
                                  <span className="text-slate-400 font-semibold">—</span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => openWhatsAppReminder(p)}
                                    className="p-2 rounded-lg bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white transition-all cursor-pointer"
                                    title="Enviar recordatorio por WhatsApp"
                                  >
                                    <MessageCircle size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingParticipacion(p);
                                      setShowEditParticipacion(true);
                                    }}
                                    className="p-2 rounded-lg bg-slate-100 hover:bg-blue-900 text-slate-600 hover:text-white transition-all cursor-pointer"
                                    title="Editar"
                                  >
                                    <Edit size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteParticipacion(p.id)}
                                    className="p-2 rounded-lg bg-slate-100 hover:bg-red-600 text-slate-500 hover:text-white transition-all cursor-pointer"
                                    title="Eliminar"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                /* VISTA TARJETAS */
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-left">
                  {paginatedParticipaciones.map(p => {
                    const isDup = duplicateInfo.duplicateIds.has(p.id);
                    return (
                      <div 
                        key={p.id} 
                        className={`bg-white rounded-[2rem] p-6 border shadow-sm hover:shadow-md transition-all duration-300 flex flex-col justify-between relative overflow-hidden ${
                          isDup ? 'border-amber-300 ring-1 ring-amber-200' : p.asistio ? 'border-emerald-300' : 'border-slate-200/80'
                        }`}
                      >
                        {/* Accent color bar based on membership / status */}
                        <div className={`absolute top-0 left-0 w-full h-1.5 ${
                          p.asistio ? 'bg-emerald-500' :
                          isDup ? 'bg-amber-500' :
                          p.esSocio ? 'bg-blue-900' :
                          p.esSocioLeo ? 'bg-indigo-600' :
                          'bg-slate-300'
                        }`} />

                        <div className="space-y-4">
                          {/* Header */}
                          <div className="flex justify-between items-start gap-2">
                            <div className="space-y-1.5 text-left">
                              <h4 className="text-base font-black text-slate-900 tracking-tight leading-tight">{p.nombre}</h4>
                              <div className="flex flex-wrap gap-1.5">
                                {p.esSocio && (
                                  <span className="px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-blue-50 text-blue-900 border border-blue-200">
                                    🦁 Socio León
                                  </span>
                                )}
                                {p.esSocioLeo && (
                                  <span className="px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-indigo-50 text-indigo-900 border border-indigo-200">
                                    🐾 Socio Leo
                                  </span>
                                )}
                                {!p.esSocio && !p.esSocioLeo && (
                                  <span className="px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-slate-50 text-slate-600 border border-slate-200">
                                    👤 Externo / Invitado
                                  </span>
                                )}
                                {isDup && (
                                  <span className="px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-300">
                                    ⚠️ Posible Duplicado
                                  </span>
                                )}
                              </div>
                            </div>
                            
                            <div className="flex items-center space-x-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => openWhatsAppReminder(p)}
                                className="w-8 h-8 rounded-xl bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white flex items-center justify-center transition-all shadow-xs cursor-pointer"
                                title="Enviar recordatorio por WhatsApp"
                              >
                                <MessageCircle size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingParticipacion(p);
                                  setShowEditParticipacion(true);
                                }}
                                className="w-8 h-8 rounded-xl bg-slate-50 hover:bg-blue-50 text-slate-400 hover:text-blue-900 flex items-center justify-center transition-all shadow-xs cursor-pointer"
                                title="Editar Registro"
                              >
                                <Edit size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteParticipacion(p.id)}
                                className="w-8 h-8 rounded-xl bg-slate-50 hover:bg-red-50 text-slate-400 hover:text-red-600 flex items-center justify-center transition-all shadow-xs cursor-pointer"
                                title="Eliminar Registro"
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </div>

                          {/* RSVP Info */}
                          <div className="space-y-2.5 pt-3 border-t border-slate-100/80 text-xs font-bold text-slate-700">
                            <div className="flex items-center space-x-2.5">
                              <Calendar size={14} className="text-slate-400 shrink-0" />
                              <span className="text-[10px] text-slate-400 uppercase tracking-wider mr-1">Actividad:</span>
                              <span className="text-blue-900 font-extrabold line-clamp-1">{p.actividadTitulo}</span>
                            </div>
                            
                            <div className="flex items-center space-x-2.5">
                              <Phone size={14} className="text-slate-400 shrink-0" />
                              <span className="text-[10px] text-slate-400 uppercase tracking-wider mr-1">Contacto:</span>
                              <a href={`tel:${p.telefono}`} className="text-slate-600 hover:text-blue-950 font-mono">{p.telefono}</a>
                            </div>

                            <div className="flex items-center space-x-2.5">
                              <Users size={14} className="text-slate-400 shrink-0" />
                              <span className="text-[10px] text-slate-400 uppercase tracking-wider mr-1">Acompañantes:</span>
                              <span>
                                {p.llevaInvitados ? (
                                  <span className="text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-100 text-[10px] font-black">
                                    {p.cantidadInvitados} invitados
                                  </span>
                                ) : (
                                  <span className="text-slate-450 font-semibold">Ninguno</span>
                                )}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Check-in + Date Footer */}
                        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => handleToggleCheckIn(p)}
                            className={`px-3.5 py-1.5 rounded-xl text-[11px] font-black flex items-center gap-1.5 transition-all cursor-pointer ${
                              p.asistio
                                ? 'bg-emerald-600 text-white shadow-xs'
                                : 'bg-slate-100 hover:bg-emerald-100 text-slate-600 hover:text-emerald-800'
                            }`}
                          >
                            {p.asistio ? <CheckCircle2 size={14} /> : <Clock size={14} />}
                            <span>{p.asistio ? 'Asistió (Check-in ✓)' : 'Marcar Llegada'}</span>
                          </button>
                          <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                            {formatDisplayDate(p.fechaRegistro)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Pagination controls */}
              {totalParticipacionesPages > 1 && (
                <div className="flex flex-col sm:flex-row items-center justify-between pt-6 border-t border-slate-100 gap-4">
                  <p className="text-[10px] text-slate-400 font-black uppercase tracking-wider">
                    Mostrando {Math.min(filteredParticipaciones.length, (participacionesPage - 1) * (participacionViewMode === 'tabla' ? 25 : 12) + 1)} - {Math.min(filteredParticipaciones.length, participacionesPage * (participacionViewMode === 'tabla' ? 25 : 12))} de {filteredParticipaciones.length} asistentes
                  </p>
                  <div className="flex items-center space-x-1.5">
                    <button
                      type="button"
                      onClick={() => setParticipacionesPage(prev => Math.max(1, prev - 1))}
                      disabled={participacionesPage === 1}
                      className="p-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-500 hover:bg-slate-100 disabled:opacity-50 disabled:hover:bg-slate-50 transition-all cursor-pointer active:scale-95"
                    >
                      <ChevronLeft size={16} />
                    </button>
                    {Array.from({ length: totalParticipacionesPages }, (_, i) => i + 1).map(pageNum => (
                      <button
                        key={pageNum}
                        type="button"
                        onClick={() => setParticipacionesPage(pageNum)}
                        className={`w-9 h-9 rounded-xl text-xs font-black transition-all cursor-pointer ${
                          participacionesPage === pageNum
                            ? 'bg-blue-900 text-white shadow-md shadow-blue-900/10'
                            : 'bg-white border border-slate-200 text-slate-650 hover:bg-slate-50'
                        }`}
                      >
                        {pageNum}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setParticipacionesPage(prev => Math.min(totalParticipacionesPages, prev + 1))}
                      disabled={participacionesPage === totalParticipacionesPages}
                      className="p-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-550 hover:bg-slate-100 disabled:opacity-50 disabled:hover:bg-slate-50 transition-all cursor-pointer active:scale-95"
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        /* Gestión de Salón Moderación de Secretaría */
        <div className="space-y-6 animate-in fade-in duration-300">
          {/* Header Bar & Filters */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col md:flex-row gap-4 items-center justify-between">
            <div className="relative w-full md:w-1/3">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              <input 
                type="text" 
                placeholder="Buscar por solicitante, evento o fecha..."
                value={salonSearchTerm}
                onChange={e => setSalonSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-900 focus:bg-white transition-all text-sm outline-none font-semibold text-slate-800"
              />
            </div>
            
            <div className="flex items-center space-x-2 w-full md:w-auto">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Estado:</span>
              <div className="flex bg-slate-100 p-1 rounded-xl">
                {(['Todos', 'Pendiente', 'Aprobada', 'Rechazada'] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => setSalonFilterStatus(st)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      salonFilterStatus === st
                        ? 'bg-blue-900 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {st === 'Pendiente' ? 'Apartados' : st === 'Aprobada' ? 'Confirmados' : st}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Salon Reservations List */}
          {filteredSalonSolicitudes.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-400 font-bold italic">
              No hay reservaciones de salón registradas con los filtros seleccionados.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {filteredSalonSolicitudes.map((sol) => {
                const isSocioReserva = sol.salonEsSocio || sol.usuarioCreador?.includes('@');
                return (
                  <div 
                    key={sol.id} 
                    className={`bg-white rounded-3xl border border-slate-200 shadow-md hover:shadow-xl transition-all p-6 flex flex-col justify-between space-y-4 relative overflow-hidden ${
                      sol.estado === 'Aprobada' ? 'border-l-8 border-l-emerald-500' :
                      sol.estado === 'Rechazada' ? 'border-l-8 border-l-rose-500' :
                      'border-l-8 border-l-amber-500'
                    }`}
                  >
                    <div className="space-y-3">
                      {/* Header Badge */}
                      <div className="flex items-center justify-between">
                        <span className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-lg border ${
                          isSocioReserva 
                            ? 'bg-purple-50 text-purple-900 border-purple-200' 
                            : 'bg-blue-50 text-blue-900 border-blue-200'
                        }`}>
                          {isSocioReserva ? '👥 Reserva de Socio' : '🌐 Alquiler Público'}
                        </span>
                        
                        <span className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-md ${
                          sol.estado === 'Aprobada' ? 'bg-emerald-100 text-emerald-800 font-bold' :
                          sol.estado === 'Rechazada' ? 'bg-rose-100 text-rose-800 font-bold' :
                          'bg-amber-100 text-amber-800 font-bold animate-pulse'
                        }`}>
                          {sol.estado === 'Aprobada' ? '✅ Confirmado' : sol.estado === 'Rechazada' ? '❌ Rechazado' : '⏳ Apartado (Pendiente)'}
                        </span>
                      </div>

                      {/* Title & Solicitante */}
                      <div>
                        <h4 className="font-extrabold text-lg text-slate-900 leading-snug">{sol.nombre}</h4>
                        <p className="text-xs font-semibold text-slate-500 mt-1">
                          Solicitante: <strong className="text-slate-800">{sol.salonNombreSolicitante || sol.usuarioCreador || 'Socio'}</strong>
                        </p>
                      </div>

                      {/* Details Grid */}
                      <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 space-y-2 text-xs text-slate-700 font-semibold">
                        <div className="flex justify-between items-center">
                          <span className="text-slate-400 font-bold">Fecha del Evento:</span>
                          <span className="font-extrabold text-slate-900">{sol.salonDia || 'No especificada'}</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-slate-400 font-bold">Horario:</span>
                          <span className="font-extrabold text-slate-900">{sol.salonHoraInicio || '00:00'} - {sol.salonHoraFin || '00:00'}</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-slate-400 font-bold">Tipo de Alquiler:</span>
                          <span className="font-extrabold text-indigo-900 uppercase">
                            {sol.salonTipoAlquiler === 'salon' ? 'Salón' : sol.salonTipoAlquiler === 'parqueo' ? 'Parqueo Completo' : sol.salonTipoAlquiler === 'parqueo_plazas' ? `Parqueo (${sol.salonPlazasParqueo || 1} Plazas)` : 'Salón y Parqueo'}
                          </span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-slate-400 font-bold">Compromiso Limpieza:</span>
                          <span className="font-bold text-slate-800">
                            {sol.salonCompromisoLimpieza === 'pagar_limpieza' ? 'Paga Limpieza (Q.300)' : 'Dejar Limpio'}
                          </span>
                        </div>
                        {sol.salonTelefono && (
                          <div className="flex justify-between items-center pt-1 border-t border-slate-200">
                            <span className="text-slate-400 font-bold">Contacto:</span>
                            <a href={`tel:${sol.salonTelefono}`} className="font-extrabold text-blue-900 hover:underline">
                              {sol.salonTelefono}
                            </a>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                      <span className="text-[10px] text-slate-400 font-bold">Código: {sol.id}</span>
                      <div className="flex items-center space-x-2">
                        {sol.estado === 'Pendiente' && (
                          <>
                            <button
                              onClick={() => handleUpdateSalonStatus(sol.id, 'Aprobada')}
                              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-xs transition-colors flex items-center space-x-1 cursor-pointer"
                              title="Confirmar Reserva"
                            >
                              <Check size={14} />
                              <span>Confirmar</span>
                            </button>
                            <button
                              onClick={() => handleUpdateSalonStatus(sol.id, 'Rechazada')}
                              className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs rounded-xl shadow-xs transition-colors flex items-center space-x-1 cursor-pointer"
                              title="Rechazar Reserva"
                            >
                              <X size={14} />
                              <span>Rechazar</span>
                            </button>
                          </>
                        )}
                        <button
                          onClick={() => handleDeleteSalonSolicitud(sol.id)}
                          className="p-2 text-slate-400 hover:text-red-600 rounded-xl hover:bg-red-50 transition-colors cursor-pointer"
                          title="Eliminar Reservación"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal Registro Manual de Asistente (con validación Anti-Duplicados) */}
      {showManualAsistenteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full space-y-5 shadow-2xl border border-slate-200 text-left">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-black text-blue-900">Registrar Asistente Manual</h3>
                <p className="text-[11px] text-slate-500 font-semibold">
                  Si el teléfono o nombre ya existe en la actividad, se actualizará sin duplicar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowManualAsistenteModal(false)}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveManualAsistente} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Actividad *</label>
                <select
                  required
                  value={manualAsistenteForm.actividadId}
                  onChange={e => setManualAsistenteForm(prev => ({ ...prev, actividadId: e.target.value }))}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-900/20"
                >
                  <option value="">Selecciona una actividad...</option>
                  {actividades.map(act => (
                    <option key={act.id} value={act.id}>{act.titulo}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Nombre Completo *</label>
                <input
                  type="text"
                  required
                  value={manualAsistenteForm.nombre}
                  onChange={e => setManualAsistenteForm(prev => ({ ...prev, nombre: e.target.value }))}
                  placeholder="Ej. Carlos Mendoza"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-900/20"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Teléfono (8 dígitos) *</label>
                <div className="flex gap-2">
                  <span className="px-3 py-2.5 bg-slate-100 border border-slate-200 rounded-xl text-xs font-bold text-slate-500">+502</span>
                  <input
                    type="tel"
                    required
                    maxLength={8}
                    value={manualAsistenteForm.telefonoDigitos}
                    onChange={e => setManualAsistenteForm(prev => ({ ...prev, telefonoDigitos: e.target.value.replace(/\D/g, '').slice(0, 8) }))}
                    placeholder="55551234"
                    className="flex-1 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-900/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setManualAsistenteForm(prev => ({ ...prev, esSocio: true, esSocioLeo: false }))}
                  className={`py-2 px-2 rounded-xl text-[11px] font-black border transition-all cursor-pointer ${
                    manualAsistenteForm.esSocio ? 'bg-blue-900 text-white border-blue-900' : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  🦁 León
                </button>
                <button
                  type="button"
                  onClick={() => setManualAsistenteForm(prev => ({ ...prev, esSocio: false, esSocioLeo: true }))}
                  className={`py-2 px-2 rounded-xl text-[11px] font-black border transition-all cursor-pointer ${
                    manualAsistenteForm.esSocioLeo ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  🐾 Leo
                </button>
                <button
                  type="button"
                  onClick={() => setManualAsistenteForm(prev => ({ ...prev, esSocio: false, esSocioLeo: false }))}
                  className={`py-2 px-2 rounded-xl text-[11px] font-black border transition-all cursor-pointer ${
                    !manualAsistenteForm.esSocio && !manualAsistenteForm.esSocioLeo ? 'bg-slate-800 text-white border-slate-800' : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  👤 Externo
                </button>
              </div>

              <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-xl p-3">
                <label className="flex items-center space-x-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={manualAsistenteForm.llevaInvitados}
                    onChange={e => setManualAsistenteForm(prev => ({ ...prev, llevaInvitados: e.target.checked }))}
                    className="w-4 h-4 accent-blue-900"
                  />
                  <span>Lleva acompañantes</span>
                </label>
                {manualAsistenteForm.llevaInvitados && (
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={manualAsistenteForm.cantidadInvitados}
                    onChange={e => setManualAsistenteForm(prev => ({ ...prev, cantidadInvitados: Math.max(1, Number(e.target.value) || 1) }))}
                    className="w-16 px-2 py-1 bg-white border border-slate-200 rounded-lg text-xs font-black text-center"
                  />
                )}
              </div>

              <label className="flex items-center space-x-2 bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs font-bold text-emerald-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={manualAsistenteForm.asistio}
                  onChange={e => setManualAsistenteForm(prev => ({ ...prev, asistio: e.target.checked }))}
                  className="w-4 h-4 accent-emerald-600"
                />
                <span>Marcar como Presente (Check-in inmediato)</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowManualAsistenteModal(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSavingManualAsistente}
                  className="px-5 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white font-black text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isSavingManualAsistente ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                  <span>Guardar Asistente</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Importador Google Sheets */}
      <GoogleSheetsImporterModal
        isOpen={showSheetsModal}
        onClose={() => setShowSheetsModal(false)}
      />
    </div>
  );
};
