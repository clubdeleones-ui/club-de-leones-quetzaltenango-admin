import { safeSetItem } from '../utils/storage';
import { compressBase64DataUrl } from '../utils/imageCompressor';
import { db, storage } from "./firebase";
import { 
  collection, 
  doc, 
  setDoc, 
  getDocs, 
  updateDoc, 
  deleteDoc, 
  getDoc, 
  onSnapshot, 
  query, 
  where, 
  limit, 
  writeBatch,
  arrayUnion
} from "firebase/firestore";
import { ref, uploadString, getDownloadURL } from "firebase/storage";
import { VehiculoParqueo, Socio, PropuestaSocio, Solicitud, Actividad, Donacion, RubroPresupuesto, FondoPresupuesto, AsignacionComision, Comision, MinutaComision, GaleriaItem, ContactoAgenda, Acta, HitoHistorico, SolicitudVoluntario, ReunionAgenda, TareaComision, Asistencia, BienInventario, CategoriaInventario, ConvencionConfig, ConvencionRegistro, MensajeEnviadoLog, RegistroParticipacion, RequerimientoActividad, NeveraProducto, NeveraConsumo, NeveraSaldoSocio, NeveraCuentaAbono } from "../types";
import { MOCK_NEVERA_CATALOG } from "../constants";

// In-memory flag to avoid repeated 402 / quota-exceeded requests when Storage billing is disabled
let isStorageQuotaExceeded = false;

export const firebaseService = {
  // Upload candidate photo to Firebase Storage (Supports Base64 data_url format)
  uploadCandidatePhoto: async (base64Data: string, candidateId: string): Promise<string> => {
    try {
      // Si la imagen ya es una URL o no es base64, se devuelve tal cual
      if (!base64Data.startsWith('data:image')) {
        return base64Data;
      }
      if (isStorageQuotaExceeded) {
        return await compressBase64DataUrl(base64Data, 400, 400, 0.7);
      }
      
      const uniqueName = `${candidateId}_${Date.now()}`;
      const storageRef = ref(storage, `candidatos/${uniqueName}`);
      
      await uploadString(storageRef, base64Data, 'data_url');
      const downloadURL = await getDownloadURL(storageRef);
      return downloadURL;
    } catch (error: any) {
      if (error?.code === 'storage/quota-exceeded' || error?.status === 402 || error?.message?.includes('402') || error?.message?.includes('quota')) {
        isStorageQuotaExceeded = true;
      }
      console.warn("Firebase Storage no disponible. Guardando imagen comprimida en Firestore:", error);
      return await compressBase64DataUrl(base64Data, 400, 400, 0.7);
    }
  },

  // Save a new proposal to Firestore
  saveProposal: async (proposal: PropuestaSocio): Promise<void> => {
    try {
      const docRef = doc(db, "propuestas", proposal.id);
      const cleanData = JSON.parse(JSON.stringify(proposal));

      // No persistir nunca placeholders de imagen de ejemplo (picsum)
      if (cleanData.fotoCandidato && String(cleanData.fotoCandidato).startsWith('https://picsum.photos')) {
        delete cleanData.fotoCandidato;
      }

      await setDoc(docRef, cleanData, { merge: true });
    } catch (error) {
      console.error("Error saving proposal in Firestore:", error);
      throw error;
    }
  },

  // Fetch proposals from Firestore
  getProposals: async (): Promise<PropuestaSocio[]> => {
    try {
      const colRef = collection(db, "propuestas");
      const snapshot = await getDocs(colRef);
      const list: PropuestaSocio[] = [];
      snapshot.forEach(doc => {
        list.push(doc.data() as PropuestaSocio);
      });
      return list;
    } catch (error) {
      console.error("Error fetching proposals from Firestore:", error);
      throw error;
    }
  },

  // Fetch a single proposal by ID
  getProposalById: async (proposalId: string): Promise<PropuestaSocio | null> => {
    try {
      const docRef = doc(db, "propuestas", proposalId);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        return docSnap.data() as PropuestaSocio;
      }
      return null;
    } catch (error) {
      console.error("Error fetching proposal by ID from Firestore:", error);
      throw error;
    }
  },

  // Update proposal status
  updateProposalStatus: async (proposalId: string, estado: "Pendiente" | "Aprobado" | "Rechazado"): Promise<void> => {
    try {
      const docRef = doc(db, "propuestas", proposalId);
      await updateDoc(docRef, { estado });
    } catch (error) {
      console.error("Error updating proposal status in Firestore:", error);
      throw error;
    }
  },

  // Update full proposal data
  updateProposal: async (proposalId: string, updatedData: Partial<PropuestaSocio>): Promise<void> => {
    try {
      const docRef = doc(db, "propuestas", proposalId);
      const cleanData = JSON.parse(JSON.stringify(updatedData));
      await updateDoc(docRef, cleanData);
    } catch (error) {
      console.error("Error updating proposal in Firestore:", error);
      throw error;
    }
  },

  // Delete proposal
  deleteProposal: async (proposalId: string): Promise<void> => {
    try {
      const docRef = doc(db, "propuestas", proposalId);
      await deleteDoc(docRef);
    } catch (error) {
      console.error("Error deleting proposal from Firestore:", error);
      throw error;
    }
  },

  // Fetch a single active member (socio) from Firestore by ID or Email
  getSocioByIdOrEmail: async (id?: string, correo?: string): Promise<Socio | null> => {
    try {
      if (id) {
        const docRef = doc(db, "socios", id);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          return docSnap.data() as Socio;
        }
      }
      
      if (correo) {
        const q = query(
          collection(db, "socios"), 
          where("correo", "==", correo),
          limit(1)
        );
        const querySnapshot = await getDocs(q);
        if (!querySnapshot.empty) {
          return querySnapshot.docs[0].data() as Socio;
        }
      }
      
      return null;
    } catch (error) {
      console.error("Error fetching socio from Firestore:", error);
      throw error;
    }
  },

  // Fetch a member by ID
  getSocioById: async (id: string): Promise<Socio | null> => {
    return firebaseService.getSocioByIdOrEmail(id);
  },

  // Update socio document fields
  updateSocio: async (id: string, data: Partial<Socio>): Promise<void> => {
    try {
      const docRef = doc(db, "socios", id);
      await updateDoc(docRef, data as any);
    } catch (error) {
      console.error("Error updating socio in Firestore:", error);
      throw error;
    }
  },

  // Fetch active members (socios) from Firestore
  getSocios: async (): Promise<Socio[]> => {
    try {
      const colRef = collection(db, "socios");
      const snapshot = await getDocs(colRef);
      const list: Socio[] = [];
      snapshot.forEach(doc => {
        list.push(doc.data() as Socio);
      });
      return list;
    } catch (error) {
      console.error("Error fetching socios from Firestore:", error);
      throw error;
    }
  },

  // Upload socio photo with resilient Base64 direct persistence when Storage is unavailable
  uploadSocioPhoto: async (base64Data: string, socioId: string): Promise<string> => {
    try {
      if (!base64Data.startsWith('data:image')) {
        return base64Data;
      }
      if (isStorageQuotaExceeded) {
        return await compressBase64DataUrl(base64Data, 400, 400, 0.7);
      }
      const match = base64Data.match(/^data:([^;]+);base64,/);
      const contentType = match ? match[1] : 'image/jpeg';
      const uniqueName = `socio_${socioId}_${Date.now()}`;
      const storageRef = ref(storage, `socios/${uniqueName}`);
      await uploadString(storageRef, base64Data, 'data_url', { contentType });
      const downloadURL = await getDownloadURL(storageRef);
      return downloadURL;
    } catch (error: any) {
      if (error?.code === 'storage/quota-exceeded' || error?.status === 402 || error?.message?.includes('402') || error?.message?.includes('quota')) {
        isStorageQuotaExceeded = true;
      }
      console.warn("Firebase Storage no disponible (cuenta de facturación o cuota). Almacenando fotografía optimizada directamente en Firestore:", error);
      // Almacenamos el base64 comprimido y reducido para que nunca exceda el límite de documento de 1MB de Firestore
      return await compressBase64DataUrl(base64Data, 400, 400, 0.7);
    }
  },

  // Save or update an active member in Firestore
  saveSocio: async (socio: Socio): Promise<Socio> => {
    try {
      let finalFoto = socio.foto;
      if (finalFoto && finalFoto.startsWith('data:image')) {
        finalFoto = await firebaseService.uploadSocioPhoto(finalFoto, socio.id);
      }
      const socioToSave = { ...socio, foto: finalFoto };
      const docRef = doc(db, "socios", socio.id);
      const cleanData = JSON.parse(JSON.stringify(socioToSave));

      // Si no se proporcionó foto en el objeto, no pisar la existente en Firestore
      if (cleanData.foto === undefined || cleanData.foto === null) {
        delete cleanData.foto;
      }

      await setDoc(docRef, cleanData, { merge: true });
      return socioToSave;
    } catch (error) {
      console.error("Error saving socio in Firestore:", error);
      throw error;
    }
  },

  // Synchronize initial mock members to Firestore by ID if they do not exist
  syncInitialSocios: async (initialSocios: Socio[]): Promise<void> => {
    try {
      const colRef = collection(db, "socios");
      const snapshot = await getDocs(colRef);
      if (snapshot.empty) {
        let syncedCount = 0;
        for (const socio of initialSocios) {
          await setDoc(doc(db, "socios", socio.id), socio);
          syncedCount++;
        }
        if (syncedCount > 0) {
          console.log(`Sincronizados ${syncedCount} socios iniciales en Firestore.`);
        }
      }
    } catch (error) {
      console.error("Error syncing initial socios to Firestore:", error);
    }
  },

  // Delete an active member from Firestore
  deleteSocio: async (socioId: string): Promise<void> => {
    try {
      const docRef = doc(db, "socios", socioId);
      await deleteDoc(docRef);
    } catch (error) {
      console.error("Error deleting socio from Firestore:", error);
      throw error;
    }
  },

  // Migración única: convierte fotos de socios que quedaron como Base64 en Firestore
  // a URLs de Firebase Storage (repara el problema de datos/anch storage no persistible).
  migrateSociosBase64Photos: async (): Promise<number> => {
    // Firebase Storage has billing closed (HTTP 402). Keep photos in Firestore as Base64.
    return 0;
  },

  // Save a new request (solicitud)
  saveSolicitud: async (solicitud: Solicitud): Promise<void> => {
    try {
      const docRef = doc(db, "solicitudes", solicitud.id);
      const cleanData = JSON.parse(JSON.stringify(solicitud));
      await setDoc(docRef, cleanData, { merge: true });
    } catch (error) {
      console.error("Error saving solicitud in Firestore:", error);
      throw error;
    }
  },

  // Fetch requests (solicitudes)
  getSolicitudes: async (): Promise<Solicitud[]> => {
    try {
      const colRef = collection(db, "solicitudes");
      const snapshot = await getDocs(colRef);
      const list: Solicitud[] = [];
      snapshot.forEach(doc => {
        list.push(doc.data() as Solicitud);
      });
      return list;
    } catch (error) {
      console.error("Error fetching solicitudes from Firestore:", error);
      throw error;
    }
  },

  // Delete a request (solicitud)
  deleteSolicitud: async (solicitudId: string): Promise<void> => {
    try {
      const docRef = doc(db, "solicitudes", solicitudId);
      await deleteDoc(docRef);
    } catch (error) {
      console.error("Error deleting solicitud from Firestore:", error);
      throw error;
    }
  },

  // Fetch activities (actividades) from Firestore
  getActividades: async (): Promise<Actividad[]> => {
    try {
      const colRef = collection(db, "actividades");
      const snapshot = await getDocs(colRef);
      const list: Actividad[] = [];
      snapshot.forEach(doc => {
        list.push(doc.data() as Actividad);
      });
      return list;
    } catch (error) {
      console.error("Error fetching actividades from Firestore:", error);
      throw error;
    }
  },

  // Save or update an activity in Firestore
  saveActividad: async (actividad: Actividad): Promise<void> => {
    try {
      const docRef = doc(db, "actividades", actividad.id);
      const cleanData = JSON.parse(JSON.stringify(actividad));
      await setDoc(docRef, cleanData, { merge: true });
    } catch (error) {
      console.error("Error saving actividad in Firestore:", error);
      throw error;
    }
  },

  // Delete an activity from Firestore
  deleteActividad: async (actividadId: string): Promise<void> => {
    try {
      const docRef = doc(db, "actividades", actividadId);
      await deleteDoc(docRef);
    } catch (error) {
      console.error("Error deleting actividad from Firestore:", error);
      throw error;
    }
  },

  // Check if system has been initialized (mock data sync completed)
  isSystemInitialized: async (): Promise<boolean> => {
    try {
      const docRef = doc(db, "config", "system_state");
      const snap = await getDoc(docRef);
      return snap.exists() && snap.data()?.initialized === true;
    } catch (err) {
      console.error("Error checking system initialization state:", err);
      return false;
    }
  },

  // Set system as initialized
  setSystemInitialized: async (): Promise<void> => {
    try {
      const docRef = doc(db, "config", "system_state");
      await setDoc(docRef, { initialized: true });
    } catch (err) {
      console.error("Error setting system initialized state:", err);
    }
  },

  // Get Censo Socios config (active state, message, deadline)
  getCensoConfig: async (): Promise<{ activo: boolean; fechaLimite?: string; mensaje?: string }> => {
    try {
      const docRef = doc(db, "config", "censo_socios");
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        const data = snap.data();
        return {
          activo: data.activo !== false,
          fechaLimite: data.fechaLimite || '',
          mensaje: data.mensaje || ''
        };
      }
      return { activo: true, mensaje: "Portal oficial de censo y actualización de socios" };
    } catch (err) {
      console.warn("Error checking censo config, defaulting to active:", err);
      return { activo: true, mensaje: "Portal oficial de censo y actualización de socios" };
    }
  },

  // Save Censo Socios config
  saveCensoConfig: async (config: { activo: boolean; fechaLimite?: string; mensaje?: string }): Promise<void> => {
    try {
      const docRef = doc(db, "config", "censo_socios");
      await setDoc(docRef, config, { merge: true });
    } catch (err) {
      console.error("Error saving censo config:", err);
      throw err;
    }
  },

  // Sync initial activities to Firestore
  syncInitialActividades: async (initialActividades: Actividad[]): Promise<void> => {
    try {
      const colRef = collection(db, "actividades");
      const snapshot = await getDocs(colRef);
      if (snapshot.empty) {
        let syncedCount = 0;
        for (const act of initialActividades) {
          await setDoc(doc(db, "actividades", act.id), act);
          syncedCount++;
        }
        if (syncedCount > 0) {
          console.log(`Sincronizadas ${syncedCount} actividades iniciales en Firestore.`);
        }
      }
    } catch (error) {
      console.error("Error syncing initial actividades to Firestore:", error);
    }
  },

  // PARQUEO (ESTACIONAMIENTO) METHODS
  
  // Fetch all vehicles
  getVehiculosParqueo: async (limitCount: number = 300): Promise<VehiculoParqueo[]> => {
    try {
      const colRef = collection(db, "parqueo");
      const q = limitCount > 0 ? query(colRef, limit(limitCount)) : colRef;
      const snapshot = await getDocs(q);
      const list: VehiculoParqueo[] = [];
      snapshot.forEach(doc => {
        list.push(doc.data() as VehiculoParqueo);
      });
      // Sort descending by horaEntrada
      return list.sort((a, b) => new Date(b.horaEntrada || 0).getTime() - new Date(a.horaEntrada || 0).getTime());
    } catch (error) {
      console.error("Error fetching vehiculos from Firestore:", error);
      throw error;
    }
  },

  // Save or update a vehicle ticket
  saveVehiculoParqueo: async (vehiculo: VehiculoParqueo): Promise<void> => {
    try {
      const docRef = doc(db, "parqueo", vehiculo.id);
      const cleanData = JSON.parse(JSON.stringify(vehiculo));
      await setDoc(docRef, cleanData, { merge: true });
    } catch (error) {
      console.error("Error saving vehiculo in Firestore:", error);
      throw error;
    }
  },

  // Delete a vehicle ticket (permanently from history)
  deleteVehiculoParqueo: async (vehiculoId: string): Promise<void> => {
    try {
      const docRef = doc(db, "parqueo", vehiculoId);
      await deleteDoc(docRef);
    } catch (error) {
      console.error("Error deleting vehiculo from Firestore:", error);
      throw error;
    }
  },

  // ================= PRESUPUESTOS =================

  saveRubroPresupuesto: async (rubro: RubroPresupuesto): Promise<void> => {
    try {
      const docRef = doc(db, "presupuestos_rubros", rubro.id);
      await setDoc(docRef, rubro, { merge: true });
    } catch (error) {
      console.error("Error saving rubro:", error);
      throw error;
    }
  },

  deleteRubroPresupuesto: async (id: string): Promise<void> => {
    try {
      const docRef = doc(db, "presupuestos_rubros", id);
      await deleteDoc(docRef);
    } catch (error) {
      console.error("Error deleting rubro:", error);
      throw error;
    }
  },

  saveFondoPresupuesto: async (fondo: FondoPresupuesto): Promise<void> => {
    try {
      const docRef = doc(db, "presupuestos_fondos", fondo.id);
      await setDoc(docRef, fondo, { merge: true });
    } catch (error) {
      console.error("Error saving fondo:", error);
      throw error;
    }
  },

  deleteFondoPresupuesto: async (id: string): Promise<void> => {
    try {
      const docRef = doc(db, "presupuestos_fondos", id);
      await deleteDoc(docRef);
    } catch (error) {
      console.error("Error deleting fondo:", error);
      throw error;
    }
  },

  saveAsignacionComision: async (asignacion: AsignacionComision): Promise<void> => {
    try {
      const docRef = doc(db, "presupuestos_asignaciones", asignacion.id);
      await setDoc(docRef, asignacion, { merge: true });
    } catch (error) {
      console.error("Error saving asignacion:", error);
      throw error;
    }
  },

  deleteAsignacionComision: async (id: string): Promise<void> => {
    try {
      const docRef = doc(db, "presupuestos_asignaciones", id);
      await deleteDoc(docRef);
    } catch (error) {
      console.error("Error deleting asignacion:", error);
      throw error;
    }
  },

  // ================= TESORERÍA: CUENTAS BANCARIAS BANRURAL =================
  getMovimientosBancarios: async (): Promise<any[]> => {
    try {
      const colRef = collection(db, "tesoreria_cuentas_movimientos");
      const snapshot = await getDocs(colRef);
      const list: any[] = [];
      snapshot.forEach(d => {
        list.push({ id: d.id, ...d.data() });
      });
      return list;
    } catch (error) {
      console.error("Error fetching movimientos bancarios:", error);
      return [];
    }
  },

  saveMovimientoBancario: async (movimiento: any): Promise<void> => {
    try {
      const docRef = doc(db, "tesoreria_cuentas_movimientos", movimiento.id);
      const cleanData = JSON.parse(JSON.stringify(movimiento));
      await setDoc(docRef, cleanData, { merge: true });
    } catch (error) {
      console.error("Error saving movimiento bancario:", error);
      throw error;
    }
  },

  deleteMovimientoBancario: async (id: string): Promise<void> => {
    try {
      const docRef = doc(db, "tesoreria_cuentas_movimientos", id);
      await deleteDoc(docRef);
    } catch (error) {
      console.error("Error deleting movimiento bancario:", error);
      throw error;
    }
  },

  resetMovimientosBancariosOficiales: async (movimientosBase: any[]): Promise<void> => {
    try {
      const colRef = collection(db, "tesoreria_cuentas_movimientos");
      const snapshot = await getDocs(colRef);
      const batch = writeBatch(db);
      snapshot.forEach(d => {
        // Preservar movimientos generados automáticamente desde Donaciones o Convención reales
        const data = d.data();
        if (!data?.donacionId && !data?.convencionRegistroId) {
          batch.delete(d.ref);
        }
      });
      movimientosBase.forEach(m => {
        const ref = doc(db, "tesoreria_cuentas_movimientos", m.id);
        batch.set(ref, JSON.parse(JSON.stringify(m)));
      });
      await batch.commit();
    } catch (error) {
      console.error("Error resetting movimientos bancarios:", error);
      throw error;
    }
  },

  seedMovimientosBancariosSiFaltan: async (movimientosBase: any[]): Promise<void> => {
    try {
      const batch = writeBatch(db);
      movimientosBase.forEach(m => {
        const ref = doc(db, "tesoreria_cuentas_movimientos", m.id);
        batch.set(ref, JSON.parse(JSON.stringify(m)), { merge: true });
      });
      await batch.commit();
    } catch (error) {
      console.error("Error seeding movimientos bancarios base:", error);
      throw error;
    }
  },

  // ================= DONACIONES CONECTADAS A PRESUPUESTO / CUENTAS BANRURAL =================
  saveDonacionConPresupuesto: async (donacion: Donacion): Promise<Donacion> => {
    try {
      const cuentaId = donacion.cuentaDestinoId || 'cueva_3827008592';
      const numeroCuenta = cuentaId === 'admin_3827008588' ? '3827008588' : '3827008592';
      const movId = donacion.movimientoBancarioId || `mov-${donacion.id}`;

      const donacionCompleta: Donacion = {
        ...donacion,
        origen: donacion.origen || 'Manual',
        cuentaDestinoId: cuentaId,
        numeroCuentaDestino: numeroCuenta,
        movimientoBancarioId: movId
      };

      const [y, m, d] = (donacion.fecha || new Date().toISOString().slice(0, 10)).split('-');
      const fechaTexto = d && m && y ? `${d}/${m}/${y}` : donacion.fecha;
      const etiquetaOrigen = donacionCompleta.origen === 'Pasarela BAC' ? ' (PASARELA BAC)' : '';
      const notaPartes: string[] = [];
      if (donacionCompleta.referenciaPago) notaPartes.push(`Ref: ${donacionCompleta.referenciaPago}`);
      if (donacionCompleta.codigoAprobacion) notaPartes.push(`Aprob: ${donacionCompleta.codigoAprobacion}`);
      if (donacionCompleta.correoDonante) notaPartes.push(`Correo: ${donacionCompleta.correoDonante}`);
      if (notaPartes.length === 0) notaPartes.push(`Registrada desde módulo Donaciones (${donacionCompleta.tipo})`);

      const movimientoVinculado = {
        id: movId,
        cuentaId,
        numeroCuenta,
        orden: Date.now(),
        fecha: donacionCompleta.fecha,
        fechaTexto,
        descripcion: `DONACIÓN${etiquetaOrigen}: ${donacionCompleta.donante.toUpperCase()} — ${donacionCompleta.proyecto}`,
        categoriaContable: 'Obras Sociales y Donaciones',
        debito: 0,
        credito: Number(donacionCompleta.monto) || 0,
        saldoContable: 0,
        destacado: true,
        notaAuditor: notaPartes.join(' • '),
        donacionId: donacionCompleta.id
      };

      const batch = writeBatch(db);
      batch.set(doc(db, "donaciones", donacionCompleta.id), JSON.parse(JSON.stringify(donacionCompleta)), { merge: true });
      batch.set(doc(db, "tesoreria_cuentas_movimientos", movId), JSON.parse(JSON.stringify(movimientoVinculado)), { merge: true });
      await batch.commit();

      return donacionCompleta;
    } catch (error) {
      console.error("Error saving donacion + presupuesto:", error);
      throw error;
    }
  },

  deleteDonacionConPresupuesto: async (donacion: Donacion): Promise<void> => {
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, "donaciones", donacion.id));
      const movId = donacion.movimientoBancarioId || `mov-${donacion.id}`;
      batch.delete(doc(db, "tesoreria_cuentas_movimientos", movId));
      await batch.commit();
    } catch (error) {
      console.error("Error deleting donacion + presupuesto:", error);
      throw error;
    }
  },

  // ================= CONVENCIÓN: ACREDITAR PAGO EN CUENTA BAC 908326358 =================
  registrarIngresoConvencionEnBac: async (
    reg: ConvencionRegistro,
    origen: 'Pasarela BAC' | 'Depósito BAC' = 'Depósito BAC'
  ): Promise<void> => {
    try {
      const monto = Number(reg.montoPagar) || 0;
      if (monto <= 0) return; // Cortesías Q0.00 no generan movimiento bancario

      const movId = `mov-conv-${reg.id}`;
      const todayIso = new Date().toISOString().slice(0, 10);
      const [y, m, d] = todayIso.split('-');
      const fechaTexto = `${d}/${m}/${y}`;
      const notaPartes: string[] = [`Folio: ${reg.id}`];
      if (reg.recurrenteCheckoutId) notaPartes.push(`Ref BAC: ${reg.recurrenteCheckoutId}`);
      if (reg.codigoDescuento) notaPartes.push(`Cupón: ${reg.codigoDescuento}`);

      const movimiento = {
        id: movId,
        cuentaId: 'bac_908326358',
        numeroCuenta: '908326358',
        orden: Date.now(),
        fecha: todayIso,
        fechaTexto,
        descripcion: `INSCRIPCIÓN CONVENCIÓN (${origen.toUpperCase()}): ${(reg.nombre || 'Convencionista').toUpperCase()} — ${reg.club || ''}`,
        categoriaContable:
          origen === 'Pasarela BAC'
            ? 'Liquidación Pasarela Tarjeta BAC'
            : 'Inscripciones Convención Nacional',
        debito: 0,
        credito: monto,
        saldoContable: 0,
        destacado: true,
        notaAuditor: notaPartes.join(' • '),
        convencionRegistroId: reg.id
      };

      await setDoc(doc(db, "tesoreria_cuentas_movimientos", movId), JSON.parse(JSON.stringify(movimiento)), { merge: true });
    } catch (error) {
      console.error("Error registrando ingreso de convención en cuenta BAC 908326358:", error);
    }
  },

  // COMISIONES
  getComisiones: async (): Promise<Comision[]> => {
    try {
      const querySnapshot = await getDocs(collection(db, "comisiones"));
      const comisiones: Comision[] = [];
      querySnapshot.forEach((doc) => {
        comisiones.push({ id: doc.id, ...doc.data() } as Comision);
      });
      return comisiones;
    } catch (error) {
      console.error("Error getting comisiones:", error);
      return [];
    }
  },

  saveComision: async (comision: Comision): Promise<void> => {
    try {
      const { id, ...data } = comision;
      if (id) {
        const docRef = doc(db, "comisiones", id);
        await setDoc(docRef, data, { merge: true });
      } else {
        const newDocRef = doc(collection(db, "comisiones"));
        await setDoc(newDocRef, data);
      }
    } catch (error) {
      console.error("Error saving comision:", error);
      throw error;
    }
  },

  deleteComision: async (id: string): Promise<void> => {
    try {
      const docRef = doc(db, "comisiones", id);
      await deleteDoc(docRef);
    } catch (error) {
      console.error("Error deleting comision:", error);
      throw error;
    }
  },

  getMinutas: async (): Promise<MinutaComision[]> => {
    try {
      const colRef = collection(db, "minutas");
      const snapshot = await getDocs(colRef);
      const list: MinutaComision[] = [];
      snapshot.forEach(doc => {
        list.push({ id: doc.id, ...doc.data() } as MinutaComision);
      });
      return list;
    } catch (error) {
      console.error("Error fetching minutas:", error);
      throw error;
    }
  },

  saveMinuta: async (minuta: MinutaComision): Promise<void> => {
    try {
      const { id, ...data } = minuta;
      if (id) {
        const docRef = doc(db, "minutas", id);
        await setDoc(docRef, data, { merge: true });
      } else {
        const newDocRef = doc(collection(db, "minutas"));
        await setDoc(newDocRef, data);
      }
    } catch (error) {
      console.error("Error saving minuta:", error);
      throw error;
    }
  },

  deleteMinuta: async (id: string): Promise<void> => {
    try {
      const docRef = doc(db, "minutas", id);
      await deleteDoc(docRef);
    } catch (error) {
      console.error("Error deleting minuta:", error);
      throw error;
    }
  },

  // ================= AGENDA DE CONTACTOS =================
  getAgendaContactos: async (): Promise<ContactoAgenda[]> => {
    try {
      const colRef = collection(db, "agenda");
      const snapshot = await getDocs(colRef);
      const list: ContactoAgenda[] = [];
      snapshot.forEach(doc => {
        list.push({ id: doc.id, ...doc.data() } as ContactoAgenda);
      });
      // Sort alphabetically by nombre
      return list.sort((a, b) => (a.nombre || '').localeCompare(b.nombre || ''));
    } catch (error) {
      console.error("Error fetching agenda:", error);
      throw error;
    }
  },

  saveAgendaContacto: async (contacto: ContactoAgenda): Promise<void> => {
    try {
      const { id, ...data } = contacto;
      if (id) {
        const docRef = doc(db, "agenda", id);
        await setDoc(docRef, data, { merge: true });
      } else {
        const newDocRef = doc(collection(db, "agenda"));
        await setDoc(newDocRef, data);
      }
    } catch (error) {
      console.error("Error saving contacto:", error);
      throw error;
    }
  },

  deleteAgendaContacto: async (id: string): Promise<void> => {
    try {
      const docRef = doc(db, "agenda", id);
      await deleteDoc(docRef);
    } catch (error) {
      console.error("Error deleting contacto:", error);
      throw error;
    }
  },

  // ================= GALERIA =================
  uploadGaleriaImage: async (base64Data: string, filePrefix: string): Promise<string> => {
    try {
      if (!base64Data.startsWith('data:image')) {
        return base64Data;
      }
      if (isStorageQuotaExceeded) {
        return base64Data;
      }
      const uniqueName = `${filePrefix}_${Date.now()}`;
      const storageRef = ref(storage, `galeria/${uniqueName}`);
      await uploadString(storageRef, base64Data, 'data_url');
      return await getDownloadURL(storageRef);
    } catch (error: any) {
      if (error?.code === 'storage/quota-exceeded' || error?.status === 402 || error?.message?.includes('402') || error?.message?.includes('quota')) {
        isStorageQuotaExceeded = true;
      }
      console.warn("Firebase Storage no disponible para galería, utilizando almacenamiento directo optimizado:", error);
      return base64Data;
    }
  },

  getGaleriaItems: async (): Promise<GaleriaItem[]> => {
    try {
      const colRef = collection(db, "galeria");
      const snapshot = await getDocs(colRef);
      const list: GaleriaItem[] = [];
      snapshot.forEach(doc => {
        list.push({ id: doc.id, ...doc.data() } as GaleriaItem);
      });
      // Sort by descending date
      return list.sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());
    } catch (error) {
      console.error("Error fetching galeria:", error);
      throw error;
    }
  },

  saveGaleriaItem: async (item: GaleriaItem): Promise<void> => {
    try {
      const { id, ...data } = item;
      // Eliminar claves undefined para compatibilidad con Firestore
      const cleanData = Object.fromEntries(
        Object.entries(data).filter(([_, v]) => v !== undefined)
      );
      if (id) {
        const docRef = doc(db, "galeria", id);
        await setDoc(docRef, cleanData, { merge: true });
      } else {
        const newDocRef = doc(collection(db, "galeria"));
        await setDoc(newDocRef, cleanData);
      }
    } catch (error) {
      console.error("Error saving galeria item:", error);
      throw error;
    }
  },

  deleteGaleriaItem: async (id: string): Promise<void> => {
    try {
      const docRef = doc(db, "galeria", id);
      await deleteDoc(docRef);
    } catch (error) {
      console.error("Error deleting galeria item:", error);
      throw error;
    }
  },

  syncInitialGaleria: async (initialItems: GaleriaItem[]): Promise<void> => {
    try {
      const colRef = collection(db, "galeria");
      const snapshot = await getDocs(colRef);
      const existingIds = new Set(snapshot.docs.map(d => d.id));
      
      let syncedCount = 0;
      for (const item of initialItems) {
        if (!existingIds.has(item.id)) {
          await setDoc(doc(db, "galeria", item.id), item);
          syncedCount++;
        }
      }
      if (syncedCount > 0) {
        console.log(`Sincronizadas ${syncedCount} fotos de galería iniciales en Firestore.`);
      }
    } catch (error) {
      console.error("Error syncing initial galeria:", error);
    }
  },

  // ================= LIBRO DE ACTAS =================
  getActas: async (): Promise<Acta[]> => {
    try {
      const colRef = collection(db, "actas");
      const snapshot = await getDocs(colRef);
      const list: Acta[] = [];
      snapshot.forEach(doc => {
        list.push({ id: doc.id, ...doc.data() } as Acta);
      });
      // Ordenar por fecha descendente
      return list.sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
    } catch (error) {
      console.error("Error fetching actas from Firestore:", error);
      throw error;
    }
  },

  saveActa: async (acta: Acta): Promise<void> => {
    try {
      const { id, ...data } = acta;
      if (id) {
        const docRef = doc(db, "actas", id);
        const cleanData = JSON.parse(JSON.stringify(data));
        await setDoc(docRef, cleanData, { merge: true });
      } else {
        const newDocRef = doc(collection(db, "actas"));
        const cleanData = JSON.parse(JSON.stringify({ ...data, id: newDocRef.id }));
        await setDoc(newDocRef, cleanData);
      }
    } catch (error) {
      console.error("Error saving acta in Firestore:", error);
      throw error;
    }
  },

  deleteActa: async (id: string): Promise<void> => {
    try {
      const docRef = doc(db, "actas", id);
      await deleteDoc(docRef);
    } catch (error) {
      console.error("Error deleting acta from Firestore:", error);
      throw error;
    }
  },

  syncInitialActas: async (initialActas: Acta[]): Promise<void> => {
    try {
      const colRef = collection(db, "actas");
      const snapshot = await getDocs(colRef);
      if (snapshot.empty) {
        let syncedCount = 0;
        for (const acta of initialActas) {
          await setDoc(doc(db, "actas", acta.id), acta);
          syncedCount++;
        }
        if (syncedCount > 0) {
          console.log(`Sincronizadas ${syncedCount} actas iniciales en Firestore.`);
        }
      }
    } catch (error) {
      console.error("Error syncing initial actas:", error);
    }
  },

  // ================= LINEA DE TIEMPO =================
  getHitosHistoricos: async (): Promise<HitoHistorico[]> => {
    try {
      const colRef = collection(db, "linea_tiempo");
      const snapshot = await getDocs(colRef);
      const list: HitoHistorico[] = [];
      snapshot.forEach(doc => {
        list.push({ id: doc.id, ...doc.data() } as HitoHistorico);
      });
      // Ordenar por fecha o ID; como las fechas pueden ser años antiguos, ordenamos alfanuméricamente o dejaremos el frontend que ordene
      return list;
    } catch (error) {
      console.error("Error fetching hitos from Firestore:", error);
      throw error;
    }
  },

  saveHitoHistorico: async (hito: HitoHistorico): Promise<void> => {
    try {
      const { id, ...data } = hito;
      if (id) {
        const docRef = doc(db, "linea_tiempo", id);
        const cleanData = JSON.parse(JSON.stringify(data));
        await setDoc(docRef, cleanData, { merge: true });
      } else {
        const newDocRef = doc(collection(db, "linea_tiempo"));
        const cleanData = JSON.parse(JSON.stringify({ ...data, id: newDocRef.id }));
        await setDoc(newDocRef, cleanData);
      }
    } catch (error) {
      console.error("Error saving hito in Firestore:", error);
      throw error;
    }
  },

  deleteHitoHistorico: async (id: string): Promise<void> => {
    try {
      const docRef = doc(db, "linea_tiempo", id);
      await deleteDoc(docRef);
    } catch (error) {
      console.error("Error deleting hito from Firestore:", error);
      throw error;
    }
  },

  // ================= VOLUNTARIOS =================
  saveSolicitudVoluntario: async (solicitud: SolicitudVoluntario): Promise<void> => {
    try {
      const docRef = doc(db, "solicitudes_voluntarios", solicitud.id);
      const cleanData = JSON.parse(JSON.stringify(solicitud));
      await setDoc(docRef, cleanData, { merge: true });
    } catch (error) {
      console.error("Error saving volunteer request in Firestore:", error);
      throw error;
    }
  },

  getSolicitudesVoluntarios: async (): Promise<SolicitudVoluntario[]> => {
    try {
      const colRef = collection(db, "solicitudes_voluntarios");
      const snapshot = await getDocs(colRef);
      const list: SolicitudVoluntario[] = [];
      snapshot.forEach(doc => {
        list.push(doc.data() as SolicitudVoluntario);
      });
      return list.sort((a, b) => new Date(b.fechaRegistro).getTime() - new Date(a.fechaRegistro).getTime());
    } catch (error) {
      console.error("Error fetching volunteer requests from Firestore:", error);
      throw error;
    }
  },

  deleteSolicitudVoluntario: async (id: string): Promise<void> => {
    try {
      const docRef = doc(db, "solicitudes_voluntarios", id);
      await deleteDoc(docRef);
    } catch (error) {
      console.error("Error deleting volunteer request from Firestore:", error);
      throw error;
    }
  },

  // ================= CONFIRMACIÓN DE PARTICIPACIÓN (RSVP) =================
  findExistingRegistroParticipacion: async (
    actividadId: string,
    telefonoRaw: string,
    nombreRaw?: string
  ): Promise<RegistroParticipacion | null> => {
    try {
      const phoneDigits = telefonoRaw.replace(/\D/g, '').slice(-8);
      const normName = (nombreRaw || '')
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ');

      // 1. Chequeo directo por ID determinístico (rsvp_<actividadId>_<8digitos>)
      if (phoneDigits.length === 8) {
        const deterministicId = `rsvp_${actividadId}_${phoneDigits}`;
        const directSnap = await getDoc(doc(db, "registro_participaciones", deterministicId));
        if (directSnap.exists()) {
          return directSnap.data() as RegistroParticipacion;
        }
      }

      // 2. Chequeo sobre registros previos de la misma actividad (atrapa IDs legacy rsvp_<timestamp>)
      const colRef = collection(db, "registro_participaciones");
      const q = query(colRef, where("actividadId", "==", actividadId));
      const snap = await getDocs(q);
      for (const d of snap.docs) {
        const item = d.data() as RegistroParticipacion;
        const itemDigits = (item.telefono || '').replace(/\D/g, '').slice(-8);
        if (phoneDigits.length === 8 && itemDigits === phoneDigits) {
          return item;
        }
        if (normName && normName.length >= 5) {
          const itemName = (item.nombre || '')
            .trim()
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/\s+/g, ' ');
          if (itemName === normName) {
            return item;
          }
        }
      }
      return null;
    } catch (error) {
      console.error("Error checking existing RSVP:", error);
      return null;
    }
  },

  saveRegistroParticipacion: async (registro: RegistroParticipacion): Promise<void> => {
    try {
      const docRef = doc(db, "registro_participaciones", registro.id);
      const cleanData = JSON.parse(JSON.stringify(registro));
      await setDoc(docRef, cleanData, { merge: true });
    } catch (error) {
      console.error("Error saving RSVP request in Firestore:", error);
      throw error;
    }
  },

  getRegistroParticipaciones: async (): Promise<RegistroParticipacion[]> => {
    try {
      const colRef = collection(db, "registro_participaciones");
      const snapshot = await getDocs(colRef);
      const list: RegistroParticipacion[] = [];
      snapshot.forEach(doc => {
        list.push(doc.data() as RegistroParticipacion);
      });
      return list.sort((a, b) => new Date(b.fechaRegistro).getTime() - new Date(a.fechaRegistro).getTime());
    } catch (error) {
      console.error("Error fetching RSVP requests from Firestore:", error);
      throw error;
    }
  },

  deleteRegistroParticipacion: async (id: string): Promise<void> => {
    try {
      const docRef = doc(db, "registro_participaciones", id);
      await deleteDoc(docRef);
    } catch (error) {
      console.error("Error deleting RSVP request from Firestore:", error);
      throw error;
    }
  },

  // AGENDAS
  getAgendas: async (): Promise<ReunionAgenda[]> => {
    try {
      const colRef = collection(db, "agendas");
      const snapshot = await getDocs(colRef);
      const list: ReunionAgenda[] = [];
      snapshot.forEach(doc => {
        list.push({ id: doc.id, ...doc.data() } as ReunionAgenda);
      });
      return list.sort((a, b) => new Date(b.fechaCreacion).getTime() - new Date(a.fechaCreacion).getTime());
    } catch (error) {
      console.error("Error fetching agendas:", error);
      throw error;
    }
  },

  getAgendaById: async (id: string): Promise<ReunionAgenda | null> => {
    try {
      const docRef = doc(db, "agendas", id);
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        const item = { id: snap.id, ...snap.data() } as ReunionAgenda;
        try {
          safeSetItem(`club_leones_agenda_public_${id}`, JSON.stringify(item));
        } catch (e) {}
        return item;
      }
      // Fallback to cache if doc not found
      const cached = localStorage.getItem(`club_leones_agenda_public_${id}`);
      return cached ? JSON.parse(cached) : null;
    } catch (error) {
      console.error("Error fetching agenda by id:", error);
      try {
        const cached = localStorage.getItem(`club_leones_agenda_public_${id}`);
        if (cached) return JSON.parse(cached);
      } catch (e) {}
      return null;
    }
  },

  saveAgenda: async (agenda: ReunionAgenda): Promise<void> => {
    try {
      const { id, ...data } = agenda;
      let targetId = id;
      if (id) {
        const docRef = doc(db, "agendas", id);
        await setDoc(docRef, data, { merge: true });
      } else {
        const newDocRef = doc(collection(db, "agendas"));
        targetId = newDocRef.id;
        await setDoc(newDocRef, { ...data, id: newDocRef.id }, { merge: true });
      }
      try {
        const fullItem = { ...agenda, id: targetId };
        safeSetItem(`club_leones_agenda_public_${targetId}`, JSON.stringify(fullItem));
      } catch (e) {}
    } catch (error) {
      console.error("Error saving agenda:", error);
      throw error;
    }
  },

  deleteAgenda: async (id: string): Promise<void> => {
    try {
      const docRef = doc(db, "agendas", id);
      await deleteDoc(docRef);
    } catch (error) {
      console.error("Error deleting agenda:", error);
      throw error;
    }
  },

  // TAREAS COMISIONES
  getTareasComisiones: async (): Promise<TareaComision[]> => {
    try {
      const colRef = collection(db, "tareas_comisiones");
      const snapshot = await getDocs(colRef);
      const list: TareaComision[] = [];
      snapshot.forEach(doc => {
        list.push({ id: doc.id, ...doc.data() } as TareaComision);
      });
      return list;
    } catch (error) {
      console.error("Error fetching tareas comisiones:", error);
      throw error;
    }
  },

  saveTareaComision: async (tarea: TareaComision): Promise<void> => {
    try {
      const { id, ...data } = tarea;
      if (id) {
        const docRef = doc(db, "tareas_comisiones", id);
        await setDoc(docRef, data, { merge: true });
      } else {
        const newDocRef = doc(collection(db, "tareas_comisiones"));
        await setDoc(newDocRef, { ...data, id: newDocRef.id }, { merge: true });
      }
    } catch (error) {
      console.error("Error saving tarea comision:", error);
      throw error;
    }
  },

  deleteTareaComision: async (id: string): Promise<void> => {
    try {
      const docRef = doc(db, "tareas_comisiones", id);
      await deleteDoc(docRef);
    } catch (error) {
      console.error("Error deleting tarea comision:", error);
      throw error;
    }
  },

  getAsistencias: async (): Promise<Asistencia[]> => {
    try {
      const colRef = collection(db, "asistencias");
      const list: Asistencia[] = [];
      const querySnapshot = await getDocs(colRef);
      querySnapshot.forEach((doc) => {
        list.push({ id: doc.id, ...doc.data() } as Asistencia);
      });
      return list;
    } catch (error) {
      console.error("Error fetching asistencias:", error);
      return [];
    }
  },

  saveAsistenciasBatch: async (asistencias: Asistencia[]): Promise<void> => {
    try {
      const batch = writeBatch(db);
      asistencias.forEach(a => {
        const { id, ...data } = a;
        const docRef = id ? doc(db, "asistencias", id) : doc(collection(db, "asistencias"));
        batch.set(docRef, data, { merge: true });
      });
      await batch.commit();
    } catch (error) {
      console.error("Error saving asistencias batch:", error);
      throw error;
    }
  },

  getBienesInventario: async (): Promise<BienInventario[]> => {
    try {
      const colRef = collection(db, "inventario");
      const snapshot = await getDocs(colRef);
      const list: BienInventario[] = [];
      snapshot.forEach(doc => {
        list.push({ id: doc.id, ...doc.data() } as BienInventario);
      });
      return list;
    } catch (error) {
      console.error("Error fetching inventario from Firestore:", error);
      return [];
    }
  },

  saveBienInventario: async (bien: BienInventario): Promise<void> => {
    try {
      const docRef = doc(db, "inventario", bien.id);
      const cleanData = JSON.parse(JSON.stringify(bien));
      await setDoc(docRef, cleanData, { merge: true });
    } catch (error) {
      console.error("Error saving bien in Firestore:", error);
      throw error;
    }
  },

  deleteBienInventario: async (id: string): Promise<void> => {
    try {
      const docRef = doc(db, "inventario", id);
      await deleteDoc(docRef);
    } catch (error) {
      console.error("Error deleting bien from Firestore:", error);
      throw error;
    }
  },

  getCategoriasInventario: async (): Promise<CategoriaInventario[]> => {
    try {
      const colRef = collection(db, "categorias_inventario");
      const snapshot = await getDocs(colRef);
      const list: CategoriaInventario[] = [];
      snapshot.forEach(doc => {
        list.push({ id: doc.id, ...doc.data() } as CategoriaInventario);
      });
      return list;
    } catch (error) {
      console.error("Error fetching categorias from Firestore:", error);
      return [];
    }
  },

  saveCategoriaInventario: async (cat: CategoriaInventario): Promise<void> => {
    try {
      const docRef = doc(db, "categorias_inventario", cat.id);
      const cleanData = JSON.parse(JSON.stringify(cat));
      await setDoc(docRef, cleanData, { merge: true });
    } catch (error) {
      console.error("Error saving category in Firestore:", error);
      throw error;
    }
  },

  // --- CONVENCION METHODS ---
  getConvencionConfig: async (): Promise<ConvencionConfig> => {
    try {
      const docRef = doc(db, "convencion_config", "config");
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        return docSnap.data() as ConvencionConfig;
      }
      return {
        titulo: "Distrito D3 Guatemala",
        lema: "Rugiendo con fuerza, sirviendo con amor y uniendo voluntades por nuestra nación",
        fechaEvento: "2027-03-19",
        horaEvento: "08:00:00",
        fotoSede: "https://images.unsplash.com/photo-1590001155093-a3c66ab0c3ff?auto=format&fit=crop&w=800&q=80",
        fotoSedeEtiqueta: "Sede Oficial",
        fotoSedeDescripcion: "Teatro Municipal de Quetzaltenango",
        inscripcionesAbiertas: true,
        actividadesCulturales: [
          {
            id: "act_1",
            title: "Gala Folclórica y Marimba",
            description: "Una noche inolvidable celebrando la herencia musical de Guatemala con la tradicional marimba de conciertos y danzas representativas.",
            iconName: "Music",
            time: "Viernes 20 de Marzo, 19:00 hrs"
          },
          {
            id: "act_2",
            title: "Desfile Leonístico de Delegaciones",
            description: "El orgullo de lucir nuestros chalecos y estandartes en un recorrido lleno de alegría por las principales avenidas de la ciudad sede.",
            iconName: "Flag",
            time: "Sábado 21 de Marzo, 09:00 hrs"
          },
          {
            id: "act_3",
            title: "Festival del Café y Antojitos Altenses",
            description: "Degustación del auténtico café de las zonas cafetaleras y la exquisita repostería local tradicional que distingue al altiplano.",
            iconName: "Coffee",
            time: "Sábado 21 de Marzo, 16:30 hrs"
          }
        ],
        experienciasUnicas: [
          {
            id: "exp_1",
            title: "Foro de Liderazgo D3",
            desc: "Conferencias magistrales impartidas por líderes de LCI sobre el futuro del servicio humanitario y el desarrollo de nuevas habilidades de impacto comunitario.",
            badge: "Liderazgo"
          },
          {
            id: "exp_2",
            title: "Intercambio Tradicional de Pines",
            desc: "La emblemática tradición leonística donde estrechamos lazos de amistad coleccionando e intercambiando pines representativos de clubes de todo el distrito.",
            badge: "Hermandad"
          },
          {
            id: "exp_3",
            title: "Proyecto de Servicio en Vivo",
            desc: "Dejaremos una huella duradera en la comunidad anfitriona realizando una obra de servicio colectivo durante el fin de semana de la convención.",
            badge: "Servicio"
          }
        ]
      };
    } catch (error) {
      console.error("Error fetching convencion config from Firestore:", error);
      return {
        titulo: "Distrito D3 Guatemala",
        lema: "Rugiendo con fuerza, sirviendo con amor y uniendo voluntades por nuestra nación",
        fechaEvento: "2027-03-19",
        horaEvento: "08:00:00",
        fotoSede: "https://images.unsplash.com/photo-1590001155093-a3c66ab0c3ff?auto=format&fit=crop&w=800&q=80",
        fotoSedeEtiqueta: "Sede Oficial",
        fotoSedeDescripcion: "Teatro Municipal de Quetzaltenango",
        inscripcionesAbiertas: true,
        actividadesCulturales: [
          {
            id: "act_1",
            title: "Gala Folclórica y Marimba",
            description: "Una noche inolvidable celebrando la herencia musical de Guatemala con la tradicional marimba de conciertos y danzas representativas.",
            iconName: "Music",
            time: "Viernes 20 de Marzo, 19:00 hrs"
          },
          {
            id: "act_2",
            title: "Desfile Leonístico de Delegaciones",
            description: "El orgullo de lucir nuestros chalecos y estandartes en un recorrido lleno de alegría por las principales avenidas de la ciudad sede.",
            iconName: "Flag",
            time: "Sábado 21 de Marzo, 09:00 hrs"
          },
          {
            id: "act_3",
            title: "Festival del Café y Antojitos Altenses",
            description: "Degustación del auténtico café de las zonas cafetaleras y la exquisita repostería local tradicional que distingue al altiplano.",
            iconName: "Coffee",
            time: "Sábado 21 de Marzo, 16:30 hrs"
          }
        ],
        experienciasUnicas: [
          {
            id: "exp_1",
            title: "Foro de Liderazgo D3",
            desc: "Conferencias magistrales impartidas por líderes de LCI sobre el futuro del servicio humanitario y el desarrollo de nuevas habilidades de impacto comunitario.",
            badge: "Liderazgo"
          },
          {
            id: "exp_2",
            title: "Intercambio Tradicional de Pines",
            desc: "La emblemática tradición leonística donde estrechamos lazos de amistad coleccionando e intercambiando pines representativos de clubes de todo el distrito.",
            badge: "Hermandad"
          },
          {
            id: "exp_3",
            title: "Proyecto de Servicio en Vivo",
            desc: "Dejaremos una huella duradera en la comunidad anfitriona realizando una obra de servicio colectivo durante el fin de semana de la convención.",
            badge: "Servicio"
          }
        ]
      };
    }
  },

  saveConvencionConfig: async (config: ConvencionConfig): Promise<void> => {
    try {
      const docRef = doc(db, "convencion_config", "config");
      const cleanData = JSON.parse(JSON.stringify(config));
      await setDoc(docRef, cleanData, { merge: true });
    } catch (error) {
      console.error("Error saving convencion config in Firestore:", error);
      throw error;
    }
  },

  saveConvencionRegistro: async (registro: ConvencionRegistro): Promise<void> => {
    try {
      const docRef = doc(db, "convencion_registros", registro.id);
      const cleanData = JSON.parse(JSON.stringify(registro));
      await setDoc(docRef, cleanData, { merge: true });
    } catch (error) {
      console.error("Error saving convencion registration in Firestore:", error);
      throw error;
    }
  },

  getConvencionRegistros: async (): Promise<ConvencionRegistro[]> => {
    try {
      const colRef = collection(db, "convencion_registros");
      const snapshot = await getDocs(colRef);
      const list: ConvencionRegistro[] = [];
      snapshot.forEach(doc => {
        list.push(doc.data() as ConvencionRegistro);
      });
      return list.sort((a, b) => new Date(b.fechaRegistro).getTime() - new Date(a.fechaRegistro).getTime());
    } catch (error) {
      console.error("Error fetching convencion registrations from Firestore:", error);
      return [];
    }
  },

  /**
   * Suscripción en tiempo real a los registros de la convención (onSnapshot).
   * Notifica inmediatamente al navegador cada vez que se agrega, edita o elimina un registro.
   */
  subscribeConvencionRegistros: (callback: (registros: ConvencionRegistro[]) => void): (() => void) => {
    try {
      const colRef = collection(db, "convencion_registros");
      return onSnapshot(colRef, (snapshot) => {
        const list: ConvencionRegistro[] = [];
        snapshot.forEach(doc => {
          list.push(doc.data() as ConvencionRegistro);
        });
        list.sort((a, b) => new Date(b.fechaRegistro).getTime() - new Date(a.fechaRegistro).getTime());
        callback(list);
      }, (error) => {
        console.error("Error en escucha en tiempo real de registros de convención:", error);
      });
    } catch (err) {
      console.error("Error al suscribirse a registros de convención:", err);
      return () => {};
    }
  },

  getConvencionRegistroById: async (id: string): Promise<ConvencionRegistro | null> => {
    try {
      const docRef = doc(db, "convencion_registros", id);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        return docSnap.data() as ConvencionRegistro;
      }
      return null;
    } catch (error) {
      console.error("Error fetching convencion registration by id from Firestore:", error);
      return null;
    }
  },

  /**
   * Búsqueda puntual y segura de un registro por folio, correo, teléfono o DPI
   * Evita descargar toda la base de datos de inscritos en el cliente público.
   */
  searchConvencionRegistro: async (searchTerm: string): Promise<ConvencionRegistro | null> => {
    const term = searchTerm.trim();
    if (!term) return null;

    try {
      const colRef = collection(db, "convencion_registros");

      // 1. Búsqueda directa por ID de documento (folio)
      const directRef = doc(db, "convencion_registros", term);
      const directSnap = await getDoc(directRef);
      if (directSnap.exists()) {
        return directSnap.data() as ConvencionRegistro;
      }

      if (!term.startsWith('reg_')) {
        const withPrefixRef = doc(db, "convencion_registros", `reg_${term}`);
        const withPrefixSnap = await getDoc(withPrefixRef);
        if (withPrefixSnap.exists()) {
          return withPrefixSnap.data() as ConvencionRegistro;
        }
      }

      // 2. Búsqueda por correo electrónico
      if (term.includes('@')) {
        const qEmail = query(colRef, where("email", "==", term.toLowerCase()), limit(1));
        const snapEmail = await getDocs(qEmail);
        if (!snapEmail.empty) {
          return snapEmail.docs[0].data() as ConvencionRegistro;
        }
      }

      // 3. Búsqueda por número de teléfono
      const cleanDigits = term.replace(/\D/g, '');
      if (cleanDigits.length >= 8) {
        const last8 = cleanDigits.slice(-8);
        const qPhone1 = query(colRef, where("telefono", "==", `+502${last8}`), limit(1));
        const snapPhone1 = await getDocs(qPhone1);
        if (!snapPhone1.empty) {
          return snapPhone1.docs[0].data() as ConvencionRegistro;
        }

        const qPhone2 = query(colRef, where("telefono", "==", last8), limit(1));
        const snapPhone2 = await getDocs(qPhone2);
        if (!snapPhone2.empty) {
          return snapPhone2.docs[0].data() as ConvencionRegistro;
        }
      }

      // 4. Búsqueda por DPI / Documento de identificación
      if (cleanDigits.length === 13) {
        const qDpi = query(colRef, where("dpi", "==", cleanDigits), limit(1));
        const snapDpi = await getDocs(qDpi);
        if (!snapDpi.empty) {
          return snapDpi.docs[0].data() as ConvencionRegistro;
        }
      }

      // 5. Intento final de búsqueda insensitiva por email exacto si difiere en mayúsculas
      const qEmailRaw = query(colRef, where("email", "==", term), limit(1));
      const snapEmailRaw = await getDocs(qEmailRaw);
      if (!snapEmailRaw.empty) {
        return snapEmailRaw.docs[0].data() as ConvencionRegistro;
      }

      return null;
    } catch (error) {
      console.error("Error buscando registro de convención:", error);
      return null;
    }
  },

  deleteConvencionRegistro: async (id: string): Promise<void> => {
    try {
      const docRef = doc(db, "convencion_registros", id);
      await deleteDoc(docRef);
    } catch (error) {
      console.error("Error deleting convencion registration from Firestore:", error);
      throw error;
    }
  },

  updateConvencionRegistroStatus: async (id: string, estadoPago: 'Pendiente' | 'Pagado' | 'Checkout_Creado'): Promise<void> => {
    try {
      const docRef = doc(db, "convencion_registros", id);
      await updateDoc(docRef, { estadoPago });
    } catch (error) {
      console.error("Error updating convencion registration status in Firestore:", error);
      throw error;
    }
  },

  /**
   * Registra el envío de un correo o mensaje a un participante individual
   */
  registrarMensajeEnviado: async (
    registroId: string, 
    mensajeInfo: {
      canal: 'gmail' | 'telegram' | 'whatsapp';
      tipo: string;
      asunto: string;
      mensajeResumen?: string;
    }
  ): Promise<void> => {
    try {
      const docRef = doc(db, "convencion_registros", registroId);
      const now = new Date().toISOString();
      const nuevoLog: MensajeEnviadoLog = {
        id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        fecha: now,
        canal: mensajeInfo.canal,
        tipo: mensajeInfo.tipo,
        asunto: mensajeInfo.asunto,
        mensajeResumen: mensajeInfo.mensajeResumen || ''
      };

      const snap = await getDoc(docRef);
      if (snap.exists()) {
        const data = snap.data() as ConvencionRegistro;
        const mensajesActuales = data.mensajesEnviados || [];
        await updateDoc(docRef, {
          ultimoMensajeEnviado: mensajeInfo.asunto || mensajeInfo.tipo,
          ultimoTipoNotificacion: mensajeInfo.tipo,
          fechaUltimoMensaje: now,
          canalUltimoMensaje: mensajeInfo.canal,
          notificacionesEnviadas: arrayUnion(mensajeInfo.tipo),
          mensajesEnviados: [nuevoLog, ...mensajesActuales]
        });
      }
    } catch (error) {
      console.error("Error registrando mensaje enviado en Firestore:", error);
    }
  },

  /**
   * Registra el envío masivo para un lote de participantes de forma eficiente y atómica (writeBatch)
   */
  registrarMensajeMasivoEnviado: async (
    registroIds: string[],
    mensajeInfo: {
      canal: 'gmail' | 'telegram' | 'whatsapp';
      tipo: string;
      asunto: string;
      mensajeResumen?: string;
    }
  ): Promise<void> => {
    if (!registroIds || registroIds.length === 0) return;
    try {
      const now = new Date().toISOString();
      const chunkSize = 400; // Límite seguro de Firestore por batch (máx 500)
      
      for (let i = 0; i < registroIds.length; i += chunkSize) {
        const chunk = registroIds.slice(i, i + chunkSize);
        const batch = writeBatch(db);

        for (const id of chunk) {
          const docRef = doc(db, "convencion_registros", id);
          const nuevoLog: MensajeEnviadoLog = {
            id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
            fecha: now,
            canal: mensajeInfo.canal,
            tipo: mensajeInfo.tipo,
            asunto: mensajeInfo.asunto,
            mensajeResumen: mensajeInfo.mensajeResumen || ''
          };

          batch.update(docRef, {
            ultimoMensajeEnviado: mensajeInfo.asunto || mensajeInfo.tipo,
            ultimoTipoNotificacion: mensajeInfo.tipo,
            fechaUltimoMensaje: now,
            canalUltimoMensaje: mensajeInfo.canal,
            notificacionesEnviadas: arrayUnion(mensajeInfo.tipo),
            mensajesEnviados: arrayUnion(nuevoLog)
          });
        }

        await batch.commit();
      }
    } catch (error) {
      console.error("Error en registrarMensajeMasivoEnviado:", error);
    }
  },

  uploadConvencionImage: async (base64Data: string): Promise<string> => {
    try {
      if (!base64Data.startsWith('data:image')) {
        return base64Data;
      }
      if (isStorageQuotaExceeded) {
        return base64Data;
      }
      const uniqueName = `sede_convencion_${Date.now()}`;
      const storageRef = ref(storage, `galeria/${uniqueName}`);
      await uploadString(storageRef, base64Data, 'data_url');
      return await getDownloadURL(storageRef);
    } catch (error: any) {
      if (error?.code === 'storage/quota-exceeded' || error?.status === 402 || error?.message?.includes('402') || error?.message?.includes('quota')) {
        isStorageQuotaExceeded = true;
      }
      console.warn("Firebase Storage no disponible para convención, utilizando almacenamiento directo optimizado:", error);
      return base64Data;
    }
  },

  uploadReceiptImage: async (base64Data: string, socioId: string): Promise<string> => {
    try {
      if (!base64Data.startsWith('data:image')) {
        return base64Data;
      }
      if (isStorageQuotaExceeded) {
        return base64Data;
      }
      const uniqueName = `recibo_${socioId}_${Date.now()}`;
      const storageRef = ref(storage, `recibos_pagos/${uniqueName}`);
      await uploadString(storageRef, base64Data, 'data_url');
      return await getDownloadURL(storageRef);
    } catch (error: any) {
      if (error?.code === 'storage/quota-exceeded' || error?.status === 402 || error?.message?.includes('402') || error?.message?.includes('quota')) {
        isStorageQuotaExceeded = true;
      }
      console.warn("Firebase Storage no disponible para comprobante, utilizando almacenamiento directo optimizado:", error);
      return base64Data;
    }
  },

  uploadSolicitudDocumento: async (dataUrl: string, fileName: string): Promise<string> => {
    try {
      if (!dataUrl.startsWith('data:')) {
        return dataUrl;
      }
      if (isStorageQuotaExceeded) {
        return dataUrl;
      }
      const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
      const uniqueName = `doc_${Date.now()}_${safeName}`;
      const storageRef = ref(storage, `solicitudes_documentos/${uniqueName}`);
      await uploadString(storageRef, dataUrl, 'data_url');
      return await getDownloadURL(storageRef);
    } catch (error: any) {
      if (error?.code === 'storage/quota-exceeded' || error?.status === 402 || error?.message?.includes('402') || error?.message?.includes('quota')) {
        isStorageQuotaExceeded = true;
      }
      console.warn("Firebase Storage no disponible para documento adjunto, utilizando almacenamiento directo optimizado:", error);
      return dataUrl;
    }
  },

  // ================= REQUERIMIENTOS DE ACTIVIDADES =================
  getRequerimientosActividades: async (): Promise<RequerimientoActividad[]> => {
    try {
      const colRef = collection(db, "requerimientos_actividades");
      const snapshot = await getDocs(colRef);
      const list: RequerimientoActividad[] = [];
      snapshot.forEach(doc => {
        list.push({ id: doc.id, ...doc.data() } as RequerimientoActividad);
      });
      return list;
    } catch (error) {
      console.error("Error fetching requerimientos de actividades:", error);
      throw error;
    }
  },

  saveRequerimientoActividad: async (req: RequerimientoActividad): Promise<void> => {
    try {
      const { id, ...data } = req;
      if (id) {
        const docRef = doc(db, "requerimientos_actividades", id);
        await setDoc(docRef, data, { merge: true });
      } else {
        const newDocRef = doc(collection(db, "requerimientos_actividades"));
        await setDoc(newDocRef, data);
      }
    } catch (error) {
      console.error("Error saving requerimiento de actividad:", error);
      throw error;
    }
  },

  deleteRequerimientoActividad: async (id: string): Promise<void> => {
    try {
      const docRef = doc(db, "requerimientos_actividades", id);
      await deleteDoc(docRef);
    } catch (error) {
      console.error("Error deleting requerimiento de actividad:", error);
      throw error;
    }
  },

  getRequerimientoActividadById: async (id: string): Promise<RequerimientoActividad | null> => {
    try {
      const docRef = doc(db, "requerimientos_actividades", id);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        return { id: docSnap.id, ...docSnap.data() } as RequerimientoActividad;
      }
      return null;
    } catch (error) {
      console.error("Error fetching requerimiento de actividad by id:", error);
      throw error;
    }
  },

  syncInitialRequerimientos: async (initialList: RequerimientoActividad[]): Promise<void> => {
    try {
      const colRef = collection(db, "requerimientos_actividades");
      const snapshot = await getDocs(colRef);
      if (snapshot.empty) {
        const batch = writeBatch(db);
        initialList.forEach(item => {
          const newDocRef = doc(colRef);
          const { id, ...data } = item;
          batch.set(newDocRef, data);
        });
        await batch.commit();
        console.log("Mock requerimientos synchronized to Firestore successfully.");
      }
    } catch (error) {
      console.error("Error syncing initial requerimientos:", error);
    }
  },

  // --- CONTROL DE NEVERA / BAR LIONÍSTICO ---
  getNeveraInventario: async (): Promise<NeveraProducto[]> => {
    try {
      const colRef = collection(db, "nevera_inventario");
      const snapshot = await getDocs(colRef);
      if (snapshot.empty) {
        return MOCK_NEVERA_CATALOG;
      }
      return snapshot.docs.map(d => ({ id: d.id, ...d.data() } as NeveraProducto));
    } catch (error: any) {
      if (error?.code === 'permission-denied') {
        console.warn("Reglas de Firestore no desplegadas para nevera_inventario; usando catálogo por defecto.");
      } else {
        console.error("Error fetching nevera inventario:", error);
      }
      return MOCK_NEVERA_CATALOG;
    }
  },

  saveNeveraProducto: async (producto: NeveraProducto): Promise<void> => {
    try {
      const colRef = collection(db, "nevera_inventario");
      const docRef = producto.id ? doc(colRef, producto.id) : doc(colRef);
      const dataToSave = { ...producto, id: docRef.id };
      await setDoc(docRef, dataToSave, { merge: true });
    } catch (error) {
      console.error("Error saving nevera producto:", error);
      throw error;
    }
  },

  deleteNeveraProducto: async (id: string): Promise<void> => {
    try {
      await deleteDoc(doc(db, "nevera_inventario", id));
    } catch (error) {
      console.error("Error deleting nevera producto:", error);
      throw error;
    }
  },

  syncInitialNeveraCatalog: async (): Promise<void> => {
    try {
      const colRef = collection(db, "nevera_inventario");
      const snapshot = await getDocs(colRef);
      const existingIds = new Set(snapshot.docs.map(d => d.id));
      for (const item of MOCK_NEVERA_CATALOG) {
        if (!existingIds.has(item.id)) {
          await setDoc(doc(colRef, item.id), item);
        }
      }
    } catch (error: any) {
      if (error?.code === 'permission-denied') {
        console.warn("Reglas de Firestore no desplegadas para sincronización de nunca catálogo; omitiendo.");
      } else {
        console.error("Error syncing initial nevera catalog:", error);
      }
    }
  },

  getNeveraConsumos: async (): Promise<NeveraConsumo[]> => {
    try {
      const colRef = collection(db, "nevera_consumos");
      const snapshot = await getDocs(colRef);
      const items = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as NeveraConsumo));
      return items.sort((a, b) => new Date(b.fechaConsumo).getTime() - new Date(a.fechaConsumo).getTime());
    } catch (error: any) {
      if (error?.code === 'permission-denied') {
        console.warn("Reglas de Firestore no desplegadas para nevera_consumos; retornando lista vacía.");
      } else {
        console.error("Error fetching nevera consumos:", error);
      }
      return [];
    }
  },

  registrarConsumoNevera: async (consumo: Omit<NeveraConsumo, 'id'>): Promise<string> => {
    try {
      // 1. Create consumption doc
      const consumosColRef = collection(db, "nevera_consumos");
      const consumoDocRef = doc(consumosColRef);
      const nuevoConsumo: NeveraConsumo = {
        ...consumo,
        id: consumoDocRef.id
      };
      await setDoc(consumoDocRef, nuevoConsumo);

      // 2. Deduct inventory stock for each item consumed
      const batch = writeBatch(db);
      for (const item of consumo.items) {
        const prodRef = doc(db, "nevera_inventario", item.productoId);
        const prodSnap = await getDoc(prodRef);
        if (prodSnap.exists()) {
          const currentStock = prodSnap.data().stockActual || 0;
          const newStock = Math.max(0, currentStock - item.cantidad);
          batch.update(prodRef, { stockActual: newStock });
        }
      }
      await batch.commit();

      // 3. If method is 'cargo_cuenta', update socio's pending balance
      if (consumo.metodoPago === 'cargo_cuenta') {
        const cuentaRef = doc(db, "nevera_cuentas", consumo.socioId);
        const cuentaSnap = await getDoc(cuentaRef);
        let currentSaldo = 0;
        if (cuentaSnap.exists()) {
          currentSaldo = cuentaSnap.data().saldoPendiente || 0;
        }
        await setDoc(cuentaRef, {
          socioId: consumo.socioId,
          socioNombre: consumo.socioNombre,
          saldoPendiente: currentSaldo + consumo.montoTotal,
          ultimoConsumoFecha: consumo.fechaConsumo
        }, { merge: true });
      }

      return consumoDocRef.id;
    } catch (error) {
      console.error("Error registering nevera consumo:", error);
      throw error;
    }
  },

  getNeveraCuentasSocios: async (): Promise<NeveraSaldoSocio[]> => {
    try {
      const colRef = collection(db, "nevera_cuentas");
      const snapshot = await getDocs(colRef);
      return snapshot.docs.map(d => ({ socioId: d.id, ...d.data() } as NeveraSaldoSocio));
    } catch (error: any) {
      if (error?.code === 'permission-denied') {
        console.warn("Reglas de Firestore no desplegadas para nevera_cuentas; retornando lista vacía.");
      } else {
        console.error("Error fetching nevera cuentas:", error);
      }
      return [];
    }
  },

  registrarAbonoNevera: async (socioId: string, socioNombre: string, abono: NeveraCuentaAbono): Promise<void> => {
    try {
      const cuentaRef = doc(db, "nevera_cuentas", socioId);
      const cuentaSnap = await getDoc(cuentaRef);
      let currentSaldo = 0;
      let existingAbonos: NeveraCuentaAbono[] = [];
      if (cuentaSnap.exists()) {
        const data = cuentaSnap.data();
        currentSaldo = data.saldoPendiente || 0;
        existingAbonos = data.abonos || [];
      }
      const nuevoSaldo = Math.max(0, currentSaldo - abono.monto);
      await setDoc(cuentaRef, {
        socioId,
        socioNombre,
        saldoPendiente: nuevoSaldo,
        abonos: [abono, ...existingAbonos]
      }, { merge: true });
    } catch (error) {
      console.error("Error registering nevera abono:", error);
      throw error;
    }
  },
};

