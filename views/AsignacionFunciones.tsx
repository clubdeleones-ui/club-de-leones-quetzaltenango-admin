import React, { useState, useMemo, useEffect } from 'react';
import { useClubData } from '../context/ClubDataContext';
import { useModal } from '../context/ModalContext';
import { useToast } from '../context/ToastContext';
import { 
  Users, 
  ShieldCheck, 
  Briefcase, 
  Search, 
  Key, 
  Save, 
  Plus, 
  Trash2, 
  Edit, 
  Check, 
  X, 
  Lock, 
  Eye, 
  EyeOff,
  UserCheck,
  Crown,
  ArrowUp,
  ArrowDown,
  RotateCcw
} from 'lucide-react';
import { firebaseService } from '../services/firebaseService';
import { ALL_APP_MODULES, hasAdminAccess } from '../config/modules';
import { getSafeAvatarUrl, handleAvatarError } from '../utils/imageFallback';

const AVAILABLE_TABS = ALL_APP_MODULES;

export const AsignacionFunciones: React.FC = () => {
  const { 
    socios, 
    rolesConfig, 
    puestosList,
    saveRoleConfig,
    deleteRoleConfig,
    saveRolesOrder,
    savePuesto,
    deletePuesto
  } = useClubData();
  
  const { showAlert, showConfirm } = useModal();
  const { showToast } = useToast();

  const [activeSubTab, setActiveSubTab] = useState<'socios' | 'roles' | 'puestos'>('socios');
  const [searchTerm, setSearchTerm] = useState('');
  const [socioFilter, setSocioFilter] = useState<'todos' | 'directiva' | 'regulares' | 'inactivos'>('todos');
  const [moduleFilter, setModuleFilter] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 6;

  // Reset to page 1 on search or filter change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, socioFilter]);
  
  // States for passwords visible per socio
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});
  const [editingPasswords, setEditingPasswords] = useState<Record<string, string>>({});
  const [savingSocioId, setSavingSocioId] = useState<string | null>(null);
  
  // Managing Roles states
  const [selectedRole, setSelectedRole] = useState<any | null>(null);

  // Auto-select first role when entering Roles tab or when rolesConfig updates
  useEffect(() => {
    if (rolesConfig.length === 0) return;
    if (!selectedRole) {
      setSelectedRole(rolesConfig[0]);
    } else {
      const refreshed = rolesConfig.find(r => r.id === selectedRole.id);
      if (refreshed && JSON.stringify(refreshed.allowedTabs) !== JSON.stringify(selectedRole.allowedTabs)) {
        setSelectedRole(refreshed);
      }
    }
  }, [rolesConfig, selectedRole]);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleId, setNewRoleId] = useState('');
  const [isAddingRole, setIsAddingRole] = useState(false);

  // Managing Puestos states
  const [isAddingPuesto, setIsAddingPuesto] = useState(false);
  const [newPuestoName, setNewPuestoName] = useState('');
  const [newPuestoRole, setNewPuestoRole] = useState('');
  const [editingPuestoId, setEditingPuestoId] = useState<string | null>(null);

  const togglePasswordVisibility = (socioId: string) => {
    setVisiblePasswords(prev => ({ ...prev, [socioId]: !prev[socioId] }));
  };

  const handlePasswordChangeLocal = (socioId: string, val: string) => {
    setEditingPasswords(prev => ({ ...prev, [socioId]: val }));
  };

  const handleSaveSocioCredentials = async (socio: any, overridePassword?: string) => {
    const customPassword = overridePassword !== undefined ? overridePassword : editingPasswords[socio.id];
    setSavingSocioId(socio.id);

    try {
      const updatedSocio = {
        ...socio,
        puesto: socio.puesto || '',
        rol: socio.rol || '',
      };

      if (customPassword !== undefined) {
        updatedSocio.password = customPassword;
      }

      await firebaseService.saveSocio(updatedSocio);
      setEditingPasswords(prev => {
        const next = { ...prev };
        delete next[socio.id];
        return next;
      });
      showToast(
        overridePassword === ''
          ? `Contraseña de ${socio.nombre} restablecida al valor por defecto.`
          : `Credenciales de ${socio.nombre} guardadas.`,
        'success'
      );
    } catch (err) {
      console.error(err);
      showToast("Ocurrió un error al guardar los datos del socio.", "error");
    } finally {
      setSavingSocioId(null);
    }
  };

  const handleSocioPuestoChange = (socioId: string, puestoName: string) => {
    const matchedPuesto = puestosList.find(p => p.nombre === puestoName);
    const matchedRole = matchedPuesto ? matchedPuesto.rolAsociado : '';

    const socio = socios.find(s => s.id === socioId);
    if (socio) {
      const updated = {
        ...socio,
        puesto: puestoName,
        rol: matchedRole || socio.rol
      };
      firebaseService.saveSocio(updated)
        .then(() => showToast(`Puesto actualizado: ${puestoName || 'Sin puesto'}`, 'success'))
        .catch(err => {
          console.error("Error updating member position/role in real-time:", err);
          showToast("No se pudo actualizar el puesto.", "error");
        });
    }
  };

  const handleSocioRoleChange = (socioId: string, roleName: string) => {
    const socio = socios.find(s => s.id === socioId);
    if (socio) {
      const roleLabel = rolesConfig.find(r => r.id === roleName)?.label || roleName;
      const updated = {
        ...socio,
        rol: roleName
      };
      firebaseService.saveSocio(updated)
        .then(() => showToast(`Rol actualizado a ${roleLabel}`, 'success'))
        .catch(err => {
          console.error("Error updating member role in real-time:", err);
          showToast("No se pudo actualizar el rol.", "error");
        });
    }
  };

  const handleSocioClubChange = (socioId: string, clubName: string) => {
    const socio = socios.find(s => s.id === socioId);
    if (socio) {
      const updated = {
        ...socio,
        club: clubName
      };
      firebaseService.saveSocio(updated).catch(err => {
        console.error("Error updating member club in real-time:", err);
      });
    }
  };

  // Filtered members list
  const filteredSocios = useMemo(() => {
    const rolesOrderMap: Record<string, number> = {};
    rolesConfig.forEach((r, idx) => {
      rolesOrderMap[r.id] = r.orden !== undefined ? r.orden : idx;
    });

    const q = searchTerm.trim().toLowerCase();
    return [...socios]
      .filter(s => {
        const isInactivo = s.estatus === 'Inactive' || s.rol === 'DONANTE' || s.rol === 'GUEST';
        const isDirectiva = !isInactivo && hasAdminAccess(s.rol, rolesConfig);
        if (socioFilter === 'directiva' && !isDirectiva) return false;
        if (socioFilter === 'regulares' && (isDirectiva || isInactivo)) return false;
        if (socioFilter === 'inactivos' && !isInactivo) return false;

        if (!q) return true;
        return (
          s.nombre.toLowerCase().includes(q) ||
          (s.correo || '').toLowerCase().includes(q) ||
          (s.puesto || '').toLowerCase().includes(q) ||
          (s.rol || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const orderA = rolesOrderMap[a.rol || ''] ?? 999;
        const orderB = rolesOrderMap[b.rol || ''] ?? 999;
        if (orderA !== orderB) {
          return orderA - orderB;
        }
        return a.nombre.localeCompare(b.nombre);
      });
  }, [socios, searchTerm, socioFilter, rolesConfig]);

  // Paginated members list
  const paginatedSocios = useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredSocios.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredSocios, currentPage]);

  const totalPages = Math.ceil(filteredSocios.length / ITEMS_PER_PAGE);

  // Roles functions
  const handleAddNewRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoleId || !newRoleName) return;
    
    const formattedId = newRoleId.toUpperCase().replace(/\s+/g, '_');
    
    try {
      await saveRoleConfig(formattedId, newRoleName, []);
      showAlert("Éxito", `El rol ${newRoleName} se creó exitosamente.`);
      setNewRoleId('');
      setNewRoleName('');
      setIsAddingRole(false);
    } catch (err) {
      showAlert("Error", "Error al crear el nuevo rol.");
    }
  };

  const handleDeleteRole = async (roleId: string) => {
    if (roleId === 'SUPER_ADMIN') {
      showAlert("Acción Denegada", "No se puede eliminar el rol de Super Administrador.");
      return;
    }
    
    const confirmed = await showConfirm(
      "Eliminar Rol",
      `¿Está seguro de que desea eliminar el rol ${roleId}? Los socios asignados a este rol perderán sus accesos.`
    );
    
    if (confirmed) {
      try {
        await deleteRoleConfig(roleId);
        setSelectedRole(null);
        showAlert("Éxito", "Rol eliminado exitosamente.");
      } catch (err) {
        showAlert("Error", "Error al eliminar el rol.");
      }
    }
  };

  const handleToggleTabAccess = async (role: any, tabId: string) => {
    const prevTabs = Array.isArray(role.allowedTabs) ? role.allowedTabs : [];
    let updatedTabs = [...prevTabs];
    if (updatedTabs.includes(tabId)) {
      if (role.id === 'SUPER_ADMIN' && tabId === 'asignacion_funciones') {
        showToast("No puedes quitar el permiso de Control de Contraseñas y Funciones al Super Administrador.", "error");
        return;
      }
      updatedTabs = updatedTabs.filter(t => t !== tabId);
    } else {
      updatedTabs.push(tabId);
    }

    // Actualización optimista inmediata para respuesta instantánea
    setSelectedRole((prev: any) => prev && prev.id === role.id ? { ...prev, allowedTabs: updatedTabs } : prev);
    try {
      await saveRoleConfig(role.id, role.label, updatedTabs);
    } catch (err) {
      console.error(err);
      setSelectedRole((prev: any) => prev && prev.id === role.id ? { ...prev, allowedTabs: prevTabs } : prev);
      showToast("Error al guardar permiso del módulo.", "error");
    }
  };

  const handleBulkToggleTabs = async (role: any, targetTabIds: string[], enable: boolean) => {
    const prevTabs = Array.isArray(role.allowedTabs) ? role.allowedTabs : [];
    let updatedTabs: string[];

    if (enable) {
      updatedTabs = Array.from(new Set([...prevTabs, ...targetTabIds]));
    } else {
      const protectedIds = role.id === 'SUPER_ADMIN' ? new Set(['asignacion_funciones']) : new Set<string>();
      const removeSet = new Set(targetTabIds.filter(id => !protectedIds.has(id)));
      updatedTabs = prevTabs.filter((id: string) => !removeSet.has(id));
    }

    setSelectedRole((prev: any) => prev && prev.id === role.id ? { ...prev, allowedTabs: updatedTabs } : prev);
    try {
      await saveRoleConfig(role.id, role.label, updatedTabs);
      showToast(enable ? 'Módulos activados correctamente.' : 'Módulos desactivados correctamente.', 'success');
    } catch (err) {
      console.error(err);
      setSelectedRole((prev: any) => prev && prev.id === role.id ? { ...prev, allowedTabs: prevTabs } : prev);
      showToast('Error al actualizar módulos en lote.', 'error');
    }
  };

  const handleMoveRole = async (idx: number, direction: 'up' | 'down') => {
    const newIndex = direction === 'up' ? idx - 1 : idx + 1;
    if (newIndex < 0 || newIndex >= rolesConfig.length) return;

    const newRoles = [...rolesConfig];
    const temp = newRoles[idx];
    newRoles[idx] = newRoles[newIndex];
    newRoles[newIndex] = temp;

    const orderedList = newRoles.map((role, orderIdx) => ({
      id: role.id,
      orden: orderIdx
    }));

    try {
      await saveRolesOrder(orderedList);
    } catch (err) {
      console.error("Error updating roles order:", err);
      showAlert("Error", "No se pudo actualizar el orden de los roles.");
    }
  };

  // Puestos functions
  const handleSavePuesto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPuestoName || !newPuestoRole) return;
    
    const id = editingPuestoId || newPuestoName.toLowerCase().trim().replace(/\s+/g, '-');
    
    try {
      await savePuesto(id, newPuestoName, newPuestoRole);
      showAlert("Éxito", editingPuestoId ? "Puesto actualizado exitosamente." : "Puesto creado exitosamente.");
      setNewPuestoName('');
      setNewPuestoRole('');
      setEditingPuestoId(null);
      setIsAddingPuesto(false);
    } catch (err) {
      showAlert("Error", "Error al guardar el puesto.");
    }
  };

  const handleDeletePuesto = async (puestoId: string) => {
    const confirmed = await showConfirm(
      "Eliminar Puesto",
      "¿Está seguro de que desea eliminar este puesto administrativo?"
    );
    
    if (confirmed) {
      try {
        await deletePuesto(puestoId);
        showAlert("Éxito", "Puesto eliminado con éxito.");
      } catch (err) {
        showAlert("Error", "Error al eliminar el puesto.");
      }
    }
  };

  const handleEditPuestoClick = (puesto: any) => {
    setEditingPuestoId(puesto.id);
    setNewPuestoName(puesto.nombre);
    setNewPuestoRole(puesto.rolAsociado);
    setIsAddingPuesto(true);
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* HEADER BANNER */}
      <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-blue-900 text-white rounded-[2.5rem] p-8 sm:p-12 shadow-lg relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(253,224,71,0.1),transparent_45%)]" />
        <div className="relative z-10 space-y-4">
          <span className="bg-yellow-400/20 text-yellow-300 text-xs font-black uppercase px-4 py-1.5 rounded-full border border-yellow-400/30 tracking-widest inline-flex items-center gap-1.5 shadow-sm">
            <ShieldCheck size={14} /> Módulo Principal
          </span>
          <h2 className="text-3xl sm:text-4xl font-black tracking-tight">Control de Contraseñas y Funciones</h2>
          <p className="text-slate-350 max-w-2xl text-base font-medium">
            Define credenciales personalizadas, administra los puestos del club, edita roles globales y configura con precisión qué módulos de navegación son visibles para cada rol.
          </p>
        </div>
      </div>

      {/* SUB-TABS SELECTOR */}
      <div className="flex border-b border-slate-200/80 max-w-md bg-slate-100/50 p-1.5 rounded-2xl">
        <button
          onClick={() => setActiveSubTab('socios')}
          className={`flex-1 flex items-center justify-center gap-2 py-2 px-4 rounded-xl text-sm font-black transition-all ${
            activeSubTab === 'socios'
              ? 'bg-white text-blue-900 shadow-sm'
              : 'text-slate-500 hover:text-blue-900'
          }`}
        >
          <Users size={16} /> Socios
        </button>
        <button
          onClick={() => setActiveSubTab('roles')}
          className={`flex-1 flex items-center justify-center gap-2 py-2 px-4 rounded-xl text-sm font-black transition-all ${
            activeSubTab === 'roles'
              ? 'bg-white text-blue-900 shadow-sm'
              : 'text-slate-500 hover:text-blue-900'
          }`}
        >
          <ShieldCheck size={16} /> Roles y Módulos
        </button>
        <button
          onClick={() => setActiveSubTab('puestos')}
          className={`flex-1 flex items-center justify-center gap-2 py-2 px-4 rounded-xl text-sm font-black transition-all ${
            activeSubTab === 'puestos'
              ? 'bg-white text-blue-900 shadow-sm'
              : 'text-slate-500 hover:text-blue-900'
          }`}
        >
          <Briefcase size={16} /> Puestos
        </button>
      </div>

      {/* TAB 1: SOCIOS CREDENTIALS */}
      {activeSubTab === 'socios' && (
        <div className="bg-white/80 backdrop-blur-md border border-slate-200/60 rounded-[2rem] p-6 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
            <h3 className="text-xl font-extrabold text-blue-900 flex items-center gap-2">
              <UserCheck className="text-yellow-500" /> Control de Contraseñas y Funciones
            </h3>
            
            {/* SEARCH */}
            <div className="relative w-full sm:max-w-xs">
              <Search className="absolute left-3 top-2.5 text-slate-400" size={18} />
              <input
                type="text"
                placeholder="Buscar socio por nombre, puesto..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-slate-200/80 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none text-sm bg-slate-50/50"
              />
            </div>
          </div>

          {/* QUICK FILTER PILLS */}
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'todos', label: `Todos (${socios.length})` },
              { id: 'directiva', label: 'Directiva / Con acceso' },
              { id: 'regulares', label: 'Socios Regulares' },
              { id: 'inactivos', label: 'Donantes / Inactivos' }
            ].map(pill => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setSocioFilter(pill.id as any)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-black transition-all cursor-pointer border ${
                  socioFilter === pill.id
                    ? 'bg-blue-900 text-white border-blue-900 shadow-sm'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {paginatedSocios.map(socio => {
              const isEdited = editingPasswords[socio.id] !== undefined;
              const currentPass = isEdited ? editingPasswords[socio.id] : (socio.password || '');
              const showPass = visiblePasswords[socio.id];
              const isInactivo = socio.estatus === 'Inactive' || socio.rol === 'DONANTE' || socio.rol === 'GUEST';
              const isDirectiva = !isInactivo && hasAdminAccess(socio.rol, rolesConfig);
              const socioRoleCfg = rolesConfig.find(r => r.id === socio.rol);
              const moduleCount = socioRoleCfg?.allowedTabs?.length ?? 0;
              
              return (
                <div 
                  key={socio.id} 
                  className={`border rounded-3xl p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between space-y-4 ${
                    isDirectiva 
                      ? 'bg-gradient-to-br from-amber-50/30 to-amber-100/10 border-amber-300 hover:border-amber-400' 
                      : 'bg-white border-slate-200/75 hover:border-slate-350'
                  }`}
                >
                  {/* Fila 1: Perfil y Distintivo */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={getSafeAvatarUrl(socio.foto, socio.nombre)}
                        alt={socio.nombre}
                        loading="lazy"
                        decoding="async"
                        onError={(e) => handleAvatarError(e, socio.nombre)}
                        className={`w-12 h-12 rounded-full object-cover flex-shrink-0 border-2 ${
                          isDirectiva ? 'border-amber-300' : 'border-slate-100'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="font-extrabold text-blue-900 truncate" title={socio.nombre}>
                          {socio.nombre}
                        </div>
                        <div className="text-xs text-slate-400 font-medium truncate" title={socio.correo}>
                          {socio.correo}
                        </div>
                      </div>
                    </div>

                    {/* Código de Color / Badge */}
                    <div className="flex-shrink-0 flex flex-col items-end gap-1">
                      {isDirectiva ? (
                        <span className="bg-amber-100 text-amber-800 text-[10px] font-black px-2.5 py-1 rounded-full border border-amber-250 flex items-center gap-1">
                          <Crown size={11} className="text-amber-600" /> Directiva
                        </span>
                      ) : socio.rol === 'DONANTE' ? (
                        <span className="bg-purple-50 text-purple-700 text-[10px] font-black px-2.5 py-1 rounded-full border border-purple-200">
                          Donante
                        </span>
                      ) : (
                        <span className="bg-slate-100 text-slate-650 text-[10px] font-black px-2.5 py-1 rounded-full border border-slate-200 flex items-center gap-1">
                          <Users size={11} className="text-slate-500" /> Socio Regular
                        </span>
                      )}
                      {moduleCount > 0 && (
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                          {moduleCount} módulos
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Fila 2: Selectores de Puesto y Rol */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1">
                        Puesto
                      </label>
                      <select
                        value={socio.puesto || ''}
                        onChange={(e) => handleSocioPuestoChange(socio.id, e.target.value)}
                        className="w-full py-2 px-2.5 border border-slate-200 rounded-xl text-xs font-bold bg-white text-slate-700 outline-none focus:ring-1 focus:ring-blue-500"
                      >
                        <option value="">Sin puesto</option>
                        {puestosList.map(p => (
                          <option key={p.id} value={p.nombre}>{p.nombre}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1">
                        Rol de Sistema
                      </label>
                      <select
                        value={socio.rol || 'SOCIO'}
                        onChange={(e) => handleSocioRoleChange(socio.id, e.target.value)}
                        className="w-full py-2 px-2.5 border border-slate-200 rounded-xl text-xs font-bold bg-white text-slate-700 outline-none focus:ring-1 focus:ring-blue-500"
                      >
                        {rolesConfig.map(r => (
                          <option key={r.id} value={r.id}>{r.label}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Fila 3: Contraseña y Guardar */}
                  <div className="flex gap-2 items-end pt-1">
                    <div className="flex-1 relative">
                      <label className="flex items-center justify-between text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1">
                        <span>Contraseña de Acceso</span>
                        <span className={`text-[9px] font-bold ${socio.password ? 'text-blue-700' : 'text-slate-400'}`}>
                          {socio.password ? 'Personalizada' : 'Por defecto'}
                        </span>
                      </label>
                      <div className="relative">
                        <Lock className="absolute left-3 top-2.5 text-slate-400" size={14} />
                        <input
                          type={showPass ? "text" : "password"}
                          value={currentPass}
                          placeholder={socio.rol === 'SUPER_ADMIN' ? 'Nuevadirectiva2627!' : '123456 (Defecto)'}
                          onChange={(e) => handlePasswordChangeLocal(socio.id, e.target.value)}
                          className="w-full pl-8 pr-8 py-2 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:ring-1 focus:ring-blue-500 bg-slate-50/50 text-slate-700"
                        />
                        <button
                          type="button"
                          onClick={() => togglePasswordVisibility(socio.id)}
                          className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-650"
                        >
                          {showPass ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                      </div>
                    </div>
                    {socio.password && (
                      <button
                        type="button"
                        onClick={() => handleSaveSocioCredentials(socio, '')}
                        disabled={savingSocioId === socio.id}
                        title="Restablecer a contraseña por defecto"
                        className="bg-slate-100 hover:bg-slate-200 text-slate-600 p-2 rounded-xl text-xs font-bold h-[34px] flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <RotateCcw size={14} />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={savingSocioId === socio.id}
                      onClick={() => handleSaveSocioCredentials(socio)}
                      className={`py-2 px-3.5 rounded-xl text-xs font-black inline-flex items-center gap-1.5 transition-all h-[34px] flex-shrink-0 cursor-pointer ${
                        isEdited
                          ? 'bg-emerald-500 hover:bg-emerald-600 text-white shadow-sm shadow-emerald-500/20'
                          : 'bg-blue-900 hover:bg-blue-800 text-white'
                      }`}
                    >
                      <Save size={14} /> {savingSocioId === socio.id ? 'Guardando...' : 'Guardar'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Controles de Paginación */}
          {totalPages > 1 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-slate-100 pt-5 mt-4">
              <span className="text-xs font-bold text-slate-400">
                Mostrando {Math.min(filteredSocios.length, (currentPage - 1) * ITEMS_PER_PAGE + 1)}-{Math.min(filteredSocios.length, currentPage * ITEMS_PER_PAGE)} de {filteredSocios.length} socios
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                  disabled={currentPage === 1}
                  className="px-3.5 py-1.5 border border-slate-200 rounded-xl text-xs font-black text-slate-600 bg-white hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                >
                  Anterior
                </button>
                <div className="flex gap-1">
                  {Array.from({ length: totalPages }).map((_, i) => (
                    <button
                      key={i}
                      onClick={() => setCurrentPage(i + 1)}
                      className={`w-8 h-8 rounded-xl text-xs font-black transition-all ${
                        currentPage === i + 1
                          ? 'bg-blue-900 text-white shadow-sm'
                          : 'border border-slate-200 text-slate-650 bg-white hover:bg-slate-50'
                      }`}
                    >
                      {i + 1}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                  disabled={currentPage === totalPages}
                  className="px-3.5 py-1.5 border border-slate-200 rounded-xl text-xs font-black text-slate-600 bg-white hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                >
                  Siguiente
                </button>
              </div>
            </div>
          )}

          {filteredSocios.length === 0 && (
            <div className="py-12 text-center text-slate-400 font-semibold bg-slate-50/30 rounded-2xl border border-dashed border-slate-200">
              No se encontraron socios que coincidan con la búsqueda.
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ROLES & MODULES */}
      {activeSubTab === 'roles' && (
        <div className="space-y-6">
          {/* SECCIÓN SUPERIOR: Selector de Rol y Creación (Horizontal) */}
          <div className="bg-white/80 backdrop-blur-md border border-slate-200/60 rounded-[2rem] p-6 shadow-sm space-y-4">
            <div className="flex flex-col md:flex-row gap-4 items-start md:items-end justify-between">
              <div className="flex-1 w-full max-w-md">
                <label className="block text-xs font-black text-slate-400 uppercase tracking-wider mb-2">
                  Seleccionar Rol del Sistema
                </label>
                <div className="flex gap-2">
                  <select
                    value={selectedRole?.id || ''}
                    onChange={e => {
                      const matched = rolesConfig.find(r => r.id === e.target.value);
                      setSelectedRole(matched || null);
                    }}
                    className="flex-1 px-4 py-2.5 border border-slate-200 rounded-xl text-sm font-semibold outline-none focus:ring-1 focus:ring-blue-500 bg-white text-slate-700 font-bold"
                  >
                    <option value="" disabled>Seleccione un rol de la lista...</option>
                    {rolesConfig.map(role => (
                      <option key={role.id} value={role.id}>{role.label} ({role.id})</option>
                    ))}
                  </select>

                  {selectedRole && selectedRole.id !== 'SUPER_ADMIN' && (
                    <button
                      type="button"
                      onClick={() => handleDeleteRole(selectedRole.id)}
                      className="bg-red-50 hover:bg-red-100 text-red-500 hover:text-red-700 px-3.5 rounded-xl border border-red-200 flex items-center justify-center transition-all"
                      title="Eliminar este rol"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              </div>

              <button
                onClick={() => {
                  setIsAddingRole(!isAddingRole);
                  if (!isAddingRole) {
                    setNewRoleId('');
                    setNewRoleName('');
                  }
                }}
                className="w-full md:w-auto bg-blue-900 hover:bg-blue-800 text-white text-xs font-black py-3 px-5 rounded-xl flex items-center justify-center gap-1.5 transition-all h-[42px] self-stretch md:self-auto"
              >
                {isAddingRole ? <X size={14} /> : <Plus size={14} />} 
                {isAddingRole ? 'Cancelar Nuevo Rol' : 'Crear Nuevo Rol'}
              </button>
            </div>

            {/* FORMULARIO DE NUEVO ROL (Inline Horizontal) */}
            {isAddingRole && (
              <form onSubmit={handleAddNewRole} className="p-5 bg-slate-50/50 border border-slate-200/60 rounded-2xl flex flex-col md:flex-row gap-4 items-end animate-in slide-in-from-top-3 duration-250">
                <div className="flex-1 w-full">
                  <label className="block text-xs font-bold text-slate-500 mb-1">ID Único (Ej: VOCALES)</label>
                  <input
                    type="text"
                    required
                    placeholder="VOCALES"
                    value={newRoleId}
                    onChange={e => setNewRoleId(e.target.value)}
                    className="w-full px-4 py-2 border border-slate-200 rounded-xl text-xs font-semibold outline-none focus:ring-1 focus:ring-blue-500 bg-white text-slate-700 font-bold"
                  />
                </div>
                <div className="flex-1 w-full">
                  <label className="block text-xs font-bold text-slate-500 mb-1">Nombre Descriptivo</label>
                  <input
                    type="text"
                    required
                    placeholder="Vocales y Comisiones"
                    value={newRoleName}
                    onChange={e => setNewRoleName(e.target.value)}
                    className="w-full px-4 py-2 border border-slate-200 rounded-xl text-xs font-semibold outline-none focus:ring-1 focus:ring-blue-500 bg-white text-slate-700 font-bold"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full md:w-auto bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-black py-2.5 px-6 rounded-xl transition-all h-[38px]"
                >
                  Confirmar y Guardar
                </button>
              </form>
            )}
          </div>

          {/* SECCIÓN INFERIOR: Configuración de Módulos y Orden de Roles (Grid) */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            {/* PANEL DE ORDENACIÓN (1 Columna) */}
            <div className="bg-white/80 backdrop-blur-md border border-slate-200/60 rounded-[2rem] p-6 shadow-sm space-y-4">
              <div>
                <h3 className="text-lg font-extrabold text-blue-900 flex items-center gap-1.5">
                  <Crown className="text-yellow-500" size={20} />
                  <span>Orden Jerárquico</span>
                </h3>
                <p className="text-xs text-slate-400 font-semibold mt-1">
                  Usa las flechas para ordenar los roles manualmente. El orden superior determina la prioridad en todo el sistema (menú de inicio de sesión, listados, fichas, etc.).
                </p>
              </div>

              <div className="space-y-2">
                {rolesConfig.map((role, idx) => {
                  const isFirst = idx === 0;
                  const isLast = idx === rolesConfig.length - 1;
                  const isSelected = selectedRole?.id === role.id;
                  return (
                    <div
                      key={role.id}
                      onClick={() => setSelectedRole(role)}
                      className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between group ${
                        isSelected 
                          ? 'bg-blue-50/70 border-blue-200 shadow-sm' 
                          : 'bg-slate-50/30 border-slate-100 hover:border-slate-200'
                      }`}
                    >
                      <div className="truncate pr-2">
                        <p className={`text-xs font-bold truncate ${isSelected ? 'text-blue-900 font-black' : 'text-slate-700'}`}>
                          {role.label}
                        </p>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-[9px] font-mono text-slate-400 uppercase">{role.id}</span>
                          <span className="text-[9px] font-black text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                            {(role.allowedTabs || []).length}/{ALL_APP_MODULES.length}
                          </span>
                          <span className="text-[9px] font-bold text-slate-500">
                            {socios.filter(s => s.rol === role.id).length} socios
                          </span>
                        </div>
                      </div>

                      {/* Ordering arrow controls */}
                      <div className="flex items-center gap-1 opacity-60 group-hover:opacity-100 transition-opacity">
                        <button
                          type="button"
                          disabled={isFirst}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMoveRole(idx, 'up');
                          }}
                          className={`p-1.5 rounded-lg transition-all ${
                            isFirst 
                              ? 'text-slate-300 cursor-not-allowed' 
                              : 'text-slate-500 hover:bg-slate-100 hover:text-slate-850 active:scale-90'
                          }`}
                          title="Subir prioridad"
                        >
                          <ArrowUp size={14} className="stroke-[2.5]" />
                        </button>
                        <button
                          type="button"
                          disabled={isLast}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMoveRole(idx, 'down');
                          }}
                          className={`p-1.5 rounded-lg transition-all ${
                            isLast 
                              ? 'text-slate-300 cursor-not-allowed' 
                              : 'text-slate-500 hover:bg-slate-100 hover:text-slate-850 active:scale-90'
                          }`}
                          title="Bajar prioridad"
                        >
                          <ArrowDown size={14} className="stroke-[2.5]" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* PANEL DE MÓDULOS (2 Columnas) */}
            <div className="lg:col-span-2 bg-white/80 backdrop-blur-md border border-slate-200/60 rounded-[2rem] p-6 shadow-sm space-y-6">
              {selectedRole ? (
                <div className="space-y-6">
                  <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="text-xl font-extrabold text-blue-900">
                          Módulos Visibles: <span className="text-yellow-600">{selectedRole.label}</span>
                        </h3>
                        <p className="text-xs text-slate-500 font-medium mt-0.5">
                          Activa o desactiva qué secciones serán visibles para este rol.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="bg-blue-900 text-white px-3.5 py-1.5 rounded-xl text-xs font-black shadow-sm">
                          {(selectedRole.allowedTabs || []).length} de {ALL_APP_MODULES.length} Activos
                        </div>
                        <button
                          type="button"
                          onClick={() => handleBulkToggleTabs(selectedRole, ALL_APP_MODULES.map(m => m.id), true)}
                          className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-black cursor-pointer transition-colors"
                        >
                          Activar todos
                        </button>
                        {selectedRole.id !== 'SUPER_ADMIN' && (
                          <button
                            type="button"
                            onClick={() => handleBulkToggleTabs(selectedRole, ALL_APP_MODULES.map(m => m.id), false)}
                            className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-black cursor-pointer transition-colors"
                          >
                            Limpiar
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Socios con este rol + buscador de módulos */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-200/70">
                      <div className="text-xs text-slate-600 font-semibold flex flex-wrap items-center gap-1.5">
                        <span className="font-black text-slate-500 uppercase text-[10px]">Asignado a:</span>
                        {(() => {
                          const assigned = socios.filter(s => s.rol === selectedRole.id);
                          if (assigned.length === 0) return <span className="text-slate-400 italic">Ningún socio actualmente</span>;
                          return (
                            <>
                              {assigned.slice(0, 4).map(s => (
                                <span key={s.id} className="bg-white border border-slate-200 px-2 py-0.5 rounded-full text-[11px] font-bold text-slate-700">
                                  {s.nombre.split(' ').slice(0, 2).join(' ')}
                                </span>
                              ))}
                              {assigned.length > 4 && (
                                <span className="text-[11px] font-black text-blue-900">+{assigned.length - 4} más</span>
                              )}
                            </>
                          );
                        })()}
                      </div>
                      <div className="relative w-full sm:w-56">
                        <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
                        <input
                          type="text"
                          value={moduleFilter}
                          onChange={e => setModuleFilter(e.target.value)}
                          placeholder="Filtrar módulos..."
                          className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-blue-500/20"
                        />
                      </div>
                    </div>
                  </div>

                  {/* MÓDULOS AGRUPADOS POR CATEGORÍA */}
                  <div className="space-y-6">
                    {Array.from(new Set(ALL_APP_MODULES.map(m => m.category))).map(category => {
                      const qMod = moduleFilter.trim().toLowerCase();
                      const categoryModules = ALL_APP_MODULES.filter(m =>
                        m.category === category &&
                        (!qMod || m.label.toLowerCase().includes(qMod) || (m.description || '').toLowerCase().includes(qMod) || category.toLowerCase().includes(qMod))
                      );
                      if (categoryModules.length === 0) return null;
                      const activeCount = categoryModules.filter(m => selectedRole.allowedTabs?.includes(m.id)).length;
                      const allCategoryActive = activeCount === categoryModules.length;
                      
                      return (
                        <div key={category} className="space-y-3">
                          <div className="flex items-center justify-between pb-1 border-b border-slate-100">
                            <span className="text-xs font-black text-slate-500 uppercase tracking-widest flex items-center space-x-2">
                              <span>{category}</span>
                            </span>
                            <div className="flex items-center gap-3">
                              <span className="text-[11px] font-bold text-slate-400">
                                {activeCount} / {categoryModules.length} activos
                              </span>
                              <button
                                type="button"
                                onClick={() => handleBulkToggleTabs(selectedRole, categoryModules.map(m => m.id), !allCategoryActive)}
                                className="text-[11px] font-black text-blue-900 hover:text-blue-700 underline cursor-pointer"
                              >
                                {allCategoryActive ? 'Quitar categoría' : 'Activar categoría'}
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {categoryModules.map(tab => {
                              const hasAccess = selectedRole.allowedTabs?.includes(tab.id);
                              return (
                                <div
                                  key={tab.id}
                                  onClick={() => handleToggleTabAccess(selectedRole, tab.id)}
                                  className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${
                                    hasAccess
                                      ? 'bg-emerald-50/50 border-emerald-200 shadow-sm hover:border-emerald-300'
                                      : 'bg-slate-50/30 border-slate-100 hover:border-slate-200'
                                  }`}
                                >
                                  <div className="pr-3">
                                    <div className="flex items-center space-x-1.5">
                                      <span className={`text-sm font-extrabold ${hasAccess ? 'text-emerald-900' : 'text-slate-700'}`}>
                                        {tab.label}
                                      </span>
                                    </div>
                                    {tab.description && (
                                      <p className="text-[11px] text-slate-400 font-medium line-clamp-1 mt-0.5">
                                        {tab.description}
                                      </p>
                                    )}
                                    <div className="text-[9px] text-slate-400 font-mono uppercase tracking-wider mt-1">{tab.id}</div>
                                  </div>

                                  {/* TOGGLE SWITCH STYLE */}
                                  <div className={`flex-shrink-0 w-10 h-5 rounded-full p-0.5 transition-colors duration-200 ${hasAccess ? 'bg-emerald-500' : 'bg-slate-200'}`}>
                                    <div className={`w-4 h-4 bg-white rounded-full shadow-sm transition-transform duration-200 ${hasAccess ? 'translate-x-5' : 'translate-x-0'}`} />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="h-64 flex flex-col items-center justify-center text-slate-400 space-y-3">
                  <ShieldCheck size={48} className="text-slate-300" />
                  <p className="font-semibold text-sm">Seleccione un rol de la lista superior para gestionar sus permisos y módulos visibles.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PUESTOS MANAGEMENT */}
      {activeSubTab === 'puestos' && (
        <div className="space-y-6">
          {/* SECCIÓN SUPERIOR: Formulario de Puesto (Horizontal) */}
          <div className="bg-white/80 backdrop-blur-md border border-slate-200/60 rounded-[2rem] p-6 shadow-sm space-y-4">
            <h3 className="text-lg font-black text-blue-900">
              {editingPuestoId ? 'Editar Puesto' : 'Crear Puesto del Club'}
            </h3>

            <form onSubmit={handleSavePuesto} className="flex flex-col md:flex-row gap-4 items-end">
              <div className="flex-1 w-full">
                <label className="block text-xs font-bold text-slate-550 mb-1">Nombre del Puesto</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Vocal de Actividades"
                  value={newPuestoName}
                  onChange={e => setNewPuestoName(e.target.value)}
                  className="w-full px-4 py-2 border border-slate-200 rounded-xl text-sm font-semibold outline-none focus:ring-1 focus:ring-blue-500 bg-white text-slate-700 font-bold"
                />
              </div>

              <div className="flex-1 w-full">
                <label className="block text-xs font-bold text-slate-550 mb-1">Rol del Sistema Vinculado</label>
                <select
                  required
                  value={newPuestoRole}
                  onChange={e => setNewPuestoRole(e.target.value)}
                  className="w-full px-4 py-2 border border-slate-200 rounded-xl text-sm font-semibold outline-none focus:ring-1 focus:ring-blue-500 bg-white text-slate-700 font-bold"
                >
                  <option value="" disabled>Seleccione un rol...</option>
                  {rolesConfig.map(role => (
                    <option key={role.id} value={role.id}>{role.label}</option>
                  ))}
                </select>
              </div>

              <div className="flex gap-3 w-full md:w-auto flex-shrink-0">
                <button
                  type="submit"
                  className="flex-1 md:flex-none bg-blue-900 hover:bg-blue-800 text-white text-xs font-black py-3 px-6 rounded-xl transition-all whitespace-nowrap h-[38px] flex items-center justify-center"
                >
                  {editingPuestoId ? 'Guardar Cambios' : 'Crear Puesto'}
                </button>
                {editingPuestoId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPuestoId(null);
                      setNewPuestoName('');
                      setNewPuestoRole('');
                    }}
                    className="bg-slate-200 hover:bg-slate-355 text-slate-750 text-xs font-black py-3 px-5 rounded-xl transition-all h-[38px] flex items-center justify-center border border-slate-300"
                  >
                    Cancelar
                  </button>
                )}
              </div>
            </form>
            <p className="text-[10px] text-slate-400 font-medium">
              Cuando asignes este puesto a un socio, heredará automáticamente los permisos y accesos del rol de sistema vinculado.
            </p>
          </div>

          {/* SECCIÓN INFERIOR: Listado de Puestos (Tabla) */}
          <div className="bg-white/80 backdrop-blur-md border border-slate-200/60 rounded-[2rem] p-6 shadow-sm space-y-6">
            <h3 className="text-lg font-black text-blue-900">Listado de Puestos</h3>
            
            <div className="overflow-x-auto rounded-2xl border border-slate-100">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 text-xs font-black text-slate-400 uppercase tracking-widest border-b border-slate-100">
                    <th className="py-4 px-6">Nombre del Puesto</th>
                    <th className="py-4 px-6">Rol Asociado</th>
                    <th className="py-4 px-6 text-center">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100/60 text-sm font-semibold text-slate-700">
                  {puestosList.map(puesto => {
                    const matchedRole = rolesConfig.find(r => r.id === puesto.rolAsociado);
                    return (
                      <tr key={puesto.id} className="hover:bg-slate-50/30 transition-colors">
                        <td className="py-4 px-6 font-extrabold text-blue-900">{puesto.nombre}</td>
                        <td className="py-4 px-6">
                          <span className="bg-blue-50 text-blue-800 text-xs font-black px-3 py-1 rounded-full border border-blue-100">
                            {matchedRole ? matchedRole.label : puesto.rolAsociado}
                          </span>
                        </td>
                        <td className="py-4 px-6 text-center flex items-center justify-center gap-3">
                          <button
                            onClick={() => handleEditPuestoClick(puesto)}
                            className="text-blue-500 hover:text-blue-700 p-1"
                          >
                            <Edit size={16} />
                          </button>
                          <button
                            onClick={() => handleDeletePuesto(puesto.id)}
                            className="text-red-500 hover:text-red-700 p-1"
                          >
                            <Trash2 size={16} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default AsignacionFunciones;
