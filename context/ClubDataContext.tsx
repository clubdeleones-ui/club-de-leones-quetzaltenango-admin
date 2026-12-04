import { safeSetItem } from '../utils/storage';
import { safeGetTime } from '../utils/dateSpanishFormatter';
import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { db } from '../services/firebase';
import { 
  collection, 
  onSnapshot, 
  query, 
  orderBy,
  doc,
  setDoc,
  deleteDoc,
  getDocs,
  writeBatch
} from 'firebase/firestore';
import { 
  Socio, 
  PropuestaSocio, 
  Solicitud, 
  Actividad, 
  SolicitudVoluntario, 
  Acta, 
  Comision, 
  MinutaComision, 
  ContactoAgenda, 
  GaleriaItem, 
  HitoHistorico,
  RubroPresupuesto,
  FondoPresupuesto,
  AsignacionComision,
  ReunionAgenda,
  TareaComision,
  Asistencia,
  RequerimientoActividad
} from '../types';
import { 
  MOCK_SOCIOS, 
  MOCK_PROPUESTAS, 
  MOCK_ACTIVIDADES, 
  MOCK_ACTAS, 
  MOCK_GALERIA,
  MOCK_REQUERIMIENTOS
} from '../constants';
import { ALL_APP_MODULES } from '../config/modules';
import { firebaseService } from '../services/firebaseService';

export const DEFAULT_ROLES_CONFIG = [
  { 
    id: 'SUPER_ADMIN', 
    label: 'Super Administrador', 
    allowedTabs: ALL_APP_MODULES.map(m => m.id), 
    orden: 0 
  },
  { 
    id: 'SECRETARIO', 
    label: 'Secretario', 
    allowedTabs: ALL_APP_MODULES.filter(m => m.defaultRoles?.includes('SECRETARIO')).map(m => m.id), 
    orden: 1 
  },
  { 
    id: 'TESORERO', 
    label: 'Tesorero', 
    allowedTabs: ALL_APP_MODULES.filter(m => m.defaultRoles?.includes('TESORERO')).map(m => m.id), 
    orden: 2 
  },
  { 
    id: 'ASESOR_SERVICIOS', 
    label: 'Asesor de Servicios', 
    allowedTabs: ALL_APP_MODULES.filter(m => m.defaultRoles?.includes('ASESOR_SERVICIOS')).map(m => m.id), 
    orden: 3 
  },
  { 
    id: 'PRESIDENTE_AFILIACION', 
    label: 'Presidente de Afiliación', 
    allowedTabs: ALL_APP_MODULES.filter(m => m.defaultRoles?.includes('PRESIDENTE_AFILIACION')).map(m => m.id), 
    orden: 4 
  },
  { id: 'SOCIO', label: 'Socio Regular', allowedTabs: [], orden: 5 },
  { id: 'DONANTE', label: 'Donante', allowedTabs: [], orden: 6 }
];

export const DEFAULT_PUESTOS = [
  { id: 'presidente', nombre: 'Presidente', rolAsociado: 'SUPER_ADMIN' },
  { id: 'primer-vicepresidente', nombre: 'Primer Vicepresidente', rolAsociado: 'SUPER_ADMIN' },
  { id: 'segundo-vicepresidente', nombre: 'Segundo Vicepresidente', rolAsociado: 'SUPER_ADMIN' },
  { id: 'secretario', nombre: 'Secretario', rolAsociado: 'SECRETARIO' },
  { id: 'tesorero', nombre: 'Tesorero', rolAsociado: 'TESORERO' },
  { id: 'asesor-de-servicio', nombre: 'Asesor de Servicio', rolAsociado: 'ASESOR_SERVICIOS' },
  { id: 'asesor-de-mercadotecnia', nombre: 'Asesor de Mercadotecnia', rolAsociado: 'ASESOR_SERVICIOS' },
  { id: 'presidente-de-afiliacion', nombre: 'Presidente de Afiliación', rolAsociado: 'PRESIDENTE_AFILIACION' },
  { id: 'vocal-1', nombre: 'Vocal 1', rolAsociado: 'SOCIO' },
  { id: 'vocal-2', nombre: 'Vocal 2', rolAsociado: 'SOCIO' },
  { id: 'socio-regular', nombre: 'Socio Regular', rolAsociado: 'SOCIO' },
  { id: 'club-leo', nombre: 'Club Leo', rolAsociado: 'SOCIO' },
  { id: 'donante', nombre: 'Donante', rolAsociado: 'DONANTE' },
  { id: 'administrador-principal', nombre: 'Administrador Principal', rolAsociado: 'SUPER_ADMIN' }
];

// Unified Cache Keys
const KEYS = {
  SOCIOS: 'club_leones_socios',
  PROPUESTAS: 'club_leones_propuestas',
  SOLICITUDES: 'club_leones_solicitudes',
  ACTIVIDADES: 'club_leones_actividades',
  VOLUNTARIOS: 'club_leones_voluntarios',
  ACTAS: 'club_leones_actas',
  COMISIONES: 'club_leones_comisiones',
  MINUTAS: 'club_leones_minutas',
  AGENDA: 'club_leones_agenda',
  GALERIA: 'club_leones_galeria',
  HITOS: 'club_leones_linea_tiempo',
  RUBROS: 'club_leones_presupuestos_rubros',
  FONDOS: 'club_leones_presupuestos_fondos',
  ASIGNACIONES: 'club_leones_presupuestos_asignaciones',
  REUNION_AGENDAS: 'club_leones_reunion_agendas',
  TAREAS_COMISIONES: 'club_leones_tareas_comisiones',
  ASISTENCIAS: 'club_leones_asistencias',
  REQUERIMIENTOS: 'club_leones_requerimientos',
};

// Local storage helper
function getLocalData<T>(key: string, fallback: T): T {
  try {
    const local = localStorage.getItem(key);
    if (!local) return fallback;
    return JSON.parse(local) as T;
  } catch (e) {
    console.error(`Error loading local cache for ${key}:`, e);
    return fallback;
  }
}

// Safe local storage writer with quota protection
function safeSetLocalData(key: string, data: any): void {
  try {
    safeSetItem(key, JSON.stringify(data));
  } catch (e: any) {
    if (e && (e.name === 'QuotaExceededError' || e.code === 22)) {
      console.warn(`LocalStorage quota exceeded writing ${key}. Clearing temporary caches...`);
      const nonEssentialKeys = ['club_leones_galeria', 'club_leones_linea_tiempo', 'club_leones_requerimientos'];
      nonEssentialKeys.forEach(k => {
        if (k !== key) {
          try { localStorage.removeItem(k); } catch (_) {}
        }
      });
      try {
        safeSetItem(key, JSON.stringify(data));
      } catch (retryErr) {
        console.error(`Failed to write ${key} even after eviction:`, retryErr);
      }
    } else {
      console.error(`Error saving to localStorage for ${key}:`, e);
    }
  }
}

interface ClubDataContextType {
  socios: Socio[];
  propuestas: PropuestaSocio[];
  solicitudes: Solicitud[];
  actividades: Actividad[];
  voluntarios: SolicitudVoluntario[];
  actas: Acta[];
  comisiones: Comision[];
  minutas: MinutaComision[];
  agenda: ContactoAgenda[];
  galeria: GaleriaItem[];
  hitos: HitoHistorico[];
  rubros: RubroPresupuesto[];
  fondos: FondoPresupuesto[];
  asignaciones: AsignacionComision[];
  agendas: ReunionAgenda[];
  tareasComisiones: TareaComision[];
  asistencias: Asistencia[];
  requerimientosActividades: RequerimientoActividad[];
  
  rolesConfig: any[];
  puestosList: any[];
  saveRoleConfig: (roleId: string, label: string, allowedTabs: string[], orden?: number) => Promise<void>;
  deleteRoleConfig: (roleId: string) => Promise<void>;
  saveRolesOrder: (orderedRoles: { id: string; orden: number }[]) => Promise<void>;
  savePuesto: (puestoId: string, nombre: string, rolAsociado: string) => Promise<void>;
  deletePuesto: (puestoId: string) => Promise<void>;

  loading: {
    socios: boolean;
    propuestas: boolean;
    solicitudes: boolean;
    actividades: boolean;
    voluntarios: boolean;
    actas: boolean;
    comisiones: boolean;
    minutas: boolean;
    agenda: boolean;
    galeria: boolean;
    hitos: boolean;
    rubros: boolean;
    fondos: boolean;
    asignaciones: boolean;
    agendas: boolean;
    tareasComisiones: boolean;
    asistencias: boolean;
    requerimientosActividades: boolean;
  };
}

interface ClubDataProviderProps {
  children: React.ReactNode;
  isAuthenticated?: boolean;
}

const ClubDataContext = createContext<ClubDataContextType | undefined>(undefined);

export const ClubDataProvider: React.FC<ClubDataProviderProps> = ({ children, isAuthenticated = false }) => {
  const hasMigratedRolesRef = useRef(false);
  // 1. Initialize state from LocalStorage or constant fallbacks (for offline/instant load)
  const [socios, setSocios] = useState<Socio[]>(() => getLocalData(KEYS.SOCIOS, MOCK_SOCIOS));
  const [propuestas, setPropuestas] = useState<PropuestaSocio[]>(() => getLocalData(KEYS.PROPUESTAS, MOCK_PROPUESTAS));
  const [solicitudes, setSolicitudes] = useState<Solicitud[]>(() => getLocalData(KEYS.SOLICITUDES, []));
  const [actividades, setActividades] = useState<Actividad[]>(() => getLocalData(KEYS.ACTIVIDADES, MOCK_ACTIVIDADES));
  const [voluntarios, setVoluntarios] = useState<SolicitudVoluntario[]>(() => getLocalData(KEYS.VOLUNTARIOS, []));
  const [actas, setActas] = useState<Acta[]>(() => getLocalData(KEYS.ACTAS, MOCK_ACTAS));
  const [comisiones, setComisiones] = useState<Comision[]>(() => getLocalData(KEYS.COMISIONES, []));
  const [minutas, setMinutas] = useState<MinutaComision[]>(() => getLocalData(KEYS.MINUTAS, []));
  const [agenda, setAgenda] = useState<ContactoAgenda[]>(() => getLocalData(KEYS.AGENDA, []));
  const [galeria, setGaleria] = useState<GaleriaItem[]>(() => getLocalData(KEYS.GALERIA, MOCK_GALERIA));
  const [hitos, setHitos] = useState<HitoHistorico[]>(() => getLocalData(KEYS.HITOS, []));
  const [rubros, setRubros] = useState<RubroPresupuesto[]>(() => getLocalData(KEYS.RUBROS, []));
  const [fondos, setFondos] = useState<FondoPresupuesto[]>(() => getLocalData(KEYS.FONDOS, []));
  const [asignaciones, setAsignaciones] = useState<AsignacionComision[]>(() => getLocalData(KEYS.ASIGNACIONES, []));
  const [agendas, setAgendas] = useState<ReunionAgenda[]>(() => getLocalData(KEYS.REUNION_AGENDAS, []));
  const [tareasComisiones, setTareasComisiones] = useState<TareaComision[]>(() => getLocalData(KEYS.TAREAS_COMISIONES, []));
  const [asistencias, setAsistencias] = useState<Asistencia[]>(() => getLocalData(KEYS.ASISTENCIAS, []));
  const [requerimientosActividades, setRequerimientosActividades] = useState<RequerimientoActividad[]>(() => getLocalData(KEYS.REQUERIMIENTOS, []));
  const [rolesConfig, setRolesConfig] = useState<any[]>(() => getLocalData('club_leones_roles_config', DEFAULT_ROLES_CONFIG));
  const [puestosList, setPuestosList] = useState<any[]>(() => getLocalData('club_leones_puestos_list', DEFAULT_PUESTOS));

  const [loading, setLoading] = useState({
    socios: true,
    propuestas: true,
    solicitudes: true,
    actividades: true,
    voluntarios: true,
    actas: true,
    comisiones: true,
    minutas: true,
    agenda: true,
    galeria: true,
    hitos: true,
    rubros: true,
    fondos: true,
    asignaciones: true,
    agendas: true,
    tareasComisiones: true,
    asistencias: true,
    requerimientosActividades: true,
  });

  // 2. Limpieza de claves obsoletas de caché local (sin tocar producción)
  useEffect(() => {
    const oldKeys = ['club_leones_socios_v3', 'club_leones_socios_v4'];
    oldKeys.forEach(k => localStorage.removeItem(k));
  }, []);

  // 2b. Detectar ruta actual (HashRouter) para evitar lecturas innecesarias de Firestore en landings públicas autónomas
  const [hashRoute, setHashRoute] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.hash.replace(/^#/, '').split('?')[0].toLowerCase() : '/'
  );

  useEffect(() => {
    const handleHashChange = () => {
      const next = window.location.hash.replace(/^#/, '').split('?')[0].toLowerCase();
      setHashRoute(next || '/');
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const isLightweightPublicRoute =
    !isAuthenticated &&
    (hashRoute.startsWith('/convencion') ||
      hashRoute.startsWith('/herramientas/diabetes') ||
      hashRoute.startsWith('/donar'));

  // 3. Set up root-level onSnapshot subscriptions for public essentials (Actividades, Galería, Historia, Socios, Solicitudes)
  useEffect(() => {
    if (isLightweightPublicRoute) {
      setLoading(prev => ({
        ...prev,
        socios: false,
        actividades: false,
        galeria: false,
        hitos: false,
        solicitudes: false
      }));
      return;
    }

    // 3a. Socios
    const unsubSocios = onSnapshot(collection(db, 'socios'), (snapshot) => {
      const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }) as Socio);
      setSocios(list);
      safeSetLocalData(KEYS.SOCIOS, list);
      setLoading(prev => ({ ...prev, socios: false }));
    }, (err) => {
      console.error("Error subscribing to socios:", err);
      setLoading(prev => ({ ...prev, socios: false }));
    });

    // 3b. Actividades (ordered by date ascending)
    const unsubActividades = onSnapshot(collection(db, 'actividades'), (snapshot) => {
      const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }) as Actividad)
        .sort((a, b) => safeGetTime(a.fecha) - safeGetTime(b.fecha));
      setActividades(list);
      safeSetLocalData(KEYS.ACTIVIDADES, list);
      setLoading(prev => ({ ...prev, actividades: false }));
    }, (err) => {
      console.error("Error subscribing to actividades:", err);
      setLoading(prev => ({ ...prev, actividades: false }));
    });

    // 3c. Galeria Items
    const unsubGaleria = onSnapshot(collection(db, 'galeria'), (snapshot) => {
      const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }) as GaleriaItem)
        .sort((a, b) => safeGetTime(b.fecha) - safeGetTime(a.fecha));
      setGaleria(list);
      safeSetLocalData(KEYS.GALERIA, list);
      setLoading(prev => ({ ...prev, galeria: false }));
    }, (err) => {
      console.error("Error subscribing to galeria:", err);
      setLoading(prev => ({ ...prev, galeria: false }));
    });

    // 3d. Línea de Tiempo / Hitos
    const unsubHitos = onSnapshot(collection(db, 'linea_tiempo'), (snapshot) => {
      const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }) as HitoHistorico);
      setHitos(list);
      safeSetLocalData(KEYS.HITOS, list);
      setLoading(prev => ({ ...prev, hitos: false }));
    }, (err) => {
      console.error("Error subscribing to linea_tiempo:", err);
      setLoading(prev => ({ ...prev, hitos: false }));
    });

    // 3e. Solicitudes
    const unsubSolicitudes = onSnapshot(collection(db, 'solicitudes'), (snapshot) => {
      const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }) as Solicitud);
      setSolicitudes(list);
      safeSetLocalData(KEYS.SOLICITUDES, list);
      setLoading(prev => ({ ...prev, solicitudes: false }));
    }, (err) => {
      console.error("Error subscribing to solicitudes:", err);
      setLoading(prev => ({ ...prev, solicitudes: false }));
    });

    return () => {
      unsubSocios();
      unsubActividades();
      unsubGaleria();
      unsubHitos();
      unsubSolicitudes();
    };
  }, [isLightweightPublicRoute]);

  // 4. Set up private administrative subscriptions only when a user is authenticated
  useEffect(() => {
    if (!isAuthenticated) {
      setLoading(prev => ({
        ...prev,
        voluntarios: false,
        propuestas: false,
        actas: false,
        comisiones: false,
        minutas: false,
        agenda: false,
        rubros: false,
        fondos: false,
        asignaciones: false,
        agendas: false,
        tareasComisiones: false,
        asistencias: false,
        requerimientosActividades: false
      }));
      return;
    }

    // 4.0 Solicitudes de Voluntarios (solo usuarios autenticados)
    const unsubVoluntarios = onSnapshot(collection(db, 'solicitudes_voluntarios'), (snapshot) => {
      const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }) as SolicitudVoluntario)
        .sort((a, b) => safeGetTime(b.fechaRegistro) - safeGetTime(a.fechaRegistro));
      setVoluntarios(list);
      safeSetLocalData(KEYS.VOLUNTARIOS, list);
      setLoading(prev => ({ ...prev, voluntarios: false }));
    }, (err) => {
      console.error("Error subscribing to voluntarios:", err);
      setLoading(prev => ({ ...prev, voluntarios: false }));
    });

    // 4a. Propuestas
    const unsubPropuestas = onSnapshot(collection(db, 'propuestas'), (snapshot) => {
      const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }) as PropuestaSocio);
      setPropuestas(list);
      safeSetLocalData(KEYS.PROPUESTAS, list);
      setLoading(prev => ({ ...prev, propuestas: false }));
    }, (err) => {
      console.error("Error subscribing to propuestas:", err);
      setLoading(prev => ({ ...prev, propuestas: false }));
    });

    // 4b. Actas
    const unsubActas = onSnapshot(collection(db, 'actas'), (snapshot) => {
      const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }) as Acta)
        .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
      setActas(list);
      safeSetLocalData(KEYS.ACTAS, list);
      setLoading(prev => ({ ...prev, actas: false }));
    }, (err) => {
      console.error("Error subscribing to actas:", err);
      setLoading(prev => ({ ...prev, actas: false }));
    });

    // 4c. Comisiones
    const qComisiones = query(collection(db, 'comisiones'));
    const unsubComisiones = onSnapshot(qComisiones, (snapshot) => {
      const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }) as Comision);
      setComisiones(list);
      safeSetLocalData(KEYS.COMISIONES, list);
      setLoading(prev => ({ ...prev, comisiones: false }));
    }, (err) => {
      console.error("Error subscribing to comisiones:", err);
      setLoading(prev => ({ ...prev, comisiones: false }));
    });

    // 4d. Minutas
    const qMinutas = query(collection(db, 'minutas'));
    const unsubMinutas = onSnapshot(qMinutas, (snapshot) => {
      const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }) as MinutaComision);
      setMinutas(list);
      safeSetLocalData(KEYS.MINUTAS, list);
      setLoading(prev => ({ ...prev, minutas: false }));
    }, (err) => {
      console.error("Error subscribing to minutas:", err);
      setLoading(prev => ({ ...prev, minutas: false }));
    });

    // 4e. Agenda de Contactos
    const unsubAgenda = onSnapshot(collection(db, 'agenda'), (snapshot) => {
      const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }) as ContactoAgenda)
        .sort((a, b) => a.nombre.localeCompare(b.nombre));
      setAgenda(list);
      safeSetLocalData(KEYS.AGENDA, list);
      setLoading(prev => ({ ...prev, agenda: false }));
    }, (err) => {
      console.error("Error subscribing to agenda:", err);
      setLoading(prev => ({ ...prev, agenda: false }));
    });

    // 4f. Presupuestos Rubros
    const unsubRubros = onSnapshot(collection(db, 'presupuestos_rubros'), (snapshot) => {
      const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }) as RubroPresupuesto);
      setRubros(list);
      safeSetLocalData(KEYS.RUBROS, list);
      setLoading(prev => ({ ...prev, rubros: false }));
    }, (err) => {
      console.error("Error subscribing to presupuestos_rubros:", err);
      setLoading(prev => ({ ...prev, rubros: false }));
    });

    // 4g. Presupuestos Fondos
    const unsubFondos = onSnapshot(collection(db, 'presupuestos_fondos'), (snapshot) => {
      const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }) as FondoPresupuesto);
      setFondos(list);
      safeSetLocalData(KEYS.FONDOS, list);
      setLoading(prev => ({ ...prev, fondos: false }));
    }, (err) => {
      console.error("Error subscribing to presupuestos_fondos:", err);
      setLoading(prev => ({ ...prev, fondos: false }));
    });

    // 4h. Presupuestos Asignaciones
    const unsubAsignaciones = onSnapshot(collection(db, 'presupuestos_asignaciones'), (snapshot) => {
      const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }) as AsignacionComision);
      setAsignaciones(list);
      safeSetLocalData(KEYS.ASIGNACIONES, list);
      setLoading(prev => ({ ...prev, asignaciones: false }));
    }, (err) => {
      console.error("Error subscribing to presupuestos_asignaciones:", err);
      setLoading(prev => ({ ...prev, asignaciones: false }));
    });

    // 4i. Reunion Agendas
    const unsubAgendas = onSnapshot(collection(db, 'agendas'), (snapshot) => {
      const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }) as ReunionAgenda);
      setAgendas(list);
      safeSetLocalData(KEYS.REUNION_AGENDAS, list);
      setLoading(prev => ({ ...prev, agendas: false }));
    }, (err) => {
      console.error("Error subscribing to agendas:", err);
      setLoading(prev => ({ ...prev, agendas: false }));
    });

    // 4j. Tareas Comisiones
    const unsubTareasComisiones = onSnapshot(collection(db, 'tareas_comisiones'), (snapshot) => {
      const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }) as TareaComision);
      setTareasComisiones(list);
      safeSetLocalData(KEYS.TAREAS_COMISIONES, list);
      setLoading(prev => ({ ...prev, tareasComisiones: false }));
    }, (err) => {
      console.error("Error subscribing to tareas_comisiones:", err);
      setLoading(prev => ({ ...prev, tareasComisiones: false }));
    });

    // 4k. Asistencias
    const unsubAsistencias = onSnapshot(collection(db, 'asistencias'), (snapshot) => {
      const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }) as Asistencia);
      setAsistencias(list);
      safeSetLocalData(KEYS.ASISTENCIAS, list);
      setLoading(prev => ({ ...prev, asistencias: false }));
    }, (err) => {
      console.error("Error subscribing to asistencias:", err);
      setLoading(prev => ({ ...prev, asistencias: false }));
    });

    // 4l. Requerimientos Actividades
    const qRequerimientos = query(collection(db, 'requerimientos_actividades'));
    const unsubRequerimientos = onSnapshot(qRequerimientos, (snapshot) => {
      const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }) as RequerimientoActividad);
      setRequerimientosActividades(list);
      safeSetLocalData(KEYS.REQUERIMIENTOS, list);
      setLoading(prev => ({ ...prev, requerimientosActividades: false }));
    }, (err) => {
      console.error("Error subscribing to requerimientos_actividades:", err);
      setLoading(prev => ({ ...prev, requerimientosActividades: false }));
    });

    // 4m. Roles Config
    const allModuleIds = ALL_APP_MODULES.map(m => m.id);
    const unsubRoles = onSnapshot(collection(db, 'config_roles'), (snapshot) => {
      const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      if (list.length === 0 && !hasMigratedRolesRef.current) {
        hasMigratedRolesRef.current = true;
        DEFAULT_ROLES_CONFIG.forEach(async (role) => {
          await setDoc(doc(db, 'config_roles', role.id), {
            label: role.label,
            allowedTabs: role.allowedTabs,
            knownModuleIds: allModuleIds,
            orden: role.orden
          }).catch(err => console.error("Error seeding role:", role.id, err));
        });
      } else {
        if (!hasMigratedRolesRef.current) {
          hasMigratedRolesRef.current = true;
          list.forEach(async (role: any) => {
            const existingTabs = Array.isArray(role.allowedTabs) ? role.allowedTabs : [];
            const knownIds: string[] = Array.isArray(role.knownModuleIds)
              ? role.knownModuleIds
              : Array.from(new Set([
                  ...existingTabs,
                  ...ALL_APP_MODULES.filter(m => m.defaultRoles?.includes(role.id)).map(m => m.id)
                ]));

            let updatedTabs = [...existingTabs];
            let changed = !Array.isArray(role.knownModuleIds);

            ALL_APP_MODULES.forEach(mod => {
              const isNewModule = !knownIds.includes(mod.id);
              const isRequiredAdminTab = role.id === 'SUPER_ADMIN' && mod.id === 'asignacion_funciones';
              if ((isNewModule && (role.id === 'SUPER_ADMIN' || mod.defaultRoles?.includes(role.id))) || isRequiredAdminTab) {
                if (!updatedTabs.includes(mod.id)) {
                  updatedTabs.push(mod.id);
                  changed = true;
                }
              }
            });

            if (changed) {
              await setDoc(
                doc(db, 'config_roles', role.id),
                { label: role.label, allowedTabs: updatedTabs, knownModuleIds: allModuleIds, orden: role.orden },
                { merge: true }
              ).catch(err => console.error("Error migrating role:", role.id, err));
            }
          });
        }

        list.sort((a: any, b: any) => (a.orden ?? 999) - (b.orden ?? 999));
        setRolesConfig(list);
        safeSetItem('club_leones_roles_config', JSON.stringify(list));
      }
    }, (err) => {
      console.error("Error subscribing to config_roles:", err);
    });

    // 4n. Puestos Config
    const unsubPuestos = onSnapshot(collection(db, 'config_puestos'), (snapshot) => {
      const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      if (list.length === 0) {
        DEFAULT_PUESTOS.forEach(async (puesto) => {
          await setDoc(doc(db, 'config_puestos', puesto.id), { nombre: puesto.nombre, rolAsociado: puesto.rolAsociado }).catch(err => console.error("Error seeding puesto:", puesto.id, err));
        });
      } else {
        setPuestosList(list);
        safeSetItem('club_leones_puestos_list', JSON.stringify(list));
      }
    }, (err) => {
      console.error("Error subscribing to config_puestos:", err);
    });

    return () => {
      unsubVoluntarios();
      unsubPropuestas();
      unsubActas();
      unsubComisiones();
      unsubMinutas();
      unsubAgenda();
      unsubRubros();
      unsubFondos();
      unsubAsignaciones();
      unsubAgendas();
      unsubTareasComisiones();
      unsubAsistencias();
      unsubRequerimientos();
      unsubRoles();
      unsubPuestos();
    };
  }, [isAuthenticated]);

  const saveRoleConfig = async (roleId: string, label: string, allowedTabs: string[], orden?: number) => {
    const docRef = doc(db, 'config_roles', roleId);
    const data: any = {
      label,
      allowedTabs,
      knownModuleIds: ALL_APP_MODULES.map(m => m.id)
    };
    if (orden !== undefined) {
      data.orden = orden;
    } else {
      const existing = rolesConfig.find(r => r.id === roleId);
      if (existing && existing.orden !== undefined) {
        data.orden = existing.orden;
      } else {
        const maxOrder = rolesConfig.reduce((max, r) => Math.max(max, r.orden ?? 0), -1);
        data.orden = maxOrder + 1;
      }
    }
    await setDoc(docRef, data, { merge: true });
  };

  const deleteRoleConfig = async (roleId: string) => {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'config_roles', roleId));

    const puestosToUpdate = puestosList.filter(p => p.rolAsociado === roleId);
    for (const p of puestosToUpdate) {
      batch.set(doc(db, 'config_puestos', p.id), { nombre: p.nombre, rolAsociado: 'SOCIO' });
    }

    const sociosToUpdate = socios.filter(s => s.rol === roleId);
    for (const s of sociosToUpdate) {
      batch.set(doc(db, 'socios', s.id), { rol: 'SOCIO' }, { merge: true });
    }

    await batch.commit();
  };

  const saveRolesOrder = async (orderedRoles: { id: string; orden: number }[]) => {
    const batch = writeBatch(db);
    for (const r of orderedRoles) {
      batch.set(doc(db, 'config_roles', r.id), { orden: r.orden }, { merge: true });
    }
    await batch.commit();
  };

  const savePuesto = async (puestoId: string, nombre: string, rolAsociado: string) => {
    const docRef = doc(db, 'config_puestos', puestoId);
    await setDoc(docRef, { nombre, rolAsociado });
  };

  const deletePuesto = async (puestoId: string) => {
    const docRef = doc(db, 'config_puestos', puestoId);
    await deleteDoc(docRef);
  };

  return (
    <ClubDataContext.Provider value={{
      socios,
      propuestas,
      solicitudes,
      actividades,
      voluntarios,
      actas,
      comisiones,
      minutas,
      agenda,
      galeria,
      hitos,
      rubros,
      fondos,
      asignaciones,
      agendas,
      tareasComisiones,
      asistencias,
      requerimientosActividades,
      rolesConfig,
      puestosList,
      saveRoleConfig,
      deleteRoleConfig,
      saveRolesOrder,
      savePuesto,
      deletePuesto,
      loading
    }}>
      {children}
    </ClubDataContext.Provider>
  );
};

export const useClubData = () => {
  const context = useContext(ClubDataContext);
  if (context === undefined) {
    throw new Error('useClubData must be used within a ClubDataProvider');
  }
  return context;
};
