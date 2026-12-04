import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  Clock,
  Download,
  Printer,
  Share2,
  CreditCard,
  Copy,
  Check,
  Search,
  Loader2,
  ArrowLeft,
  Calendar,
  MapPin,
  ShieldCheck,
  Send,
  Sparkles,
  AlertCircle
} from 'lucide-react';
import { ConvencionRegistro } from '../types';
import { firebaseService } from '../services/firebaseService';

const PaseConvencion: React.FC = () => {
  const { folio } = useParams<{ folio?: string }>();
  const navigate = useNavigate();

  const [registro, setRegistro] = useState<ConvencionRegistro | null>(null);
  const [loading, setLoading] = useState<boolean>(!!folio);
  const [notFound, setNotFound] = useState<boolean>(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedFolio, setCopiedFolio] = useState<boolean>(false);
  const [isDownloadingCard, setIsDownloadingCard] = useState<boolean>(false);

  // Búsqueda manual si el usuario entra a /#/pase sin folio o con folio inválido
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searching, setSearching] = useState<boolean>(false);
  const [searchError, setSearchError] = useState<string>('');

  const getPassUrl = (id: string) =>
    `https://clubdeleonesquetzaltenango.org/#/pase/${encodeURIComponent(id)}`;

  const loadRegistro = useCallback(async (idOrQuery: string) => {
    const clean = decodeURIComponent(idOrQuery).trim();
    if (!clean) {
      setRegistro(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setNotFound(false);
    try {
      let match = await firebaseService.getConvencionRegistroById(clean);
      if (!match) {
        match = await firebaseService.searchConvencionRegistro(clean);
      }
      if (!match) {
        setRegistro(null);
        setNotFound(true);
        return;
      }
      setRegistro(match);
      const url = getPassUrl(match.id);
      const qr = await QRCode.toDataURL(url, {
        width: 440,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: {
          dark: '#0c1a38',
          light: '#ffffff'
        }
      });
      setQrDataUrl(qr);
    } catch (err) {
      console.error('Error cargando pase oficial:', err);
      setNotFound(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (folio) {
      loadRegistro(folio);
    } else {
      setRegistro(null);
      setLoading(false);
      setNotFound(false);
    }
  }, [folio, loadRegistro]);

  const handleManualSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      setSearchError('Ingresa tu correo electrónico, teléfono o folio de inscripción.');
      return;
    }
    setSearching(true);
    setSearchError('');
    try {
      const match = await firebaseService.searchConvencionRegistro(q);
      if (!match) {
        setSearchError('No encontramos ninguna inscripción con ese dato. Verifica tu correo, teléfono o folio.');
        return;
      }
      navigate(`/pase/${encodeURIComponent(match.id)}`);
    } catch {
      setSearchError('Ocurrió un error al buscar tu pase. Intenta de nuevo.');
    } finally {
      setSearching(false);
    }
  };

  const handleCopyFolio = () => {
    if (!registro) return;
    navigator.clipboard.writeText(registro.id);
    setCopiedFolio(true);
    setTimeout(() => setCopiedFolio(false), 2000);
  };

  const handleShareWhatsApp = () => {
    if (!registro) return;
    const passUrl = getPassUrl(registro.id);
    const isPaid = registro.estadoPago === 'Pagado';
    const text =
      `🦁 *Pase Digital Oficial — LXXV Convención Nacional*\n` +
      `📍 Quetzaltenango 2027 • Distrito D-3 Guatemala\n\n` +
      `👤 *Participante:* ${registro.nombre}\n` +
      `🏛️ *Club:* ${registro.club} (${registro.cargo})\n` +
      `🎟️ *Folio:* ${registro.id}\n` +
      `${isPaid ? '✅ *Estado:* ACREDITADO / PAGADO' : '⏳ *Estado:* Pago Pendiente'}\n\n` +
      `🔗 *Abrir Entrada QR Oficial:*\n${passUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  };

  // Genera una tarjeta PNG completa lista para guardar en la galería (100% offline en el evento)
  const handleDownloadOfflinePass = async () => {
    if (!registro || !qrDataUrl) return;
    setIsDownloadingCard(true);
    try {
      const width = 900;
      const height = 1360;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const isPaid = registro.estadoPago === 'Pagado';

      // Fondo tarjeta blanco con borde
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);

      // Header institucional azul marino
      const headerGrad = ctx.createLinearGradient(0, 0, width, 300);
      headerGrad.addColorStop(0, '#0c1e4a');
      headerGrad.addColorStop(1, '#16337a');
      ctx.fillStyle = headerGrad;
      ctx.fillRect(0, 0, width, 290);

      // Franja dorada superior
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(0, 0, width, 12);

      // Textos Header
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fbbf24';
      ctx.font = 'bold 24px Arial, sans-serif';
      ctx.fillText('CLUB DE LEONES QUETZALTENANGO • DISTRITO D-3', width / 2, 74);

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 44px Arial, sans-serif';
      ctx.fillText('LXXV CONVENCIÓN NACIONAL', width / 2, 134);

      ctx.fillStyle = '#bfdbfe';
      ctx.font = '600 24px Arial, sans-serif';
      ctx.fillText('PASE DIGITAL DE ACREDITACIÓN • QUETZALTENANGO 2027', width / 2, 178);

      // Badge de Estado
      const badgeW = 380;
      const badgeH = 52;
      const badgeX = (width - badgeW) / 2;
      const badgeY = 208;
      ctx.fillStyle = isPaid ? '#10b981' : '#f59e0b';
      ctx.beginPath();
      ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 26);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 22px Arial, sans-serif';
      ctx.fillText(isPaid ? '✓ ACREDITADO • PAGADO' : '⏳ PAGO PENDIENTE', width / 2, badgeY + 34);

      // Datos del participante
      ctx.textAlign = 'left';
      const padX = 72;
      let y = 365;

      ctx.fillStyle = '#64748b';
      ctx.font = 'bold 20px Arial, sans-serif';
      ctx.fillText('PARTICIPANTE', padX, y);

      y += 46;
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 40px Arial, sans-serif';
      const displayName = registro.nombre.length > 30 ? registro.nombre.slice(0, 29) + '…' : registro.nombre;
      ctx.fillText(displayName, padX, y);

      y += 58;
      ctx.fillStyle = '#64748b';
      ctx.font = 'bold 19px Arial, sans-serif';
      ctx.fillText('CLUB Y CARGO', padX, y);
      ctx.fillText('PAQUETE / MONTO', width / 2 + 20, y);

      y += 36;
      ctx.fillStyle = '#1e293b';
      ctx.font = 'bold 26px Arial, sans-serif';
      ctx.fillText(registro.club || 'Club de Leones', padX, y);
      const montoTxt = `Q.${(registro.montoPagar ?? 650).toLocaleString()}.00`;
      ctx.fillStyle = isPaid ? '#059669' : '#1e3a8a';
      ctx.fillText(montoTxt, width / 2 + 20, y);

      y += 32;
      ctx.fillStyle = '#475569';
      ctx.font = '600 22px Arial, sans-serif';
      ctx.fillText(`${registro.cargo || 'Socio Activo'} • ${registro.distrito || 'D-3'}`, padX, y);
      ctx.fillText(registro.paquete || 'Inscripción Base', width / 2 + 20, y);

      if ((registro.descuentoAplicado ?? 0) > 0) {
        y += 34;
        ctx.fillStyle = '#059669';
        ctx.font = 'bold 20px Arial, sans-serif';
        ctx.fillText(`★ Beneficio aplicado: -Q${registro.descuentoAplicado} Club Quetzaltenango`, padX, y);
      }

      // Línea punteada estilo Boarding Pass
      const divY = 635;
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.moveTo(40, divY);
      ctx.lineTo(width - 40, divY);
      ctx.stroke();
      ctx.setLineDash([]);

      // QR Code centrado en alta resolución
      const qrImg = new Image();
      await new Promise<void>((resolve, reject) => {
        qrImg.onload = () => resolve();
        qrImg.onerror = () => reject(new Error('No se pudo cargar la imagen QR'));
        qrImg.src = qrDataUrl;
      });

      const qrSize = 440;
      const qrX = (width - qrSize) / 2;
      const qrY = 685;

      // Marco limpio del QR
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(qrX - 24, qrY - 24, qrSize + 48, qrSize + 48, 28);
      ctx.fill();
      ctx.stroke();

      ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

      // Folio debajo del QR
      ctx.textAlign = 'center';
      ctx.fillStyle = '#64748b';
      ctx.font = 'bold 20px Arial, sans-serif';
      ctx.fillText('FOLIO OFICIAL DE ACREDITACIÓN', width / 2, qrY + qrSize + 72);

      ctx.fillStyle = '#0c1a38';
      ctx.font = 'bold 34px monospace';
      ctx.fillText(registro.id, width / 2, qrY + qrSize + 114);

      // Pie de página
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(0, height - 88, width, 88);
      ctx.fillStyle = '#475569';
      ctx.font = 'bold 20px Arial, sans-serif';
      ctx.fillText('Presenta esta tarjeta digital en recepción • clubdeleonesquetzaltenango.org', width / 2, height - 38);

      const link = document.createElement('a');
      link.href = canvas.toDataURL('image/png');
      link.download = `Pase_Oficial_${registro.nombre.replace(/\s+/g, '_')}_${registro.id}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error('Error generando tarjeta PNG:', err);
    } finally {
      setIsDownloadingCard(false);
    }
  };

  const isPaid = registro?.estadoPago === 'Pagado';

  return (
    <div className="min-h-[calc(100vh-5rem)] w-full bg-[#060f24] text-white relative overflow-hidden py-6 sm:py-10 px-3 sm:px-6 print:min-h-0 print:h-auto print:overflow-visible print:bg-white print:text-black print:py-0 print:px-0">
      <style>{`
        @media print {
          @page {
            margin: 10mm;
            size: auto;
          }
          html, body, #root {
            height: auto !important;
            min-height: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            overflow: visible !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
      `}</style>
      {/* Ambient Background Glow (oculto al imprimir) */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden print:hidden">
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[560px] h-[340px] rounded-full bg-blue-600/20 blur-[120px]" />
        <div className="absolute bottom-0 right-0 w-[360px] h-[360px] rounded-full bg-amber-500/10 blur-[120px]" />
      </div>

      <div className="relative z-10 max-w-lg mx-auto space-y-5 print:space-y-0">
        {/* Barra Superior de Navegación */}
        <div className="flex items-center justify-between gap-3 print:hidden">
          <Link
            to="/convencion"
            className="inline-flex items-center space-x-2 text-xs font-bold text-blue-200 hover:text-amber-300 transition-colors"
          >
            <ArrowLeft size={15} />
            <span>Volver a la Convención</span>
          </Link>
          <span className="inline-flex items-center space-x-1.5 text-[10px] font-black uppercase tracking-widest bg-white/10 border border-white/15 text-amber-300 px-3 py-1 rounded-full">
            <ShieldCheck size={12} />
            <span>Verificación en Vivo</span>
          </span>
        </div>

        {/* Estado de Carga */}
        {loading && (
          <div className="bg-white/5 border border-white/10 backdrop-blur-md rounded-3xl p-12 text-center space-y-4">
            <Loader2 size={36} className="animate-spin text-amber-400 mx-auto" />
            <div>
              <p className="text-base font-black text-white">Verificando Pase Oficial...</p>
              <p className="text-xs text-blue-200/80 mt-1">Consultando acreditación en tiempo real</p>
            </div>
          </div>
        )}

        {/* Buscador cuando no hay folio o no se encontró */}
        {!loading && (!registro || notFound) && (
          <div className="bg-white text-slate-900 rounded-3xl shadow-2xl overflow-hidden border border-slate-200">
            <div className="bg-gradient-to-br from-[#0c1e4a] via-[#132b66] to-[#0a1738] p-6 text-center text-white">
              <div className="inline-flex items-center space-x-1.5 bg-amber-400/20 border border-amber-400/40 text-amber-300 text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full mb-3">
                <Sparkles size={12} />
                <span>LXXV Convención Nacional • Xela 2027</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight">Encuentra tu Pase Digital QR</h1>
              <p className="text-xs text-blue-200 mt-1.5">
                Ingresa tu correo, teléfono o folio para abrir tu credencial oficial al instante.
              </p>
            </div>

            <div className="p-6 space-y-4">
              {notFound && folio && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 flex items-start space-x-2.5 text-xs text-amber-900">
                  <AlertCircle size={16} className="text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-black">No encontramos el folio &ldquo;{folio}&rdquo;</p>
                    <p className="text-amber-800/90 mt-0.5">
                      Verifica el enlace o busca tu inscripción con tu correo electrónico o número de teléfono.
                    </p>
                  </div>
                </div>
              )}

              <form onSubmit={handleManualSearch} className="space-y-3">
                <div className="relative">
                  <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Correo, teléfono o folio (ej. reg_...)"
                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl pl-11 pr-4 py-3.5 text-sm font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                  />
                </div>
                {searchError && (
                  <p className="text-xs font-bold text-red-600 px-1">{searchError}</p>
                )}
                <button
                  type="submit"
                  disabled={searching}
                  className="w-full bg-blue-900 hover:bg-blue-800 text-white font-black text-xs uppercase tracking-wider py-3.5 rounded-2xl shadow-lg transition-all flex items-center justify-center space-x-2 cursor-pointer disabled:opacity-50"
                >
                  {searching ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
                  <span>{searching ? 'Buscando...' : 'Abrir Mi Pase Digital'}</span>
                </button>
              </form>

              <div className="pt-3 border-t border-slate-100 text-center">
                <Link
                  to="/convencion"
                  className="text-xs font-bold text-blue-900 hover:underline"
                >
                  ¿Aún no te has inscrito? Regístrate aquí →
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* TARJETA BOARDING PASS OFICIAL */}
        {!loading && registro && (
          <>
            <div className="bg-white text-slate-900 rounded-[28px] shadow-[0_24px_60px_rgba(0,0,0,0.45)] overflow-hidden border border-white/10 print:shadow-none print:border-slate-300 print:break-inside-avoid">
              {/* Franja Dorada Superior */}
              <div className="h-2 w-full bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500" />

              {/* Encabezado Institucional */}
              <div className="bg-gradient-to-br from-[#0c1e4a] via-[#132b66] to-[#0a1738] px-6 py-6 text-white relative">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-300">
                      Distrito D-3 • Guatemala
                    </p>
                    <h1 className="text-xl sm:text-2xl font-black tracking-tight leading-tight mt-1">
                      LXXV Convención Nacional
                    </h1>
                    <p className="text-xs text-blue-200/90 font-semibold mt-1 flex items-center space-x-1.5">
                      <MapPin size={12} className="text-amber-400 shrink-0" />
                      <span>Quetzaltenango 2027 • Pase Oficial</span>
                    </p>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-white/10 border border-amber-400/40 flex items-center justify-center text-2xl shrink-0 shadow-inner">
                    🦁
                  </div>
                </div>

                {/* Estado en Vivo */}
                <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
                  {isPaid ? (
                    <span className="inline-flex items-center space-x-1.5 bg-emerald-500 text-white text-[11px] font-black uppercase tracking-wider px-3.5 py-1.5 rounded-full shadow-md shadow-emerald-950/30">
                      <CheckCircle2 size={14} />
                      <span>Acreditado • Pago Confirmado</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center space-x-1.5 bg-amber-400 text-amber-950 text-[11px] font-black uppercase tracking-wider px-3.5 py-1.5 rounded-full shadow-md">
                      <Clock size={14} />
                      <span>Pre-Inscrito • Pago Pendiente</span>
                    </span>
                  )}

                  <span className="text-[11px] font-mono font-bold text-blue-200 bg-white/10 px-2.5 py-1 rounded-lg">
                    {registro.id}
                  </span>
                </div>
              </div>

              {/* Bloque de Identidad del Participante */}
              <div className="px-6 pt-6 pb-5 space-y-4">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                    Participante Acreditado
                  </p>
                  <h2 className="text-2xl font-black text-slate-900 leading-tight mt-0.5">
                    {registro.nombre}
                  </h2>
                </div>

                <div className="grid grid-cols-2 gap-3 bg-slate-50 border border-slate-100 rounded-2xl p-4">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Club</p>
                    <p className="text-xs sm:text-sm font-extrabold text-slate-800 mt-0.5">
                      {registro.club || 'Club de Leones'}
                    </p>
                    <p className="text-[11px] text-slate-500 font-medium">
                      {registro.cargo} • {registro.distrito || 'D-3'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Paquete & Tarifa</p>
                    <p className="text-xs sm:text-sm font-extrabold text-slate-800 mt-0.5">
                      {registro.paquete || 'Inscripción Base'}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                      <span className={`text-xs font-black ${isPaid ? 'text-emerald-700' : 'text-blue-900'}`}>
                        Q.{(registro.montoPagar ?? 650).toLocaleString()}.00
                      </span>
                      {(registro.descuentoAplicado ?? 0) > 0 && (
                        <span className="text-[9px] font-black bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">
                          -Q{registro.descuentoAplicado} Xela
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Separador Perforado estilo Boarding Pass */}
              <div className="relative flex items-center justify-between my-1">
                <div className="w-6 h-6 rounded-full bg-[#060f24] -ml-3 print:bg-white print:border print:border-slate-300" />
                <div className="flex-1 border-t-2 border-dashed border-slate-200 mx-2" />
                <div className="w-6 h-6 rounded-full bg-[#060f24] -mr-3 print:bg-white print:border print:border-slate-300" />
              </div>

              {/* Zona de Escaneo QR de Alto Contraste */}
              <div className="px-6 py-6 text-center space-y-4">
                <div className="inline-block p-4 bg-white rounded-3xl border-2 border-slate-100 shadow-sm relative">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`Código QR Oficial ${registro.id}`}
                      className="w-52 h-52 sm:w-56 sm:h-56 mx-auto block"
                    />
                  ) : (
                    <div className="w-52 h-52 flex items-center justify-center">
                      <Loader2 className="animate-spin text-blue-900" size={28} />
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="inline-flex items-center space-x-2 bg-slate-100 px-3.5 py-1.5 rounded-xl">
                    <span className="text-[11px] font-bold text-slate-500">FOLIO:</span>
                    <span className="text-xs font-mono font-black text-slate-900">{registro.id}</span>
                    <button
                      type="button"
                      onClick={handleCopyFolio}
                      className="text-blue-900 hover:text-blue-700 cursor-pointer print:hidden"
                      title="Copiar folio"
                    >
                      {copiedFolio ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500 max-w-xs mx-auto leading-snug">
                    Presenta este código QR en el módulo de acreditación al llegar al evento.
                  </p>
                </div>

                {/* CTA de Pago Directo si aún está pendiente */}
                {!isPaid && (
                  <div className="pt-2 print:hidden">
                    <Link
                      to={`/convencion?pagar=${encodeURIComponent(registro.id)}`}
                      className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs uppercase tracking-wider py-3.5 px-5 rounded-2xl shadow-lg shadow-emerald-900/20 transition-all flex items-center justify-center space-x-2"
                    >
                      <CreditCard size={16} />
                      <span>Completar Pago en Línea (Q.{(registro.montoPagar ?? 650).toLocaleString()})</span>
                    </Link>
                  </div>
                )}
              </div>

              {/* Barra de Acciones Rápidas (Guardar Offline / Imprimir / WhatsApp) */}
              <div className="bg-slate-50 border-t border-slate-100 p-4 grid grid-cols-3 gap-2 print:hidden">
                <button
                  type="button"
                  onClick={handleDownloadOfflinePass}
                  disabled={isDownloadingCard || !qrDataUrl}
                  className="bg-blue-900 hover:bg-blue-800 text-white font-bold text-[11px] py-2.5 px-2 rounded-xl transition-all flex flex-col items-center justify-center space-y-1 cursor-pointer disabled:opacity-50"
                >
                  {isDownloadingCard ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                  <span>Guardar PNG</span>
                </button>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 font-bold text-[11px] py-2.5 px-2 rounded-xl transition-all flex flex-col items-center justify-center space-y-1 cursor-pointer"
                >
                  <Printer size={16} className="text-blue-900" />
                  <span>Imprimir / PDF</span>
                </button>

                <button
                  type="button"
                  onClick={handleShareWhatsApp}
                  className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-[11px] py-2.5 px-2 rounded-xl transition-all flex flex-col items-center justify-center space-y-1 cursor-pointer"
                >
                  <Share2 size={16} className="text-emerald-700" />
                  <span>WhatsApp</span>
                </button>
              </div>
            </div>

            {/* Accesos Complementarios */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 print:hidden">
              <a
                href={`https://t.me/ConvencionLeonesbot?start=qr_${encodeURIComponent(registro.id)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-white/10 hover:bg-white/15 border border-white/15 backdrop-blur-md rounded-2xl p-3.5 flex items-center space-x-3 transition-all"
              >
                <div className="w-9 h-9 rounded-xl bg-sky-500/20 text-sky-300 flex items-center justify-center shrink-0">
                  <Send size={16} />
                </div>
                <div className="text-left">
                  <p className="text-xs font-black text-white">Bot Oficial Telegram</p>
                  <p className="text-[10px] text-blue-200/80">Recibe alertas y tu QR en Telegram</p>
                </div>
              </a>

              <Link
                to="/convencion"
                className="bg-white/10 hover:bg-white/15 border border-white/15 backdrop-blur-md rounded-2xl p-3.5 flex items-center space-x-3 transition-all"
              >
                <div className="w-9 h-9 rounded-xl bg-amber-400/20 text-amber-300 flex items-center justify-center shrink-0">
                  <Calendar size={16} />
                </div>
                <div className="text-left">
                  <p className="text-xs font-black text-white">Programa & Sedes</p>
                  <p className="text-[10px] text-blue-200/80">Agenda, hoteles y actividades</p>
                </div>
              </Link>
            </div>

            <p className="text-center text-[11px] text-blue-200/60 print:hidden">
              💡 Tip: Pulsa <strong className="text-blue-100">Guardar PNG</strong> para conservar tu pase en la galería de tu teléfono y mostrarlo incluso sin internet.
            </p>
          </>
        )}
      </div>
    </div>
  );
};

export default PaseConvencion;
