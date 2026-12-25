import React, { useState, useEffect, useRef } from 'react';
import { useConfirm } from '../../components/ConfirmProvider';
import ProfilePhotoCropperModal from '../../components/ProfilePhotoCropperModal';
import { 
  Save, 
  Users, 
  Settings, 
  Download, 
  Search, 
  Sparkles, 
  Clock, 
  Image as ImageIcon, 
  FileText, 
  CheckCircle,
  AlertCircle,
  Loader2,
  UploadCloud,
  Plus,
  Edit2,
  Trash2,
  X,
  Music,
  Flag,
  Coffee,
  Award,
  Calendar,
  Compass,
  ChevronRight,
  Eye,
  EyeOff,
  Crop,
  Mail,
  Send,
  Handshake,
  Wand2,
  CreditCard,
  Phone,
  MessageCircle,
  QrCode,
  Share2,
  Copy,
  ExternalLink,
  Check,
  History,
  CheckSquare,
  Square,
  Filter,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Info,
  BarChart3,
  TrendingUp,
  PieChart,
  Target,
  ArrowUpDown,
  LayoutList,
  LayoutGrid,
  SlidersHorizontal
} from 'lucide-react';
import QRCode from 'qrcode';
import { firebaseService } from '../../services/firebaseService';
import { telegramService } from '../../services/telegramService';
import { gmailService, TipoCorreoConvencion, DEFAULT_GMAIL_SENDER, DEFAULT_GOOGLE_SCRIPT_URL } from '../../services/gmailService';
import { compressImageFile, validateImageFile, removeDarkBackgroundFromDataUrl } from '../../utils/imageCompressor';
import { ConvencionConfig, ConvencionRegistro, ConvencionActividad, ConvencionExperiencia, ConvencionAlianza, MensajeEnviadoLog } from '../../types';
import { ALIANZAS_CONVENCION } from '../Convencion';

// Map of icons for selection
const ICON_OPTIONS = [
  { name: 'Music', label: 'Música/Marimba', Icon: Music },
  { name: 'Flag', label: 'Bandera/Desfile', Icon: Flag },
  { name: 'Coffee', label: 'Café/Gastronomía', Icon: Coffee },
  { name: 'Award', label: 'Trofeo/Logro', Icon: Award },
  { name: 'Sparkles', label: 'Destellos/Especial', Icon: Sparkles },
  { name: 'Clock', label: 'Reloj/Tiempo', Icon: Clock },
  { name: 'Users', label: 'Usuarios/Hermandad', Icon: Users }
];

const DEFAULT_ALIANZAS: ConvencionAlianza[] = ALIANZAS_CONVENCION;

export interface NotificacionItemCatalogo {
  tipo: TipoCorreoConvencion;
  label: string;
  shortLabel: string;
  badgeColor: string;
  borderColor: string;
  textColor: string;
  isRelevant: (reg: ConvencionRegistro) => boolean;
}

export const NOTIFICACIONES_CONVENCION: NotificacionItemCatalogo[] = [
  {
    tipo: 'pre_registro',
    label: 'Pre-Inscripción',
    shortLabel: 'Pre-Inscrip.',
    badgeColor: 'bg-emerald-50',
    borderColor: 'border-emerald-300',
    textColor: 'text-emerald-800',
    isRelevant: () => true
  },
  {
    tipo: 'recordatorio_pago',
    label: 'Recordatorio Pago',
    shortLabel: 'Rec. Pago',
    badgeColor: 'bg-amber-50',
    borderColor: 'border-amber-300',
    textColor: 'text-amber-800',
    isRelevant: (reg) => (reg.estadoPago || '').toLowerCase() !== 'pagado'
  },
  {
    tipo: 'pago_confirmado',
    label: 'Boleto QR / Pago',
    shortLabel: 'Boleto QR',
    badgeColor: 'bg-blue-50',
    borderColor: 'border-blue-300',
    textColor: 'text-blue-800',
    isRelevant: (reg) => (reg.estadoPago || '').toLowerCase() === 'pagado'
  },
  {
    tipo: 'info_sedes_hospedaje',
    label: 'Hoteles y Sedes',
    shortLabel: 'Hoteles',
    badgeColor: 'bg-purple-50',
    borderColor: 'border-purple-300',
    textColor: 'text-purple-800',
    isRelevant: () => true
  }
];

export const getNotificacionesDetalle = (reg: ConvencionRegistro) => {
  const sentSet = new Set<string>(reg.notificacionesEnviadas || []);
  if (reg.mensajesEnviados) {
    reg.mensajesEnviados.forEach(m => {
      if (m.tipo) sentSet.add(m.tipo);
    });
  }
  // Fallback seguro: si tiene ultimoMensajeEnviado y el set está vacío, asumimos pre_registro
  if (reg.ultimoMensajeEnviado && sentSet.size === 0) {
    sentSet.add('pre_registro');
  }

  const enviadas: NotificacionItemCatalogo[] = [];
  const pendientes: NotificacionItemCatalogo[] = [];

  NOTIFICACIONES_CONVENCION.forEach(item => {
    if (sentSet.has(item.tipo)) {
      enviadas.push(item);
    } else if (item.isRelevant(reg)) {
      pendientes.push(item);
    }
  });

  return {
    enviadas,
    pendientes,
    hasSent: (tipo: string) => sentSet.has(tipo),
    totalEnviados: sentSet.size
  };
};

export function AdminConvencion() {
  const { confirm } = useConfirm();
  const [activeSubTab, setActiveSubTab] = useState<'difusion' | 'registros' | 'proyecciones' | 'config'>(() => {
    const saved = sessionStorage.getItem('admin_convencion_subtab');
    if (saved && ['difusion', 'registros', 'proyecciones', 'config'].includes(saved)) {
      return saved as any;
    }
    return 'registros';
  });
  useEffect(() => {
    sessionStorage.setItem('admin_convencion_subtab', activeSubTab);
  }, [activeSubTab]);
  const [activeConfigTab, setActiveConfigTab] = useState<'general' | 'actividades' | 'experiencias' | 'alianzas'>('general');
  
  // Mass Broadcast State
  const [broadcastChannelTab, setBroadcastChannelTab] = useState<'email' | 'telegram'>('email');
  const [telegramBroadcastMode, setTelegramBroadcastMode] = useState<'canal' | 'dm'>('canal');
  const [broadcastTemplateTipo, setBroadcastTemplateTipo] = useState<TipoCorreoConvencion>('recordatorio_pago');
  const [broadcastSubject, setBroadcastSubject] = useState('⏳ Recordatorio: Completa tu Pago para la LXXV Convención Nacional');
  const [broadcastBody, setBroadcastBody] = useState('');
  const [isBroadcastBodyCustomized, setIsBroadcastBodyCustomized] = useState(false);
  const [isSendingTestBroadcast, setIsSendingTestBroadcast] = useState(false);
  const [broadcastTelegramMsg, setBroadcastTelegramMsg] = useState('');
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [channelFilter, setChannelFilter] = useState<'todos' | 'telegram_activo' | 'telegram_pendiente' | 'email' | 'pagados' | 'pendientes' | 'falta_recordatorio' | 'falta_confirmacion' | 'club_xela'>('todos');
  const [registrosPage, setRegistrosPage] = useState(1);
  const REGISTROS_PER_PAGE = 20;
  const [broadcastRecipientFilter, setBroadcastRecipientFilter] = useState<'todos' | 'pagados' | 'pendientes' | 'sin_este_comunicado' | 'sin_notificar' | 'notificados' | 'telegram_activo' | 'email'>('pendientes');
  const [broadcastSelectedIds, setBroadcastSelectedIds] = useState<string[]>([]);
  const [broadcastRecipientSearch, setBroadcastRecipientSearch] = useState<string>('');
  const [customTelegramDestination, setCustomTelegramDestination] = useState<string>('');
  const [showBroadcastTemplatePreview, setShowBroadcastTemplatePreview] = useState<boolean>(false);
  const [historialModalRegistro, setHistorialModalRegistro] = useState<ConvencionRegistro | null>(null);
  
  // Control de orden cronológico, ordenamiento y modo de visualización
  const [sortOrder, setSortOrder] = useState<'antiguos' | 'recientes' | 'nombre' | 'club' | 'pago'>('antiguos');
  const [viewMode, setViewMode] = useState<'tabla' | 'tarjetas'>('tabla');
  const [broadcastSortOrder, setBroadcastSortOrder] = useState<'antiguos' | 'recientes' | 'nombre' | 'club'>('antiguos');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  
  // Opciones avanzadas de Difusión Masiva (Progreso en tiempo real, deduplicación y vista previa de destinatario)
  const [broadcastProgress, setBroadcastProgress] = useState<{
    current: number;
    total: number;
    email: string;
    nombre: string;
    porcentaje: number;
  } | null>(null);
  const [deduplicateEmails, setDeduplicateEmails] = useState<boolean>(true);
  const [previewSampleRegistro, setPreviewSampleRegistro] = useState<ConvencionRegistro | null>(null);

  const [config, setConfig] = useState<ConvencionConfig>({
    titulo: '',
    lema: '',
    fechaEvento: '',
    fechaEventoTexto: '',
    horaEvento: '',
    fotoSede: '',
    fotoSedeEtiqueta: '',
    fotoSedeDescripcion: '',
    inscripcionesAbiertas: true,
    actividadesCulturales: [],
    experienciasUnicas: [],
    alianzas: []
  });
  
  const [registros, setRegistros] = useState<ConvencionRegistro[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Image Upload States
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Header Background Image Upload States
  const [headerBgFile, setHeaderBgFile] = useState<File | null>(null);
  const [headerBgPreview, setHeaderBgPreview] = useState<string>('');
  const headerBgFileInputRef = useRef<HTMLInputElement>(null);

  // Modals States
  const [isActividadModalOpen, setIsActividadModalOpen] = useState(false);
  const [editingActividad, setEditingActividad] = useState<ConvencionActividad | null>(null);
  const [actividadForm, setActividadForm] = useState({
    title: '',
    description: '',
    time: '',
    iconName: 'Music'
  });

  const [isExperienciaModalOpen, setIsExperienciaModalOpen] = useState(false);
  const [editingExperiencia, setEditingExperiencia] = useState<ConvencionExperiencia | null>(null);
  const [experienciaForm, setExperienciaForm] = useState({
    title: '',
    desc: '',
    badge: 'Liderazgo'
  });

  // Alianzas / Patrocinadores Modal States
  const [isAlianzaModalOpen, setIsAlianzaModalOpen] = useState(false);
  const [editingAlianza, setEditingAlianza] = useState<ConvencionAlianza | null>(null);
  const [alianzaFilter, setAlianzaFilter] = useState<'todos' | 'visibles' | 'ocultos'>('todos');
  const [alianzaCropSrc, setAlianzaCropSrc] = useState<string | null>(null);
  const [alianzaForm, setAlianzaForm] = useState({
    name: '',
    category: '',
    badge: 'Oficial',
    icon: '🦁',
    logoUrl: '',
    oculto: false
  });

  // Palabras Clave de Descuento (Cupones)
  const [newDiscountCode, setNewDiscountCode] = useState('');
  const [newDiscountType, setNewDiscountType] = useState<'porcentaje' | 'monto'>('porcentaje');
  const [newDiscountValue, setNewDiscountValue] = useState('10');
  const [newDiscountDesc, setNewDiscountDesc] = useState('');

  const handleAddDiscountCode = async () => {
    const cleanCode = newDiscountCode.trim().toUpperCase();
    const valNum = parseFloat(newDiscountValue);
    if (!cleanCode || isNaN(valNum) || valNum <= 0) {
      setErrorMsg('Ingresa una palabra clave y un valor de descuento mayor a 0.');
      return;
    }
    if (newDiscountType === 'porcentaje' && valNum > 100) {
      setErrorMsg('El porcentaje de descuento no puede ser mayor al 100%.');
      return;
    }
    const existing = config.codigosDescuento || [];
    if (existing.some(c => c.codigo.toUpperCase() === cleanCode)) {
      setErrorMsg(`La palabra clave "${cleanCode}" ya existe.`);
      return;
    }
    const updatedList = [
      ...existing,
      {
        id: `desc_${Date.now()}`,
        codigo: cleanCode,
        tipo: newDiscountType,
        valor: valNum,
        descripcion: newDiscountDesc.trim() || (newDiscountType === 'porcentaje' ? `${valNum}% de descuento` : `Q.${valNum} de descuento`),
        activo: true
      }
    ];
    const updatedConfig = { ...config, codigosDescuento: updatedList };
    setConfig(updatedConfig);
    setNewDiscountCode('');
    setNewDiscountValue('10');
    setNewDiscountDesc('');
    setErrorMsg(null);
    try {
      await firebaseService.saveConvencionConfig(updatedConfig);
      setSuccessMsg(`Palabra clave "${cleanCode}" creada y activada en el formulario de Convención.`);
    } catch (e) {
      console.error('Error guardando código de descuento:', e);
    }
  };

  const handleToggleDiscountCode = async (id: string) => {
    const updatedList = (config.codigosDescuento || []).map(c =>
      c.id === id ? { ...c, activo: !c.activo } : c
    );
    const updatedConfig = { ...config, codigosDescuento: updatedList };
    setConfig(updatedConfig);
    try {
      await firebaseService.saveConvencionConfig(updatedConfig);
    } catch (e) {
      console.error('Error actualizando estado del código:', e);
    }
  };

  const handleDeleteDiscountCode = async (id: string) => {
    const updatedList = (config.codigosDescuento || []).filter(c => c.id !== id);
    const updatedConfig = { ...config, codigosDescuento: updatedList };
    setConfig(updatedConfig);
    try {
      await firebaseService.saveConvencionConfig(updatedConfig);
    } catch (e) {
      console.error('Error eliminando código de descuento:', e);
    }
  };
  const [alianzaLogoFile, setAlianzaLogoFile] = useState<File | null>(null);
  const [alianzaLogoPreview, setAlianzaLogoPreview] = useState<string>('');

  // Modal de Entrada QR Oficial
  const [qrModalRegistro, setQrModalRegistro] = useState<ConvencionRegistro | null>(null);
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>('');
  const [isCopiedQr, setIsCopiedQr] = useState(false);

  // Modal de Envío por Gmail
  const [emailModalRegistro, setEmailModalRegistro] = useState<ConvencionRegistro | null>(null);
  const [emailTipo, setEmailTipo] = useState<TipoCorreoConvencion>('pago_confirmado');
  const [emailSubject, setEmailSubject] = useState<string>('');
  const [emailBody, setEmailBody] = useState<string>('');
  const [isSendingEmail, setIsSendingEmail] = useState<boolean>(false);
  const [isTestingGmail, setIsTestingGmail] = useState<boolean>(false);
  const [isTestingTelegram, setIsTestingTelegram] = useState<boolean>(false);
  const [isSendingCorteTelegram, setIsSendingCorteTelegram] = useState<boolean>(false);
  const [showScriptGuideModal, setShowScriptGuideModal] = useState<boolean>(false);
  const [isCopiedScriptCode, setIsCopiedScriptCode] = useState<boolean>(false);

  const handleOpenEmailModal = (reg: ConvencionRegistro, tipo: TipoCorreoConvencion = 'pago_confirmado') => {
    setEmailModalRegistro(reg);
    setEmailTipo(tipo);
    const tmpl = gmailService.generateTemplate(tipo, reg);
    setEmailSubject(tmpl.asunto);
    setEmailBody(tmpl.cuerpoTexto);
  };

  const handleEmailTipoChange = (nuevoTipo: TipoCorreoConvencion) => {
    setEmailTipo(nuevoTipo);
    if (emailModalRegistro) {
      const tmpl = gmailService.generateTemplate(nuevoTipo, emailModalRegistro);
      setEmailSubject(tmpl.asunto);
      setEmailBody(tmpl.cuerpoTexto);
    }
  };

  const handleSendSingleEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailModalRegistro) return;
    setIsSendingEmail(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const ok = await gmailService.sendRegistrationEmail(
        emailModalRegistro,
        emailTipo,
        { customSubject: emailSubject, customBody: emailBody },
        config.googleScriptUrl
      );
      if (ok) {
        // Registrar log en Firestore para el participante
        await firebaseService.registrarMensajeEnviado(emailModalRegistro.id, {
          canal: 'gmail',
          tipo: emailTipo,
          asunto: emailSubject,
          mensajeResumen: emailBody.substring(0, 150)
        });

        setSuccessMsg(`¡Correo enviado con éxito a ${emailModalRegistro.email}!`);
        setEmailModalRegistro(null);
        setTimeout(() => setSuccessMsg(''), 4000);
      } else {
        setErrorMsg(`No se pudo enviar el correo a ${emailModalRegistro.email}.`);
      }
    } catch (err) {
      setErrorMsg("Ocurrió un error al enviar el correo.");
    } finally {
      setIsSendingEmail(false);
    }
  };

  const handleTestGmailConnection = async () => {
    setIsTestingGmail(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const health = await gmailService.checkScriptHealth(config.googleScriptUrl);
      if (!health.ok) {
        setErrorMsg(health.message);
        setShowScriptGuideModal(true);
        setIsTestingGmail(false);
        return;
      }
      const res = await gmailService.sendTestEmail(DEFAULT_GMAIL_SENDER, config.googleScriptUrl);
      if (res.ok) {
        setSuccessMsg(`¡Correo de prueba enviado con éxito a ${DEFAULT_GMAIL_SENDER}!`);
        setTimeout(() => setSuccessMsg(''), 4000);
      } else {
        setErrorMsg(res.message || 'No se pudo enviar el correo de prueba.');
      }
    } catch (e: any) {
      setErrorMsg('Error al conectar con el Webhook de Google Apps Script: ' + (e.message || ''));
    } finally {
      setIsTestingGmail(false);
    }
  };

  const handleTestTelegramConnection = async () => {
    setIsTestingTelegram(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const ok = await telegramService.sendMessage(
        config.telegramBotToken || undefined,
        config.telegramChatId || '',
        `🧪 <b>Prueba de Conexión — Convención D-3</b>\n\nEl bot <b>@ConvencionLeonesbot</b> está conectado correctamente.\n<i>${new Date().toLocaleString('es-GT')}</i>`
      );
      if (ok) {
        setSuccessMsg(`¡Mensaje de prueba enviado al chat de Telegram (${config.telegramChatId || 'Oficial'})!`);
        setTimeout(() => setSuccessMsg(''), 4000);
      } else {
        setErrorMsg('No se pudo enviar la prueba de Telegram. Verifica el Chat ID y que el bot sea administrador o esté iniciado.');
      }
    } catch (e: any) {
      setErrorMsg('Error probando Telegram: ' + (e.message || ''));
    } finally {
      setIsTestingTelegram(false);
    }
  };

  const handleSendCorteTelegram = async () => {
    setIsSendingCorteTelegram(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const ok = await telegramService.notifyCorteDiarioConvencion(
        registros,
        config.aforoMeta || 300,
        config.telegramBotToken || undefined,
        config.telegramChatId || ''
      );
      if (ok) {
        setSuccessMsg('¡Corte ejecutivo enviado al grupo de Telegram del comité!');
        setTimeout(() => setSuccessMsg(''), 4000);
      } else {
        setErrorMsg('No se pudo enviar el corte a Telegram.');
      }
    } catch {
      setErrorMsg('Error enviando el corte a Telegram.');
    } finally {
      setIsSendingCorteTelegram(false);
    }
  };

  const getCleanPhone = (phone?: string) => {
    const digits = (phone || '').replace(/\D/g, '');
    if (digits.length === 8) return `502${digits}`;
    if (digits.startsWith('502') && digits.length === 11) return digits;
    return digits;
  };

  const getWhatsAppMessage = (reg: ConvencionRegistro) => {
    const isPagado = reg.estadoPago === 'Pagado';
    if (isPagado) {
      return `¡Hola Compañero(a) León ${reg.nombre}! 🦁 Le saluda el Comité Organizador de la LXXV Convención Nacional Club de Leones Quetzaltenango 2027.

Le confirmamos que su inscripción oficial está VALIDADA Y CONFIRMADA (Pagado) ✅.

📌 Folio Oficial: ${reg.id}
🏛️ Club: ${reg.club}
🏷️ Paquete: ${reg.paquete || 'General'}
💰 Monto: Q.${(reg.montoPagar || 0).toLocaleString()}.00

Su entrada y código QR de acceso oficial han sido generados exitosamente. ¡Nos vemos en Xela para rugir juntos con fuerza y hermandad!`;
    } else {
      return `¡Hola Compañero(a) León ${reg.nombre}! 🦁 Le saluda el Comité Organizador de la LXXV Convención Nacional Club de Leones Quetzaltenango 2027.

Hemos recibido su pre-registro oficial con los siguientes datos:
📌 Folio Oficial: ${reg.id}
🏛️ Club: ${reg.club}
🏷️ Paquete: ${reg.paquete || 'General'}
💰 Total a Pagar: Q.${(reg.montoPagar || 0).toLocaleString()}.00
⏳ Estado actual: ${reg.estadoPago || 'Pendiente de Pago'}

Quedamos a su entera disposición para apoyarle. Puede completar su pago directamente SIN volver a llenar el formulario en su enlace personal:
👉 https://clubdeleonesquetzaltenango.org/#/convencion?pagar=${reg.id}

O mediante depósito/transferencia a BAC Credomatic Cuenta Monetaria 908326358 a nombre de Club de Leones Quetzaltenango. ¿En qué podemos servirle?`;
    }
  };

  const handleOpenQrModal = async (reg: ConvencionRegistro) => {
    setQrModalRegistro(reg);
    setIsCopiedQr(false);
    try {
      const qrPayload = `https://clubdeleonesquetzaltenango.org/#/pase/${encodeURIComponent(reg.id)}`;
      const dataUrl = await QRCode.toDataURL(qrPayload, {
        width: 320,
        margin: 2,
        color: {
          dark: '#0c1a38',
          light: '#ffffff'
        }
      });
      setQrCodeDataUrl(dataUrl);
    } catch (err) {
      console.error("Error al generar código QR:", err);
    }
  };

  const handleCopyTicketDetails = () => {
    if (!qrModalRegistro) return;
    const text = `🎟️ ENTRADA OFICIAL • LXXV CONVENCIÓN NACIONAL CLUB DE LEONES
Folio: ${qrModalRegistro.id}
Participante: ${qrModalRegistro.nombre}
Club: ${qrModalRegistro.club} (${qrModalRegistro.cargo} • ${qrModalRegistro.distrito})
Paquete: ${qrModalRegistro.paquete || 'General'}
Total: Q.${(qrModalRegistro.montoPagar || 0).toLocaleString()}.00
Estado: ${qrModalRegistro.estadoPago || 'Pendiente'}
Fecha de Registro: ${new Date(qrModalRegistro.fechaRegistro).toLocaleDateString('es-GT')}
Pase Digital QR: https://clubdeleonesquetzaltenango.org/#/pase/${encodeURIComponent(qrModalRegistro.id)}`;
    navigator.clipboard.writeText(text);
    setIsCopiedQr(true);
    setTimeout(() => setIsCopiedQr(false), 2500);
  };

  useEffect(() => {
    let isMounted = true;
    const loadData = async () => {
      setLoading(true);
      try {
        const dbConfig = await firebaseService.getConvencionConfig();
        if (!isMounted) return;
        const isLegacyAlianzas = !dbConfig.alianzas || 
          dbConfig.alianzas.length < 10 || 
          dbConfig.alianzas.some(a => a.name === 'Lluvia de Ideas Editorial' || a.id === 'alianza-1');
        const finalAlianzas = isLegacyAlianzas ? DEFAULT_ALIANZAS : dbConfig.alianzas;

        setConfig({
          ...dbConfig,
          alianzas: finalAlianzas,
          inscripcionesAbiertas: dbConfig.inscripcionesAbiertas !== undefined ? dbConfig.inscripcionesAbiertas : true,
          fotoSedeEtiqueta: dbConfig.fotoSedeEtiqueta || 'Sede Oficial',
          fotoSedeDescripcion: dbConfig.fotoSedeDescripcion || 'Teatro Municipal de Quetzaltenango',
          headerBgOverlayOpacity: dbConfig.headerBgOverlayOpacity !== undefined ? dbConfig.headerBgOverlayOpacity : 75,
          tarifaBase: dbConfig.tarifaBase !== undefined ? dbConfig.tarifaBase : 650,
          aforoMeta: dbConfig.aforoMeta !== undefined ? dbConfig.aforoMeta : 300,
          cuentaBancariaBanrural: (!dbConfig.cuentaBancariaBanrural || dbConfig.cuentaBancariaBanrural === '3827008588') ? '908326358' : dbConfig.cuentaBancariaBanrural,
          nombreCuentaBancaria: dbConfig.nombreCuentaBancaria || 'Club de Leones Quetzaltenango',
          bancoNombre: (!dbConfig.bancoNombre || dbConfig.bancoNombre.toLowerCase().includes('banrural')) ? 'BAC Credomatic Monetaria' : dbConfig.bancoNombre,
          codigosDescuento: Array.isArray(dbConfig.codigosDescuento)
            ? dbConfig.codigosDescuento
            : [{ id: 'default-xela', codigo: 'LEONESXELA', tipo: 'porcentaje', valor: 10, descripcion: 'Descuento especial Club Anfitrión', activo: true }],
          actividadesCulturales: dbConfig.actividadesCulturales || [],
          experienciasUnicas: dbConfig.experienciasUnicas || []
        });
        setImagePreview(dbConfig.fotoSede);
        setHeaderBgPreview(dbConfig.headerBgUrl || '');
      } catch (error) {
        if (!isMounted) return;
        console.error("Error al cargar datos de convención:", error);
        setErrorMsg("Hubo un error al conectar con la base de datos.");
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    loadData();

    // Suscripción en tiempo real (onSnapshot): cualquier nuevo registro o cambio
    // se refleja inmediatamente en el navegador sin recargar la página
    const unsubscribeRegistros = firebaseService.subscribeConvencionRegistros((liveRegistros) => {
      if (!isMounted) return;
      setRegistros(liveRegistros);
    });

    return () => { 
      isMounted = false;
      unsubscribeRegistros();
    };
  }, []);

  // Prevenir cierre accidental de pestaña durante una difusión en curso
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isBroadcasting) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isBroadcasting]);

  const handleConfigChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setConfig(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleToggleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, checked } = e.target;
    setConfig(prev => ({
      ...prev,
      [name]: checked
    }));
  };

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const validation = validateImageFile(file);
      if (!validation.valid) {
        setErrorMsg(validation.error || "Archivo de imagen inválido");
        return;
      }
      setImageFile(file);
      const reader = new FileReader();
      reader.onload = (ev) => {
        setImagePreview(ev.target?.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleHeaderBgChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const validation = validateImageFile(file);
      if (!validation.valid) {
        setErrorMsg(validation.error || "Archivo de imagen de encabezado inválido");
        return;
      }
      setHeaderBgFile(file);
      const reader = new FileReader();
      reader.onload = (ev) => {
        setHeaderBgPreview(ev.target?.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleRemoveHeaderBg = () => {
    setHeaderBgFile(null);
    setHeaderBgPreview('');
    setConfig(prev => ({
      ...prev,
      headerBgUrl: ''
    }));
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSuccessMsg('');
    setErrorMsg('');
    try {
      let finalUrl = config.fotoSede;
      let finalHeaderBgUrl = config.headerBgUrl || '';

      // Upload new sede image if selected
      if (imageFile) {
        const compressedBase64 = await compressImageFile(imageFile, 800, 800, 0.7);
        finalUrl = await firebaseService.uploadConvencionImage(compressedBase64);
      }

      // Upload new header background image if selected
      if (headerBgFile) {
        const compressedHeaderBase64 = await compressImageFile(headerBgFile, 1000, 600, 0.7);
        finalHeaderBgUrl = await firebaseService.uploadConvencionImage(compressedHeaderBase64);
      }

      const updatedConfig: ConvencionConfig = {
        ...config,
        fotoSede: finalUrl,
        fotoSedeEtiqueta: config.fotoSedeEtiqueta?.trim() || 'Sede Oficial',
        fotoSedeDescripcion: config.fotoSedeDescripcion?.trim() || 'Quetzaltenango, Guatemala — Ciudad de la Estrella de Occidente',
        headerBgUrl: finalHeaderBgUrl,
        headerBgOverlayOpacity: config.headerBgOverlayOpacity !== undefined ? Number(config.headerBgOverlayOpacity) : 75,
        tarifaBase: config.tarifaBase ? Number(config.tarifaBase) : 650,
        tarifaHotel: config.tarifaHotel !== undefined && config.tarifaHotel !== null ? Number(config.tarifaHotel) : 400,
        tarifaCultural: config.tarifaCultural !== undefined && config.tarifaCultural !== null ? Number(config.tarifaCultural) : 150,
        tarifaFamiliar: config.tarifaFamiliar !== undefined && config.tarifaFamiliar !== null ? Number(config.tarifaFamiliar) : 450,
        bancoNombre: config.bancoNombre?.trim() || 'BAC Credomatic Monetaria',
        aforoMeta: config.aforoMeta ? Number(config.aforoMeta) : 300,
        revelarAgendaOficial: !!config.revelarAgendaOficial
      };

      await firebaseService.saveConvencionConfig(updatedConfig);
      setConfig(updatedConfig);
      setImageFile(null);
      setHeaderBgFile(null);

      setSuccessMsg("¡Configuración de la convención guardada exitosamente!");
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (error: any) {
      console.error("Error al guardar configuración:", error);
      setErrorMsg(error.message || "No se pudo guardar la configuración.");
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleRevelarAgenda = async () => {
    const nextVal = !config.revelarAgendaOficial;
    const updatedConfig: ConvencionConfig = { ...config, revelarAgendaOficial: nextVal };
    try {
      await firebaseService.saveConvencionConfig(updatedConfig);
      setConfig(updatedConfig);
      setSuccessMsg(
        nextVal
          ? '✅ Agenda y Experiencias Oficiales ahora son visibles en la landing pública.'
          : '🔒 La landing pública volvió al modo expectativa ("Sorpresa en Preparación").'
      );
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch {
      setErrorMsg('No se pudo actualizar la visibilidad de la agenda oficial.');
    }
  };

  // ================= ACTIVIDADES CULTURALES HANDLERS =================
  const openActividadModal = (act?: ConvencionActividad) => {
    if (act) {
      setEditingActividad(act);
      setActividadForm({
        title: act.title,
        description: act.description,
        time: act.time,
        iconName: act.iconName
      });
    } else {
      setEditingActividad(null);
      setActividadForm({
        title: '',
        description: '',
        time: '',
        iconName: 'Music'
      });
    }
    setIsActividadModalOpen(true);
  };

  const handleSaveActividad = async (e: React.FormEvent) => {
    e.preventDefault();
    const currentList = config.actividadesCulturales || [];
    let updatedList: ConvencionActividad[] = [];

    if (editingActividad) {
      updatedList = currentList.map(a => 
        a.id === editingActividad.id 
          ? { ...a, ...actividadForm } 
          : a
      );
    } else {
      const newAct: ConvencionActividad = {
        id: `act_${Date.now()}`,
        ...actividadForm
      };
      updatedList = [...currentList, newAct];
    }

    const updatedConfig = { ...config, actividadesCulturales: updatedList };
    setConfig(updatedConfig);
    setIsActividadModalOpen(false);

    // Save automatically
    setSaving(true);
    try {
      await firebaseService.saveConvencionConfig(updatedConfig);
      setSuccessMsg("Actividad cultural guardada.");
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (error) {
      setErrorMsg("Error al sincronizar con Firestore.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteActividad = async (id: string) => {
    const ok = await confirm({ title: "Eliminar actividad", message: "¿Estás seguro de eliminar esta actividad cultural?", confirmLabel: "Eliminar", danger: true });
    if (!ok) return;
    
    const updatedList = (config.actividadesCulturales || []).filter(a => a.id !== id);
    const updatedConfig = { ...config, actividadesCulturales: updatedList };
    setConfig(updatedConfig);

    setSaving(true);
    try {
      await firebaseService.saveConvencionConfig(updatedConfig);
      setSuccessMsg("Actividad cultural eliminada.");
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (error) {
      setErrorMsg("Error al sincronizar con Firestore.");
    } finally {
      setSaving(false);
    }
  };

  // ================= EXPERIENCIAS ÚNICAS HANDLERS =================
  const openExperienciaModal = (exp?: ConvencionExperiencia) => {
    if (exp) {
      setEditingExperiencia(exp);
      setExperienciaForm({
        title: exp.title,
        desc: exp.desc,
        badge: exp.badge
      });
    } else {
      setEditingExperiencia(null);
      setExperienciaForm({
        title: '',
        desc: '',
        badge: 'Liderazgo'
      });
    }
    setIsExperienciaModalOpen(true);
  };

  const handleSaveExperiencia = async (e: React.FormEvent) => {
    e.preventDefault();
    const currentList = config.experienciasUnicas || [];
    let updatedList: ConvencionExperiencia[] = [];

    if (editingExperiencia) {
      updatedList = currentList.map(exp => 
        exp.id === editingExperiencia.id 
          ? { ...exp, ...experienciaForm } 
          : exp
      );
    } else {
      const newExp: ConvencionExperiencia = {
        id: `exp_${Date.now()}`,
        ...experienciaForm
      };
      updatedList = [...currentList, newExp];
    }

    const updatedConfig = { ...config, experienciasUnicas: updatedList };
    setConfig(updatedConfig);
    setIsExperienciaModalOpen(false);

    // Save automatically
    setSaving(true);
    try {
      await firebaseService.saveConvencionConfig(updatedConfig);
      setSuccessMsg("Experiencia única guardada.");
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (error) {
      setErrorMsg("Error al sincronizar con Firestore.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteExperiencia = async (id: string) => {
    const ok = await confirm({ title: "Eliminar experiencia", message: "¿Estás seguro de eliminar esta experiencia?", confirmLabel: "Eliminar", danger: true });
    if (!ok) return;
    
    const updatedList = (config.experienciasUnicas || []).filter(e => e.id !== id);
    const updatedConfig = { ...config, experienciasUnicas: updatedList };
    setConfig(updatedConfig);

    setSaving(true);
    try {
      await firebaseService.saveConvencionConfig(updatedConfig);
      setSuccessMsg("Experiencia única eliminada.");
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (error) {
      setErrorMsg("Error al sincronizar con Firestore.");
    } finally {
      setSaving(false);
    }
  };

  const [removeBlackBg, setRemoveBlackBg] = useState(false);
  const [isCleaningBg, setIsCleaningBg] = useState(false);

  const handleCleanBlackBackground = async () => {
    if (!alianzaLogoPreview) return;
    setIsCleaningBg(true);
    try {
      const transparentDataUrl = await removeDarkBackgroundFromDataUrl(alianzaLogoPreview, 35);
      setAlianzaLogoPreview(transparentDataUrl);
      setAlianzaForm(prev => ({ ...prev, logoUrl: transparentDataUrl }));
      setSuccessMsg("¡Fondo negro removido exitosamente! La imagen ahora es transparente.");
      setTimeout(() => setSuccessMsg(''), 3500);
    } catch {
      setErrorMsg("No se pudo remover el fondo negro de la imagen.");
    } finally {
      setIsCleaningBg(false);
    }
  };

  const handleCleanCardBackground = async (aliado: ConvencionAlianza) => {
    if (!aliado.logoUrl) return;
    setSaving(true);
    try {
      const transparentDataUrl = await removeDarkBackgroundFromDataUrl(aliado.logoUrl, 35);
      const finalUrl = await firebaseService.uploadConvencionImage(transparentDataUrl);

      const currentList = (config.alianzas && config.alianzas.length > 0) ? config.alianzas : DEFAULT_ALIANZAS;
      const updatedList = currentList.map(item =>
        item.id === aliado.id ? { ...item, logoUrl: finalUrl } : item
      );
      const updatedConfig = { ...config, alianzas: updatedList };
      setConfig(updatedConfig);
      await firebaseService.saveConvencionConfig(updatedConfig);

      setSuccessMsg(`¡Fondo negro removido exitosamente para "${aliado.name}"!`);
      setTimeout(() => setSuccessMsg(''), 3500);
    } catch (error) {
      setErrorMsg("Error al procesar la imagen.");
    } finally {
      setSaving(false);
    }
  };

  // ================= ALIANZAS & PATROCINADORES HANDLERS =================
  const openAlianzaModal = (aliado?: ConvencionAlianza) => {
    setRemoveBlackBg(false);
    if (aliado) {
      setEditingAlianza(aliado);
      setAlianzaForm({
        name: aliado.name,
        category: aliado.category,
        badge: aliado.badge || 'Oficial',
        icon: aliado.icon || '🦁',
        logoUrl: aliado.logoUrl || '',
        oculto: !!aliado.oculto
      });
      setAlianzaLogoPreview(aliado.logoUrl || '');
    } else {
      setEditingAlianza(null);
      setAlianzaForm({
        name: '',
        category: '',
        badge: 'Oficial',
        icon: '🦁',
        logoUrl: '',
        oculto: false
      });
      setAlianzaLogoPreview('');
    }
    setAlianzaLogoFile(null);
    setIsAlianzaModalOpen(true);
  };

  const handleAlianzaLogoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const validation = validateImageFile(file);
      if (!validation.valid) {
        setErrorMsg(validation.error || "Archivo de imagen inválido");
        return;
      }
      setAlianzaLogoFile(file);
      
      try {
        const compressedBase64 = await compressImageFile(file, 600, 600, 0.85, removeBlackBg);
        setAlianzaLogoPreview(compressedBase64);
      } catch {
        const reader = new FileReader();
        reader.onload = (ev) => {
          setAlianzaLogoPreview(ev.target?.result as string);
        };
        reader.readAsDataURL(file);
      }
    }
  };

  const handleSaveAlianza = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!alianzaForm.name.trim()) {
      setErrorMsg('Por favor, ingresa el nombre de la institución o alianza.');
      return;
    }

    setSaving(true);
    setErrorMsg('');
    try {
      let finalLogoUrl = (alianzaForm.logoUrl || '').trim();
      if (finalLogoUrl && finalLogoUrl.startsWith('www.')) {
        finalLogoUrl = `https://${finalLogoUrl}`;
      }

      if (alianzaLogoFile) {
        let compressedBase64 = await compressImageFile(alianzaLogoFile, 500, 500, 0.7, removeBlackBg);
        if (removeBlackBg) {
          compressedBase64 = await removeDarkBackgroundFromDataUrl(compressedBase64, 35);
        }
        finalLogoUrl = await firebaseService.uploadConvencionImage(compressedBase64);
      } else if (removeBlackBg && finalLogoUrl) {
        let cleanedUrl = await removeDarkBackgroundFromDataUrl(finalLogoUrl, 35);
        finalLogoUrl = await firebaseService.uploadConvencionImage(cleanedUrl);
      } else if (finalLogoUrl && finalLogoUrl.startsWith('data:image/')) {
        finalLogoUrl = await firebaseService.uploadConvencionImage(finalLogoUrl);
      }

      const currentList = (config.alianzas && config.alianzas.length > 0) ? config.alianzas : DEFAULT_ALIANZAS;
      let updatedList: ConvencionAlianza[] = [];

      if (editingAlianza) {
        updatedList = currentList.map(item =>
          item.id === editingAlianza.id
            ? { ...item, ...alianzaForm, logoUrl: finalLogoUrl }
            : item
        );
      } else {
        const newAlianza: ConvencionAlianza = {
          id: `alianza_${Date.now()}`,
          ...alianzaForm,
          logoUrl: finalLogoUrl
        };
        updatedList = [...currentList, newAlianza];
      }

      const updatedConfig = { ...config, alianzas: updatedList };
      setConfig(updatedConfig);
      setIsAlianzaModalOpen(false);

      await firebaseService.saveConvencionConfig(updatedConfig);
      setSuccessMsg("¡Diapositiva de logo/alianza guardada exitosamente!");
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (error: any) {
      console.error("Error al guardar alianza:", error);
      setErrorMsg(error.message || "No se pudo guardar la alianza.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleOcultarAlianza = async (aliado: ConvencionAlianza) => {
    const nextOculto = !aliado.oculto;
    const currentList = (config.alianzas && config.alianzas.length > 0) ? config.alianzas : DEFAULT_ALIANZAS;
    const updatedList = currentList.map(item =>
      item.id === aliado.id ? { ...item, oculto: nextOculto } : item
    );
    const updatedConfig = { ...config, alianzas: updatedList };
    setConfig(updatedConfig);
    try {
      await firebaseService.saveConvencionConfig(updatedConfig);
      setSuccessMsg(
        nextOculto
          ? `🔒 "${aliado.name}" ahora está oculto en la landing pública.`
          : `✅ "${aliado.name}" ahora es visible en la landing pública.`
      );
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (error: any) {
      console.error("Error al cambiar visibilidad de alianza:", error);
      setConfig(config);
      setErrorMsg("No se pudo actualizar la visibilidad del logotipo.");
    }
  };

  const handleDeleteAlianza = async (id: string) => {
    const ok = await confirm({ title: "Eliminar alianza", message: "¿Estás seguro de eliminar este logo de las alianzas?", confirmLabel: "Eliminar", danger: true });
    if (!ok) return;

    const currentList = (config.alianzas && config.alianzas.length > 0) ? config.alianzas : DEFAULT_ALIANZAS;
    const updatedList = currentList.filter(item => item.id !== id);
    const updatedConfig = { ...config, alianzas: updatedList };
    setConfig(updatedConfig);

    setSaving(true);
    try {
      await firebaseService.saveConvencionConfig(updatedConfig);
      setSuccessMsg("Diapositiva de alianza eliminada.");
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (error) {
      setErrorMsg("Error al sincronizar con Firestore.");
    } finally {
      setSaving(false);
    }
  };

  // Toggle estado de Telegram directamente desde la lista de pre-registros
  const handleToggleTelegramStatus = async (id: string, currentStatus: boolean | undefined) => {
    const newStatus = !currentStatus;
    try {
      const reg = registros.find(r => r.id === id);
      if (!reg) return;
      const updatedReg = { ...reg, telegramVerificado: newStatus };
      await firebaseService.saveConvencionRegistro(updatedReg);
      setRegistros(prev => prev.map(r => r.id === id ? updatedReg : r));
      setSuccessMsg(newStatus 
        ? `✅ ${reg.nombre} marcado como ACTIVO en Telegram (recibirá difusión).` 
        : `ℹ️ ${reg.nombre} marcado como PENDIENTE en Telegram.`);
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (error) {
      console.error("Error al actualizar estado de Telegram:", error);
      setErrorMsg("No se pudo actualizar el estado de Telegram del participante.");
    }
  };

  // Helper para copiar texto con feedback visual
  const handleCopyText = (text: string, id: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Helper de formateo de fecha y hora exacta
  const formatRegistroDateTime = (isoDate?: string) => {
    if (!isoDate) return { fecha: 'Sin fecha', hora: '', relativa: '' };
    try {
      const d = new Date(isoDate);
      if (isNaN(d.getTime())) return { fecha: isoDate, hora: '', relativa: '' };
      
      const fecha = d.toLocaleDateString('es-GT', { 
        day: '2-digit', 
        month: 'short', 
        year: 'numeric' 
      });
      const hora = d.toLocaleTimeString('es-GT', { 
        hour: '2-digit', 
        minute: '2-digit',
        hour12: true 
      });
      return { fecha, hora };
    } catch {
      return { fecha: isoDate, hora: '', relativa: '' };
    }
  };

  // Mapa de posición cronológica oficial (orden en que se dio el registro #1, #2, #3...)
  const cronoMap = React.useMemo(() => {
    const map = new Map<string, number>();
    const sorted = [...registros].sort((a, b) => {
      const timeA = a.fechaRegistro ? new Date(a.fechaRegistro).getTime() : 0;
      const timeB = b.fechaRegistro ? new Date(b.fechaRegistro).getTime() : 0;
      return timeA - timeB;
    });
    sorted.forEach((r, idx) => map.set(r.id, idx + 1));
    return map;
  }, [registros]);

  // Filtered registrations con ordenamiento flexible
  const filteredRegistros = React.useMemo(() => {
    const list = registros.filter(r => {
      const isPagado = (r.estadoPago || '').toLowerCase() === 'pagado';
      if (channelFilter === 'telegram_activo' && !r.telegramVerificado) return false;
      if (channelFilter === 'telegram_pendiente' && !(r.preferenciaNotificacion === 'telegram' && !r.telegramVerificado)) return false;
      if (channelFilter === 'email' && r.preferenciaNotificacion !== 'email') return false;
      if (channelFilter === 'pagados' && !isPagado) return false;
      if (channelFilter === 'pendientes' && isPagado) return false;
      if (channelFilter === 'falta_recordatorio') {
        if (isPagado) return false;
        const notif = getNotificacionesDetalle(r);
        if (notif.hasSent('recordatorio_pago')) return false;
      }
      if (channelFilter === 'falta_confirmacion') {
        if (!isPagado) return false;
        const notif = getNotificacionesDetalle(r);
        if (notif.hasSent('pago_confirmado')) return false;
      }
      if (channelFilter === 'club_xela') {
        if (!(r.club || '').toLowerCase().includes('quetzaltenango')) return false;
      }

      const term = searchTerm.toLowerCase().trim();
      if (!term) return true;
      return (
        (r.nombre || '').toLowerCase().includes(term) ||
        (r.email || '').toLowerCase().includes(term) ||
        (r.telefono || '').toLowerCase().includes(term) ||
        (r.dpi && r.dpi.toLowerCase().includes(term)) ||
        (r.id && r.id.toLowerCase().includes(term)) ||
        (r.club || '').toLowerCase().includes(term) ||
        (r.cargo || '').toLowerCase().includes(term) ||
        (r.distrito || '').toLowerCase().includes(term) ||
        (r.paquete && r.paquete.toLowerCase().includes(term)) ||
        (r.estadoPago && r.estadoPago.toLowerCase().includes(term))
      );
    });

    return list.sort((a, b) => {
      const timeA = a.fechaRegistro ? new Date(a.fechaRegistro).getTime() : 0;
      const timeB = b.fechaRegistro ? new Date(b.fechaRegistro).getTime() : 0;
      if (sortOrder === 'antiguos') return timeA - timeB; // Cronológico oficial 1 a N
      if (sortOrder === 'recientes') return timeB - timeA; // Más recientes primero
      if (sortOrder === 'nombre') return (a.nombre || '').localeCompare(b.nombre || '');
      if (sortOrder === 'club') return (a.club || '').localeCompare(b.club || '');
      if (sortOrder === 'pago') {
        const isPagadoA = (a.estadoPago || '').toLowerCase() === 'pagado' ? 1 : 0;
        const isPagadoB = (b.estadoPago || '').toLowerCase() === 'pagado' ? 1 : 0;
        return isPagadoB - isPagadoA;
      }
      return timeA - timeB;
    });
  }, [registros, channelFilter, searchTerm, sortOrder]);

  // Participantes filtrados para el módulo de Difusión Masiva y control de envíos
  const broadcastFilteredRegistros = React.useMemo(() => {
    const list = registros.filter(r => {
      const isPagado = (r.estadoPago || '').toLowerCase() === 'pagado';
      if (broadcastRecipientFilter === 'pagados' && !isPagado) return false;
      if (broadcastRecipientFilter === 'pendientes' && isPagado) return false;
      if (broadcastRecipientFilter === 'sin_este_comunicado') {
        const notif = getNotificacionesDetalle(r);
        if (notif.hasSent(broadcastTemplateTipo)) return false;
      }
      if (broadcastRecipientFilter === 'sin_notificar' && r.ultimoMensajeEnviado) return false;
      if (broadcastRecipientFilter === 'notificados' && !r.ultimoMensajeEnviado) return false;
      if (broadcastRecipientFilter === 'telegram_activo' && !r.telegramVerificado) return false;
      if (broadcastRecipientFilter === 'email' && r.preferenciaNotificacion !== 'email') return false;

      if (broadcastRecipientSearch.trim()) {
        const q = broadcastRecipientSearch.toLowerCase();
        const matchName = (r.nombre || '').toLowerCase().includes(q);
        const matchClub = (r.club || '').toLowerCase().includes(q);
        const matchId = (r.id || '').toLowerCase().includes(q);
        const matchEmail = (r.email || '').toLowerCase().includes(q);
        const matchTel = (r.telefono || '').includes(q);
        if (!matchName && !matchClub && !matchId && !matchEmail && !matchTel) return false;
      }

      return true;
    });

    return list.sort((a, b) => {
      const timeA = a.fechaRegistro ? new Date(a.fechaRegistro).getTime() : 0;
      const timeB = b.fechaRegistro ? new Date(b.fechaRegistro).getTime() : 0;
      if (broadcastSortOrder === 'antiguos') return timeA - timeB;
      if (broadcastSortOrder === 'recientes') return timeB - timeA;
      if (broadcastSortOrder === 'nombre') return (a.nombre || '').localeCompare(b.nombre || '');
      if (broadcastSortOrder === 'club') return (a.club || '').localeCompare(b.club || '');
      return timeA - timeB;
    });
  }, [registros, broadcastRecipientFilter, broadcastRecipientSearch, broadcastSortOrder, broadcastTemplateTipo]);

  // Export CSV enriquecido con N° Cronológico y Fecha/Hora
  const handleExportCSV = () => {
    if (registros.length === 0) return;
    
    const headers = [
      "N° Cronologico",
      "Folio",
      "Fecha Registro",
      "Hora Registro",
      "Nombre Completo",
      "Tipo Documento",
      "DPI o Pasaporte",
      "Email",
      "Telefono",
      "Club",
      "Cargo",
      "Zona o Distrito",
      "Paquete",
      "Acompanantes Cantidad",
      "Monto a Pagar (Q)",
      "Metodo de Pago",
      "Estado de Pago",
      "Canal Preferido",
      "Telegram Activo (Bot)",
      "Notificaciones Enviadas",
      "Notificaciones Pendientes",
      "Ultimo Comunicado Enviado"
    ];
    const csvRows = [
      headers.join(','),
      ...filteredRegistros.map(r => {
        const dt = formatRegistroDateTime(r.fechaRegistro);
        const nro = cronoMap.get(r.id) || '';
        const notif = getNotificacionesDetalle(r);
        const enviadasText = notif.enviadas.map(e => e.label).join(' | ') || 'Ninguna';
        const pendientesText = notif.pendientes.map(p => p.label).join(' | ') || 'Ninguna';
        return [
          `"${nro}"`,
          `"${(r.id || '').replace(/"/g, '""')}"`,
          `"${dt.fecha}"`,
          `"${dt.hora}"`,
          `"${(r.nombre || '').replace(/"/g, '""')}"`,
          `"${(r.tipoIdentificacion || 'DPI').toUpperCase()}"`,
          `"${(r.dpi || '').replace(/"/g, '""')}"`,
          `"${(r.email || '').replace(/"/g, '""')}"`,
          `"${(r.telefono || '').replace(/"/g, '""')}"`,
          `"${(r.club || '').replace(/"/g, '""')}"`,
          `"${(r.cargo || '').replace(/"/g, '""')}"`,
          `"${(r.distrito || '').replace(/"/g, '""')}"`,
          `"${(r.paquete || '').replace(/"/g, '""')}"`,
          `"${r.cantidadAcompanantes || 0}"`,
          `"${r.montoPagar || 0}"`,
          `"${r.metodoPago === 'tarjeta' ? 'Tarjeta en linea' : 'Transferencia BAC'}"`,
          `"${r.estadoPago || 'Pendiente'}"`,
          `"${r.preferenciaNotificacion === 'telegram' ? 'Telegram' : 'Correo'}"`,
          `"${r.telegramVerificado ? 'SI (Activo en Bot)' : 'NO'}"`,
          `"${enviadasText.replace(/"/g, '""')}"`,
          `"${pendientesText.replace(/"/g, '""')}"`,
          `"${(r.ultimoMensajeEnviado || 'Ninguno').replace(/"/g, '""')}"`
        ].join(',');
      })
    ];

    const csvContent = "\uFEFF" + csvRows.join("\n");
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `Preinscritos_Convencion_${new Date().toISOString().slice(0,10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Resetear paginación al cambiar filtro, búsqueda u orden
  useEffect(() => {
    setRegistrosPage(1);
  }, [channelFilter, searchTerm, sortOrder]);

  const totalRegistrosPages = Math.max(1, Math.ceil(filteredRegistros.length / REGISTROS_PER_PAGE));
  const paginatedRegistros = React.useMemo(() => {
    const start = (registrosPage - 1) * REGISTROS_PER_PAGE;
    return filteredRegistros.slice(start, start + REGISTROS_PER_PAGE);
  }, [filteredRegistros, registrosPage]);

  const handleUpdateEstadoPago = async (id: string, nuevoEstado: 'Pendiente' | 'Pagado' | 'Checkout_Creado') => {
    try {
      const targetReg = registros.find(r => r.id === id);
      const yaEstabaPagado = targetReg?.estadoPago === 'Pagado';

      if (nuevoEstado === 'Pagado' && targetReg && !yaEstabaPagado) {
        const nowIso = new Date().toISOString();
        const prevNotifs = Array.isArray(targetReg.notificacionesEnviadas) ? targetReg.notificacionesEnviadas : [];
        const prevMsgs = Array.isArray(targetReg.mensajesEnviados) ? targetReg.mensajesEnviados : [];
        const updatedReg: ConvencionRegistro = {
          ...targetReg,
          estadoPago: 'Pagado',
          ultimoTipoNotificacion: 'pago_confirmado',
          ultimoMensajeEnviado: '🎟️ ¡Pago Confirmado y Entrada QR Oficial! - LXXV Convención Nacional',
          fechaUltimoMensaje: nowIso,
          canalUltimoMensaje: 'gmail',
          notificacionesEnviadas: Array.from(new Set([...prevNotifs, 'pago_confirmado'])),
          mensajesEnviados: [
            ...prevMsgs,
            {
              id: `msg_${Date.now()}_pago_admin`,
              fecha: nowIso,
              canal: 'gmail',
              tipo: 'pago_confirmado',
              asunto: `🎟️ ¡Pago Confirmado y Entrada QR Oficial! (Folio: ${targetReg.id})`,
              mensajeResumen: 'Confirmación de pago aprobada desde panel administrativo y Entrada QR enviada automáticamente.'
            }
          ]
        };

        await firebaseService.saveConvencionRegistro(updatedReg);
        setRegistros(prev => prev.map(r => r.id === id ? updatedReg : r));

        if (updatedReg.email) {
          gmailService.sendRegistrationEmail(updatedReg, 'pago_confirmado', undefined, config.googleScriptUrl).catch(e => {
            console.warn("No se pudo enviar correo automático de pago:", e);
          });
        }
        firebaseService.registrarIngresoConvencionEnBac(
          updatedReg,
          updatedReg.metodoPago === 'tarjeta' ? 'Pasarela BAC' : 'Depósito BAC'
        ).catch(e => {
          console.warn("No se pudo acreditar ingreso en cuenta BAC 908326358:", e);
        });
        telegramService.notifyPagoConfirmadoConvencion(
          updatedReg,
          updatedReg.metodoPago === 'tarjeta' ? 'Pasarela BAC' : 'Depósito BAC (Validado en Admin)',
          config.telegramBotToken,
          config.telegramChatId
        ).catch(() => {});
        if (updatedReg.telegramChatId) {
          telegramService.notifyConfirmacionPagoSocio(updatedReg, config.telegramBotToken).catch(() => {});
        }

        setSuccessMsg(`Estado actualizado a "Pagado", acreditado en Cuenta BAC 908326358 y Entrada QR enviada a ${updatedReg.email || 'participante'}.`);
      } else {
        await firebaseService.updateConvencionRegistroStatus(id, nuevoEstado);
        setRegistros(prev => prev.map(r => r.id === id ? { ...r, estadoPago: nuevoEstado } : r));
        setSuccessMsg(`Estado de pago actualizado a "${nuevoEstado}".`);
      }
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (error) {
      console.error("Error al actualizar estado de pago:", error);
      setErrorMsg("No se pudo actualizar el estado de pago.");
    }
  };

  const handleDeleteRegistro = async (id: string, nombre: string) => {
    const ok = await confirm({
      title: "Eliminar Pre-registro",
      message: `¿Estás seguro de eliminar el registro de ${nombre}? Esta acción no se puede deshacer.`,
      confirmLabel: "Eliminar",
      danger: true
    });
    if (!ok) return;

    try {
      await firebaseService.deleteConvencionRegistro(id);
      setRegistros(prev => prev.filter(r => r.id !== id));
      setSuccessMsg(`Registro de ${nombre} eliminado.`);
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (error) {
      console.error("Error al eliminar registro:", error);
      setErrorMsg("No se pudo eliminar el registro en Firestore.");
    }
  };

  const handleSelectBroadcastTemplate = (tipo: TipoCorreoConvencion) => {
    setBroadcastTemplateTipo(tipo);
    setIsBroadcastBodyCustomized(false);
    const sampleReg: ConvencionRegistro = {
      id: 'FOLIO-OFICIAL',
      nombre: 'Estimado(a) Compañero(a) León',
      email: 'socio@clubdeleones.org',
      telefono: '55555555',
      club: 'Club de Leones',
      cargo: 'Socio Activo',
      distrito: 'Distrito D-3',
      montoPagar: 650,
      estadoPago: tipo === 'pago_confirmado' ? 'Pagado' : 'Pendiente',
      fechaRegistro: new Date().toISOString()
    };
    const tmpl = gmailService.generateTemplate(tipo, sampleReg);
    setBroadcastSubject(tmpl.asunto.replace(' (Folio: FOLIO-OFICIAL)', ''));
    setBroadcastBody(tmpl.cuerpoTexto);

    // Ajustar filtro sugerido según la plantilla
    if (tipo === 'pago_confirmado') {
      setBroadcastRecipientFilter('pagados');
    } else if (tipo === 'recordatorio_pago') {
      setBroadcastRecipientFilter('pendientes');
    } else if (tipo === 'pre_registro') {
      setBroadcastRecipientFilter('sin_notificar');
    } else {
      setBroadcastRecipientFilter('todos');
    }
  };

  useEffect(() => {
    if (!broadcastBody) {
      handleSelectBroadcastTemplate('recordatorio_pago');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSendTestBroadcastEmail = async () => {
    setIsSendingTestBroadcast(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const sampleReg: ConvencionRegistro = {
        id: 'PRUEBA-XELA',
        nombre: 'León de Prueba (Vista Admin)',
        email: DEFAULT_GMAIL_SENDER,
        telefono: '55555555',
        club: 'Quetzaltenango',
        cargo: 'Socio Activo',
        distrito: 'Distrito D-3',
        montoPagar: 550,
        descuentoAplicado: 100,
        estadoPago: broadcastTemplateTipo === 'pago_confirmado' ? 'Pagado' : 'Pendiente',
        fechaRegistro: new Date().toISOString()
      };
      const result = await gmailService.sendMassBroadcast(
        [sampleReg],
        `[PRUEBA] ${broadcastSubject}`,
        broadcastBody,
        config.googleScriptUrl,
        broadcastTemplateTipo,
        undefined,
        isBroadcastBodyCustomized
      );
      if (result.enviados > 0) {
        setSuccessMsg(`✅ Correo de prueba enviado exitosamente a ${DEFAULT_GMAIL_SENDER}. Revisa tu bandeja de entrada.`);
      } else {
        setErrorMsg(`No se pudo enviar el correo de prueba a ${DEFAULT_GMAIL_SENDER}. Verifica el Webhook de Google Apps Script.`);
      }
    } catch {
      setErrorMsg('Error al enviar el correo de prueba.');
    } finally {
      setIsSendingTestBroadcast(false);
    }
  };

  // Alterna selección de todos los participantes visibles en el filtro actual
  const handleToggleSelectAllRecipients = (validList: ConvencionRegistro[]) => {
    const validIds = validList.filter(r => r.email && r.email.includes('@')).map(r => r.id);
    const allSelected = validIds.length > 0 && validIds.every(id => broadcastSelectedIds.includes(id));
    if (allSelected) {
      setBroadcastSelectedIds(prev => prev.filter(id => !validIds.includes(id)));
    } else {
      setBroadcastSelectedIds(prev => Array.from(new Set([...prev, ...validIds])));
    }
  };

  // Selecciona a TODOS los participantes con email válido de la convención (padrón completo)
  const handleSelectAllGlobal = () => {
    const allValidIds = registros.filter(r => r.email && r.email.includes('@')).map(r => r.id);
    setBroadcastSelectedIds(allValidIds);
  };

  // Invierte la selección dentro de la lista filtrada
  const handleInvertFilteredSelection = (validList: ConvencionRegistro[]) => {
    const validIds = validList.filter(r => r.email && r.email.includes('@')).map(r => r.id);
    setBroadcastSelectedIds(prev => {
      const remaining = prev.filter(id => !validIds.includes(id));
      const newlySelected = validIds.filter(id => !prev.includes(id));
      return [...remaining, ...newlySelected];
    });
  };

  // Selecciona directamente por criterio específico
  const handleSelectByCriterion = (criterion: 'pendientes' | 'pagados' | 'sin_notificar' | 'telegram' | 'sin_este_comunicado') => {
    let ids: string[] = [];
    if (criterion === 'pendientes') {
      ids = registros.filter(r => r.estadoPago !== 'Pagado' && r.email && r.email.includes('@')).map(r => r.id);
    } else if (criterion === 'pagados') {
      ids = registros.filter(r => r.estadoPago === 'Pagado' && r.email && r.email.includes('@')).map(r => r.id);
    } else if (criterion === 'sin_este_comunicado') {
      ids = registros.filter(r => !getNotificacionesDetalle(r).hasSent(broadcastTemplateTipo) && r.email && r.email.includes('@')).map(r => r.id);
    } else if (criterion === 'sin_notificar') {
      ids = registros.filter(r => !r.ultimoMensajeEnviado && r.email && r.email.includes('@')).map(r => r.id);
    } else if (criterion === 'telegram') {
      ids = registros.filter(r => r.telegramVerificado && r.email && r.email.includes('@')).map(r => r.id);
    }
    setBroadcastSelectedIds(ids);
  };

  const handleToggleSelectOneRecipient = (id: string) => {
    setBroadcastSelectedIds(prev => 
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const handleSendMassEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastSubject.trim() || !broadcastBody.trim()) {
      setErrorMsg("Por favor completa el asunto y el mensaje del correo.");
      return;
    }
    
    // Lista base de participantes (manual o del filtro activo)
    const baseList = broadcastSelectedIds.length > 0
      ? registros.filter(r => broadcastSelectedIds.includes(r.id) && r.email && r.email.includes('@'))
      : broadcastFilteredRegistros.filter(r => r.email && r.email.includes('@'));

    if (baseList.length === 0) {
      setErrorMsg("No hay participantes con correo electrónico válido seleccionados para recibir el comunicado.");
      return;
    }

    // Deduplicación preventiva por email
    let targetRegistros: ConvencionRegistro[] = [];
    if (deduplicateEmails) {
      const seenEmails = new Set<string>();
      targetRegistros = baseList.filter(r => {
        const norm = (r.email || '').trim().toLowerCase();
        if (seenEmails.has(norm)) return false;
        seenEmails.add(norm);
        return true;
      });
    } else {
      targetRegistros = baseList;
    }

    const isSelectionExplicit = broadcastSelectedIds.length > 0;
    const confirmTitle = isSelectionExplicit ? "Confirmar Difusión Masiva" : "⚠️ Enviar Difusión Masiva al Filtro Completo";
    const confirmMessage = isSelectionExplicit
      ? `¿Estás seguro de enviar "${broadcastSubject}" a los ${targetRegistros.length} participantes seleccionados desde ${DEFAULT_GMAIL_SENDER}?`
      : `No has marcado casillas individuales. ¿Deseas enviar "${broadcastSubject}" a TODOS los ${targetRegistros.length} participantes del filtro actual desde ${DEFAULT_GMAIL_SENDER}?`;

    const okConfirm = await confirm({
      title: confirmTitle,
      message: confirmMessage,
      confirmLabel: `Enviar a ${targetRegistros.length} socios`,
      danger: !isSelectionExplicit
    });
    if (!okConfirm) return;

    setIsBroadcasting(true);
    setErrorMsg('');
    setSuccessMsg('');
    setBroadcastProgress({
      current: 0,
      total: targetRegistros.length,
      email: '',
      nombre: '',
      porcentaje: 0
    });

    try {
      const result = await gmailService.sendMassBroadcast(
        targetRegistros,
        broadcastSubject,
        broadcastBody,
        config.googleScriptUrl,
        broadcastTemplateTipo,
        (progress) => {
          setBroadcastProgress(progress);
        },
        isBroadcastBodyCustomized
      );

      // Registrar historial de envíos en Firestore de forma atómica
      if (result.idsEnviados.length > 0) {
        await firebaseService.registrarMensajeMasivoEnviado(
          result.idsEnviados,
          {
            canal: 'gmail',
            tipo: broadcastTemplateTipo,
            asunto: broadcastSubject,
            mensajeResumen: broadcastBody.substring(0, 150)
          }
        );
      }

      const dupText = baseList.length !== targetRegistros.length 
        ? ` (${baseList.length - targetRegistros.length} duplicados omitidos preventivamente)` 
        : '';

      setSuccessMsg(`🎉 ¡Difusión completada con éxito! Se enviaron ${result.enviados} correos (${result.fallidos} fallos, ${result.omitidos} omitidos por email inválido)${dupText}. El historial se actualizó en tiempo real.`);
      setBroadcastSelectedIds([]);
    } catch (err: any) {
      setErrorMsg("Ocurrió un error al procesar la difusión masiva.");
    } finally {
      setIsBroadcasting(false);
      setBroadcastProgress(null);
    }
  };

  const handleSendTelegramBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastTelegramMsg.trim()) {
      setErrorMsg("Por favor escribe el mensaje para Telegram.");
      return;
    }

    if (telegramBroadcastMode === 'dm') {
      const dmTargets = registros.filter(r => !!r.telegramChatId && String(r.telegramChatId).trim() !== '');
      if (dmTargets.length === 0) {
        setErrorMsg("Ningún participante tiene un Chat ID de Telegram vinculado aún.");
        return;
      }
      const okConfirm = await confirm({
        title: "Enviar Mensaje Directo por Telegram",
        message: `¿Enviar este comunicado directamente al chat privado de ${dmTargets.length} participantes conectados con @ConvencionLeonesbot?`,
        confirmLabel: `Enviar a ${dmTargets.length} socios`,
        danger: false
      });
      if (!okConfirm) return;

      setIsBroadcasting(true);
      setErrorMsg('');
      setSuccessMsg('');
      setBroadcastProgress({
        current: 0,
        total: dmTargets.length,
        email: 'Telegram DM',
        nombre: '',
        porcentaje: 0
      });
      try {
        const sentIds: string[] = [];
        for (let idx = 0; idx < dmTargets.length; idx++) {
          const r = dmTargets[idx];
          setBroadcastProgress({
            current: idx + 1,
            total: dmTargets.length,
            email: `Chat ${r.telegramChatId}`,
            nombre: r.nombre,
            porcentaje: Math.round(((idx + 1) / dmTargets.length) * 100)
          });
          const personalized = `🦁 <b>Hola, ${r.nombre}</b>\n\n${broadcastTelegramMsg}\n\n<i>Folio: ${r.id} • LXXV Convención Nacional</i>`;
          const ok = await telegramService.sendMessage(
            config.telegramBotToken || undefined,
            String(r.telegramChatId),
            personalized
          );
          if (ok) sentIds.push(r.id);
        }

        if (sentIds.length > 0) {
          await firebaseService.registrarMensajeMasivoEnviado(sentIds, {
            canal: 'telegram',
            tipo: 'boletin_telegram',
            asunto: 'Mensaje Directo Telegram',
            mensajeResumen: broadcastTelegramMsg.substring(0, 150)
          });
          setSuccessMsg(`¡Mensajes directos enviados con éxito a ${sentIds.length} de ${dmTargets.length} participantes en Telegram!`);
          setBroadcastTelegramMsg('');
        } else {
          setErrorMsg('No se pudo entregar el mensaje directo a los chats vinculados.');
        }
      } catch {
        setErrorMsg('Error enviando mensajes directos por Telegram.');
      } finally {
        setIsBroadcasting(false);
        setBroadcastProgress(null);
      }
      return;
    }

    const destinationChat = customTelegramDestination.trim() || config.telegramChatId || '';
    const okConfirm = await confirm({
      title: "Publicar en Canal / Grupo de Telegram",
      message: `¿Estás seguro de publicar este anuncio en el canal/grupo de Telegram (${destinationChat || 'Chat Oficial'})?`,
      confirmLabel: "Publicar en Telegram",
      danger: false
    });
    if (!okConfirm) return;

    setIsBroadcasting(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const ok = await telegramService.sendMessage(
        config.telegramBotToken || undefined,
        destinationChat,
        `📢 <b>BOLETÍN OFICIAL DE LA CONVENCIÓN</b>\n\n${broadcastTelegramMsg}\n\n<i>LXXV Convención Nacional • Quetzaltenango 2027</i>`
      );
      if (ok) {
        setSuccessMsg(`¡Anuncio publicado exitosamente en el grupo/canal de Telegram (${destinationChat || 'Chat Oficial'})!`);
        setBroadcastTelegramMsg('');
      } else {
        setErrorMsg("No se pudo enviar por Telegram. Verifica que el bot tenga acceso al canal/grupo o el Chat ID.");
      }
    } catch (err: any) {
      setErrorMsg("Error al enviar por Telegram.");
    } finally {
      setIsBroadcasting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center p-20 bg-white rounded-3xl border border-slate-100 shadow-sm">
        <Loader2 className="w-10 h-10 text-blue-900 animate-spin" />
        <p className="mt-4 text-blue-900 font-bold">Cargando panel de convención...</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-3xl border border-slate-100 shadow-xl overflow-hidden">
      {/* Barra de Navegación Principal: 4 columnas en escritorio, 2x2 en móvil (compacta sin encabezado redundante) */}
      <div className="bg-slate-50/80 border-b border-slate-200/70 p-3 sm:p-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <button
            type="button"
            onClick={() => setActiveSubTab('config')}
            className={`group flex items-center gap-3 p-3.5 rounded-2xl border text-left transition-all duration-200 cursor-pointer ${
              activeSubTab === 'config'
                ? 'bg-gradient-to-r from-blue-900 to-indigo-900 text-white border-blue-950 shadow-md shadow-blue-900/20'
                : 'bg-white text-slate-700 border-slate-200/80 hover:border-indigo-300 hover:bg-indigo-50/40'
            }`}
          >
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
              activeSubTab === 'config' ? 'bg-white/15 text-amber-300' : 'bg-indigo-50 text-indigo-800 group-hover:bg-indigo-100'
            }`}>
              <Settings size={18} />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-xs font-black block truncate">Contenidos Web</span>
              <p className={`text-[10px] font-medium truncate mt-0.5 ${activeSubTab === 'config' ? 'text-blue-200' : 'text-slate-400'}`}>
                Landing, sede y logos
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('registros')}
            className={`group flex items-center gap-3 p-3.5 rounded-2xl border text-left transition-all duration-200 cursor-pointer ${
              activeSubTab === 'registros'
                ? 'bg-gradient-to-r from-blue-900 to-indigo-900 text-white border-blue-950 shadow-md shadow-blue-900/20'
                : 'bg-white text-slate-700 border-slate-200/80 hover:border-blue-300 hover:bg-blue-50/40'
            }`}
          >
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
              activeSubTab === 'registros' ? 'bg-white/15 text-amber-300' : 'bg-blue-50 text-blue-900 group-hover:bg-blue-100'
            }`}>
              <Users size={18} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-black truncate">Pre-registros</span>
                <span className={`text-[10px] font-black px-2 py-0.5 rounded-full shrink-0 ${
                  activeSubTab === 'registros' ? 'bg-amber-400 text-blue-950' : 'bg-slate-100 text-slate-700'
                }`}>
                  {registros.length}
                </span>
              </div>
              <p className={`text-[10px] font-medium truncate mt-0.5 ${activeSubTab === 'registros' ? 'text-blue-200' : 'text-slate-400'}`}>
                Padrón, pagos y QR
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('difusion')}
            className={`group flex items-center gap-3 p-3.5 rounded-2xl border text-left transition-all duration-200 cursor-pointer ${
              activeSubTab === 'difusion'
                ? 'bg-gradient-to-r from-blue-900 to-indigo-900 text-white border-blue-950 shadow-md shadow-blue-900/20'
                : 'bg-white text-slate-700 border-slate-200/80 hover:border-amber-300 hover:bg-amber-50/40'
            }`}
          >
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
              activeSubTab === 'difusion' ? 'bg-white/15 text-amber-300' : 'bg-amber-50 text-amber-700 group-hover:bg-amber-100'
            }`}>
              <Mail size={18} />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-xs font-black block truncate">Difusión Masiva</span>
              <p className={`text-[10px] font-medium truncate mt-0.5 ${activeSubTab === 'difusion' ? 'text-blue-200' : 'text-slate-400'}`}>
                Gmail y Telegram
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('proyecciones')}
            className={`group flex items-center gap-3 p-3.5 rounded-2xl border text-left transition-all duration-200 cursor-pointer ${
              activeSubTab === 'proyecciones'
                ? 'bg-gradient-to-r from-blue-900 to-indigo-900 text-white border-blue-950 shadow-md shadow-blue-900/20'
                : 'bg-white text-slate-700 border-slate-200/80 hover:border-emerald-300 hover:bg-emerald-50/40'
            }`}
          >
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
              activeSubTab === 'proyecciones' ? 'bg-white/15 text-emerald-300' : 'bg-emerald-50 text-emerald-700 group-hover:bg-emerald-100'
            }`}>
              <TrendingUp size={18} />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-xs font-black block truncate">Proyecciones</span>
              <p className={`text-[10px] font-medium truncate mt-0.5 ${activeSubTab === 'proyecciones' ? 'text-blue-200' : 'text-slate-400'}`}>
                Metas e ingresos
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="p-4 sm:p-6">
        {successMsg && (
          <div className="mb-6 flex items-center space-x-3 bg-emerald-50 border border-emerald-200 text-emerald-800 p-4 rounded-2xl text-sm font-bold">
            <CheckCircle className="text-emerald-500 shrink-0" size={18} />
            <span>{successMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div className="mb-6 flex items-center space-x-3 bg-red-50 border border-red-200 text-red-800 p-4 rounded-2xl text-sm font-bold">
            <AlertCircle className="text-red-500 shrink-0" size={18} />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* ================= CONTENIDOS TAB ================= */}
        {activeSubTab === 'config' && (
          <>
            {/* Sub navegación de Contenidos Web en cuadrícula limpia (sin scroll horizontal) */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 mb-6 bg-slate-100/80 p-1.5 rounded-2xl border border-slate-200/70">
              <button 
                type="button"
                onClick={() => setActiveConfigTab('general')}
                className={`px-3 py-2.5 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeConfigTab === 'general' ? 'bg-white text-blue-900 shadow-sm font-black' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Settings size={14} className={activeConfigTab === 'general' ? 'text-blue-900' : 'text-slate-400'} />
                <span className="truncate">General</span>
              </button>
              <button 
                type="button"
                onClick={() => setActiveConfigTab('actividades')}
                className={`px-3 py-2.5 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeConfigTab === 'actividades' ? 'bg-white text-blue-900 shadow-sm font-black' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span className="truncate">Actividades ({config.actividadesCulturales?.length || 0})</span>
              </button>
              <button 
                type="button"
                onClick={() => setActiveConfigTab('experiencias')}
                className={`px-3 py-2.5 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeConfigTab === 'experiencias' ? 'bg-white text-blue-900 shadow-sm font-black' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span className="truncate">Experiencias ({config.experienciasUnicas?.length || 0})</span>
              </button>
              <button 
                type="button"
                onClick={() => setActiveConfigTab('alianzas')}
                className={`px-3 py-2.5 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeConfigTab === 'alianzas' ? 'bg-white text-blue-900 shadow-sm font-black' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Handshake size={14} className="text-amber-600 shrink-0" />
                <span className="truncate">Alianzas ({config.alianzas?.length || DEFAULT_ALIANZAS.length})</span>
              </button>
            </div>

            {/* General Sub-Tab */}
            {activeConfigTab === 'general' && (
              <form onSubmit={handleSaveConfig} className="space-y-8 max-w-4xl pt-2">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  
                  {/* Título */}
                  <div className="space-y-2">
                    <label className="text-xs font-extrabold uppercase tracking-wider text-slate-500" htmlFor="titulo">Título de la Convención</label>
                    <input 
                      type="text" 
                      id="titulo"
                      name="titulo"
                      value={config.titulo}
                      onChange={handleConfigChange}
                      required
                      placeholder="Ej. Distrito D3 Guatemala"
                      className="w-full bg-slate-50 border border-slate-200 focus:border-blue-900 rounded-2xl px-4 py-3 text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-900/10 transition-all font-semibold"
                    />
                  </div>

                  {/* Lema */}
                  <div className="space-y-2">
                    <label className="text-xs font-extrabold uppercase tracking-wider text-slate-500" htmlFor="lema">Lema / Frase Lionística</label>
                    <input 
                      type="text" 
                      id="lema"
                      name="lema"
                      value={config.lema}
                      onChange={handleConfigChange}
                      required
                      placeholder="Ej. Rugiendo con fuerza..."
                      className="w-full bg-slate-50 border border-slate-200 focus:border-blue-900 rounded-2xl px-4 py-3 text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-900/10 transition-all font-semibold"
                    />
                  </div>

                  {/* Texto Descriptivo de Fecha (Hero) */}
                  <div className="space-y-2">
                    <label className="text-xs font-extrabold uppercase tracking-wider text-slate-500" htmlFor="fechaEventoTexto">
                      Fechas del Evento (Texto Descriptivo)
                    </label>
                    <input 
                      type="text" 
                      id="fechaEventoTexto"
                      name="fechaEventoTexto"
                      value={config.fechaEventoTexto || ''}
                      onChange={handleConfigChange}
                      placeholder="Ej. Del 19 al 22 de Marzo, 2026"
                      className="w-full bg-slate-50 border border-slate-200 focus:border-blue-900 rounded-2xl px-4 py-3 text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-900/10 transition-all font-semibold"
                    />
                    <span className="text-[11px] text-slate-400 font-medium">Visible en la tarjeta principal y hero</span>
                  </div>

                  {/* Fecha ISO Cuenta Regresiva */}
                  <div className="space-y-2">
                    <label className="text-xs font-extrabold uppercase tracking-wider text-slate-500" htmlFor="fechaEvento">
                      Fecha Inicio (Para Reloj de Cuenta Regresiva)
                    </label>
                    <input 
                      type="date" 
                      id="fechaEvento"
                      name="fechaEvento"
                      value={config.fechaEvento}
                      onChange={handleConfigChange}
                      required
                      className="w-full bg-slate-50 border border-slate-200 focus:border-blue-900 rounded-2xl px-4 py-3 text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-900/10 transition-all font-semibold"
                    />
                    <span className="text-[11px] text-slate-400 font-medium">Formato YYYY-MM-DD para calcular días restantes</span>
                  </div>

                  {/* Sede Principal */}
                  <div className="space-y-2 md:col-span-2">
                    <label className="text-xs font-extrabold uppercase tracking-wider text-slate-500" htmlFor="horaEvento">Lugar / Sede Principal</label>
                    <input 
                      type="text" 
                      id="horaEvento"
                      name="horaEvento"
                      value={config.horaEvento}
                      onChange={handleConfigChange}
                      required
                      placeholder="Ej. Quetzaltenango, Guatemala"
                      className="w-full bg-slate-50 border border-slate-200 focus:border-blue-900 rounded-2xl px-4 py-3 text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-900/10 transition-all font-semibold"
                    />
                  </div>

                  {/* Fotografía Sede */}
                  <div className="md:col-span-2 space-y-3 bg-slate-50/70 p-5 rounded-2xl border border-slate-200/80">
                    <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700">Fotografía de la Sede</label>
                    
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                      <div className="sm:col-span-6">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="w-full flex flex-col items-center justify-center p-6 border-2 border-dashed border-slate-300 hover:border-blue-900 rounded-2xl bg-white transition-all cursor-pointer group"
                        >
                          <input 
                            type="file"
                            ref={fileInputRef}
                            onChange={handleImageChange}
                            accept="image/*"
                            className="hidden"
                          />
                          <UploadCloud className="w-10 h-10 text-slate-400 group-hover:text-blue-900 transition-colors" />
                          <span className="mt-2 text-xs font-black text-slate-700 group-hover:text-blue-900 transition-colors uppercase tracking-wider">
                            {imageFile ? 'Cambiar Imagen' : 'Subir Imagen Sede'}
                          </span>
                          <span className="text-[10px] text-slate-400 mt-1">Formatos: JPG, PNG. Máx. 10MB</span>
                        </button>
                      </div>

                      <div className="sm:col-span-6">
                        {imagePreview ? (
                          <div className="relative w-full h-36 rounded-2xl overflow-hidden border border-slate-200 shadow-md">
                            <img src={imagePreview} alt="Sede de Convención" className="w-full h-full object-cover" />
                            {imageFile && (
                              <div className="absolute top-2 right-2 bg-yellow-500 text-blue-955 text-[9px] font-black px-2 py-0.5 rounded-md uppercase tracking-wider shadow">
                                Por guardar
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="w-full h-36 rounded-2xl bg-slate-100 flex flex-col items-center justify-center text-slate-400 border border-slate-200">
                            <ImageIcon size={28} />
                            <span className="text-[10px] font-bold mt-1">Sin fotografía seleccionada</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Textos de la Sede Oficial */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700 block" htmlFor="fotoSedeEtiqueta">
                          Etiqueta sobre la Foto de Sede
                        </label>
                        <input
                          type="text"
                          id="fotoSedeEtiqueta"
                          name="fotoSedeEtiqueta"
                          value={config.fotoSedeEtiqueta || ''}
                          onChange={handleConfigChange}
                          placeholder="Ej. Sede Oficial"
                          className="w-full bg-slate-50 border border-slate-200 focus:border-blue-900 rounded-xl px-4 py-2.5 text-slate-800 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-blue-900/10"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700 block" htmlFor="fotoSedeDescripcion">
                          Descripción de la Sede
                        </label>
                        <input
                          type="text"
                          id="fotoSedeDescripcion"
                          name="fotoSedeDescripcion"
                          value={config.fotoSedeDescripcion || ''}
                          onChange={handleConfigChange}
                          placeholder="Ej. Quetzaltenango, Guatemala — Ciudad de la Estrella"
                          className="w-full bg-slate-50 border border-slate-200 focus:border-blue-900 rounded-xl px-4 py-2.5 text-slate-800 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-blue-900/10"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Fotografía de Fondo del Encabezado (Header Background Image & Transparency) */}
                  <div className="md:col-span-2 space-y-4 bg-gradient-to-br from-slate-900 to-blue-955 p-6 rounded-2xl border-2 border-yellow-500/30 text-white shadow-xl">
                    <div className="flex items-center justify-between border-b border-white/10 pb-3">
                      <div>
                        <span className="text-[10px] font-black uppercase tracking-widest text-yellow-400 block">Encabezado de Convención</span>
                        <h4 className="text-base font-extrabold text-white">Imagen de Fondo & Transparencia del Header</h4>
                      </div>
                      {headerBgPreview && (
                        <button
                          type="button"
                          onClick={handleRemoveHeaderBg}
                          className="text-xs text-red-400 hover:text-red-300 font-bold underline cursor-pointer"
                        >
                          Quitar Imagen
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                      <div className="sm:col-span-6 space-y-2">
                        <button
                          type="button"
                          onClick={() => headerBgFileInputRef.current?.click()}
                          className="w-full flex flex-col items-center justify-center p-6 border-2 border-dashed border-white/20 hover:border-yellow-500 rounded-2xl bg-blue-900/50 hover:bg-blue-900/80 transition-all cursor-pointer group"
                        >
                          <input 
                            type="file"
                            ref={headerBgFileInputRef}
                            onChange={handleHeaderBgChange}
                            accept="image/*"
                            className="hidden"
                          />
                          <UploadCloud className="w-10 h-10 text-yellow-400 group-hover:scale-110 transition-transform" />
                          <span className="mt-2 text-xs font-black text-white group-hover:text-yellow-300 transition-colors uppercase tracking-wider">
                            {headerBgFile || headerBgPreview ? 'Cambiar Imagen de Fondo' : 'Subir Imagen para Header'}
                          </span>
                          <span className="text-[10px] text-slate-350 mt-1">Recomendado: 1920x1080px (JPG/PNG). Máx. 10MB</span>
                        </button>
                      </div>

                      <div className="sm:col-span-6 space-y-3">
                        {headerBgPreview ? (
                          <div className="relative w-full h-36 rounded-2xl overflow-hidden border border-white/20 shadow-xl group">
                            {/* Background Image Preview */}
                            <img src={headerBgPreview} alt="Fondo del Encabezado" className="w-full h-full object-cover" />
                            {/* Simulated Overlay Preview */}
                            <div 
                              className="absolute inset-0 bg-gradient-to-br from-blue-955 via-blue-900 to-indigo-955 flex flex-col items-center justify-center p-3 text-center transition-opacity"
                              style={{ opacity: (config.headerBgOverlayOpacity !== undefined ? config.headerBgOverlayOpacity : 75) / 100 }}
                            >
                              <span className="text-xs font-black text-yellow-300 uppercase tracking-widest">Vista Previa Overlay</span>
                              <span className="text-[10px] text-white font-serif italic mt-1">"Rugiendo con fuerza..."</span>
                            </div>
                            {headerBgFile && (
                              <div className="absolute top-2 right-2 bg-yellow-500 text-blue-955 text-[9px] font-black px-2 py-0.5 rounded-md uppercase tracking-wider shadow z-10">
                                Por guardar
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="w-full h-36 rounded-2xl bg-blue-955/70 flex flex-col items-center justify-center text-slate-350 border border-white/10 text-center p-4">
                            <ImageIcon size={28} className="text-yellow-400/60" />
                            <span className="text-[11px] font-bold mt-1 text-slate-200">Sin imagen personalizada</span>
                            <span className="text-[9px] text-slate-400">Se usará el degradado Azul Regio por defecto</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Transparencia / Opacidad Slider */}
                    <div className="pt-2 border-t border-white/10 space-y-2">
                      <div className="flex justify-between items-center text-xs font-bold">
                        <label htmlFor="headerBgOverlayOpacity" className="text-slate-200">
                          Intensidad del Filtro Azul / Cobertura: <span className="text-yellow-400 font-extrabold">{config.headerBgOverlayOpacity !== undefined ? config.headerBgOverlayOpacity : 75}% Opaco</span>
                        </label>
                        <span className="text-[10px] text-slate-400">
                          (Valores bajos = foto más visible | Valores altos = texto más legible)
                        </span>
                      </div>
                      <input 
                        type="range"
                        id="headerBgOverlayOpacity"
                        name="headerBgOverlayOpacity"
                        min="10"
                        max="95"
                        step="5"
                        value={config.headerBgOverlayOpacity !== undefined ? config.headerBgOverlayOpacity : 75}
                        onChange={handleConfigChange}
                        className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-yellow-400"
                      />
                    </div>
                  </div>

                  {/* Checkbox Inscripciones Abiertas */}
                  <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="flex items-start space-x-3 bg-blue-50/50 p-4 border border-blue-100 rounded-2xl">
                      <input
                        type="checkbox"
                        id="inscripcionesAbiertas"
                        name="inscripcionesAbiertas"
                        checked={config.inscripcionesAbiertas}
                        onChange={handleToggleChange}
                        className="w-5 h-5 mt-0.5 accent-blue-900 rounded focus:ring-0 focus:outline-none cursor-pointer shrink-0"
                      />
                      <div>
                        <label htmlFor="inscripcionesAbiertas" className="font-extrabold text-slate-800 text-sm select-none cursor-pointer block">
                          Habilitar Pre-inscripciones
                        </label>
                        <p className="text-[10px] text-slate-500 mt-0.5">
                          Permite registrarse en la landing. Si se desactiva, muestra &ldquo;Inscripciones Abiertas Muy Pronto&rdquo;.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start space-x-3 bg-amber-50/60 p-4 border border-amber-200/80 rounded-2xl">
                      <input
                        type="checkbox"
                        id="revelarAgendaOficial"
                        name="revelarAgendaOficial"
                        checked={!!config.revelarAgendaOficial}
                        onChange={handleToggleChange}
                        className="w-5 h-5 mt-0.5 accent-amber-600 rounded focus:ring-0 focus:outline-none cursor-pointer shrink-0"
                      />
                      <div>
                        <label htmlFor="revelarAgendaOficial" className="font-extrabold text-slate-800 text-sm select-none cursor-pointer block">
                          Publicar Agenda y Experiencias Oficiales
                        </label>
                        <p className="text-[10px] text-slate-600 mt-0.5">
                          Muestra en la web las tarjetas creadas en <em>Actividades</em> y <em>Experiencias</em> en lugar del modo expectativa.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Configuración de Gmail & Webhook de Google Apps Script */}
                  <div className="md:col-span-2 bg-slate-50 border border-slate-200/80 rounded-2xl p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
                      <div>
                        <h4 className="text-xs font-black uppercase tracking-wider text-blue-900 flex items-center space-x-2">
                          <Mail size={16} className="text-rose-600" />
                          <span>Automatización de Correos con Gmail</span>
                        </h4>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Envíos automáticos desde <strong>{DEFAULT_GMAIL_SENDER}</strong> al pre-inscribirse, pagar con BAC o confirmar depósito.
                        </p>
                      </div>
                      <div className="flex items-center space-x-2">
                        <button
                          type="button"
                          onClick={handleTestGmailConnection}
                          disabled={isTestingGmail}
                          className="bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-[10px] font-bold px-3 py-1.5 rounded-lg transition-colors flex items-center space-x-1.5 disabled:opacity-50 cursor-pointer shadow-sm"
                        >
                          {isTestingGmail ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} className="text-rose-600" />}
                          <span>Probar Envío</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowScriptGuideModal(true)}
                          className="bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 text-[10px] font-bold px-3 py-1.5 rounded-lg transition-colors flex items-center space-x-1 cursor-pointer"
                        >
                          <span>Guía Apps Script</span>
                        </button>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label className="text-xs font-bold text-slate-700 block mb-1" htmlFor="googleScriptUrl">
                          URL del Webhook de Google Apps Script (GmailApp)
                        </label>
                        <input
                          id="googleScriptUrl"
                          name="googleScriptUrl"
                          type="url"
                          value={config.googleScriptUrl || ''}
                          onChange={handleConfigChange}
                          placeholder={DEFAULT_GOOGLE_SCRIPT_URL}
                          className="w-full bg-white border border-slate-200 focus:border-blue-900 rounded-xl px-4 py-2.5 text-slate-800 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-900/10 transition-all font-semibold"
                        />
                        <p className="text-[10px] text-slate-400 mt-1">
                          Deja en blanco para usar la URL oficial por defecto desplegada en el proyecto.
                        </p>
                      </div>

                      {/* Plantilla de Correo de Pre-Inscripción */}
                      <div>
                        <label className="text-xs font-bold text-slate-700 block mb-1" htmlFor="mensajeBienvenidaEmail">
                          Texto del Correo de Pre-Inscripción (Bienvenida)
                        </label>
                        <textarea
                          id="mensajeBienvenidaEmail"
                          name="mensajeBienvenidaEmail"
                          rows={2}
                          value={config.mensajeBienvenidaEmail || '¡Bienvenido, Compañero León! Tu pre-inscripción a la Convención ha sido confirmada con éxito. A partir de este momento recibirás información oportuna de primera mano sobre los avances, actividades y beneficios tempranos por tu confirmación.'}
                          onChange={handleConfigChange}
                          placeholder="Escribe el cuerpo del correo que se enviará automáticamente..."
                          className="w-full bg-white border border-slate-200 focus:border-blue-900 rounded-xl p-3.5 text-slate-800 text-xs focus:outline-none focus:ring-2 focus:ring-blue-900/10 transition-all font-semibold"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Configuración Financiera, Cuotas y Aforo */}
                  <div className="md:col-span-2 bg-slate-50 border border-slate-200/80 rounded-2xl p-5 space-y-4">
                    <div className="border-b border-slate-200 pb-3">
                      <h4 className="text-xs font-black uppercase tracking-wider text-blue-900 flex items-center space-x-2">
                        <CreditCard size={16} className="text-emerald-600" />
                        <span>Parámetros Financieros, Cuotas & Meta de Aforo</span>
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Define los costos base de inscripción, la meta de asistencia y las cuentas bancarias oficiales para transferencias.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Tarifa Base */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700 block" htmlFor="tarifaBase">
                          Tarifa Base de Pre-inscripción (Q)
                        </label>
                        <div className="relative">
                          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">Q</span>
                          <input
                            id="tarifaBase"
                            name="tarifaBase"
                            type="number"
                            min="1"
                            value={config.tarifaBase !== undefined ? config.tarifaBase : 650}
                            onChange={handleConfigChange}
                            required
                            placeholder="650"
                            className="w-full bg-white border border-slate-200 focus:border-blue-900 rounded-xl pl-8 pr-4 py-2.5 text-slate-800 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-blue-900/10 transition-all"
                          />
                        </div>
                        <span className="text-[10px] text-slate-400">Tarifa mostrada por defecto en el asistente de registro.</span>
                      </div>

                      {/* Meta de Aforo */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700 block" htmlFor="aforoMeta">
                          Meta de Aforo (Número de Participantes)
                        </label>
                        <div className="relative">
                          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">👥</span>
                          <input
                            id="aforoMeta"
                            name="aforoMeta"
                            type="number"
                            min="10"
                            value={config.aforoMeta !== undefined ? config.aforoMeta : 300}
                            onChange={handleConfigChange}
                            required
                            placeholder="300"
                            className="w-full bg-white border border-slate-200 focus:border-blue-900 rounded-xl pl-10 pr-4 py-2.5 text-slate-800 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-blue-900/10 transition-all"
                          />
                        </div>
                        <span className="text-[10px] text-slate-400">Capacidad proyectada para cálculos de % de ocupación.</span>
                      </div>

                      {/* Cuenta BAC Credomatic Convención */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700 block" htmlFor="cuentaBancariaBanrural">
                          Número de Cuenta BAC Credomatic (Monetaria — Convención)
                        </label>
                        <input
                          id="cuentaBancariaBanrural"
                          name="cuentaBancariaBanrural"
                          type="text"
                          value={config.cuentaBancariaBanrural || '908326358'}
                          onChange={handleConfigChange}
                          placeholder="908326358"
                          className="w-full bg-white border border-slate-200 focus:border-blue-900 rounded-xl px-4 py-2.5 text-slate-800 text-xs font-mono font-bold focus:outline-none focus:ring-2 focus:ring-blue-900/10 transition-all"
                        />
                        <span className="text-[10px] text-slate-400">Cuenta bancaria monetaria oficial de BAC Credomatic destinada a Convención.</span>
                      </div>

                      {/* Nombre Cuenta */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700 block" htmlFor="nombreCuentaBancaria">
                          Nombre del Titular de la Cuenta
                        </label>
                        <input
                          id="nombreCuentaBancaria"
                          name="nombreCuentaBancaria"
                          type="text"
                          value={config.nombreCuentaBancaria || 'Club de Leones Quetzaltenango'}
                          onChange={handleConfigChange}
                          placeholder="Club de Leones Quetzaltenango"
                          className="w-full bg-white border border-slate-200 focus:border-blue-900 rounded-xl px-4 py-2.5 text-slate-800 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-blue-900/10 transition-all"
                        />
                        <span className="text-[10px] text-slate-400">Titular verificado para emisión de boletas y transferencias BAC.</span>
                      </div>

                      {/* Nombre del Banco */}
                      <div className="space-y-1.5 sm:col-span-2">
                        <label className="text-xs font-bold text-slate-700 block" htmlFor="bancoNombre">
                          Banco y Tipo de Cuenta Oficial
                        </label>
                        <input
                          id="bancoNombre"
                          name="bancoNombre"
                          type="text"
                          value={config.bancoNombre || 'BAC Credomatic Monetaria'}
                          onChange={handleConfigChange}
                          placeholder="BAC Credomatic Monetaria"
                          className="w-full bg-white border border-slate-200 focus:border-blue-900 rounded-xl px-4 py-2.5 text-slate-800 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-blue-900/10 transition-all"
                        />
                      </div>

                      {/* Tarifas de Paquetes Adicionales */}
                      <div className="sm:col-span-2 pt-3 border-t border-slate-200/70">
                        <p className="text-[11px] font-black uppercase tracking-wider text-slate-500 mb-3">
                          Tarifas de Paquetes Adicionales (Landing Pública)
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="space-y-1">
                            <label className="text-[11px] font-bold text-slate-700 block" htmlFor="tarifaHotel">
                              Hospedaje / Hotel (Q)
                            </label>
                            <input
                              id="tarifaHotel"
                              name="tarifaHotel"
                              type="number"
                              min="0"
                              value={config.tarifaHotel !== undefined ? config.tarifaHotel : 400}
                              onChange={handleConfigChange}
                              className="w-full bg-white border border-slate-200 focus:border-blue-900 rounded-xl px-3.5 py-2 text-xs font-bold text-slate-800"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] font-bold text-slate-700 block" htmlFor="tarifaCultural">
                              Actividad Cultural (Q)
                            </label>
                            <input
                              id="tarifaCultural"
                              name="tarifaCultural"
                              type="number"
                              min="0"
                              value={config.tarifaCultural !== undefined ? config.tarifaCultural : 150}
                              onChange={handleConfigChange}
                              className="w-full bg-white border border-slate-200 focus:border-blue-900 rounded-xl px-3.5 py-2 text-xs font-bold text-slate-800"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] font-bold text-slate-700 block" htmlFor="tarifaFamiliar">
                              Acompañante / Familiar (Q)
                            </label>
                            <input
                              id="tarifaFamiliar"
                              name="tarifaFamiliar"
                              type="number"
                              min="0"
                              value={config.tarifaFamiliar !== undefined ? config.tarifaFamiliar : 450}
                              onChange={handleConfigChange}
                              className="w-full bg-white border border-slate-200 focus:border-blue-900 rounded-xl px-3.5 py-2 text-xs font-bold text-slate-800"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Palabras Clave de Descuento (Cupones Promocionales) */}
                  <div className="md:col-span-2 bg-emerald-50/60 border border-emerald-200/80 rounded-2xl p-5 space-y-4">
                    <div className="border-b border-emerald-200/70 pb-3">
                      <h4 className="text-xs font-black uppercase tracking-wider text-emerald-900 flex items-center space-x-2">
                        <Sparkles size={16} className="text-emerald-600" />
                        <span>Palabras Clave de Descuento (Paso 4 de Inscripción)</span>
                      </h4>
                      <p className="text-[11px] text-emerald-800/80 mt-0.5">
                        Crea palabras clave para otorgar descuentos en porcentaje (%) o en Quetzales (Q) al momento de inscribirse. Usa 100% para cortesías/becas.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                      <div className="sm:col-span-3">
                        <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Palabra Clave</label>
                        <input
                          type="text"
                          value={newDiscountCode}
                          onChange={(e) => setNewDiscountCode(e.target.value.toUpperCase())}
                          placeholder="Ej. XELA2027"
                          className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono font-black text-slate-800"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Tipo</label>
                        <select
                          value={newDiscountType}
                          onChange={(e) => setNewDiscountType(e.target.value as 'porcentaje' | 'monto')}
                          className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-bold text-slate-800"
                        >
                          <option value="porcentaje">% Porcentaje</option>
                          <option value="monto">Q Monto Fijo</option>
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Valor</label>
                        <input
                          type="number"
                          min="1"
                          step="1"
                          value={newDiscountValue}
                          onChange={(e) => setNewDiscountValue(e.target.value)}
                          placeholder="10"
                          className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono font-black text-slate-800"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Descripción (Opcional)</label>
                        <input
                          type="text"
                          value={newDiscountDesc}
                          onChange={(e) => setNewDiscountDesc(e.target.value)}
                          placeholder="Ej. Tarifa Socio Activo"
                          className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <button
                          type="button"
                          onClick={handleAddDiscountCode}
                          className="w-full py-2 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black text-xs uppercase tracking-wider cursor-pointer transition-colors"
                        >
                          + Agregar
                        </button>
                      </div>
                    </div>

                    {(config.codigosDescuento || []).length > 0 && (
                      <div className="space-y-2 pt-2">
                        {(config.codigosDescuento || []).map((c) => (
                          <div
                            key={c.id}
                            className="flex flex-wrap items-center justify-between gap-2 bg-white border border-emerald-200/70 rounded-xl px-3.5 py-2.5 text-xs"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono font-black text-emerald-950 bg-emerald-100 px-2.5 py-0.5 rounded-md">
                                {c.codigo}
                              </span>
                              <span className="font-black text-slate-800">
                                {c.tipo === 'porcentaje' ? `${c.valor}% OFF` : `Q.${c.valor} OFF`}
                              </span>
                              {c.descripcion && (
                                <span className="text-slate-500 font-medium">• {c.descripcion}</span>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleToggleDiscountCode(c.id)}
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer ${
                                  c.activo
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-slate-200 text-slate-600'
                                }`}
                              >
                                {c.activo ? 'Activo' : 'Inactivo'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteDiscountCode(c.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                                title="Eliminar palabra clave"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Configuración de Notificaciones Telegram Bot */}
                  <div className="md:col-span-2 bg-slate-50 border border-slate-200/80 rounded-2xl p-5 space-y-4">
                    <div className="border-b border-slate-200 pb-3 flex items-center justify-between">
                      <div>
                        <h4 className="text-xs font-black uppercase tracking-wider text-blue-900 flex items-center space-x-2">
                          <Send size={16} className="text-sky-500" />
                          <span>Notificaciones por Telegram Bot API</span>
                        </h4>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Envío automático instantáneo de alertas de pre-inscripción y difusiones al canal/grupo oficial.
                        </p>
                      </div>
                      <div className="flex items-center space-x-2">
                        <button
                          type="button"
                          onClick={handleTestTelegramConnection}
                          disabled={isTestingTelegram}
                          className="bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 text-[10px] font-bold px-3 py-1.5 rounded-lg transition-colors flex items-center space-x-1.5 disabled:opacity-50 cursor-pointer"
                        >
                          {isTestingTelegram ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} className="text-sky-600" />}
                          <span>Probar Bot</span>
                        </button>
                        <a
                          href="https://t.me/ConvencionLeonesbot"
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] font-bold text-sky-600 hover:text-sky-800 flex items-center space-x-1"
                        >
                          <span>@ConvencionLeonesbot</span>
                          <ExternalLink size={12} />
                        </a>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Telegram Chat ID */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700 block" htmlFor="telegramChatId">
                          Chat ID o Canal Oficial de Telegram
                        </label>
                        <input
                          id="telegramChatId"
                          name="telegramChatId"
                          type="text"
                          value={config.telegramChatId || '1507920109'}
                          onChange={handleConfigChange}
                          placeholder="1507920109"
                          className="w-full bg-white border border-slate-200 focus:border-blue-900 rounded-xl px-4 py-2.5 text-slate-800 text-xs font-mono font-bold focus:outline-none focus:ring-2 focus:ring-blue-900/10 transition-all"
                        />
                        <span className="text-[10px] text-slate-400">ID del grupo o canal receptor de notificaciones operativas.</span>
                      </div>

                      {/* Telegram Bot Token Override */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700 block" htmlFor="telegramBotToken">
                          Token del Bot (Opcional - Reemplazar por defecto)
                        </label>
                        <input
                          id="telegramBotToken"
                          name="telegramBotToken"
                          type="password"
                          value={config.telegramBotToken || ''}
                          onChange={handleConfigChange}
                          placeholder="Dejar vacío para usar el bot preconfigurado"
                          className="w-full bg-white border border-slate-200 focus:border-blue-900 rounded-xl px-4 py-2.5 text-slate-800 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-900/10 transition-all"
                        />
                        <span className="text-[10px] text-slate-400">Si se deja en blanco, se usa el bot @ConvencionLeonesbot del sistema.</span>
                      </div>
                    </div>
                  </div>

                </div>

                <div className="pt-4 border-t border-slate-100">
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex items-center space-x-2 bg-gradient-to-r from-blue-900 to-indigo-900 hover:from-blue-950 hover:to-indigo-950 text-white font-black px-6 py-3.5 rounded-2xl text-xs uppercase tracking-wider transition-all shadow-md disabled:opacity-50"
                  >
                    {saving ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <Save size={16} />
                        <span>Guardar Datos Generales</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}

            {/* Actividades Culturales Sub-Tab */}
            {activeConfigTab === 'actividades' && (
              <div className="space-y-6 pt-2">
                <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  config.revelarAgendaOficial
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}>
                  <div className="text-xs font-semibold">
                    <span className="font-black uppercase tracking-wider mr-2">
                      {config.revelarAgendaOficial ? '✅ Visible en la Web' : '🔒 Modo Sorpresa Activo'}
                    </span>
                    {config.revelarAgendaOficial
                      ? 'Estas actividades se están mostrando en /#/convencion.'
                      : 'La web muestra tarjetas de expectativa hasta que actives la publicación oficial.'}
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleRevelarAgenda}
                    className={`px-3.5 py-2 rounded-xl text-[11px] font-black transition-all cursor-pointer shrink-0 ${
                      config.revelarAgendaOficial
                        ? 'bg-white text-emerald-800 border border-emerald-300 hover:bg-emerald-100'
                        : 'bg-amber-600 text-white hover:bg-amber-700'
                    }`}
                  >
                    {config.revelarAgendaOficial ? 'Ocultar (Modo Sorpresa)' : 'Publicar en la Web'}
                  </button>
                </div>

                <div className="flex justify-between items-center">
                  <div>
                    <h3 className="text-sm font-black uppercase tracking-wider text-slate-800">Actividades Culturales y Sociales</h3>
                    <p className="text-xs text-slate-500 mt-0.5">Se mostrarán en la sección "Agenda de Hermandad" de la página.</p>
                  </div>
                  <button
                    onClick={() => openActividadModal()}
                    className="flex items-center space-x-1.5 bg-blue-900 hover:bg-blue-955 text-white font-black px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider transition-all shadow-sm"
                  >
                    <Plus size={14} />
                    <span>Añadir Actividad</span>
                  </button>
                </div>

                {(config.actividadesCulturales || []).length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {(config.actividadesCulturales || []).map((act) => {
                      const opt = ICON_OPTIONS.find(o => o.name === act.iconName) || ICON_OPTIONS[0];
                      const IconComp = opt.Icon;
                      return (
                        <div key={act.id} className="bg-slate-50 border border-slate-150 p-6 rounded-2xl flex flex-col justify-between hover:shadow-md transition-shadow">
                          <div className="space-y-3">
                            <div className="flex justify-between items-start">
                              <div className="w-10 h-10 rounded-xl bg-blue-900/10 text-blue-900 flex items-center justify-center border border-blue-900/10">
                                <IconComp size={18} />
                              </div>
                              <div className="flex space-x-1">
                                <button
                                  onClick={() => openActividadModal(act)}
                                  className="p-1.5 hover:bg-slate-200 text-slate-650 hover:text-slate-900 rounded-lg transition-colors"
                                  title="Editar"
                                >
                                  <Edit2 size={13} />
                                </button>
                                <button
                                  onClick={() => handleDeleteActividad(act.id)}
                                  className="p-1.5 hover:bg-red-50 text-red-650 hover:text-red-800 rounded-lg transition-colors"
                                  title="Eliminar"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </div>
                            <div>
                              <h4 className="font-extrabold text-slate-800 text-base tracking-tight">{act.title}</h4>
                              <p className="text-xs text-slate-500 font-bold mt-1 flex items-center space-x-1">
                                <Clock size={12} className="text-slate-400" />
                                <span>{act.time}</span>
                              </p>
                            </div>
                            <p className="text-xs text-slate-600 font-medium leading-relaxed">{act.description}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-center py-12 border-2 border-dashed border-slate-200 bg-slate-50 rounded-2xl">
                    <Music className="w-10 h-10 text-slate-400 mx-auto" />
                    <p className="mt-3 text-slate-800 font-extrabold text-sm">Sin actividades culturales</p>
                    <p className="text-xs text-slate-500 mt-1">Crea actividades para que se visualicen en la landing page.</p>
                  </div>
                )}
              </div>
            )}

            {/* Experiencias Únicas Sub-Tab */}
            {activeConfigTab === 'experiencias' && (
              <div className="space-y-6 pt-2">
                <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  config.revelarAgendaOficial
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}>
                  <div className="text-xs font-semibold">
                    <span className="font-black uppercase tracking-wider mr-2">
                      {config.revelarAgendaOficial ? '✅ Visible en la Web' : '🔒 Modo Sorpresa Activo'}
                    </span>
                    {config.revelarAgendaOficial
                      ? 'Estas experiencias se están mostrando en /#/convencion.'
                      : 'La web muestra tarjetas de expectativa hasta que actives la publicación oficial.'}
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleRevelarAgenda}
                    className={`px-3.5 py-2 rounded-xl text-[11px] font-black transition-all cursor-pointer shrink-0 ${
                      config.revelarAgendaOficial
                        ? 'bg-white text-emerald-800 border border-emerald-300 hover:bg-emerald-100'
                        : 'bg-amber-600 text-white hover:bg-amber-700'
                    }`}
                  >
                    {config.revelarAgendaOficial ? 'Ocultar (Modo Sorpresa)' : 'Publicar en la Web'}
                  </button>
                </div>

                <div className="flex justify-between items-center">
                  <div>
                    <h3 className="text-sm font-black uppercase tracking-wider text-slate-800">Experiencias Únicas de la Convención</h3>
                    <p className="text-xs text-slate-500 mt-0.5">Se mostrarán en la sección "Mística Leonística".</p>
                  </div>
                  <button
                    onClick={() => openExperienciaModal()}
                    className="flex items-center space-x-1.5 bg-blue-900 hover:bg-blue-955 text-white font-black px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider transition-all shadow-sm"
                  >
                    <Plus size={14} />
                    <span>Añadir Experiencia</span>
                  </button>
                </div>

                {(config.experienciasUnicas || []).length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {(config.experienciasUnicas || []).map((exp) => (
                      <div key={exp.id} className="bg-slate-50 border border-slate-150 p-6 rounded-2xl flex flex-col justify-between hover:shadow-md transition-shadow">
                        <div className="space-y-3">
                          <div className="flex justify-between items-start">
                            <span className="text-[9px] font-black uppercase tracking-wider bg-blue-105 border border-blue-200 text-blue-800 px-2.5 py-0.5 rounded-md">
                              {exp.badge}
                            </span>
                            <div className="flex space-x-1">
                              <button
                                  onClick={() => openExperienciaModal(exp)}
                                  className="p-1.5 hover:bg-slate-200 text-slate-650 hover:text-slate-900 rounded-lg transition-colors"
                                  title="Editar"
                                >
                                  <Edit2 size={13} />
                                </button>
                                <button
                                  onClick={() => handleDeleteExperiencia(exp.id)}
                                  className="p-1.5 hover:bg-red-50 text-red-650 hover:text-red-800 rounded-lg transition-colors"
                                  title="Eliminar"
                                >
                                  <Trash2 size={13} />
                                </button>
                            </div>
                          </div>
                          <h4 className="font-extrabold text-slate-800 text-base tracking-tight">{exp.title}</h4>
                          <p className="text-xs text-slate-600 font-medium leading-relaxed">{exp.desc}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-12 border-2 border-dashed border-slate-200 bg-slate-50 rounded-2xl">
                    <Compass className="w-10 h-10 text-slate-400 mx-auto" />
                    <p className="mt-3 text-slate-800 font-extrabold text-sm">Sin experiencias configuradas</p>
                    <p className="text-xs text-slate-500 mt-1">Crea experiencias únicas sobre mística o liderazgo leonístico.</p>
                  </div>
                )}
              </div>
            )}

            {/* Alianzas & Patrocinadores Sub-Tab */}
            {activeConfigTab === 'alianzas' && (() => {
              const allAlianzas = (config.alianzas && config.alianzas.length > 0) ? config.alianzas : DEFAULT_ALIANZAS;
              const visiblesCount = allAlianzas.filter(a => !a.oculto).length;
              const ocultosCount = allAlianzas.filter(a => !!a.oculto).length;
              const filteredAlianzas = allAlianzas.filter(a => {
                if (alianzaFilter === 'visibles') return !a.oculto;
                if (alianzaFilter === 'ocultos') return !!a.oculto;
                return true;
              });

              return (
                <div className="space-y-5 pt-1">
                  {/* Cabecera + Filtros de Visibilidad */}
                  <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-gradient-to-r from-slate-50 to-amber-50/40 border border-slate-200/80 p-5 rounded-3xl">
                    <div>
                      <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 flex items-center space-x-2">
                        <Handshake size={18} className="text-amber-600" />
                        <span>Alianzas, Logos & Patrocinadores</span>
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5 font-medium">
                        Oculta temporalmente logotipos pendientes de confirmación sin eliminarlos ni volverlos a subir.
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-3">
                        <button
                          type="button"
                          onClick={() => setAlianzaFilter('todos')}
                          className={`px-3 py-1 rounded-full text-[11px] font-black transition-all cursor-pointer ${
                            alianzaFilter === 'todos' ? 'bg-blue-900 text-white shadow-xs' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          Todos ({allAlianzas.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setAlianzaFilter('visibles')}
                          className={`px-3 py-1 rounded-full text-[11px] font-black transition-all cursor-pointer flex items-center gap-1 ${
                            alianzaFilter === 'visibles' ? 'bg-emerald-600 text-white shadow-xs' : 'bg-white border border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                          }`}
                        >
                          <Eye size={11} />
                          <span>Visibles ({visiblesCount})</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setAlianzaFilter('ocultos')}
                          className={`px-3 py-1 rounded-full text-[11px] font-black transition-all cursor-pointer flex items-center gap-1 ${
                            alianzaFilter === 'ocultos' ? 'bg-amber-600 text-white shadow-xs' : 'bg-white border border-amber-300 text-amber-800 hover:bg-amber-50'
                          }`}
                        >
                          <EyeOff size={11} />
                          <span>Ocultos ({ocultosCount})</span>
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openAlianzaModal()}
                      className="flex items-center space-x-2 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-blue-950 font-black px-5 py-3 rounded-2xl text-xs uppercase tracking-wider transition-all shadow-md active:scale-95 shrink-0 cursor-pointer"
                    >
                      <Plus size={16} />
                      <span>Añadir Logo / Alianza</span>
                    </button>
                  </div>

                  {/* Grid de Tarjetas de Alianzas */}
                  {filteredAlianzas.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                      {filteredAlianzas.map((aliado) => {
                        const isHidden = !!aliado.oculto;
                        return (
                          <div
                            key={aliado.id}
                            className={`rounded-3xl p-4 flex flex-col justify-between transition-all duration-200 relative group border-2 ${
                              isHidden
                                ? 'bg-amber-50/40 border-dashed border-amber-300 hover:border-amber-400'
                                : 'bg-white border-slate-200/80 hover:border-amber-400/70 hover:shadow-lg'
                            }`}
                          >
                            {/* Estado + Acciones Rápidas */}
                            <div className="flex items-center justify-between gap-2 mb-3">
                              {isHidden ? (
                                <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-500 text-white shadow-xs">
                                  <EyeOff size={10} />
                                  <span>Oculto</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                  <span>Visible</span>
                                </span>
                              )}

                              <div className="flex items-center space-x-1">
                                {aliado.logoUrl && (
                                  <button
                                    type="button"
                                    onClick={() => handleCleanCardBackground(aliado)}
                                    className="p-1.5 bg-amber-100 hover:bg-amber-500 hover:text-white text-amber-900 rounded-lg transition-colors cursor-pointer"
                                    title="Remover fondo negro/oscuro automáticamente"
                                  >
                                    <Wand2 size={12} />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openAlianzaModal(aliado)}
                                  className="p-1.5 bg-slate-100 hover:bg-blue-900 hover:text-white text-slate-600 rounded-lg transition-colors cursor-pointer"
                                  title="Editar Logo"
                                >
                                  <Edit2 size={12} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteAlianza(aliado.id)}
                                  className="p-1.5 bg-slate-100 hover:bg-red-600 hover:text-white text-slate-600 rounded-lg transition-colors cursor-pointer"
                                  title="Eliminar Logo"
                                >
                                  <Trash2 size={12} />
                                </button>
                              </div>
                            </div>

                            {/* Recuadro del Logotipo */}
                            <div className="flex flex-col items-center text-center">
                              <div className={`w-28 h-28 aspect-square rounded-2xl bg-white border border-slate-200 flex items-center justify-center p-3 relative overflow-hidden shadow-xs transition-all ${
                                isHidden ? 'grayscale opacity-50' : 'group-hover:scale-[1.03]'
                              }`}>
                                {aliado.logoUrl ? (
                                  <img
                                    src={aliado.logoUrl}
                                    alt={aliado.name}
                                    className="max-w-full max-h-full object-contain"
                                  />
                                ) : (
                                  <span className="text-3xl">{aliado.icon || '🦁'}</span>
                                )}
                              </div>

                              <div className="mt-3 space-y-0.5 w-full">
                                <h4 className={`font-extrabold text-xs truncate ${isHidden ? 'text-slate-500' : 'text-slate-900'}`} title={aliado.name}>
                                  {aliado.name}
                                </h4>
                                <p className="text-[10px] text-slate-500 font-semibold truncate" title={aliado.category}>
                                  {aliado.category || 'Aliado Oficial'}
                                </p>
                              </div>
                            </div>

                            {/* Botón explícito Ocultar / Mostrar */}
                            <button
                              type="button"
                              onClick={() => handleToggleOcultarAlianza(aliado)}
                              className={`mt-3.5 w-full py-2 px-3 rounded-xl text-[11px] font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer border ${
                                isHidden
                                  ? 'bg-amber-500 hover:bg-amber-600 text-white border-amber-600 shadow-sm'
                                  : 'bg-slate-50 hover:bg-amber-50 text-slate-600 hover:text-amber-800 border-slate-200 hover:border-amber-300'
                              }`}
                              title={isHidden ? 'Actualmente oculto — clic para mostrar en la web' : 'Clic para ocultar temporalmente de la web'}
                            >
                              {isHidden ? (
                                <>
                                  <EyeOff size={13} />
                                  <span>Oculto activo • Mostrar</span>
                                </>
                              ) : (
                                <>
                                  <Eye size={13} />
                                  <span>Ocultar en Web</span>
                                </>
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="text-center py-12 border-2 border-dashed border-slate-200 bg-slate-50 rounded-3xl">
                      <Handshake className="w-12 h-12 text-slate-400 mx-auto" />
                      <p className="mt-3 text-slate-800 font-extrabold text-sm">
                        {alianzaFilter === 'ocultos' ? 'No hay logotipos ocultos' : alianzaFilter === 'visibles' ? 'No hay logotipos visibles' : 'Sin alianzas registradas'}
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        {alianzaFilter !== 'todos'
                          ? 'Cambia el filtro a "Todos" para ver el resto de logotipos.'
                          : 'Haz clic en "Añadir Logo / Alianza" para crear tu primera diapositiva.'}
                      </p>
                    </div>
                  )}
                </div>
              );
            })()}

          </>
        )}

        {/* ================= DIFUSIÓN MASIVA TAB ================= */}
        {activeSubTab === 'difusion' && (
          <div className="space-y-8">
            {/* Header Hero del Centro de Difusión */}
            <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white p-6 sm:p-8 rounded-3xl shadow-xl space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center space-x-2">
                    <span className="bg-yellow-400/20 text-yellow-300 border border-yellow-400/30 text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-wider">
                      Canal Oficial de Difusión
                    </span>
                    <span className="text-xs text-blue-200 font-bold">LXXV Convención Nacional</span>
                  </div>
                  <h3 className="text-2xl font-black flex items-center space-x-2.5 mt-2">
                    <Mail size={24} className="text-yellow-400" />
                    <span>Centro de Difusión Masiva & Control de Participantes</span>
                  </h3>
                  <p className="text-xs sm:text-sm text-blue-100/90 leading-relaxed mt-1 max-w-3xl">
                    Comunícate oportunamente con los <strong>{registros.length} participantes pre-inscritos</strong>. Monitorea a quién se le envió qué mensaje y su estatus de pago para un control integral de la convención.
                  </p>
                </div>
                <div className="flex items-center space-x-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveSubTab('registros')}
                    className="flex items-center space-x-1.5 bg-white/10 hover:bg-white/20 text-white font-bold px-3.5 py-2 rounded-xl text-xs transition-colors cursor-pointer"
                  >
                    <Users size={14} />
                    <span>Ver Pre-registros</span>
                  </button>
                </div>
              </div>

              {/* KPI Cards del Centro de Difusión */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="bg-white/10 backdrop-blur-md p-3.5 rounded-2xl border border-white/10">
                  <span className="text-[10px] font-black uppercase text-blue-200 block">Total Inscritos</span>
                  <span className="text-xl font-black text-white">{registros.length}</span>
                  <p className="text-[10px] text-blue-200/70 mt-0.5">En base de datos</p>
                </div>
                <div className="bg-white/10 backdrop-blur-md p-3.5 rounded-2xl border border-white/10">
                  <span className="text-[10px] font-black uppercase text-emerald-300 block">✅ Pagados</span>
                  <span className="text-xl font-black text-emerald-300">{registros.filter(r => r.estadoPago === 'Pagado').length}</span>
                  <p className="text-[10px] text-emerald-200/70 mt-0.5">Acreditados</p>
                </div>
                <div className="bg-white/10 backdrop-blur-md p-3.5 rounded-2xl border border-white/10">
                  <span className="text-[10px] font-black uppercase text-amber-300 block">⏳ Pendientes</span>
                  <span className="text-xl font-black text-amber-300">{registros.filter(r => r.estadoPago !== 'Pagado').length}</span>
                  <p className="text-[10px] text-amber-200/70 mt-0.5">Por completar pago</p>
                </div>
                <div className="bg-white/10 backdrop-blur-md p-3.5 rounded-2xl border border-white/10">
                  <span className="text-[10px] font-black uppercase text-blue-200 block">✉️ Con Correo</span>
                  <span className="text-xl font-black text-white">{registros.filter(r => r.email && r.email.includes('@')).length}</span>
                  <p className="text-[10px] text-blue-200/70 mt-0.5">Vía Webhook Gmail</p>
                </div>
                <div className="bg-white/10 backdrop-blur-md p-3.5 rounded-2xl border border-white/10">
                  <span className="text-[10px] font-black uppercase text-emerald-300 block flex items-center space-x-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                    <span>Bot Telegram</span>
                  </span>
                  <span className="text-xl font-black text-white">{registros.filter(r => r.telegramVerificado).length}</span>
                  <p className="text-[10px] text-emerald-200/70 mt-0.5">Activos en bot</p>
                </div>
                <div className="bg-white/10 backdrop-blur-md p-3.5 rounded-2xl border border-white/10">
                  <span className="text-[10px] font-black uppercase text-purple-300 block">📨 Con Envíos</span>
                  <span className="text-xl font-black text-white">{registros.filter(r => !!r.ultimoMensajeEnviado).length}</span>
                  <p className="text-[10px] text-purple-200/70 mt-0.5">Ya notificados</p>
                </div>
              </div>
            </div>

            {/* Selector de Canal: Correo Electrónico vs Telegram */}
            <div className="flex border-b border-slate-200 pb-2 space-x-4">
              <button
                type="button"
                onClick={() => setBroadcastChannelTab('email')}
                className={`pb-2.5 px-4 font-black text-sm flex items-center space-x-2 border-b-2 transition-all cursor-pointer ${
                  broadcastChannelTab === 'email'
                    ? 'border-blue-900 text-blue-900'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Mail size={16} />
                <span>1. Boletín / Correo Masivo (Gmail Webhook)</span>
              </button>
              <button
                type="button"
                onClick={() => setBroadcastChannelTab('telegram')}
                className={`pb-2.5 px-4 font-black text-sm flex items-center space-x-2 border-b-2 transition-all cursor-pointer ${
                  broadcastChannelTab === 'telegram'
                    ? 'border-indigo-900 text-indigo-900'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Send size={16} />
                <span>2. Canal Oficial de Telegram</span>
              </button>
            </div>

            {/* Canal 1: Correo Electrónico con Plantillas Prediseñadas */}
            {broadcastChannelTab === 'email' && (
              <form onSubmit={handleSendMassEmail} className="space-y-6">
                {/* Paso 1: Selector de Plantillas Prediseñadas */}
                <div className="bg-white p-6 rounded-3xl border border-slate-200/90 shadow-sm space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <h4 className="text-sm font-black text-slate-900 uppercase tracking-wider flex items-center space-x-2">
                        <Sparkles size={16} className="text-amber-500" />
                        <span>Paso 1: Mensajes Prediseñados (Plantillas Oficiales)</span>
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Elige una plantilla prediseñada para adaptar el comunicado automáticamente con los datos y enlace QR de cada socio.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                      <button
                        type="button"
                        onClick={handleSendTestBroadcastEmail}
                        disabled={isSendingTestBroadcast}
                        className="text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3.5 py-1.5 rounded-xl transition-all flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
                        title={`Enviar una prueba con esta plantilla a ${DEFAULT_GMAIL_SENDER}`}
                      >
                        {isSendingTestBroadcast ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                        <span>{isSendingTestBroadcast ? 'Enviando Prueba...' : 'Enviar Prueba a mi Correo'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowBroadcastTemplatePreview(!showBroadcastTemplatePreview)}
                        className="text-xs font-bold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-3.5 py-1.5 rounded-xl transition-all flex items-center space-x-1.5 cursor-pointer"
                      >
                        <Eye size={14} />
                        <span>{showBroadcastTemplatePreview ? 'Ocultar Vista Previa' : 'Ver Diseño Oficial'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Botones de Plantillas */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    <button
                      type="button"
                      onClick={() => handleSelectBroadcastTemplate('recordatorio_pago')}
                      className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        broadcastTemplateTipo === 'recordatorio_pago'
                          ? 'bg-amber-50/80 border-amber-400 ring-2 ring-amber-400/40 text-amber-950 shadow-sm'
                          : 'bg-slate-50 hover:bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-base">⏳</span>
                          <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                            Cobro
                          </span>
                        </div>
                        <h5 className="text-xs font-extrabold text-slate-900">Recordatorio de Pago</h5>
                        <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                          Cuenta oficial BAC Credomatic (908326358) y pago en línea directo.
                        </p>
                      </div>
                      <span className="text-[10px] font-bold text-amber-800 mt-3 block">
                        Filtra a Pendientes
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSelectBroadcastTemplate('pago_confirmado')}
                      className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        broadcastTemplateTipo === 'pago_confirmado'
                          ? 'bg-emerald-50/80 border-emerald-400 ring-2 ring-emerald-400/40 text-emerald-950 shadow-sm'
                          : 'bg-slate-50 hover:bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-base">🎟️</span>
                          <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                            Acreditados
                          </span>
                        </div>
                        <h5 className="text-xs font-extrabold text-slate-900">Entrada QR Oficial</h5>
                        <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                          Confirmación de acreditación con enlace directo a la entrada QR.
                        </p>
                      </div>
                      <span className="text-[10px] font-bold text-emerald-800 mt-3 block">
                        Filtra a Pagados
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSelectBroadcastTemplate('pre_registro')}
                      className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        broadcastTemplateTipo === 'pre_registro'
                          ? 'bg-blue-50/80 border-blue-400 ring-2 ring-blue-400/40 text-blue-950 shadow-sm'
                          : 'bg-slate-50 hover:bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-base">🦁</span>
                          <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">
                            Bienvenida
                          </span>
                        </div>
                        <h5 className="text-xs font-extrabold text-slate-900">Pre-Inscripción</h5>
                        <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                          Recepción oficial de pre-registro con resumen de la ficha.
                        </p>
                      </div>
                      <span className="text-[10px] font-bold text-blue-800 mt-3 block">
                        Filtra a No Notificados
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSelectBroadcastTemplate('info_sedes_hospedaje')}
                      className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        broadcastTemplateTipo === 'info_sedes_hospedaje'
                          ? 'bg-indigo-50/80 border-indigo-400 ring-2 ring-indigo-400/40 text-indigo-950 shadow-sm'
                          : 'bg-slate-50 hover:bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-base">🏨</span>
                          <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
                            Logística
                          </span>
                        </div>
                        <h5 className="text-xs font-extrabold text-slate-900">Sedes y Hospedaje</h5>
                        <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                          Hoteles aliados, tarifas de descuento y sede de plenarias.
                        </p>
                      </div>
                      <span className="text-[10px] font-bold text-indigo-800 mt-3 block">
                        Para todos
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSelectBroadcastTemplate('personalizado')}
                      className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        broadcastTemplateTipo === 'personalizado'
                          ? 'bg-purple-50/80 border-purple-400 ring-2 ring-purple-400/40 text-purple-950 shadow-sm'
                          : 'bg-slate-50 hover:bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-base">✍️</span>
                          <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-purple-100 text-purple-800">
                            Libre
                          </span>
                        </div>
                        <h5 className="text-xs font-extrabold text-slate-900">Boletín Personalizado</h5>
                        <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                          Redacta comunicados y anuncios libres con membrete oficial.
                        </p>
                      </div>
                      <span className="text-[10px] font-bold text-purple-800 mt-3 block">
                        Redacción libre
                      </span>
                    </button>
                  </div>

                  {/* Vista Previa Expandible */}
                  {showBroadcastTemplatePreview && (() => {
                    const previewSample: ConvencionRegistro = {
                      id: 'CONV-DEMO',
                      nombre: 'León Ejemplo Quetzaltenango',
                      email: DEFAULT_GMAIL_SENDER,
                      telefono: '55555555',
                      club: 'Quetzaltenango',
                      cargo: 'Socio Activo',
                      distrito: 'Distrito D-3',
                      montoPagar: 550,
                      descuentoAplicado: 100,
                      estadoPago: broadcastTemplateTipo === 'pago_confirmado' ? 'Pagado' : 'Pendiente',
                      fechaRegistro: new Date().toISOString()
                    };
                    const previewTmpl = gmailService.generateTemplate(broadcastTemplateTipo, previewSample, {
                      customSubject: broadcastSubject,
                      customBody: broadcastBody,
                      useCustomBodyAsFull: isBroadcastBodyCustomized
                    });
                    return (
                      <div className="mt-4 p-5 bg-slate-900 text-slate-100 rounded-2xl border border-slate-800 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-mono font-bold text-yellow-400">
                            Diseño HTML Oficial Lions (Vista Previa Real)
                          </span>
                          <span className="text-[10px] text-slate-400">
                            Asunto: <strong className="text-white">{previewTmpl.asunto}</strong>
                          </span>
                        </div>
                        <iframe
                          title="Vista Previa HTML Oficial"
                          srcDoc={previewTmpl.cuerpoHtml}
                          sandbox="allow-same-origin"
                          className="w-full h-96 bg-white rounded-xl border border-slate-200"
                        />
                      </div>
                    );
                  })()}

                  {/* Edición de Asunto y Mensaje */}
                  <div className="pt-2 space-y-4">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-bold text-slate-700">Asunto del Correo</label>
                        <span className="text-[10px] text-slate-400">Llegará a la bandeja de entrada del socio</span>
                      </div>
                      <input 
                        type="text" 
                        required
                        value={broadcastSubject}
                        onChange={e => setBroadcastSubject(e.target.value)}
                        placeholder="Asunto oficial del comunicado..."
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold outline-none focus:ring-2 focus:ring-blue-900/10 text-slate-900"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center space-x-2">
                          <label className="block text-xs font-bold text-slate-700">Cuerpo del Mensaje</label>
                          {isBroadcastBodyCustomized && (
                            <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                              Texto Personalizado Activo
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSelectBroadcastTemplate(broadcastTemplateTipo)}
                          className="text-[10px] text-blue-900 font-bold hover:underline cursor-pointer flex items-center space-x-1"
                        >
                          <RefreshCw size={10} />
                          <span>Restaurar texto de la plantilla</span>
                        </button>
                      </div>
                      <textarea
                        required
                        rows={5}
                        value={broadcastBody}
                        onChange={e => {
                          setBroadcastBody(e.target.value);
                          setIsBroadcastBodyCustomized(true);
                        }}
                        placeholder="Contenido del mensaje..."
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs font-medium outline-none focus:ring-2 focus:ring-blue-900/10 text-slate-800 leading-relaxed font-sans"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2 mt-1.5">
                        <p className="text-[10px] text-slate-400">
                          * Cada correo se enviará personalizado mediante Google Apps Script ({DEFAULT_GMAIL_SENDER}).
                        </p>
                        <div className="flex flex-wrap items-center gap-1 text-[10px] text-slate-500">
                          <span className="font-bold">Variables:</span>
                          {['{nombre}', '{folio}', '{club}', '{monto}', '{link_pago}', '{link_pase}'].map(v => (
                            <code key={v} className="bg-slate-100 text-blue-900 px-1.5 py-0.5 rounded font-mono font-bold">
                              {v}
                            </code>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Paso 2: Destinatarios & Control de Participantes */}
                <div className="bg-white p-6 rounded-3xl border border-slate-200/90 shadow-sm space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <h4 className="text-sm font-black text-slate-900 uppercase tracking-wider flex items-center space-x-2">
                        <Users size={16} className="text-blue-900" />
                        <span>Paso 2: Control de Destinatarios, Estatus de Pago e Historial</span>
                      </h4>
                      <p className="text-xs text-slate-550 mt-0.5">
                        Verifica el estatus de pago de cada socio y qué mensaje se le ha enviado antes de emitir la difusión.
                      </p>
                    </div>
                    {/* Botones de Selección Múltiple Avanzada */}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleSelectAllGlobal}
                        className="text-xs font-bold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200/80 px-3 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap flex items-center space-x-1.5"
                        title="Seleccionar a todos los socios con correo en toda la base de datos (padrón completo)"
                      >
                        <CheckSquare size={13} />
                        <span>Todo el Padrón ({registros.filter(r => r.email && r.email.includes('@')).length})</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleSelectAllRecipients(broadcastFilteredRegistros)}
                        className={`text-xs font-bold px-3 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap flex items-center space-x-1.5 ${
                          broadcastFilteredRegistros.filter(r => r.email && r.email.includes('@')).length > 0 &&
                          broadcastFilteredRegistros.filter(r => r.email && r.email.includes('@')).every(r => broadcastSelectedIds.includes(r.id))
                            ? 'bg-amber-100 text-amber-900 hover:bg-amber-200 border border-amber-300'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        }`}
                        title="Seleccionar o deseleccionar solo los socios visibles en este filtro"
                      >
                        {broadcastFilteredRegistros.filter(r => r.email && r.email.includes('@')).length > 0 &&
                        broadcastFilteredRegistros.filter(r => r.email && r.email.includes('@')).every(r => broadcastSelectedIds.includes(r.id)) ? (
                          <>
                            <Square size={13} />
                            <span>Deseleccionar Visibles</span>
                          </>
                        ) : (
                          <>
                            <CheckSquare size={13} />
                            <span>Seleccionar Visibles ({broadcastFilteredRegistros.filter(r => r.email && r.email.includes('@')).length})</span>
                          </>
                        )}
                      </button>

                      {broadcastFilteredRegistros.filter(r => r.email && r.email.includes('@')).length > 0 && (
                        <button
                          type="button"
                          onClick={() => handleInvertFilteredSelection(broadcastFilteredRegistros)}
                          className="text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap"
                          title="Invertir la selección actual de socios visibles"
                        >
                          Invertir
                        </button>
                      )}

                      {broadcastSelectedIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setBroadcastSelectedIds([])}
                          className="text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 px-2.5 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap"
                          title="Quitar toda la selección manual"
                        >
                          Limpiar ({broadcastSelectedIds.length})
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Atajos de Selección Rápida por Estatus y Opciones de Protocolo */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5 bg-slate-50/90 p-3 rounded-2xl border border-slate-200/70 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider mr-1">
                        Marcar rápido:
                      </span>
                      <button
                        type="button"
                        onClick={() => handleSelectByCriterion('pendientes')}
                        className="px-2.5 py-1 rounded-lg bg-amber-100/80 hover:bg-amber-100 text-amber-900 font-bold text-[11px] transition-colors cursor-pointer"
                        title="Selecciona a todos los socios pendientes de pago"
                      >
                        ⏳ Solo Pendientes ({registros.filter(r => r.estadoPago !== 'Pagado' && r.email).length})
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectByCriterion('pagados')}
                        className="px-2.5 py-1 rounded-lg bg-emerald-100/80 hover:bg-emerald-100 text-emerald-900 font-bold text-[11px] transition-colors cursor-pointer"
                        title="Selecciona a todos los socios con pago confirmado"
                      >
                        ✅ Solo Pagados ({registros.filter(r => r.estadoPago === 'Pagado' && r.email).length})
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectByCriterion('sin_este_comunicado')}
                        className="px-2.5 py-1 rounded-lg bg-rose-100/80 hover:bg-rose-100 text-rose-900 font-bold text-[11px] transition-colors cursor-pointer"
                        title="Selecciona a todos los socios que aún NO han recibido la plantilla activa"
                      >
                        ⏳ Pendientes de este comunicado ({registros.filter(r => !getNotificacionesDetalle(r).hasSent(broadcastTemplateTipo) && r.email).length})
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectByCriterion('sin_notificar')}
                        className="px-2.5 py-1 rounded-lg bg-indigo-100/80 hover:bg-indigo-100 text-indigo-900 font-bold text-[11px] transition-colors cursor-pointer"
                        title="Selecciona a socios que nunca han recibido comunicados"
                      >
                        ⚪ Sin Comunicados ({registros.filter(r => !r.ultimoMensajeEnviado && r.email).length})
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectByCriterion('telegram')}
                        className="px-2.5 py-1 rounded-lg bg-teal-100/80 hover:bg-teal-100 text-teal-900 font-bold text-[11px] transition-colors cursor-pointer"
                        title="Selecciona a socios conectados con Telegram"
                      >
                        🟢 Con Telegram ({registros.filter(r => r.telegramVerificado && r.email).length})
                      </button>
                    </div>

                    {/* Toggle de Protocolo Anti-Spam / Deduplicación */}
                    <label className="flex items-center space-x-1.5 text-xs text-slate-700 font-bold cursor-pointer select-none bg-white px-2.5 py-1 rounded-xl border border-slate-200 shadow-2xs hover:border-blue-900/30">
                      <input 
                        type="checkbox"
                        checked={deduplicateEmails}
                        onChange={(e) => setDeduplicateEmails(e.target.checked)}
                        className="w-3.5 h-3.5 rounded text-blue-900 border-slate-300 focus:ring-blue-900/20 cursor-pointer"
                      />
                      <span title="Si varios registros comparten el mismo correo electrónico (ej. acompañantes o cónyuges con un mismo email), se enviará un único correo para evitar repeticiones innecesarias.">
                        🛡️ Deduplicar correos repetidos
                      </span>
                    </label>
                  </div>

                  {/* Píldoras de Filtro Rápido de Destinatarios */}
                  <div className="flex items-center space-x-2 overflow-x-auto pb-1 text-xs font-bold scrollbar-thin">
                    <button
                      type="button"
                      onClick={() => setBroadcastRecipientFilter('todos')}
                      className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                        broadcastRecipientFilter === 'todos'
                          ? 'bg-slate-900 text-white shadow-sm'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      Todos ({registros.filter(r => r.email).length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setBroadcastRecipientFilter('sin_este_comunicado')}
                      className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap flex items-center space-x-1.5 ${
                        broadcastRecipientFilter === 'sin_este_comunicado'
                          ? 'bg-rose-600 text-white shadow-sm'
                          : 'bg-rose-50 text-rose-800 hover:bg-rose-100 border border-rose-200/60'
                      }`}
                      title="Filtra a quienes tienen pendiente recibir el comunicado seleccionado"
                    >
                      <Clock size={12} className={broadcastRecipientFilter === 'sin_este_comunicado' ? 'text-white' : 'text-rose-600'} />
                      <span>Falta este comunicado ({registros.filter(r => !getNotificacionesDetalle(r).hasSent(broadcastTemplateTipo) && r.email).length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setBroadcastRecipientFilter('pendientes')}
                      className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                        broadcastRecipientFilter === 'pendientes'
                          ? 'bg-amber-600 text-white shadow-sm'
                          : 'bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200/60'
                      }`}
                    >
                      ⏳ Pendientes de Pago ({registros.filter(r => r.estadoPago !== 'Pagado' && r.email).length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setBroadcastRecipientFilter('pagados')}
                      className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                        broadcastRecipientFilter === 'pagados'
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200/60'
                      }`}
                    >
                      ✅ Pagados Confirmados ({registros.filter(r => r.estadoPago === 'Pagado' && r.email).length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setBroadcastRecipientFilter('sin_notificar')}
                      className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                        broadcastRecipientFilter === 'sin_notificar'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'bg-indigo-50 text-indigo-800 hover:bg-indigo-100 border border-indigo-200/60'
                      }`}
                    >
                      ⚪ Sin Envíos Previos ({registros.filter(r => !r.ultimoMensajeEnviado && r.email).length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setBroadcastRecipientFilter('notificados')}
                      className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                        broadcastRecipientFilter === 'notificados'
                          ? 'bg-purple-600 text-white shadow-sm'
                          : 'bg-purple-50 text-purple-800 hover:bg-purple-100 border border-purple-200/60'
                      }`}
                    >
                      📨 Ya Notificados ({registros.filter(r => !!r.ultimoMensajeEnviado && r.email).length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setBroadcastRecipientFilter('telegram_activo')}
                      className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                        broadcastRecipientFilter === 'telegram_activo'
                          ? 'bg-teal-600 text-white shadow-sm'
                          : 'bg-teal-50 text-teal-800 hover:bg-teal-100 border border-teal-200/60'
                      }`}
                    >
                      🟢 Con Telegram ({registros.filter(r => r.telegramVerificado && r.email).length})
                    </button>
                  </div>

                  {/* Buscador de Destinatarios */}
                  <div className="relative">
                    <input 
                      type="text"
                      value={broadcastRecipientSearch}
                      onChange={(e) => setBroadcastRecipientSearch(e.target.value)}
                      placeholder="Buscar por socio, DPI, email, teléfono o club..."
                      className="w-full bg-slate-50 border border-slate-200 focus:border-blue-900 rounded-xl pl-9 pr-4 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-900/10 font-medium"
                    />
                    <Search className="absolute left-3 top-2.5 text-slate-400" size={14} />
                  </div>

                  {/* Barra de Progreso en Vivo durante la difusión masiva */}
                  {broadcastProgress && (
                    <div className="bg-gradient-to-r from-blue-955 via-blue-900 to-indigo-955 text-white p-5 rounded-2xl border border-blue-800 shadow-xl space-y-3 animate-in fade-in duration-300">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2">
                          <Loader2 className="animate-spin text-amber-400" size={18} />
                          <span className="text-sm font-black uppercase tracking-wide">
                            Enviando Difusión Masiva ({broadcastProgress.current} de {broadcastProgress.total})
                          </span>
                        </div>
                        <span className="text-base font-black text-amber-400 font-mono">
                          {broadcastProgress.porcentaje}%
                        </span>
                      </div>

                      {/* Barra animada */}
                      <div className="w-full bg-blue-955/80 rounded-full h-3 p-0.5 border border-white/20 overflow-hidden">
                        <div 
                          className="bg-gradient-to-r from-amber-400 via-emerald-400 to-teal-400 h-full rounded-full transition-all duration-300 shadow-sm"
                          style={{ width: `${broadcastProgress.porcentaje}%` }}
                        />
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between text-xs text-slate-300 font-mono gap-1">
                        <span className="truncate max-w-md">
                          Destinatario: <strong className="text-white">{broadcastProgress.nombre}</strong> ({broadcastProgress.email})
                        </span>
                        <span className="text-amber-300/90 text-[11px] shrink-0">
                          * Tasa anti-spam controlada (200ms entre envíos)
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Estado de selección actual */}
                  <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="flex items-center space-x-2">
                      <Info size={16} className="text-blue-900 shrink-0" />
                      <span className="text-slate-700 font-medium">
                        {broadcastSelectedIds.length > 0 ? (
                          <>
                            <strong className="text-blue-900 font-black">{broadcastSelectedIds.length}</strong> participantes seleccionados manualmente.
                          </>
                        ) : (
                          <>
                            Sin selección manual: se enviará a los <strong className="text-blue-900 font-black">{broadcastFilteredRegistros.filter(r => r.email && r.email.includes('@')).length}</strong> participantes del filtro actual.
                          </>
                        )}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-500 font-mono">
                      Total en vista: {broadcastFilteredRegistros.length}
                    </span>
                  </div>

                  {/* Tabla / Lista de Destinatarios */}
                  {broadcastFilteredRegistros.length > 0 ? (
                    <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-2xs divide-y divide-slate-100 max-h-96 overflow-y-auto bg-white">
                      {/* Cabecera con Checkbox Maestro y Ordenamiento */}
                      <div className="bg-slate-100/95 px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-700 sticky top-0 z-10 backdrop-blur-xs border-b border-slate-200">
                        <div className="flex items-center space-x-3">
                          <input 
                            type="checkbox"
                            checked={
                              broadcastFilteredRegistros.filter(r => r.email && r.email.includes('@')).length > 0 &&
                              broadcastFilteredRegistros.filter(r => r.email && r.email.includes('@')).every(r => broadcastSelectedIds.includes(r.id))
                            }
                            onChange={() => handleToggleSelectAllRecipients(broadcastFilteredRegistros)}
                            className="w-4 h-4 rounded text-blue-900 border-slate-300 focus:ring-blue-900/20 cursor-pointer"
                            title="Seleccionar o deseleccionar todos los visibles"
                          />
                          <span className="text-[11px] uppercase tracking-wider font-black text-slate-700">
                            Destinatarios ({broadcastFilteredRegistros.length})
                          </span>
                        </div>

                        {/* Control de Orden Cronológico en Difusión */}
                        <div className="flex items-center space-x-2">
                          <span className="text-[10px] text-slate-500 font-bold hidden sm:inline flex items-center space-x-1">
                            <ArrowUpDown size={11} className="text-slate-400" />
                            <span>Ordenar:</span>
                          </span>
                          <select
                            value={broadcastSortOrder}
                            onChange={(e) => setBroadcastSortOrder(e.target.value as any)}
                            className="bg-white border border-slate-200 text-slate-700 text-[10px] font-bold rounded-lg px-2 py-1 cursor-pointer focus:outline-none focus:ring-1 focus:ring-blue-900 shadow-2xs"
                          >
                            <option value="antiguos">⏱️ Primeros Registrados (1 a N)</option>
                            <option value="recientes">🕒 Más Recientes Primero</option>
                            <option value="club">🦁 Por Club</option>
                            <option value="nombre">👤 Por Nombre</option>
                          </select>

                          <span className="text-[11px] text-blue-900 font-black font-mono bg-blue-50 px-2 py-0.5 rounded-md border border-blue-100">
                            {broadcastSelectedIds.length > 0 
                              ? `${broadcastSelectedIds.length} seleccionados` 
                              : `${broadcastFilteredRegistros.filter(r => r.email).length} con correo`}
                          </span>
                        </div>
                      </div>

                      {broadcastFilteredRegistros.map((reg) => {
                        const isSelected = broadcastSelectedIds.includes(reg.id);
                        const hasEmail = !!(reg.email && reg.email.includes('@'));
                        const isPagado = (reg.estadoPago || '').toLowerCase() === 'pagado';
                        const nro = cronoMap.get(reg.id);
                        const dt = formatRegistroDateTime(reg.fechaRegistro);

                        return (
                          <div 
                            key={reg.id}
                            className={`p-3 sm:p-4 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                              isSelected ? 'bg-blue-50/50' : 'hover:bg-slate-50/70'
                            }`}
                          >
                            <div className="flex items-start sm:items-center space-x-3 min-w-0 flex-1">
                              <input 
                                type="checkbox"
                                disabled={!hasEmail}
                                checked={isSelected}
                                onChange={() => handleToggleSelectOneRecipient(reg.id)}
                                className="w-4 h-4 rounded text-blue-900 border-slate-300 focus:ring-blue-900/20 cursor-pointer mt-1 sm:mt-0 shrink-0"
                              />

                              {/* N° Cronológico de Registro */}
                              <span 
                                className="w-7 h-7 rounded-xl bg-slate-900 text-white font-mono font-black text-[10px] flex items-center justify-center shrink-0 shadow-2xs"
                                title={`Socio N° ${nro} registrado en el sistema`}
                              >
                                #{nro || '-'}
                              </span>

                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                                  <span className="font-extrabold text-xs text-slate-900">
                                    {reg.nombre}
                                  </span>

                                  {/* Fecha y Hora de Registro */}
                                  <span 
                                    className="text-[10px] font-mono text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md flex items-center space-x-1 border border-slate-200/60"
                                    title="Fecha y hora exacta en que se registró"
                                  >
                                    <Clock size={10} className="text-blue-900" />
                                    <span>{dt.fecha} • {dt.hora}</span>
                                  </span>

                                  <span className="text-[10px] font-mono bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded">
                                    {reg.id}
                                  </span>

                                  {/* Estatus de Pago Interactivo */}
                                  <select
                                    value={reg.estadoPago || 'Pendiente'}
                                    onChange={(e) => handleUpdateEstadoPago(reg.id, e.target.value as any)}
                                    className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full border cursor-pointer ${
                                      isPagado 
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-300' 
                                        : 'bg-amber-50 text-amber-700 border-amber-300'
                                    }`}
                                    title="Modificar estatus de pago"
                                  >
                                    <option value="Pendiente">⏳ Pendiente</option>
                                    <option value="Checkout_Creado">💳 Link Creado</option>
                                    <option value="Pagado">✅ Pagado</option>
                                  </select>

                                  {/* Matriz de Notificaciones: Enviadas y Pendientes */}
                                  <div className="flex flex-wrap items-center gap-1">
                                    {getNotificacionesDetalle(reg).enviadas.map(n => (
                                      <span
                                        key={n.tipo}
                                        className={`inline-flex items-center space-x-1 ${n.badgeColor} ${n.borderColor} ${n.textColor} border px-2 py-0.5 rounded-full text-[9px] font-black shadow-2xs`}
                                        title={`Enviado con éxito: ${n.label}`}
                                      >
                                        <CheckCircle size={9} className="shrink-0" />
                                        <span>{n.shortLabel}</span>
                                      </span>
                                    ))}

                                    {getNotificacionesDetalle(reg).pendientes.map(n => (
                                      <span
                                        key={n.tipo}
                                        className="inline-flex items-center space-x-1 bg-amber-50/90 text-amber-800 border border-dashed border-amber-300 px-2 py-0.5 rounded-full text-[9px] font-bold"
                                        title={`Pendiente: ${n.label}`}
                                      >
                                        <Clock size={8} className="text-amber-600 shrink-0" />
                                        <span>Pend: {n.shortLabel}</span>
                                      </span>
                                    ))}

                                    {getNotificacionesDetalle(reg).enviadas.length === 0 && (
                                      <span className="text-[9px] text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full font-medium">
                                        ⚪ Sin envíos
                                      </span>
                                    )}

                                    {/* Botón rápido al historial */}
                                    <button
                                      type="button"
                                      onClick={() => setHistorialModalRegistro(reg)}
                                      className="inline-flex items-center space-x-0.5 text-[9px] font-bold text-blue-700 hover:text-blue-900 bg-blue-50/60 hover:bg-blue-100 px-1.5 py-0.5 rounded-full border border-blue-200 transition-colors cursor-pointer"
                                      title="Ver historial completo de envíos"
                                    >
                                      <History size={9} />
                                      <span>({reg.mensajesEnviados?.length || (reg.ultimoMensajeEnviado ? 1 : 0)})</span>
                                    </button>
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-550">
                                  <span>🦁 {reg.club} ({reg.cargo})</span>
                                  <span className="font-bold text-slate-700">
                                    Q.{(reg.montoPagar ?? 650).toLocaleString()}
                                  </span>
                                  {(reg.descuentoAplicado ?? 0) > 0 && (
                                    <span className="text-[9px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200 px-1.5 py-0.5 rounded">
                                      -Q{reg.descuentoAplicado} Club Xela
                                    </span>
                                  )}
                                  <span className={hasEmail ? "text-slate-600" : "text-red-500 font-bold"}>
                                    ✉️ {reg.email || 'Sin correo'}
                                  </span>
                                  {reg.telefono && <span>📞 {reg.telefono}</span>}
                                  {reg.telegramVerificado && (
                                    <span className="text-emerald-700 font-bold">🟢 Bot Telegram</span>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* Acciones individuales */}
                            <div className="flex items-center space-x-1.5 shrink-0 self-end sm:self-center">
                              {/* Vista previa personalizada para este socio */}
                              <button
                                type="button"
                                onClick={() => setPreviewSampleRegistro(reg)}
                                className="text-[10px] font-bold text-slate-600 hover:text-blue-900 bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center space-x-1"
                                title="Ver vista previa personalizada de cómo recibirá el correo este socio"
                              >
                                <Eye size={12} />
                                <span className="hidden sm:inline">Previa</span>
                              </button>

                              {reg.mensajesEnviados && reg.mensajesEnviados.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setHistorialModalRegistro(reg)}
                                  className="text-[10px] font-bold text-slate-600 hover:text-blue-900 bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center space-x-1"
                                  title="Ver historial de mensajes enviados"
                                >
                                  <History size={12} />
                                  <span>({reg.mensajesEnviados.length})</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleOpenEmailModal(reg, reg.estadoPago === 'Pagado' ? 'pago_confirmado' : 'recordatorio_pago')}
                                className="text-[10px] font-bold text-blue-900 hover:text-white bg-blue-50 hover:bg-blue-900 border border-blue-200 px-2.5 py-1.5 rounded-lg transition-all cursor-pointer flex items-center space-x-1"
                                title="Redactar correo individual solo a este socio"
                              >
                                <Mail size={12} />
                                <span>Individual</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="text-center py-8 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                      <Users className="mx-auto text-slate-300 mb-2" size={24} />
                      <p className="text-xs font-bold text-slate-600">No hay participantes que coincidan con este filtro.</p>
                      <button
                        type="button"
                        onClick={() => { setBroadcastRecipientFilter('todos'); setBroadcastRecipientSearch(''); }}
                        className="text-xs text-blue-900 font-black underline mt-1 cursor-pointer"
                      >
                        Ver todos los inscritos
                      </button>
                    </div>
                  )}

                  {/* Paso 3: Botón de Envío */}
                  <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="text-xs text-slate-500 space-y-1">
                      <div>
                        Plantilla activa: <strong className="text-slate-800">{broadcastTemplateTipo}</strong>
                        {deduplicateEmails && <span className="ml-2 text-emerald-600 font-bold">• Deduplicación activa</span>}
                      </div>
                      {(() => {
                        const targetList = broadcastSelectedIds.length > 0
                          ? registros.filter(r => broadcastSelectedIds.includes(r.id))
                          : broadcastFilteredRegistros.filter(r => r.email && r.email.includes('@'));
                        const alreadySentCount = targetList.filter(r => getNotificacionesDetalle(r).hasSent(broadcastTemplateTipo)).length;
                        if (alreadySentCount === 0) return null;
                        return (
                          <div className="inline-flex items-center space-x-1.5 text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
                            <AlertCircle size={13} className="text-amber-600 shrink-0" />
                            <span>
                              Atención: {alreadySentCount} de {targetList.length} destinatarios ya recibieron &ldquo;{broadcastTemplateTipo}&rdquo; anteriormente.
                            </span>
                          </div>
                        );
                      })()}
                    </div>

                    <button
                      type="submit"
                      disabled={isBroadcasting || (broadcastSelectedIds.length === 0 && broadcastFilteredRegistros.filter(r => r.email).length === 0)}
                      className="bg-blue-900 hover:bg-blue-850 text-white font-black px-6 py-3.5 rounded-2xl text-xs uppercase tracking-wider shadow-md hover:shadow-lg transition-all flex items-center justify-center space-x-2 disabled:opacity-50 cursor-pointer"
                    >
                      {isBroadcasting ? (
                        <>
                          <Loader2 className="animate-spin" size={16} />
                          <span>Enviando difusión masiva ({broadcastProgress ? `${broadcastProgress.current}/${broadcastProgress.total}` : 'Iniciando'})...</span>
                        </>
                      ) : (
                        <>
                          <Send size={16} className="text-amber-400" />
                          <span>
                            {broadcastSelectedIds.length > 0 
                              ? `Enviar Difusión a los ${broadcastSelectedIds.length} Socios Seleccionados`
                              : `Enviar Difusión a ${broadcastFilteredRegistros.filter(r => r.email).length} Socios Filtrados`
                            }
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {/* Canal 2: Telegram Broadcast */}
            {broadcastChannelTab === 'telegram' && (
              <form onSubmit={handleSendTelegramBroadcast} className="bg-slate-50 border border-slate-200/80 rounded-3xl p-6 space-y-4 max-w-4xl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-200 pb-3 gap-2">
                  <h4 className="text-sm font-black text-blue-900 uppercase tracking-wider flex items-center space-x-2">
                    <Send size={16} className="text-blue-900" />
                    <span>Publicar Anuncio en Canal / Grupo de Telegram</span>
                  </h4>
                  <div className="flex items-center space-x-2">
                    <span className="text-[10px] bg-blue-100 text-blue-800 font-extrabold px-3 py-1 rounded-full flex items-center space-x-1">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                      <span>Bot Oficial: @ConvencionLeonesbot</span>
                    </span>
                    <a
                      href="https://t.me/ConvencionLeonesbot"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[10px] bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold px-2.5 py-1 rounded-full transition-colors inline-flex items-center space-x-1"
                    >
                      <ExternalLink size={10} />
                      <span>Abrir Bot</span>
                    </a>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 bg-white border border-slate-200 p-1 rounded-xl">
                      <button
                        type="button"
                        onClick={() => setTelegramBroadcastMode('canal')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer ${
                          telegramBroadcastMode === 'canal' ? 'bg-blue-900 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        📢 Grupo / Canal Comité
                      </button>
                      <button
                        type="button"
                        onClick={() => setTelegramBroadcastMode('dm')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer ${
                          telegramBroadcastMode === 'dm' ? 'bg-sky-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        💬 Mensaje Directo a Inscritos ({registros.filter(r => !!r.telegramChatId).length})
                      </button>
                    </div>
                  </div>

                  {telegramBroadcastMode === 'canal' ? (
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-bold text-slate-700">
                          Chat ID o Canal Destino en Telegram
                        </label>
                        <button
                          type="button"
                          onClick={() => setCustomTelegramDestination('1507920109')}
                          className="text-[10px] text-blue-900 font-bold hover:underline cursor-pointer"
                        >
                          Usar Chat Oficial (1507920109)
                        </button>
                      </div>
                      <input 
                        type="text"
                        value={customTelegramDestination}
                        onChange={(e) => setCustomTelegramDestination(e.target.value)}
                        placeholder={config.telegramChatId || '1507920109 (Chat o @canal público)'}
                        className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-mono font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-900/10"
                      />
                      <p className="text-[11px] text-slate-500 mt-1">
                        Ingresa el Chat ID numérico o el alias del canal público (ej. @convencionleones). Deja en blanco para usar el chat oficial configurado.
                      </p>
                    </div>
                  ) : (
                    <div className="bg-sky-50 border border-sky-200 rounded-xl p-3 text-xs text-sky-900 font-semibold">
                      Se enviará un mensaje directo personalizado (con su nombre y folio) a los <strong>{registros.filter(r => !!r.telegramChatId).length} participantes</strong> que ya iniciaron el bot <strong>@ConvencionLeonesbot</strong>.
                    </div>
                  )}

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-bold text-slate-600">Mensaje para Telegram (Soporta HTML)</label>
                      <button
                        type="button"
                        onClick={() => setBroadcastTelegramMsg("🦁 <b>AVISO IMPORTANTE DE LA CONVENCIÓN</b>\n\nEstimados Compañeros Leones, les recordamos que pueden consultar y descargar su <b>Entrada QR Oficial</b> directamente desde nuestra plataforma:\n\n👉 https://clubdeleonesquetzaltenango.org/#/convencion\n\n¡Nos vemos muy pronto en Quetzaltenango!")}
                        className="text-[10px] text-blue-900 font-bold hover:underline cursor-pointer"
                      >
                        + Plantilla con Enlace QR
                      </button>
                    </div>
                    <textarea
                      required
                      rows={4}
                      value={broadcastTelegramMsg}
                      onChange={e => setBroadcastTelegramMsg(e.target.value)}
                      placeholder="Escribe el mensaje que se publicará en Telegram... Puedes usar <b>negrita</b> e <i>itálica</i>."
                      className="w-full bg-white border border-slate-200 rounded-xl p-4 text-sm font-semibold outline-none focus:ring-2 focus:ring-blue-900/10 text-slate-800"
                    />
                  </div>

                  {isBroadcasting && broadcastProgress && telegramBroadcastMode === 'dm' && (
                    <div className="bg-white border border-sky-200 rounded-2xl p-4 space-y-2 shadow-xs">
                      <div className="flex items-center justify-between text-xs font-bold text-sky-900">
                        <span>Enviando DM {broadcastProgress.current} de {broadcastProgress.total}: {broadcastProgress.nombre}</span>
                        <span>{broadcastProgress.porcentaje}%</span>
                      </div>
                      <div className="w-full h-2.5 bg-sky-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-sky-600 transition-all duration-300"
                          style={{ width: `${broadcastProgress.porcentaje}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={isBroadcasting}
                      className="bg-indigo-900 hover:bg-indigo-850 text-white font-black px-6 py-3.5 rounded-xl text-xs uppercase tracking-wider shadow transition-all flex items-center space-x-2 disabled:opacity-50 cursor-pointer"
                    >
                      {isBroadcasting ? (
                        <>
                          <Loader2 className="animate-spin" size={16} />
                          <span>
                            {telegramBroadcastMode === 'dm' && broadcastProgress
                              ? `Enviando DM (${broadcastProgress.current}/${broadcastProgress.total})...`
                              : 'Publicando en Telegram...'}
                          </span>
                        </>
                      ) : (
                        <>
                          <Send size={16} />
                          <span>Publicar Anuncio en Telegram</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        )}

        {/* ================= PRE-REGISTROS TAB ================= */}
        {activeSubTab === 'registros' && (
          <div className="space-y-6">
            {/* KPI Cards: Resumen de Pre-inscritos y Canales */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
              <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-100 shadow-sm flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Total Pre-inscritos</p>
                  <p className="text-xl sm:text-2xl font-black text-slate-900 mt-1">{registros.length}</p>
                  <span className="text-[10px] text-slate-500 font-medium">Registrados en web</span>
                </div>
                <div className="w-10 h-10 sm:w-12 sm:h-12 bg-blue-50 text-blue-900 rounded-xl flex items-center justify-center font-bold shrink-0">
                  <Users size={20} />
                </div>
              </div>

              <div className="bg-white p-4 sm:p-5 rounded-2xl border border-emerald-100 shadow-sm flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-wider text-emerald-600 flex items-center space-x-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                    <span>Telegram Activos</span>
                  </p>
                  <p className="text-xl sm:text-2xl font-black text-emerald-700 mt-1">
                    {registros.filter(r => r.telegramVerificado).length}
                  </p>
                  <span className="text-[10px] text-emerald-600 font-medium">Reciben difusión en bot</span>
                </div>
                <div className="w-10 h-10 sm:w-12 sm:h-12 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center font-bold shrink-0">
                  <Send size={18} />
                </div>
              </div>

              <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-100 shadow-sm flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">Recaudado / Confirmado</p>
                  <p className="text-xl sm:text-2xl font-black text-slate-900 mt-1">
                    Q{registros.filter(r => r.estadoPago === 'Pagado').reduce((acc, r) => acc + (r.montoPagar || 0), 0).toLocaleString()}
                  </p>
                  <span className="text-[10px] text-slate-500 font-medium">
                    {registros.filter(r => r.estadoPago === 'Pagado').length} Acreditados
                  </span>
                </div>
                <div className="w-10 h-10 sm:w-12 sm:h-12 bg-slate-50 text-slate-700 rounded-xl flex items-center justify-center font-bold shrink-0">
                  <CheckCircle size={20} />
                </div>
              </div>

              <div className="bg-white p-4 sm:p-5 rounded-2xl border border-amber-100 shadow-sm flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-wider text-amber-600">Pendientes de Pago</p>
                  <p className="text-xl sm:text-2xl font-black text-amber-700 mt-1">
                    {registros.filter(r => r.estadoPago !== 'Pagado').length}
                  </p>
                  <span className="text-[10px] text-amber-600 font-medium">En seguimiento</span>
                </div>
                <div className="w-10 h-10 sm:w-12 sm:h-12 bg-amber-50 text-amber-600 rounded-xl flex items-center justify-center font-bold shrink-0">
                  <Clock size={20} />
                </div>
              </div>
            </div>

            {/* Barra de Búsqueda, Filtros y Controles de Vista */}
            <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200/80 shadow-sm space-y-4">
              {/* Fila Superior: Buscador + Controles de Orden y Modo de Vista */}
              <div className="flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-3">
                {/* Buscador Rápido */}
                <div className="relative flex-1 max-w-lg">
                  <input 
                    type="text" 
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Buscar por socio, club, DPI, folio, email o teléfono..."
                    className="w-full bg-slate-50 border border-slate-200 focus:border-blue-900 rounded-2xl pl-10 pr-8 py-2.5 text-slate-800 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-900/10 transition-all font-medium"
                  />
                  <Search className="absolute left-3.5 top-3 text-slate-400" size={16} />
                  {searchTerm && (
                    <button
                      type="button"
                      onClick={() => setSearchTerm('')}
                      className="absolute right-3 top-3 text-slate-400 hover:text-slate-600 text-xs font-bold"
                    >
                      ✕
                    </button>
                  )}
                </div>

                {/* Controles de Orden y Acciones */}
                <div className="flex flex-wrap items-center gap-2 justify-between lg:justify-end">
                  {/* Selector de Orden Cronológico */}
                  <div className="flex items-center space-x-1.5 bg-slate-100 p-1 rounded-2xl border border-slate-200/80">
                    <span className="text-[10px] font-bold text-slate-500 pl-2 hidden sm:inline flex items-center space-x-1">
                      <ArrowUpDown size={12} className="text-slate-400" />
                      <span>Orden:</span>
                    </span>
                    <select
                      value={sortOrder}
                      onChange={(e) => setSortOrder(e.target.value as any)}
                      className="bg-white border-0 text-slate-800 text-xs font-bold rounded-xl px-2.5 py-1.5 cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-900/10 shadow-2xs"
                      title="Seleccionar criterio de ordenamiento de la lista"
                    >
                      <option value="antiguos">⏱️ Primeros Registrados (1 a N • Orden en que se dio)</option>
                      <option value="recientes">🕒 Más Recientes Primero</option>
                      <option value="club">🦁 Por Club (A-Z)</option>
                      <option value="nombre">👤 Por Nombre (A-Z)</option>
                      <option value="pago">💰 Pagados Primero</option>
                    </select>
                  </div>

                  {/* Toggle de Modo de Vista (Tabla vs Tarjetas) */}
                  <div className="flex items-center bg-slate-100 p-1 rounded-2xl border border-slate-200/80">
                    <button
                      type="button"
                      onClick={() => setViewMode('tabla')}
                      className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                        viewMode === 'tabla'
                          ? 'bg-blue-900 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                      }`}
                      title="Vista en tabla ejecutiva compacta (aprovecha al máximo el espacio)"
                    >
                      <LayoutList size={14} />
                      <span className="hidden sm:inline">Tabla</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('tarjetas')}
                      className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                        viewMode === 'tarjetas'
                          ? 'bg-blue-900 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                      }`}
                      title="Vista en tarjetas visuales"
                    >
                      <LayoutGrid size={14} />
                      <span className="hidden sm:inline">Tarjetas</span>
                    </button>
                  </div>

                  {/* Botón Exportar CSV */}
                  {registros.length > 0 && (
                    <button
                      onClick={handleExportCSV}
                      className="flex items-center space-x-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black px-3.5 py-2 rounded-2xl text-xs uppercase tracking-wider transition-all shadow-sm cursor-pointer whitespace-nowrap active:scale-95"
                      title="Descargar base completa con orden cronológico y fecha/hora"
                    >
                      <Download size={13} />
                      <span className="hidden sm:inline">Exportar</span>
                      <span>CSV</span>
                    </button>
                  )}

                  {/* Corte Ejecutivo a Telegram */}
                  <button
                    type="button"
                    onClick={handleSendCorteTelegram}
                    disabled={isSendingCorteTelegram}
                    className="flex items-center space-x-1.5 bg-sky-600 hover:bg-sky-700 text-white font-black px-3.5 py-2 rounded-2xl text-xs uppercase tracking-wider transition-all shadow-sm cursor-pointer whitespace-nowrap active:scale-95 disabled:opacity-50"
                    title="Enviar resumen de inscritos y recaudado al grupo del comité en Telegram"
                  >
                    {isSendingCorteTelegram ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                    <span className="hidden sm:inline">Corte Telegram</span>
                  </button>

                  {/* Recordar a Pendientes en 1 clic */}
                  <button
                    type="button"
                    onClick={() => {
                      const pendientesIds = registros
                        .filter(r => (r.estadoPago || '').toLowerCase() !== 'pagado' && !getNotificacionesDetalle(r).hasSent('recordatorio_pago') && r.email && r.email.includes('@'))
                        .map(r => r.id);
                      setBroadcastChannelTab('email');
                      setBroadcastTemplateTipo('recordatorio_pago');
                      setBroadcastRecipientFilter('pendientes');
                      setBroadcastSelectedIds(pendientesIds);
                      setActiveSubTab('difusion');
                    }}
                    className="flex items-center space-x-1.5 bg-rose-600 hover:bg-rose-700 text-white font-black px-3.5 py-2 rounded-2xl text-xs uppercase tracking-wider transition-all shadow-sm cursor-pointer whitespace-nowrap active:scale-95"
                    title="Pre-seleccionar pendientes sin recordatorio y abrir envío masivo"
                  >
                    <Clock size={13} />
                    <span className="hidden sm:inline">Recordar Pendientes</span>
                  </button>

                  {/* Salto a Difusión Masiva */}
                  <button
                    type="button"
                    onClick={() => setActiveSubTab('difusion')}
                    className="flex items-center space-x-1.5 bg-amber-400 hover:bg-amber-300 text-blue-950 font-black px-3.5 py-2 rounded-2xl text-xs uppercase tracking-wider transition-all shadow-sm cursor-pointer whitespace-nowrap active:scale-95"
                    title="Ir al módulo de envíos masivos"
                  >
                    <Mail size={13} />
                    <span className="hidden sm:inline">Difusión</span>
                  </button>
                </div>
              </div>

              {/* Fila Inferior: Píldoras de Filtro por Canal y Estado + Contador */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
                <div className="flex items-center space-x-2 overflow-x-auto pb-1 text-xs font-bold scrollbar-thin">
                  <button
                    type="button"
                    onClick={() => setChannelFilter('todos')}
                    className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                      channelFilter === 'todos'
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    Todos ({registros.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setChannelFilter('pagados')}
                    className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap flex items-center space-x-1 ${
                      channelFilter === 'pagados'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200/60'
                    }`}
                  >
                    <span>✅ Pagados ({registros.filter(r => (r.estadoPago || '').toLowerCase() === 'pagado').length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setChannelFilter('pendientes')}
                    className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap flex items-center space-x-1 ${
                      channelFilter === 'pendientes'
                        ? 'bg-amber-600 text-white shadow-sm'
                        : 'bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200/60'
                    }`}
                  >
                    <span>⏳ Pendientes ({registros.filter(r => (r.estadoPago || '').toLowerCase() !== 'pagado').length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setChannelFilter('falta_recordatorio')}
                    className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap flex items-center space-x-1 ${
                      channelFilter === 'falta_recordatorio'
                        ? 'bg-rose-600 text-white shadow-sm'
                        : 'bg-rose-50 text-rose-800 hover:bg-rose-100 border border-rose-200/60'
                    }`}
                    title="Socios pendientes de pago que aún NO han recibido recordatorio de pago"
                  >
                    <Clock size={11} className={channelFilter === 'falta_recordatorio' ? 'text-white' : 'text-rose-600'} />
                    <span>⏳ Falta Recordatorio ({registros.filter(r => (r.estadoPago || '').toLowerCase() !== 'pagado' && !getNotificacionesDetalle(r).hasSent('recordatorio_pago')).length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setChannelFilter('falta_confirmacion')}
                    className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap flex items-center space-x-1 ${
                      channelFilter === 'falta_confirmacion'
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'bg-blue-50 text-blue-800 hover:bg-blue-100 border border-blue-200/60'
                    }`}
                    title="Socios con pago acreditado que aún NO han recibido la confirmación con boleto QR"
                  >
                    <QrCode size={11} className={channelFilter === 'falta_confirmacion' ? 'text-white' : 'text-blue-600'} />
                    <span>🎟️ Falta Boleto QR ({registros.filter(r => (r.estadoPago || '').toLowerCase() === 'pagado' && !getNotificacionesDetalle(r).hasSent('pago_confirmado')).length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setChannelFilter('telegram_activo')}
                    className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap flex items-center space-x-1.5 ${
                      channelFilter === 'telegram_activo'
                        ? 'bg-sky-600 text-white shadow-sm'
                        : 'bg-sky-50 text-sky-800 hover:bg-sky-100 border border-sky-200/60'
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-400"></span>
                    <span>🟢 Telegram ({registros.filter(r => r.telegramVerificado).length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setChannelFilter('club_xela')}
                    className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                      channelFilter === 'club_xela'
                        ? 'bg-amber-500 text-blue-950 shadow-sm'
                        : 'bg-amber-50 text-amber-900 hover:bg-amber-100 border border-amber-200/60'
                    }`}
                  >
                    🦁 Club Quetzaltenango ({registros.filter(r => (r.club || '').toLowerCase().includes('quetzaltenango')).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setChannelFilter('email')}
                    className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                      channelFilter === 'email'
                        ? 'bg-blue-900 text-white shadow-sm'
                        : 'bg-blue-50 text-blue-800 hover:bg-blue-100 border border-blue-200/60'
                    }`}
                  >
                    ✉️ Solo Correo ({registros.filter(r => r.preferenciaNotificacion === 'email').length})
                  </button>
                </div>

                <div className="text-[11px] text-slate-500 font-bold shrink-0 self-end sm:self-center">
                  Mostrando <strong className="text-slate-900">{filteredRegistros.length}</strong> de <strong className="text-slate-900">{registros.length}</strong> socios
                </div>
              </div>
            </div>

            {/* Listado de Pre-registros: VISTA TABLA EJECUTIVA (viewMode === 'tabla') */}
            {filteredRegistros.length > 0 ? (
              viewMode === 'tabla' ? (
                <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50/90 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                          <th className="py-3.5 pl-5 pr-3 whitespace-nowrap">N° / Registro</th>
                          <th className="py-3.5 px-3 whitespace-nowrap">Socio León & Club</th>
                          <th className="py-3.5 px-3 whitespace-nowrap">Contacto & Canales</th>
                          <th className="py-3.5 px-3 whitespace-nowrap">Cuota & Estatus Pago</th>
                          <th className="py-3.5 px-3 whitespace-nowrap">
                            <div className="flex items-center space-x-1.5">
                              <span>Notificaciones & Envíos</span>
                              <span className="text-[9px] bg-slate-200 text-slate-700 font-mono px-1.5 py-0.5 rounded-full lowercase font-bold">
                                enviadas / pendientes
                              </span>
                            </div>
                          </th>
                          <th className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {paginatedRegistros.map((reg) => {
                          const isPagado = (reg.estadoPago || '').toLowerCase() === 'pagado';
                          const isCheckout = reg.estadoPago === 'Checkout_Creado';
                          const cleanPhone = getCleanPhone(reg.telefono);
                          const whatsappMsg = getWhatsAppMessage(reg);
                          const nro = cronoMap.get(reg.id);
                          const dt = formatRegistroDateTime(reg.fechaRegistro);

                          return (
                            <tr key={reg.id} className="hover:bg-blue-50/30 transition-colors group">
                              {/* N° y Fecha/Hora Exacta */}
                              <td className="py-3.5 pl-5 pr-3 align-top whitespace-nowrap">
                                <div className="space-y-1">
                                  <div className="flex items-center space-x-1.5">
                                    <span 
                                      className="inline-flex items-center justify-center w-7 h-7 rounded-xl bg-blue-955 text-amber-300 font-mono font-black text-xs shadow-2xs"
                                      title={`Socio N° ${nro} registrado`}
                                    >
                                      #{nro || '-'}
                                    </span>
                                    <div>
                                      <span className="font-extrabold text-slate-800 text-xs block leading-tight">
                                        {dt.fecha}
                                      </span>
                                      <span className="font-mono text-[10px] text-slate-400 font-semibold block">
                                        {dt.hora}
                                      </span>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleCopyText(reg.id, reg.id)}
                                    className="font-mono text-[9px] text-slate-400 hover:text-blue-900 bg-slate-100 hover:bg-slate-200 px-1.5 py-0.5 rounded cursor-pointer transition-colors block max-w-[110px] truncate"
                                    title="Clic para copiar Folio"
                                  >
                                    {copiedId === reg.id ? '✓ ¡Copiado!' : reg.id}
                                  </button>
                                </div>
                              </td>

                              {/* Socio León & Club */}
                              <td className="py-3.5 px-3 align-top min-w-[220px]">
                                <div className="space-y-1">
                                  <h4 className="text-sm font-black text-slate-900 tracking-tight leading-snug">
                                    {reg.nombre}
                                  </h4>
                                  <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                                    <span className="font-mono font-bold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded">
                                      {reg.tipoIdentificacion === 'pasaporte' ? 'PAS' : 'DPI'}: {reg.dpi || '-'}
                                    </span>
                                    <span className="text-blue-900 font-bold bg-blue-50 px-1.5 py-0.5 rounded border border-blue-100">
                                      {reg.cargo || 'Socio'}
                                    </span>
                                  </div>
                                  <div className="text-xs text-slate-700 font-medium">
                                    🦁 <strong>{reg.club}</strong> <span className="text-slate-400 font-normal">({reg.distrito})</span>
                                  </div>
                                  {reg.cantidadAcompanantes && reg.cantidadAcompanantes > 0 ? (
                                    <span className="inline-block text-[10px] bg-amber-50 text-amber-900 border border-amber-200/80 px-2 py-0.5 rounded-full font-extrabold">
                                      👥 +{reg.cantidadAcompanantes} familiar(es)
                                    </span>
                                  ) : null}
                                </div>
                              </td>

                              {/* Contacto & Canales */}
                              <td className="py-3.5 px-3 align-top min-w-[200px]">
                                <div className="space-y-1 text-xs">
                                  {/* Email con botón copiar */}
                                  <div className="flex items-center space-x-1.5">
                                    <span className="text-slate-700 truncate max-w-[150px] font-medium" title={reg.email}>
                                      ✉️ {reg.email || 'Sin correo'}
                                    </span>
                                    {reg.email && (
                                      <button
                                        type="button"
                                        onClick={() => handleCopyText(reg.email, reg.id + '-email')}
                                        className="text-slate-400 hover:text-slate-700 cursor-pointer p-0.5"
                                        title="Copiar correo"
                                      >
                                        <Copy size={11} />
                                      </button>
                                    )}
                                  </div>

                                  {/* Teléfono */}
                                  {reg.telefono && (
                                    <div className="text-slate-600 font-mono text-[11px]">
                                      📞 {reg.telefono}
                                    </div>
                                  )}

                                  {/* Badge Interactivo de Telegram */}
                                  <div>
                                    {reg.telegramVerificado ? (
                                      <button
                                        type="button"
                                        onClick={() => handleToggleTelegramStatus(reg.id, true)}
                                        className="inline-flex items-center space-x-1 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded-full text-[9px] font-black transition-all cursor-pointer shadow-xs"
                                        title="Está activo en el Bot de Telegram. Clic para cambiar estado."
                                      >
                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                                        <span>🟢 Bot Activo</span>
                                      </button>
                                    ) : reg.preferenciaNotificacion === 'telegram' ? (
                                      <button
                                        type="button"
                                        onClick={() => handleToggleTelegramStatus(reg.id, false)}
                                        className="inline-flex items-center space-x-1 text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-full text-[9px] font-black transition-all cursor-pointer"
                                        title="Eligió Telegram pero aún no envía /start al bot. Clic para verificar."
                                      >
                                        <span>🟡 Bot Pendiente</span>
                                        <span className="underline ml-0.5 font-bold">Activar</span>
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => handleToggleTelegramStatus(reg.id, false)}
                                        className="inline-flex items-center space-x-1 text-slate-500 bg-slate-100 hover:bg-slate-200 border border-slate-200 px-2 py-0.5 rounded-full text-[9px] font-medium transition-all cursor-pointer"
                                        title="Prefiere difusión por correo. Clic para habilitar Telegram."
                                      >
                                        <span>✉️ Vía Correo</span>
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </td>

                              {/* Cuota & Estatus de Pago */}
                              <td className="py-3.5 px-3 align-top whitespace-nowrap">
                                <div className="space-y-1">
                                  <div className="text-sm font-black text-slate-900">
                                    Q.{(reg.montoPagar || 650).toLocaleString()}.00
                                  </div>

                                  {/* Selector de Estado de Pago */}
                                  <select
                                    value={reg.estadoPago || 'Pendiente'}
                                    onChange={(e) => handleUpdateEstadoPago(reg.id, e.target.value as any)}
                                    className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-full border cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-900/10 block ${
                                      isPagado 
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-300' 
                                        : isCheckout 
                                          ? 'bg-blue-50 text-blue-700 border-blue-300' 
                                          : 'bg-amber-50 text-amber-700 border-amber-300'
                                    }`}
                                    title="Modificar estatus de pago del socio"
                                  >
                                    <option value="Pendiente">⏳ Pendiente</option>
                                    <option value="Checkout_Creado">💳 Link Creado</option>
                                    <option value="Pagado">✅ Pagado Confirmado</option>
                                  </select>

                                  {!isPagado && (
                                    <button
                                      type="button"
                                      onClick={() => handleUpdateEstadoPago(reg.id, 'Pagado')}
                                      className="mt-1 inline-flex items-center space-x-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black px-2.5 py-1 rounded-lg shadow-xs transition-all cursor-pointer"
                                      title="Aprobar pago, acreditar en BAC 908326358 y enviar Entrada QR"
                                    >
                                      <CheckCircle size={11} />
                                      <span>Confirmar Pago</span>
                                    </button>
                                  )}

                                  <span className="text-[10px] text-slate-400 font-semibold block">
                                    {reg.metodoPago === 'tarjeta' ? '💳 En línea (CyberSource BAC)' : '🏦 BAC Depósito (908326358)'}
                                  </span>
                                </div>
                              </td>

                              {/* Notificaciones & Comunicados */}
                              <td className="py-3.5 px-3 align-top min-w-[190px]">
                                {(() => {
                                  const notif = getNotificacionesDetalle(reg);
                                  return (
                                    <div className="space-y-1.5">
                                      {/* Chips Enviados */}
                                      {notif.enviadas.length > 0 ? (
                                        <div className="flex flex-wrap items-center gap-1">
                                          {notif.enviadas.map(n => (
                                            <span 
                                              key={n.tipo}
                                              className={`inline-flex items-center space-x-1 text-[9px] font-black px-1.5 py-0.5 rounded-md border shadow-2xs ${n.badgeColor} ${n.borderColor} ${n.textColor}`}
                                              title={`✓ Enviado: ${n.label}`}
                                            >
                                              <CheckCircle size={9} className="shrink-0" />
                                              <span>{n.shortLabel}</span>
                                            </span>
                                          ))}
                                        </div>
                                      ) : (
                                        <span className="inline-block text-[9px] font-medium text-slate-400 bg-slate-100 px-2 py-0.5 rounded-md">
                                          ⚪ Sin envíos
                                        </span>
                                      )}

                                      {/* Chips Pendientes */}
                                      {notif.pendientes.length > 0 && (
                                        <div className="flex flex-wrap items-center gap-1">
                                          <span className="text-[9px] font-bold text-amber-700/80 mr-0.5">Pend:</span>
                                          {notif.pendientes.map(n => (
                                            <span
                                              key={n.tipo}
                                              className="inline-flex items-center space-x-1 text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-amber-50/90 text-amber-800 border border-dashed border-amber-300/80"
                                              title={`⏳ Pendiente de enviar: ${n.label}`}
                                            >
                                              <Clock size={8} className="text-amber-600 shrink-0" />
                                              <span>{n.shortLabel}</span>
                                            </span>
                                          ))}
                                        </div>
                                      )}

                                      {/* Enlace al Historial Detallado */}
                                      <div className="pt-0.5">
                                        <button
                                          type="button"
                                          onClick={() => setHistorialModalRegistro(reg)}
                                          className="inline-flex items-center space-x-1 text-[9px] font-bold text-blue-700 hover:text-blue-900 hover:underline cursor-pointer"
                                          title="Ver historial completo y horas de envío"
                                        >
                                          <History size={10} className="shrink-0 text-blue-600" />
                                          <span>Historial ({reg.mensajesEnviados?.length || (reg.ultimoMensajeEnviado ? 1 : 0)})</span>
                                          {reg.fechaUltimoMensaje && (
                                            <span className="text-slate-400 font-normal">
                                              · {new Date(reg.fechaUltimoMensaje).toLocaleDateString('es-GT', { day: '2-digit', month: 'short' })}
                                            </span>
                                          )}
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })()}
                              </td>

                              {/* Acciones Rápidas */}
                              <td className="py-3.5 pl-3 pr-5 align-top text-right whitespace-nowrap">
                                <div className="inline-flex items-center space-x-1 bg-slate-100/70 p-1 rounded-2xl border border-slate-200/60 shadow-2xs">
                                  {/* Entrada QR Oficial */}
                                  <button
                                    type="button"
                                    onClick={() => handleOpenQrModal(reg)}
                                    className="inline-flex items-center space-x-1 bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-500 hover:to-yellow-500 text-blue-955 font-black px-2.5 py-1.5 rounded-xl text-[11px] uppercase tracking-wider transition-all shadow-xs cursor-pointer active:scale-95"
                                    title="Ver y reenviar Entrada QR Oficial"
                                  >
                                    <QrCode size={13} />
                                    <span>QR</span>
                                  </button>

                                  {/* WhatsApp */}
                                  {cleanPhone ? (
                                    <a
                                      href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(whatsappMsg)}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="p-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl transition-all cursor-pointer"
                                      title="Enviar WhatsApp con recordatorio"
                                    >
                                      <MessageCircle size={14} className="fill-emerald-100" />
                                    </a>
                                  ) : null}

                                  {/* Gmail */}
                                  {reg.email && (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenEmailModal(reg, isPagado ? 'pago_confirmado' : 'recordatorio_pago')}
                                      className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl transition-all cursor-pointer"
                                      title="Enviar correo individual por Gmail"
                                    >
                                      <Mail size={14} />
                                    </button>
                                  )}

                                  {/* Historial */}
                                  <button
                                    type="button"
                                    onClick={() => setHistorialModalRegistro(reg)}
                                    className="p-1.5 bg-white hover:bg-slate-200 text-slate-600 border border-slate-200 rounded-xl transition-all cursor-pointer"
                                    title="Historial de mensajes enviados"
                                  >
                                    <History size={14} />
                                  </button>

                                  {/* Eliminar */}
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteRegistro(reg.id, reg.nombre)}
                                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all cursor-pointer"
                                    title="Eliminar pre-registro"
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
                /* VISTA TARJETAS DETALLADAS (viewMode === 'tarjetas') */
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {paginatedRegistros.map((reg) => {
                    const isPagado = (reg.estadoPago || '').toLowerCase() === 'pagado';
                    const isCheckout = reg.estadoPago === 'Checkout_Creado';
                    const cleanPhone = getCleanPhone(reg.telefono);
                    const whatsappMsg = getWhatsAppMessage(reg);
                    const nro = cronoMap.get(reg.id);
                    const dt = formatRegistroDateTime(reg.fechaRegistro);

                    return (
                      <div 
                        key={reg.id} 
                        className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between space-y-4"
                      >
                        {/* Cabecera de la Tarjeta */}
                        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                          <div className="flex items-center space-x-2.5">
                            <span 
                              className="w-8 h-8 rounded-xl bg-blue-955 text-amber-300 font-mono font-black text-xs flex items-center justify-center shrink-0 shadow-xs"
                              title={`Socio N° ${nro} registrado`}
                            >
                              #{nro || '-'}
                            </span>
                            <div>
                              <span className="text-xs font-black text-slate-800 block">
                                {dt.fecha}
                              </span>
                              <span className="text-[10px] font-mono text-slate-400 font-semibold block">
                                {dt.hora}
                              </span>
                            </div>
                          </div>

                          <select
                            value={reg.estadoPago || 'Pendiente'}
                            onChange={(e) => handleUpdateEstadoPago(reg.id, e.target.value as any)}
                            className={`text-[9px] font-black uppercase px-2.5 py-1 rounded-full border cursor-pointer ${
                              isPagado 
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-300' 
                                : isCheckout 
                                  ? 'bg-blue-50 text-blue-700 border-blue-300' 
                                  : 'bg-amber-50 text-amber-700 border-amber-300'
                            }`}
                          >
                            <option value="Pendiente">⏳ Pendiente</option>
                            <option value="Checkout_Creado">💳 Link Creado</option>
                            <option value="Pagado">✅ Pagado</option>
                          </select>
                        </div>

                        {/* Cuerpo de Datos */}
                        <div className="space-y-2 flex-1">
                          <h4 className="text-base font-black text-slate-900 tracking-tight leading-snug">
                            {reg.nombre}
                          </h4>

                          <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                            <span className="font-mono text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded font-bold">
                              {reg.tipoIdentificacion === 'pasaporte' ? 'PAS' : 'DPI'}: {reg.dpi || '-'}
                            </span>
                            <span className="text-blue-900 font-bold bg-blue-50 px-1.5 py-0.5 rounded">
                              {reg.cargo || 'Socio'}
                            </span>
                            <span className="font-mono text-slate-400 bg-slate-50 px-1.5 py-0.5 rounded">
                              ID: {reg.id}
                            </span>
                          </div>

                          <div className="text-xs text-slate-700 font-medium pt-1">
                            🦁 <strong>{reg.club}</strong> <span className="text-slate-400 font-normal">({reg.distrito})</span>
                          </div>

                          {/* Contactos */}
                          <div className="pt-2 border-t border-slate-100 space-y-1 text-xs">
                            <div className="flex items-center justify-between text-slate-600">
                              <span className="truncate max-w-[200px]" title={reg.email}>✉️ {reg.email || 'Sin correo'}</span>
                              {reg.email && (
                                <button
                                  type="button"
                                  onClick={() => handleCopyText(reg.email, reg.id + '-email-card')}
                                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                                  title="Copiar correo"
                                >
                                  <Copy size={11} />
                                </button>
                              )}
                            </div>
                            {reg.telefono && (
                              <div className="text-slate-600 font-mono text-[11px]">
                                📞 {reg.telefono}
                              </div>
                            )}
                          </div>

                          {/* Inversión & Monto */}
                          <div className="pt-2 flex items-center justify-between text-xs">
                            <div>
                              <span className="text-[10px] text-slate-400 uppercase font-black block">Cuota a Pagar</span>
                              <span className="text-base font-black text-slate-900">
                                Q.{(reg.montoPagar || 650).toLocaleString()}.00
                              </span>
                            </div>
                            {reg.cantidadAcompanantes && reg.cantidadAcompanantes > 0 ? (
                              <span className="text-[10px] bg-amber-50 text-amber-900 border border-amber-200 px-2 py-0.5 rounded-full font-extrabold">
                                👥 +{reg.cantidadAcompanantes} familiar(es)
                              </span>
                            ) : null}
                          </div>

                          {/* Notificaciones & Comunicados */}
                          {(() => {
                            const notif = getNotificacionesDetalle(reg);
                            return (
                              <div className="pt-2 border-t border-slate-100 space-y-1.5">
                                <div className="flex items-center justify-between">
                                  <span className="text-[10px] uppercase font-black tracking-wider text-slate-400">
                                    Notificaciones
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setHistorialModalRegistro(reg)}
                                    className="text-[10px] font-bold text-blue-700 hover:text-blue-900 flex items-center space-x-1 cursor-pointer"
                                  >
                                    <History size={10} />
                                    <span>Historial ({reg.mensajesEnviados?.length || (reg.ultimoMensajeEnviado ? 1 : 0)})</span>
                                  </button>
                                </div>

                                <div className="flex flex-wrap items-center gap-1">
                                  {notif.enviadas.map(n => (
                                    <span 
                                      key={n.tipo}
                                      className={`inline-flex items-center space-x-1 text-[9px] font-black px-1.5 py-0.5 rounded-md border ${n.badgeColor} ${n.borderColor} ${n.textColor}`}
                                      title={`Enviado con éxito: ${n.label}`}
                                    >
                                      <CheckCircle size={9} className="shrink-0" />
                                      <span>{n.shortLabel}</span>
                                    </span>
                                  ))}
                                  {notif.pendientes.map(n => (
                                    <span
                                      key={n.tipo}
                                      className="inline-flex items-center space-x-1 text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-dashed border-amber-300"
                                      title={`Pendiente de enviar: ${n.label}`}
                                    >
                                      <Clock size={8} className="text-amber-600 shrink-0" />
                                      <span>Pend: {n.shortLabel}</span>
                                    </span>
                                  ))}
                                  {notif.enviadas.length === 0 && (
                                    <span className="text-[9px] text-slate-400 bg-slate-100 px-2 py-0.5 rounded-md font-medium">
                                      ⚪ Sin envíos
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })()}
                        </div>

                        {/* Barra de Acciones de la Tarjeta */}
                        <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenQrModal(reg)}
                            className="flex-1 flex items-center justify-center space-x-1.5 bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-500 hover:to-yellow-500 text-blue-955 font-black py-2 rounded-xl text-xs uppercase tracking-wider transition-all shadow-xs cursor-pointer active:scale-95"
                          >
                            <QrCode size={14} />
                            <span>Entrada QR</span>
                          </button>

                          {cleanPhone && (
                            <a
                              href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(whatsappMsg)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl transition-all cursor-pointer"
                              title="WhatsApp"
                            >
                              <MessageCircle size={15} />
                            </a>
                          )}

                          {reg.email && (
                            <button
                              type="button"
                              onClick={() => handleOpenEmailModal(reg, isPagado ? 'pago_confirmado' : 'recordatorio_pago')}
                              className="p-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl transition-all cursor-pointer"
                              title="Gmail"
                            >
                              <Mail size={15} />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setHistorialModalRegistro(reg)}
                            className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl transition-all cursor-pointer"
                            title="Historial de mensajes"
                          >
                            <History size={15} />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteRegistro(reg.id, reg.nombre)}
                            className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all cursor-pointer"
                            title="Eliminar"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            ) : (
              <div className="text-center py-16 bg-white rounded-3xl border border-dashed border-slate-200">
                <FileText className="w-12 h-12 text-slate-300 mx-auto" />
                <p className="mt-4 text-slate-800 font-extrabold text-base">No hay pre-registros encontrados</p>
                <p className="text-xs text-slate-400 mt-1">Los socios que se registren en la landing page aparecerán listados aquí.</p>
              </div>
            )}

            {/* Paginación de Pre-registros */}
            {filteredRegistros.length > REGISTROS_PER_PAGE && (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white border border-slate-200/80 rounded-2xl px-4 py-3 text-xs font-bold text-slate-600">
                <span>
                  Mostrando {((registrosPage - 1) * REGISTROS_PER_PAGE) + 1}–{Math.min(registrosPage * REGISTROS_PER_PAGE, filteredRegistros.length)} de {filteredRegistros.length} participantes
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={registrosPage <= 1}
                    onClick={() => setRegistrosPage(p => Math.max(1, p - 1))}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    Anterior
                  </button>
                  <span className="px-2 text-blue-900 font-black">
                    Página {registrosPage} / {totalRegistrosPages}
                  </span>
                  <button
                    type="button"
                    disabled={registrosPage >= totalRegistrosPages}
                    onClick={() => setRegistrosPage(p => Math.min(totalRegistrosPages, p + 1))}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    Siguiente
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= PROYECCIONES & MÉTRICAS TAB ================= */}
        {activeSubTab === 'proyecciones' && (() => {
          const aforoMeta = config.aforoMeta || 300;
          const totalInscritos = registros.length;
          const porcentajeAforo = Math.min(Math.round((totalInscritos / aforoMeta) * 100), 100);
          const cuposDisponibles = Math.max(0, aforoMeta - totalInscritos);
          
          const tarifaBase = config.tarifaBase || 650;
          const pagados = registros.filter(r => r.estadoPago === 'pagado');
          const pendientes = registros.filter(r => r.estadoPago !== 'pagado');
          
          const recaudadoTotal = pagados.reduce((acc, r) => acc + (r.montoTotal || tarifaBase), 0);
          const pendienteTotal = pendientes.reduce((acc, r) => acc + (r.montoTotal || tarifaBase), 0);
          const pipelineTotal = recaudadoTotal + pendienteTotal;
          const tasaCobro = pipelineTotal > 0 ? Math.round((recaudadoTotal / pipelineTotal) * 100) : 0;

          // Acompañantes totales
          const totalAcompanantes = registros.reduce((acc, r) => acc + (r.cantidadAcompanantes || 0), 0);
          const totalPersonasEstimadas = totalInscritos + totalAcompanantes;

          // Canales de comunicación
          const conEmail = registros.filter(r => !!r.email).length;
          const conTelegram = registros.filter(r => r.telegramVerificado).length;
          const conTelefono = registros.filter(r => !!r.telefono).length;

          // Métodos de Pago
          const pagoTarjeta = registros.filter(r => r.metodoPago === 'tarjeta').length;
          const pagoTransferencia = registros.filter(r => r.metodoPago !== 'tarjeta').length;

          // Agrupación por Club
          const clubCountMap: Record<string, { total: number; pagados: number; monto: number }> = {};
          registros.forEach(r => {
            const club = (r.clubNombre || r.club || 'Sin Club Registrado').trim();
            if (!clubCountMap[club]) {
              clubCountMap[club] = { total: 0, pagados: 0, monto: 0 };
            }
            clubCountMap[club].total += 1;
            if (r.estadoPago === 'pagado') {
              clubCountMap[club].pagados += 1;
            }
            clubCountMap[club].monto += (r.montoTotal || tarifaBase);
          });
          const rankingClubs = Object.entries(clubCountMap).sort((a, b) => b[1].total - a[1].total);
          const maxClubTotal = rankingClubs.length > 0 ? rankingClubs[0][1].total : 1;

          // Agrupación por Región / Distrito
          const regionCountMap: Record<string, number> = {};
          registros.forEach(r => {
            const reg = (r.region || r.distrito || 'Sin Zona/Región').trim();
            regionCountMap[reg] = (regionCountMap[reg] || 0) + 1;
          });
          const distritosRanking = Object.entries(regionCountMap).sort((a, b) => b[1] - a[1]);

          // Agrupación por Cargo
          const cargoCountMap: Record<string, number> = {};
          registros.forEach(r => {
            const c = (r.cargo || 'Socio León').trim();
            cargoCountMap[c] = (cargoCountMap[c] || 0) + 1;
          });
          const cargosRanking = Object.entries(cargoCountMap).sort((a, b) => b[1] - a[1]);

          return (
            <div className="space-y-8 animate-in fade-in duration-300">
              {/* Header con Acciones */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-r from-blue-955 via-blue-900 to-indigo-950 p-6 rounded-3xl text-white shadow-xl">
                <div>
                  <div className="inline-flex items-center space-x-2 bg-yellow-400/20 border border-yellow-400/30 px-3 py-1 rounded-full text-yellow-300 text-[10px] font-black uppercase tracking-wider mb-2">
                    <BarChart3 size={13} />
                    <span>LXXV Convención Nacional 2027 • Panel Ejecutivo</span>
                  </div>
                  <h3 className="text-xl sm:text-2xl font-black tracking-tight text-white">
                    Proyecciones, Métricas & Aforo
                  </h3>
                  <p className="text-xs text-blue-150 mt-1 max-w-xl">
                    Análisis en tiempo real de inscripciones, recaudación financiera por cobrar, adopción de canales y ranking de delegaciones.
                  </p>
                </div>
                <div className="flex items-center space-x-3 shrink-0">
                  <button
                    type="button"
                    onClick={handleExportCSV}
                    className="flex items-center space-x-2 bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-black px-4 py-2.5 rounded-xl transition-all cursor-pointer shadow-sm active:scale-95"
                  >
                    <Download size={14} className="text-yellow-400" />
                    <span>Exportar Base CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSubTab('difusion')}
                    className="flex items-center space-x-2 bg-amber-400 hover:bg-amber-300 text-blue-950 text-xs font-black px-4 py-2.5 rounded-xl transition-all cursor-pointer shadow-md active:scale-95"
                  >
                    <Send size={14} />
                    <span>Lanzar Difusión</span>
                  </button>
                </div>
              </div>

              {/* 4 Tarjetas de Métricas Principales */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {/* Meta de Aforo */}
                <div className="bg-white border border-slate-200/80 rounded-3xl p-5 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                        Meta de Asistencia
                      </span>
                      <div className="flex items-baseline space-x-2 mt-1">
                        <span className="text-3xl font-black text-slate-900 tracking-tight">
                          {totalInscritos}
                        </span>
                        <span className="text-xs font-extrabold text-slate-400">
                          / {aforoMeta} meta
                        </span>
                      </div>
                    </div>
                    <div className="w-10 h-10 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-900 shrink-0">
                      <Target size={20} />
                    </div>
                  </div>

                  {/* Barra de progreso */}
                  <div className="mt-4 space-y-1.5">
                    <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                      <div 
                        className={`h-full transition-all duration-500 rounded-full ${
                          porcentajeAforo >= 80 ? 'bg-emerald-500' : porcentajeAforo >= 40 ? 'bg-blue-600' : 'bg-amber-500'
                        }`}
                        style={{ width: `${porcentajeAforo}%` }}
                      />
                    </div>
                    <div className="flex justify-between items-center text-[10px] font-bold">
                      <span className="text-blue-900">{porcentajeAforo}% completado</span>
                      <span className="text-slate-400">{cuposDisponibles} cupos libres</span>
                    </div>
                  </div>

                  <div className="mt-3 pt-3 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between">
                    <span>Acompañantes proyectados:</span>
                    <strong className="text-slate-800 font-extrabold">+{totalAcompanantes} ({totalPersonasEstimadas} pers.)</strong>
                  </div>
                </div>

                {/* Recaudación Confirmada */}
                <div className="bg-white border border-slate-200/80 rounded-3xl p-5 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                        Recaudación Confirmada
                      </span>
                      <div className="flex items-baseline space-x-1 mt-1">
                        <span className="text-2xl sm:text-3xl font-black text-emerald-700 tracking-tight">
                          Q.{recaudadoTotal.toLocaleString()}
                        </span>
                      </div>
                    </div>
                    <div className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
                      <CreditCard size={20} />
                    </div>
                  </div>

                  <div className="mt-4 space-y-1.5">
                    <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                      <div 
                        className="h-full bg-emerald-500 transition-all duration-500 rounded-full"
                        style={{ width: `${tasaCobro}%` }}
                      />
                    </div>
                    <div className="flex justify-between items-center text-[10px] font-bold">
                      <span className="text-emerald-700">{tasaCobro}% efectividad de cobro</span>
                      <span className="text-slate-400">{pagados.length} socios pagados</span>
                    </div>
                  </div>

                  <div className="mt-3 pt-3 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between">
                    <span>Cartera por cobrar:</span>
                    <strong className="text-amber-600 font-extrabold">Q.{pendienteTotal.toLocaleString()} ({pendientes.length})</strong>
                  </div>
                </div>

                {/* Pipeline Bruto Total */}
                <div className="bg-white border border-slate-200/80 rounded-3xl p-5 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                        Pipeline Bruto Esperado
                      </span>
                      <div className="flex items-baseline space-x-1 mt-1">
                        <span className="text-2xl sm:text-3xl font-black text-blue-900 tracking-tight">
                          Q.{pipelineTotal.toLocaleString()}
                        </span>
                      </div>
                    </div>
                    <div className="w-10 h-10 rounded-2xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600 shrink-0">
                      <TrendingUp size={20} />
                    </div>
                  </div>

                  <div className="mt-4 p-2.5 rounded-2xl bg-slate-50 border border-slate-100 text-xs space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-500">Tarifa base regular:</span>
                      <span className="font-extrabold text-slate-800">Q.{tarifaBase}.00</span>
                    </div>
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-500">Tickets registrados:</span>
                      <span className="font-extrabold text-slate-800">{totalInscritos} boletos</span>
                    </div>
                  </div>

                  <div className="mt-3 pt-3 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between">
                    <span>Promedio por registro:</span>
                    <strong className="text-slate-800 font-extrabold">
                      Q.{totalInscritos > 0 ? Math.round(pipelineTotal / totalInscritos) : tarifaBase}.00
                    </strong>
                  </div>
                </div>

                {/* Adopción de Bot & Canales */}
                <div className="bg-white border border-slate-200/80 rounded-3xl p-5 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                        Alcance & Automatización
                      </span>
                      <div className="flex items-baseline space-x-2 mt-1">
                        <span className="text-3xl font-black text-sky-600 tracking-tight">
                          {conTelegram}
                        </span>
                        <span className="text-xs font-extrabold text-slate-400">
                          en Telegram Bot
                        </span>
                      </div>
                    </div>
                    <div className="w-10 h-10 rounded-2xl bg-sky-50 border border-sky-100 flex items-center justify-center text-sky-600 shrink-0">
                      <Send size={20} />
                    </div>
                  </div>

                  <div className="mt-4 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-500 flex items-center space-x-1">
                        <Mail size={12} className="text-rose-500" />
                        <span>Correo verificado:</span>
                      </span>
                      <strong className="text-slate-800">{conEmail} ({totalInscritos > 0 ? Math.round((conEmail/totalInscritos)*100) : 0}%)</strong>
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-500 flex items-center space-x-1">
                        <Phone size={12} className="text-emerald-500" />
                        <span>WhatsApp / Teléfono:</span>
                      </span>
                      <strong className="text-slate-800">{conTelefono} ({totalInscritos > 0 ? Math.round((conTelefono/totalInscritos)*100) : 0}%)</strong>
                    </div>
                  </div>

                  <div className="mt-3 pt-3 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between">
                    <span>Bot @ConvencionLeonesbot:</span>
                    <strong className="text-sky-600 font-extrabold">
                      {totalInscritos > 0 ? Math.round((conTelegram/totalInscritos)*100) : 0}% activo
                    </strong>
                  </div>
                </div>
              </div>

              {/* Grid 2 Columnas: Top Delegaciones y Distribución */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Ranking de Clubes */}
                <div className="lg:col-span-7 bg-white border border-slate-200/80 rounded-3xl p-6 shadow-sm space-y-5">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                    <div>
                      <h4 className="text-base font-black text-slate-900 tracking-tight flex items-center space-x-2">
                        <Award size={18} className="text-amber-500" />
                        <span>Top Delegaciones por Club</span>
                      </h4>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Clubes con mayor representación e inscripciones registradas.
                      </p>
                    </div>
                    <span className="text-xs font-black bg-blue-50 text-blue-900 border border-blue-100 px-3 py-1 rounded-full">
                      {rankingClubs.length} Clubes activos
                    </span>
                  </div>

                  {rankingClubs.length > 0 ? (
                    <div className="space-y-3">
                      {rankingClubs.slice(0, 8).map(([clubNombre, data], idx) => {
                        const porcentajeClub = Math.round((data.total / maxClubTotal) * 100);
                        return (
                          <div key={clubNombre} className="p-3 rounded-2xl bg-slate-50/80 border border-slate-150 hover:bg-slate-100 transition-colors">
                            <div className="flex items-center justify-between text-xs mb-1.5">
                              <div className="flex items-center space-x-2 truncate pr-2">
                                <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black shrink-0 ${
                                  idx === 0 ? 'bg-amber-400 text-blue-950 shadow-sm' :
                                  idx === 1 ? 'bg-slate-300 text-slate-800' :
                                  idx === 2 ? 'bg-amber-700/20 text-amber-900' : 'bg-slate-200 text-slate-600'
                                }`}>
                                  {idx + 1}
                                </span>
                                <span className="font-extrabold text-slate-900 truncate">{clubNombre}</span>
                              </div>
                              <div className="flex items-center space-x-3 shrink-0">
                                <span className="text-emerald-700 font-extrabold text-[11px]">
                                  {data.pagados} pagados
                                </span>
                                <span className="font-black text-slate-900 text-xs">
                                  {data.total} socios
                                </span>
                              </div>
                            </div>
                            <div className="w-full bg-slate-200/70 rounded-full h-1.5 overflow-hidden">
                              <div 
                                className="h-full bg-blue-900 rounded-full transition-all duration-300"
                                style={{ width: `${porcentajeClub}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="text-center py-12 text-slate-400 text-xs">
                      No hay delegaciones registradas aún.
                    </div>
                  )}
                </div>

                {/* Distribución por Región & Métodos */}
                <div className="lg:col-span-5 space-y-6">
                  {/* Zonas y Regiones */}
                  <div className="bg-white border border-slate-200/80 rounded-3xl p-6 shadow-sm space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                      <h4 className="text-sm font-black text-slate-900 tracking-tight flex items-center space-x-2">
                        <Compass size={16} className="text-blue-900" />
                        <span>Distribución por Región / Distrito</span>
                      </h4>
                      <span className="text-[10px] font-bold text-slate-400">Total: {totalInscritos}</span>
                    </div>

                    <div className="space-y-2">
                      {distritosRanking.length > 0 ? (
                        distritosRanking.slice(0, 5).map(([distrito, count]) => {
                          const pct = totalInscritos > 0 ? Math.round((count / totalInscritos) * 100) : 0;
                          return (
                            <div key={distrito} className="flex items-center justify-between text-xs p-2 rounded-xl bg-slate-50 border border-slate-100">
                              <span className="font-extrabold text-slate-700 truncate">{distrito}</span>
                              <div className="flex items-center space-x-2 shrink-0">
                                <span className="text-[10px] font-bold text-slate-400">{pct}%</span>
                                <span className="bg-blue-900 text-white font-black text-[10px] px-2 py-0.5 rounded-full">
                                  {count}
                                </span>
                              </div>
                            </div>
                          );
                        })
                      ) : (
                        <p className="text-xs text-slate-400 text-center py-4">Sin datos de región</p>
                      )}
                    </div>
                  </div>

                  {/* Pasarela vs Bancos */}
                  <div className="bg-white border border-slate-200/80 rounded-3xl p-6 shadow-sm space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                      <h4 className="text-sm font-black text-slate-900 tracking-tight flex items-center space-x-2">
                        <CreditCard size={16} className="text-emerald-600" />
                        <span>Preferencia de Forma de Pago</span>
                      </h4>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="p-3.5 rounded-2xl bg-indigo-50/60 border border-indigo-100 space-y-1">
                        <span className="text-[10px] font-bold text-indigo-700 uppercase tracking-wider block">
                          Tarjeta en Línea
                        </span>
                        <p className="text-xl font-black text-indigo-950">
                          {pagoTarjeta}
                        </p>
                        <span className="text-[10px] text-slate-500 block">
                          {totalInscritos > 0 ? Math.round((pagoTarjeta/totalInscritos)*100) : 0}% vía CyberSource BAC
                        </span>
                      </div>

                      <div className="p-3.5 rounded-2xl bg-emerald-50/60 border border-emerald-100 space-y-1">
                        <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider block">
                          Boleta BAC (908326358)
                        </span>
                        <p className="text-xl font-black text-emerald-950">
                          {pagoTransferencia}
                        </p>
                        <span className="text-[10px] text-slate-500 block">
                          {totalInscritos > 0 ? Math.round((pagoTransferencia/totalInscritos)*100) : 0}% Depósito/Transferencia
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Recomendaciones Operativas Inteligentes */}
              <div className="bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200/80 rounded-3xl p-6 shadow-sm">
                <div className="flex items-start space-x-3.5">
                  <div className="p-2.5 bg-amber-400 text-blue-950 rounded-2xl shrink-0">
                    <Sparkles size={20} />
                  </div>
                  <div className="space-y-2">
                    <h4 className="text-sm font-black text-amber-950 uppercase tracking-wider">
                      Recomendaciones Operativas & Acciones Sugeridas
                    </h4>
                    <ul className="text-xs text-amber-900/90 space-y-1.5 list-disc pl-4">
                      {pendientes.length > 0 ? (
                        <li>
                          Hay <strong>{pendientes.length} pre-registros pendientes de pago</strong> (equivalente a <strong>Q.{pendienteTotal.toLocaleString()}.00</strong>). Recomendamos lanzar un recordatorio masivo usando la pestaña <strong>📢 Difusión Masiva</strong> con la plantilla de pago para acelerar la cobranza.
                        </li>
                      ) : (
                        <li>¡Excelente! Todas las pre-inscripciones registradas se encuentran solventes y con pago confirmado.</li>
                      )}
                      {conTelegram < totalInscritos && (
                        <li>
                          El <strong>{totalInscritos > 0 ? Math.round(((totalInscritos - conTelegram) / totalInscritos) * 100) : 0}%</strong> de los inscritos aún no ha iniciado sesión en el bot de Telegram. Invítalos a enviar <code>/start</code> a <strong>@ConvencionLeonesbot</strong> para recibir su credencial QR y notificaciones instantáneas de agenda.
                        </li>
                      )}
                      {cuposDisponibles > 0 && (
                        <li>
                          Quedan <strong>{cuposDisponibles} cupos disponibles</strong> para alcanzar la meta oficial de <strong>{aforoMeta} participantes</strong> en Quetzaltenango.
                        </li>
                      )}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}
      </div>

      {/* ================= MODAL: ACTIVIDAD CULTURAL ================= */}
      {isActividadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl border border-slate-100 shadow-2xl w-full max-w-xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="bg-slate-50 border-b border-slate-100 p-6 flex justify-between items-center">
              <h3 className="text-lg font-black text-slate-850 uppercase tracking-wider flex items-center space-x-2">
                <Music size={18} className="text-blue-900" />
                <span>{editingActividad ? 'Editar Actividad' : 'Nueva Actividad Cultural'}</span>
              </h3>
              <button 
                type="button"
                onClick={() => setIsActividadModalOpen(false)}
                className="p-2 hover:bg-slate-200 text-slate-400 hover:text-slate-700 rounded-full transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveActividad} className="p-6 space-y-5">
              <div className="space-y-2">
                <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500" htmlFor="act_title">Título de la Actividad</label>
                <input
                  type="text"
                  id="act_title"
                  required
                  value={actividadForm.title}
                  onChange={(e) => setActividadForm(prev => ({ ...prev, title: e.target.value }))}
                  placeholder="Ej. Noche de Gala Folclórica"
                  className="w-full bg-slate-50 border border-slate-200 focus:border-blue-900 rounded-2xl px-4 py-3 text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-900/10 transition-all font-semibold"
                />
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500" htmlFor="act_time">Fecha y Hora / Cronograma</label>
                <input
                  type="text"
                  id="act_time"
                  required
                  value={actividadForm.time}
                  onChange={(e) => setActividadForm(prev => ({ ...prev, time: e.target.value }))}
                  placeholder="Ej. Sábado 21 de Marzo, 19:00 hrs"
                  className="w-full bg-slate-50 border border-slate-200 focus:border-blue-900 rounded-2xl px-4 py-3 text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-900/10 transition-all font-semibold"
                />
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Seleccionar Icono Representativo</label>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                  {ICON_OPTIONS.map((opt) => {
                    const OptIcon = opt.Icon;
                    return (
                      <button
                        key={opt.name}
                        type="button"
                        onClick={() => setActividadForm(prev => ({ ...prev, iconName: opt.name }))}
                        className={`p-3 rounded-2xl border flex flex-col items-center justify-center space-y-1 transition-all ${actividadForm.iconName === opt.name ? 'border-blue-900 bg-blue-900/10 text-blue-900 font-extrabold' : 'border-slate-200 hover:border-slate-300 text-slate-500'}`}
                      >
                        <OptIcon size={18} />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500" htmlFor="act_desc">Descripción Informativa</label>
                <textarea
                  id="act_desc"
                  required
                  rows={3}
                  value={actividadForm.description}
                  onChange={(e) => setActividadForm(prev => ({ ...prev, description: e.target.value }))}
                  placeholder="Detalles sobre el evento, vestimenta o sorpresas..."
                  className="w-full bg-slate-50 border border-slate-200 focus:border-blue-900 rounded-2xl px-4 py-3 text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-900/10 transition-all font-semibold resize-none"
                />
              </div>

              <div className="pt-4 border-t border-slate-100 flex justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setIsActividadModalOpen(false)}
                  className="px-5 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-700 font-extrabold rounded-2xl text-xs uppercase tracking-wider transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="bg-blue-900 hover:bg-blue-955 text-white font-extrabold px-6 py-2.5 rounded-2xl text-xs uppercase tracking-wider transition-all shadow-sm"
                >
                  Guardar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: EXPERIENCIA ÚNICA ================= */}
      {isExperienciaModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl border border-slate-100 shadow-2xl w-full max-w-xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="bg-slate-50 border-b border-slate-100 p-6 flex justify-between items-center">
              <h3 className="text-lg font-black text-slate-850 uppercase tracking-wider flex items-center space-x-2">
                <Compass size={18} className="text-blue-900" />
                <span>{editingExperiencia ? 'Editar Experiencia' : 'Nueva Experiencia Única'}</span>
              </h3>
              <button 
                type="button"
                onClick={() => setIsExperienciaModalOpen(false)}
                className="p-2 hover:bg-slate-200 text-slate-400 hover:text-slate-700 rounded-full transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveExperiencia} className="p-6 space-y-5">
              <div className="space-y-2">
                <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500" htmlFor="exp_badge">Etiqueta / Distintivo (Badge)</label>
                <input
                  type="text"
                  id="exp_badge"
                  required
                  value={experienciaForm.badge}
                  onChange={(e) => setExperienciaForm(prev => ({ ...prev, badge: e.target.value }))}
                  placeholder="Ej. Liderazgo, Mística, Cultura"
                  className="w-full bg-slate-50 border border-slate-200 focus:border-blue-900 rounded-2xl px-4 py-3 text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-900/10 transition-all font-semibold"
                />
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500" htmlFor="exp_title">Título de la Experiencia</label>
                <input
                  type="text"
                  id="exp_title"
                  required
                  value={experienciaForm.title}
                  onChange={(e) => setExperienciaForm(prev => ({ ...prev, title: e.target.value }))}
                  placeholder="Ej. Foro de Liderazgo D3"
                  className="w-full bg-slate-50 border border-slate-200 focus:border-blue-900 rounded-2xl px-4 py-3 text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-900/10 transition-all font-semibold"
                />
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500" htmlFor="exp_desc">Descripción Corta</label>
                <textarea
                  id="exp_desc"
                  required
                  rows={4}
                  value={experienciaForm.desc}
                  onChange={(e) => setExperienciaForm(prev => ({ ...prev, desc: e.target.value }))}
                  placeholder="Describe la experiencia única y su valor para el socio..."
                  className="w-full bg-slate-50 border border-slate-200 focus:border-blue-900 rounded-2xl px-4 py-3 text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-900/10 transition-all font-semibold resize-none"
                />
              </div>

              <div className="pt-4 border-t border-slate-100 flex justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setIsExperienciaModalOpen(false)}
                  className="px-5 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-700 font-extrabold rounded-2xl text-xs uppercase tracking-wider transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="bg-blue-900 hover:bg-blue-955 text-white font-extrabold px-6 py-2.5 rounded-2xl text-xs uppercase tracking-wider transition-all shadow-sm"
                >
                  Guardar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Alianza Modal */}
      {isAlianzaModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-300">
          <div className="bg-white rounded-[2.5rem] border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden animate-in zoom-in-95">
            <div className="bg-slate-50 border-b border-slate-100 p-6 flex justify-between items-center">
              <div>
                <h3 className="text-base font-black text-blue-900 uppercase tracking-tight flex items-center space-x-2">
                  <Handshake size={18} className="text-yellow-600" />
                  <span>{editingAlianza ? 'Editar Diapositiva de Logo / Alianza' : 'Añadir Nueva Diapositiva de Logo'}</span>
                </h3>
                <p className="text-xs text-slate-500 font-semibold mt-0.5">Sube el logo de la institución o patrocinador oficial</p>
              </div>
              <button 
                type="button"
                onClick={() => setIsAlianzaModalOpen(false)}
                className="p-2 hover:bg-slate-200 text-slate-400 hover:text-slate-700 rounded-full transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            <form noValidate onSubmit={handleSaveAlianza} className="p-6 space-y-5">
              {/* Nombre */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600" htmlFor="ali_name">Nombre de la Institución / Alianza</label>
                <input
                  type="text"
                  id="ali_name"
                  required
                  value={alianzaForm.name}
                  onChange={(e) => setAlianzaForm(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="Ej. Lions Clubs International"
                  className="w-full bg-slate-50 border border-slate-200 focus:border-blue-900 rounded-2xl px-4 py-3 text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-900/10 transition-all font-semibold"
                />
              </div>

              {/* Categoría & Badge */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600" htmlFor="ali_cat">Categoría / Rol</label>
                  <input
                    type="text"
                    id="ali_cat"
                    required
                    value={alianzaForm.category}
                    onChange={(e) => setAlianzaForm(prev => ({ ...prev, category: e.target.value }))}
                    placeholder="Ej. Organización Mundial"
                    className="w-full bg-slate-50 border border-slate-200 focus:border-blue-900 rounded-2xl px-4 py-3 text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-900/10 transition-all font-semibold"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600" htmlFor="ali_badge">Etiqueta / Distintivo</label>
                  <input
                    type="text"
                    id="ali_badge"
                    required
                    value={alianzaForm.badge}
                    onChange={(e) => setAlianzaForm(prev => ({ ...prev, badge: e.target.value }))}
                    placeholder="Ej. Oficial, Anfitrión, Oro"
                    className="w-full bg-slate-50 border border-slate-200 focus:border-blue-900 rounded-2xl px-4 py-3 text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-900/10 transition-all font-semibold"
                  />
                </div>
              </div>

              {/* Upload Logo Image */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600 block">Subir Imagen del Logo (Diapositiva Cuadrada)</label>
                
                <div className="flex flex-col space-y-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
                  <div className="flex items-center space-x-4">
                    <div className="w-16 h-16 aspect-square rounded-xl bg-white flex items-center justify-center p-2 overflow-hidden shrink-0 border-2 border-slate-200 shadow-sm relative">
                      {alianzaLogoPreview ? (
                        <img src={alianzaLogoPreview} alt="Preview" className="max-w-full max-h-full object-contain" />
                      ) : (
                        <span className="text-2xl">{alianzaForm.icon || '🦁'}</span>
                      )}
                    </div>

                    <div className="space-y-1.5 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <label 
                          htmlFor="alianza-logo-file" 
                          className="inline-flex items-center space-x-2 bg-blue-900 hover:bg-blue-955 text-white font-extrabold px-3.5 py-1.5 rounded-xl text-xs uppercase tracking-wider cursor-pointer shadow-sm transition-all"
                        >
                          <UploadCloud size={14} />
                          <span>{alianzaLogoFile ? 'Cambiar Imagen' : 'Subir Archivo de Logo'}</span>
                          <input 
                            type="file" 
                            id="alianza-logo-file" 
                            accept="image/*" 
                            className="hidden" 
                            onChange={handleAlianzaLogoChange} 
                          />
                        </label>

                        {alianzaLogoPreview && (
                          <>
                            <button
                              type="button"
                              onClick={() => setAlianzaCropSrc(alianzaLogoPreview)}
                              className="inline-flex items-center space-x-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-black px-3 py-1.5 rounded-xl text-xs uppercase tracking-wider shadow-sm transition-all cursor-pointer active:scale-95"
                              title="Recortar, centrar, girar y cuadrar el logotipo"
                            >
                              <Crop size={13} />
                              <span>Cortar / Cuadrar</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleCleanBlackBackground}
                              disabled={isCleaningBg}
                              className="inline-flex items-center space-x-1.5 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 text-blue-950 font-black px-3 py-1.5 rounded-xl text-xs uppercase tracking-wider shadow-sm transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                            >
                              <Wand2 size={13} className={isCleaningBg ? 'animate-spin' : ''} />
                              <span>{isCleaningBg ? 'Limpiando...' : 'Remover Fondo Negro'}</span>
                            </button>
                          </>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-500 font-medium">PNG transparente o usa el botón de varita mágica para borrar rectángulos negros.</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* URL o Emoji Alternativo */}
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2 space-y-1.5">
                  <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600" htmlFor="ali_url">O pega URL de la Imagen</label>
                  <input
                    type="text"
                    id="ali_url"
                    value={alianzaForm.logoUrl}
                    onChange={(e) => {
                      const val = e.target.value;
                      setAlianzaForm(prev => ({ ...prev, logoUrl: val }));
                      if (!alianzaLogoFile) setAlianzaLogoPreview(val);
                    }}
                    placeholder="https://... o enlace de imagen"
                    className="w-full bg-slate-50 border border-slate-200 focus:border-blue-900 rounded-2xl px-4 py-2.5 text-slate-800 text-xs focus:outline-none font-semibold"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600" htmlFor="ali_icon">Emoji Icono</label>
                  <input
                    type="text"
                    id="ali_icon"
                    value={alianzaForm.icon}
                    onChange={(e) => setAlianzaForm(prev => ({ ...prev, icon: e.target.value }))}
                    placeholder="🦁"
                    className="w-full bg-slate-50 border border-slate-200 focus:border-blue-900 rounded-2xl px-4 py-2.5 text-slate-800 text-xs text-center focus:outline-none font-extrabold"
                  />
                </div>
              </div>

              {/* Opción Ocultar en la Landing Pública */}
              <button
                type="button"
                onClick={() => setAlianzaForm(prev => ({ ...prev, oculto: !prev.oculto }))}
                className={`w-full p-3.5 rounded-2xl border-2 flex items-center justify-between transition-all cursor-pointer text-left ${
                  alianzaForm.oculto
                    ? 'bg-amber-50 border-amber-400 text-amber-950'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center space-x-2.5">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                    alianzaForm.oculto ? 'bg-amber-500 text-white' : 'bg-white text-slate-500 border border-slate-200'
                  }`}>
                    {alianzaForm.oculto ? <EyeOff size={15} /> : <Eye size={15} />}
                  </div>
                  <div>
                    <p className="text-xs font-black">
                      {alianzaForm.oculto ? 'Logotipo oculto en la web (activo)' : 'Ocultar temporalmente en la web'}
                    </p>
                    <p className="text-[10px] text-slate-500 font-semibold">
                      Conserva el logo guardado mientras se confirma la alianza.
                    </p>
                  </div>
                </div>
                <span className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-full ${
                  alianzaForm.oculto ? 'bg-amber-500 text-white' : 'bg-emerald-100 text-emerald-800'
                }`}>
                  {alianzaForm.oculto ? 'Oculto' : 'Visible'}
                </span>
              </button>

              {/* Submit / Cancel buttons */}
              <div className="pt-4 border-t border-slate-100 flex justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setIsAlianzaModalOpen(false)}
                  className="px-5 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-700 font-extrabold rounded-2xl text-xs uppercase tracking-wider transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="bg-gradient-to-r from-blue-900 to-indigo-900 hover:from-blue-955 hover:to-indigo-955 text-white font-extrabold px-6 py-2.5 rounded-2xl text-xs uppercase tracking-wider transition-all shadow-md flex items-center space-x-2 disabled:opacity-50"
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <Save size={14} />
                      <span>Guardar Diapositiva</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: ENTRADA / CREDENCIAL QR OFICIAL ================= */}
      {qrModalRegistro && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200 overflow-y-auto">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden my-auto animate-in zoom-in-95 duration-200">
            {/* Header del Modal */}
            <div className="bg-gradient-to-r from-blue-955 via-blue-900 to-indigo-900 text-white p-5 sm:p-6 flex justify-between items-center relative overflow-hidden">
              <div className="absolute right-0 top-0 translate-x-4 -translate-y-4 w-32 h-32 bg-yellow-400/10 rounded-full blur-2xl pointer-events-none" />
              <div className="space-y-1 relative z-10">
                <span className="text-[10px] font-black uppercase tracking-widest text-yellow-300 bg-yellow-500/20 border border-yellow-400/30 px-3 py-0.5 rounded-full inline-block">
                  LXXV Convención Lions 2026-2027
                </span>
                <h3 className="text-lg sm:text-xl font-black text-white tracking-tight flex items-center space-x-2">
                  <QrCode size={20} className="text-yellow-400" />
                  <span>Entrada Oficial & Credencial QR</span>
                </h3>
              </div>
              <button 
                type="button"
                onClick={() => setQrModalRegistro(null)}
                className="p-2 bg-white/10 hover:bg-white/20 text-white rounded-full transition-colors relative z-10 cursor-pointer"
                title="Cerrar ventana"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-5 max-h-[80vh] overflow-y-auto">
              {/* Tarjeta de Pase Digital */}
              <div className="bg-gradient-to-b from-slate-900 to-[#09152e] text-white rounded-2xl p-5 border border-yellow-400/40 shadow-xl relative overflow-hidden text-center space-y-4">
                <div className="space-y-1">
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                    Pase de Acceso al Congreso
                  </span>
                  <h4 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                    {qrModalRegistro.nombre}
                  </h4>
                  <p className="text-xs text-yellow-300 font-bold">
                    🦁 {qrModalRegistro.club} <span className="text-slate-300 font-medium">({qrModalRegistro.cargo})</span>
                  </p>
                </div>

                {/* Código QR Generado */}
                <div className="bg-white p-3.5 rounded-2xl inline-block mx-auto shadow-2xl ring-4 ring-yellow-400/30">
                  {qrCodeDataUrl ? (
                    <img 
                      src={qrCodeDataUrl} 
                      alt={`Código QR de ${qrModalRegistro.nombre}`}
                      className="w-48 h-48 sm:w-56 sm:h-56 mx-auto object-contain"
                    />
                  ) : (
                    <div className="w-48 h-48 sm:w-56 sm:h-56 flex items-center justify-center text-slate-400">
                      <Loader2 className="w-8 h-8 animate-spin" />
                    </div>
                  )}
                </div>

                {/* Badge de Estado y Folio */}
                <div className="flex items-center justify-center gap-3 pt-1">
                  <span className={`inline-flex items-center space-x-1.5 text-xs font-black uppercase tracking-wider px-3.5 py-1.5 rounded-full border shadow-sm ${
                    qrModalRegistro.estadoPago === 'Pagado'
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                      : qrModalRegistro.estadoPago === 'Checkout_Creado'
                        ? 'bg-blue-500/20 text-blue-300 border-blue-400/40'
                        : 'bg-amber-500/20 text-amber-300 border-amber-400/40'
                  }`}>
                    <span>{qrModalRegistro.estadoPago === 'Pagado' ? '✅ Pago Confirmado' : '⏳ Pendiente de Pago'}</span>
                  </span>

                  <span className="text-xs font-mono font-bold text-slate-300 bg-white/10 px-3 py-1.5 rounded-full border border-white/15">
                    ID: {qrModalRegistro.id}
                  </span>
                </div>

                {/* Resumen del Paquete */}
                <div className="text-xs bg-white/5 border border-white/10 rounded-xl p-3 text-left space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Paquete:</span>
                    <span className="font-bold text-white text-right">{qrModalRegistro.paquete || 'General'}</span>
                  </div>
                  <div className="flex justify-between border-t border-white/10 pt-1">
                    <span className="text-slate-400">Monto Registrado:</span>
                    <span className="font-black text-yellow-300">Q.{(qrModalRegistro.montoPagar || 0).toLocaleString()}.00</span>
                  </div>
                </div>
              </div>

              {/* Botones de Envío y Acción */}
              <div className="space-y-2.5">
                <p className="text-xs font-black uppercase tracking-wider text-slate-500 text-center">
                  Opciones para Compartir y Reenviar
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {/* Reenviar por WhatsApp */}
                  {getCleanPhone(qrModalRegistro.telefono) && (
                    <a
                      href={`https://wa.me/${getCleanPhone(qrModalRegistro.telefono)}?text=${encodeURIComponent(getWhatsAppMessage(qrModalRegistro))}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center space-x-2 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold px-4 py-3 rounded-2xl text-xs uppercase tracking-wider transition-all shadow-md active:scale-95 text-center cursor-pointer"
                    >
                      <MessageCircle size={16} />
                      <span>Enviar por WhatsApp</span>
                    </a>
                  )}

                  {/* Descargar Imagen QR */}
                  {qrCodeDataUrl && (
                    <a
                      href={qrCodeDataUrl}
                      download={`Entrada_QR_${qrModalRegistro.nombre.replace(/\s+/g, '_')}.png`}
                      className="flex items-center justify-center space-x-2 bg-slate-900 hover:bg-slate-800 text-white font-extrabold px-4 py-3 rounded-2xl text-xs uppercase tracking-wider transition-all shadow-md active:scale-95 text-center cursor-pointer"
                    >
                      <Download size={16} />
                      <span>Descargar QR (PNG)</span>
                    </a>
                  )}

                  {/* Copiar Datos */}
                  <button
                    type="button"
                    onClick={handleCopyTicketDetails}
                    className="flex items-center justify-center space-x-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold px-4 py-3 rounded-2xl text-xs uppercase tracking-wider transition-all border border-slate-200 cursor-pointer"
                  >
                    {isCopiedQr ? (
                      <>
                        <Check size={16} className="text-emerald-600" />
                        <span className="text-emerald-700 font-bold">¡Copiado!</span>
                      </>
                    ) : (
                      <>
                        <Copy size={16} />
                        <span>Copiar Resumen</span>
                      </>
                    )}
                  </button>

                  {/* Enviar por Gmail */}
                  {qrModalRegistro.email && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = qrModalRegistro;
                        setQrModalRegistro(null);
                        handleOpenEmailModal(target, target.estadoPago === 'Pagado' ? 'pago_confirmado' : 'pre_registro');
                      }}
                      className="flex items-center justify-center space-x-2 bg-rose-50 hover:bg-rose-100 text-rose-900 font-extrabold px-4 py-3 rounded-2xl text-xs uppercase tracking-wider transition-all border border-rose-200 cursor-pointer shadow-sm active:scale-95"
                    >
                      <Mail size={16} className="text-rose-600" />
                      <span>Enviar Entrada por Gmail</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Botón Cerrar */}
              <div className="pt-2 border-t border-slate-100 flex justify-end">
                <button
                  type="button"
                  onClick={() => setQrModalRegistro(null)}
                  className="w-full sm:w-auto px-6 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs uppercase tracking-wider transition-colors cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Envío de Correo por Gmail */}
      {emailModalRegistro && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 overflow-hidden">
            {/* Header del Modal */}
            <div className="bg-gradient-to-r from-blue-900 via-indigo-950 to-blue-950 text-white p-5 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-600/30 border border-rose-400/40 flex items-center justify-center text-white">
                  <Mail size={20} className="text-rose-300" />
                </div>
                <div>
                  <h3 className="text-base font-black text-white leading-tight">
                    Enviar Correo vía Gmail
                  </h3>
                  <p className="text-[11px] text-blue-200">
                    Desde: <strong className="text-yellow-300">{DEFAULT_GMAIL_SENDER}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEmailModalRegistro(null)}
                className="p-1.5 text-white/70 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            {/* Formulario */}
            <form onSubmit={handleSendSingleEmail} className="p-6 space-y-4">
              {/* Info Destinatario */}
              <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <span className="text-slate-400 font-semibold">Destinatario: </span>
                  <span className="font-extrabold text-slate-800">{emailModalRegistro.nombre}</span>
                  <div className="text-slate-500 font-mono text-[11px]">{emailModalRegistro.email}</div>
                </div>
                <div className="flex items-center space-x-2">
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                    emailModalRegistro.estadoPago === 'Pagado'
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                      : 'bg-amber-100 text-amber-800 border border-amber-300'
                  }`}>
                    {emailModalRegistro.estadoPago || 'Pendiente'}
                  </span>
                  <span className="font-mono text-slate-400 text-[10px]">Folio: {emailModalRegistro.id}</span>
                </div>
              </div>

              {/* Selector de Tipo de Correo */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Plantilla del Correo Informativo
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => handleEmailTipoChange('pago_confirmado')}
                    className={`p-2.5 rounded-xl border text-left text-[11px] font-bold transition-all cursor-pointer ${
                      emailTipo === 'pago_confirmado'
                        ? 'bg-emerald-50 border-emerald-400 text-emerald-900 ring-2 ring-emerald-300'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    🎟️ Entrada QR & Pago
                  </button>
                  <button
                    type="button"
                    onClick={() => handleEmailTipoChange('pre_registro')}
                    className={`p-2.5 rounded-xl border text-left text-[11px] font-bold transition-all cursor-pointer ${
                      emailTipo === 'pre_registro'
                        ? 'bg-blue-50 border-blue-400 text-blue-900 ring-2 ring-blue-300'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    🦁 Pre-Inscripción
                  </button>
                  <button
                    type="button"
                    onClick={() => handleEmailTipoChange('recordatorio_pago')}
                    className={`p-2.5 rounded-xl border text-left text-[11px] font-bold transition-all cursor-pointer ${
                      emailTipo === 'recordatorio_pago'
                        ? 'bg-amber-50 border-amber-400 text-amber-900 ring-2 ring-amber-300'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    ⏳ Recordar Pago
                  </button>
                  <button
                    type="button"
                    onClick={() => handleEmailTipoChange('info_sedes_hospedaje')}
                    className={`p-2.5 rounded-xl border text-left text-[11px] font-bold transition-all cursor-pointer ${
                      emailTipo === 'info_sedes_hospedaje'
                        ? 'bg-indigo-50 border-indigo-400 text-indigo-900 ring-2 ring-indigo-300'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    🏨 Sedes y Hoteles
                  </button>
                  <button
                    type="button"
                    onClick={() => handleEmailTipoChange('personalizado')}
                    className={`col-span-2 sm:col-span-1 p-2.5 rounded-xl border text-left text-[11px] font-bold transition-all cursor-pointer ${
                      emailTipo === 'personalizado'
                        ? 'bg-purple-50 border-purple-400 text-purple-900 ring-2 ring-purple-300'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    ✍️ Personalizado
                  </button>
                </div>
              </div>

              {/* Asunto */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Asunto del Correo
                </label>
                <input
                  type="text"
                  required
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900/10"
                />
              </div>

              {/* Mensaje */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Cuerpo del Mensaje (Texto)
                </label>
                <textarea
                  rows={6}
                  required
                  value={emailBody}
                  onChange={(e) => setEmailBody(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-900/10 leading-relaxed font-sans"
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  * El correo se enviará con formato HTML enriquecido institucional con los logos y colores de Lions International.
                </p>
              </div>

              {/* Botones de Envío */}
              <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-2.5">
                <a
                  href={gmailService.getGmailComposeUrl({
                    to: emailModalRegistro.email,
                    subject: emailSubject,
                    body: emailBody
                  })}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto inline-flex items-center justify-center space-x-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold px-4 py-3 rounded-xl text-xs transition-colors cursor-pointer"
                  title="Abrir en pestaña de Gmail Web"
                >
                  <ExternalLink size={14} />
                  <span>Abrir en Gmail Web</span>
                </a>

                <div className="w-full sm:w-auto flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={() => setEmailModalRegistro(null)}
                    className="w-1/2 sm:w-auto px-4 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-colors cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSendingEmail}
                    className="w-1/2 sm:w-auto inline-flex items-center justify-center space-x-2 bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-700 hover:to-red-700 text-white font-black px-6 py-3 rounded-xl text-xs uppercase tracking-wider transition-all shadow-md active:scale-95 disabled:opacity-50 cursor-pointer"
                  >
                    {isSendingEmail ? (
                      <>
                        <Loader2 size={14} className="animate-spin" />
                        <span>Enviando...</span>
                      </>
                    ) : (
                      <>
                        <Send size={14} />
                        <span>Enviar desde Gmail</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Guía de Google Apps Script */}
      {showScriptGuideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[85vh] overflow-y-auto shadow-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-3">
                <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-900 flex items-center justify-center font-bold">
                  GS
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    Instalación de Webhook Gmail en Google Apps Script
                  </h3>
                  <p className="text-xs text-slate-500">
                    Cuenta: <strong>{DEFAULT_GMAIL_SENDER}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowScriptGuideModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X size={18} />
              </button>
            </div>

            <div className="text-xs text-slate-600 space-y-3 leading-relaxed">
              <p>
                Para habilitar o actualizar los envíos directos desde Gmail sin límites y con alta entregabilidad:
              </p>
              <ol className="list-decimal pl-5 space-y-1.5 font-medium text-slate-700">
                <li>Ingresa a <a href="https://script.google.com" target="_blank" rel="noopener noreferrer" className="text-blue-600 underline font-bold">script.google.com</a> con <strong>{DEFAULT_GMAIL_SENDER}</strong>.</li>
                <li>Crea un <strong>Nuevo proyecto</strong>.</li>
                <li>Copia el código unificado (Gmail + Pasarela BAC 3DS 2.x) desde <code>docs/GOOGLE_APPS_SCRIPT_GMAIL.md</code> en <code>Código.gs</code>.</li>
                <li>Guarda y publica en <strong>Implementar &gt; Administrar implementaciones &gt; Nueva versión</strong> con acceso para <strong>Cualquier usuario</strong>.</li>
                <li>La URL oficial por defecto (<code>{DEFAULT_GOOGLE_SCRIPT_URL}</code>) ya viene preconfigurada en el sistema.</li>
              </ol>

              <div className="bg-blue-50 border border-blue-200 rounded-xl p-3.5 text-blue-950 font-semibold">
                ℹ️ <strong>Nota importante:</strong> No pegues un script básico solo de correos sobre la URL oficial, porque ese mismo puente procesa la firma HMAC de la pasarela CyberSource / BAC 3DS 2.x. Usa siempre la versión unificada documentada en <code>docs/GOOGLE_APPS_SCRIPT_GMAIL.md</code>.
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setShowScriptGuideModal(false)}
                className="px-5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Historial de Comunicados del Participante */}
      {historialModalRegistro && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/10 text-amber-600 flex items-center justify-center font-black">
                  <History size={20} />
                </div>
                <div>
                  <div className="flex items-center space-x-2">
                    <h3 className="text-base font-black text-slate-900">
                      Historial de Comunicados
                    </h3>
                    <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${
                      historialModalRegistro.estadoPago === 'Pagado'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-amber-50 text-amber-700 border-amber-200'
                    }`}>
                      {historialModalRegistro.estadoPago === 'Pagado' ? '✓ Pago Confirmado' : '⏳ Pago Pendiente'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 font-semibold mt-0.5">
                    {historialModalRegistro.nombre} · <span className="text-slate-400 font-normal">{historialModalRegistro.email}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHistorialModalRegistro(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Ficha Resumen del Participante */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-50 p-3 rounded-2xl border border-slate-100 text-xs">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Club</span>
                <span className="font-bold text-slate-800 truncate block">{historialModalRegistro.club || 'No especificado'}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Cargo</span>
                <span className="font-bold text-slate-800 truncate block">{historialModalRegistro.cargo || 'Socio'}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Telegram</span>
                <span className="font-bold text-slate-800 truncate block">
                  {historialModalRegistro.telegramChatId ? '🟢 Conectado' : (historialModalRegistro.tieneTelegram ? '🟡 Registrado' : '⚪ No')}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Total Mensajes</span>
                <span className="font-bold text-indigo-700 block">
                  {historialModalRegistro.mensajesEnviados?.length || (historialModalRegistro.ultimoMensajeEnviado ? 1 : 0)} registrados
                </span>
              </div>
            </div>

            {/* Matriz de Notificaciones del Participante */}
            {(() => {
              const modalNotifStatus = getNotificacionesDetalle(historialModalRegistro);
              return (
                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black uppercase tracking-wider text-slate-700">
                      Matriz de Notificaciones y Comunicados
                    </span>
                    <span className="text-[10px] font-bold text-slate-500">
                      {modalNotifStatus.enviadas.length} enviada(s) · {modalNotifStatus.pendientes.length} pendiente(s)
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {NOTIFICACIONES_CONVENCION.map(n => {
                      const isEnviada = modalNotifStatus.hasSent(n.tipo);
                      return (
                        <div 
                          key={n.tipo}
                          className={`p-2.5 rounded-xl border text-xs flex flex-col justify-between transition-all ${
                            isEnviada 
                              ? 'bg-emerald-50/80 border-emerald-200 text-emerald-950 shadow-2xs' 
                              : 'bg-white border-slate-200 text-slate-600'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 mb-1">
                            <span className="font-black text-[11px] truncate">{n.label}</span>
                            {isEnviada ? (
                              <CheckCircle size={13} className="text-emerald-600 shrink-0" />
                            ) : (
                              <Clock size={13} className="text-amber-500 shrink-0" />
                            )}
                          </div>
                          <span className={`text-[10px] font-extrabold ${isEnviada ? 'text-emerald-700' : 'text-amber-600'}`}>
                            {isEnviada ? '✓ Enviado' : '⏳ Pendiente'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {/* Línea de tiempo o listado de mensajes enviados */}
            <div className="space-y-3">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-400">
                Línea de Tiempo de Envíos
              </h4>

              {(!historialModalRegistro.mensajesEnviados || historialModalRegistro.mensajesEnviados.length === 0) && !historialModalRegistro.ultimoMensajeEnviado ? (
                <div className="text-center py-8 bg-slate-50 rounded-2xl border border-dashed border-slate-200 p-6 space-y-2">
                  <div className="w-10 h-10 mx-auto rounded-full bg-slate-100 text-slate-400 flex items-center justify-center">
                    <Send size={18} />
                  </div>
                  <p className="text-xs font-bold text-slate-600">Aún no se han enviado comunicados a este socio</p>
                  <p className="text-[11px] text-slate-400">Puedes redactar y enviarle un correo institucional con un solo clic.</p>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                  {historialModalRegistro.mensajesEnviados && historialModalRegistro.mensajesEnviados.length > 0 ? (
                    historialModalRegistro.mensajesEnviados.slice().reverse().map((msg, idx) => (
                      <div key={msg.id || idx} className="p-3.5 bg-slate-50 hover:bg-slate-100/80 rounded-2xl border border-slate-200 transition-colors space-y-1">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-2">
                            <span className="text-xs font-black text-slate-900">{msg.asunto}</span>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              msg.canal === 'telegram'
                                ? 'bg-sky-100 text-sky-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}>
                              {msg.canal === 'telegram' ? '✈️ Telegram' : '✉️ Gmail'}
                            </span>
                          </div>
                          <span className="text-[10px] font-semibold text-slate-400">
                            {new Date(msg.fecha).toLocaleString('es-GT', { dateStyle: 'short', timeStyle: 'short' })}
                          </span>
                        </div>
                        {msg.mensajeResumen && (
                          <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                            {msg.mensajeResumen}
                          </p>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2">
                          <span className="text-xs font-black text-slate-900">{historialModalRegistro.ultimoMensajeEnviado}</span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            historialModalRegistro.canalUltimoMensaje === 'telegram'
                              ? 'bg-sky-100 text-sky-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}>
                            {historialModalRegistro.canalUltimoMensaje === 'telegram' ? '✈️ Telegram' : '✉️ Gmail'}
                          </span>
                        </div>
                        {historialModalRegistro.fechaUltimoMensaje && (
                          <span className="text-[10px] font-semibold text-slate-400">
                            {new Date(historialModalRegistro.fechaUltimoMensaje).toLocaleString('es-GT', { dateStyle: 'short', timeStyle: 'short' })}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Acciones */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setHistorialModalRegistro(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
              >
                Cerrar
              </button>

              <button
                type="button"
                onClick={() => {
                  const target = historialModalRegistro;
                  setHistorialModalRegistro(null);
                  handleOpenEmailModal(target, target.estadoPago === 'Pagado' ? 'pago_confirmado' : 'recordatorio_pago');
                }}
                className="inline-flex items-center space-x-2 bg-rose-600 hover:bg-rose-700 text-white font-black px-4 py-2 rounded-xl text-xs shadow cursor-pointer transition-all active:scale-95"
              >
                <Send size={13} />
                <span>Enviar Correo a este Socio</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Vista Previa Personalizada de Correo para un Socio Específico */}
      {previewSampleRegistro && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-100 text-blue-900 flex items-center justify-center font-black">
                  <Eye size={20} />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    Vista Previa de Correo Personalizado
                  </h3>
                  <p className="text-xs text-slate-550 font-medium">
                    Destinatario: <strong>{previewSampleRegistro.nombre}</strong> ({previewSampleRegistro.email})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewSampleRegistro(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Asunto que recibirá el socio */}
            <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200 text-xs space-y-1">
              <span className="text-[10px] font-black uppercase text-slate-400 block tracking-wider">Asunto oficial que se enviará</span>
              <p className="font-extrabold text-slate-900">
                {gmailService.generateTemplate(broadcastTemplateTipo, previewSampleRegistro, { customSubject: broadcastSubject, customBody: broadcastBody }).asunto}
              </p>
            </div>

            {/* Render HTML real enriquecido en iframe aislado */}
            <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-inner h-96 bg-slate-100 p-2">
              <iframe
                title="Vista previa segura de correo"
                sandbox=""
                srcDoc={gmailService.generateTemplate(broadcastTemplateTipo, previewSampleRegistro, { customSubject: broadcastSubject, customBody: broadcastBody }).cuerpoHtml}
                className="w-full h-full border-0 rounded-xl bg-white"
              />
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setPreviewSampleRegistro(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
              >
                Cerrar Vista Previa
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = previewSampleRegistro;
                  setPreviewSampleRegistro(null);
                  handleOpenEmailModal(target, broadcastTemplateTipo);
                }}
                className="inline-flex items-center space-x-2 bg-rose-600 hover:bg-rose-700 text-white font-black px-4 py-2 rounded-xl text-xs shadow cursor-pointer transition-all active:scale-95"
              >
                <Mail size={13} />
                <span>Enviar Correo Individual a este Socio</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Reutilizado de Edición / Recorte Cuadrado para Logotipos */}
      {alianzaCropSrc && (
        <ProfilePhotoCropperModal
          imageSrc={alianzaCropSrc}
          title="Editar / Cuadrar Logotipo"
          subtitle="Recorta, centra, gira y ajusta el tamaño (1:1) para el carrusel de alianzas"
          defaultShape="rect"
          onClose={() => setAlianzaCropSrc(null)}
          onCropComplete={(croppedBase64) => {
            setAlianzaLogoPreview(croppedBase64);
            setAlianzaForm(prev => ({ ...prev, logoUrl: croppedBase64 }));
            setAlianzaLogoFile(null);
            setAlianzaCropSrc(null);
          }}
        />
      )}

    </div>
  );
}
