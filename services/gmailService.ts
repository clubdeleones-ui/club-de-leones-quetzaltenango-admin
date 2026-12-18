import { ConvencionRegistro } from '../types';

export const DEFAULT_GMAIL_SENDER = 'clubdeleonesquetzaltenango@gmail.com';
export const DEFAULT_GOOGLE_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxHavZC9GLdknX0shmNBOyElfg75WPeJfqnHePpP1i9I2raAsMruyWj37SXdJppMOk/exec';

export type TipoCorreoConvencion = 
  | 'pre_registro' 
  | 'pago_confirmado' 
  | 'recordatorio_pago' 
  | 'info_sedes_hospedaje' 
  | 'personalizado';

export interface EmailTemplateData {
  asunto: string;
  cuerpoTexto: string;
  cuerpoHtml: string;
}

export interface BroadcastProgressEvent {
  current: number;
  total: number;
  email: string;
  nombre: string;
  porcentaje: number;
}

export interface BroadcastResult {
  total: number;
  enviados: number;
  omitidos: number;
  fallidos: number;
  idsEnviados: string[];
}

export const gmailService = {
  /**
   * Genera el enlace oficial directo para redactar en Gmail Web
   */
  getGmailComposeUrl: (params: { to: string; subject: string; body: string }): string => {
    const baseUrl = 'https://mail.google.com/mail/?view=cm&fs=1';
    const toParam = encodeURIComponent(params.to || '');
    const suParam = encodeURIComponent(params.subject || '');
    const bodyParam = encodeURIComponent(params.body || '');
    return `${baseUrl}&to=${toParam}&su=${suParam}&body=${bodyParam}`;
  },

  /**
   * Genera plantillas dinámicas formales leonísticas para cada etapa del registro
   */
  generateTemplate: (
    tipo: TipoCorreoConvencion, 
    registro: ConvencionRegistro, 
    extra?: { customSubject?: string; customBody?: string; customWelcomeText?: string; useCustomBodyAsFull?: boolean }
  ): EmailTemplateData => {
    const webUrl = 'https://clubdeleonesquetzaltenango.org/#/convencion';
    const botUrl = 'https://t.me/ConvencionLeonesbot';
    const montoStr = `Q${(registro.montoPagar ?? 650).toLocaleString()}`;
    const descuentoAplicado = registro.descuentoAplicado || 0;
    const subtotalOriginal = registro.subtotalOriginal || ((registro.montoPagar ?? 650) + descuentoAplicado);
    const descuentoEtiqueta = registro.codigoDescuento === 'CLUB_QUETZALTENANGO'
      ? 'Beneficio Exclusivo Club de Leones Quetzaltenango'
      : (registro.codigoDescuento ? `Código "${registro.codigoDescuento}"` : 'Descuento aplicado');
    const paqueteStr = registro.paquete || 'Inscripción Convención';
    const nombre = registro.nombre || 'Estimado(a) Compañero(a) León';
    const club = registro.club || 'Club de Leones';
    const cargo = registro.cargo || 'Socio';
    const folio = registro.id || 'N/A';
    const payUrlDirect = `https://clubdeleonesquetzaltenango.org/#/convencion?pagar=${encodeURIComponent(folio)}`;
    const passUrl = `https://clubdeleonesquetzaltenango.org/#/pase/${encodeURIComponent(folio)}`;
    const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=8&color=0c1a38&bgcolor=ffffff&data=${encodeURIComponent(passUrl)}`;

    const interpolateVars = (text: string): string =>
      text
        .replace(/\{nombre\}/gi, nombre)
        .replace(/\{folio\}/gi, folio)
        .replace(/\{club\}/gi, club)
        .replace(/\{monto\}/gi, montoStr)
        .replace(/\{link_pago\}/gi, payUrlDirect)
        .replace(/\{link_pase\}/gi, passUrl);

    if (extra?.useCustomBodyAsFull && extra?.customBody?.trim()) {
      const asuntoCustom = extra.customSubject?.trim()
        ? interpolateVars(extra.customSubject.trim())
        : `Comunicado Oficial LXXV Convención - ${nombre}`;
      const cuerpoTextoCustom = interpolateVars(extra.customBody);
      const htmlSafeBody = cuerpoTextoCustom
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      const cuerpoHtmlCustom = `
<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden;">
  <div style="background: linear-gradient(135deg, #1e3a8a, #0f172a); padding: 24px; text-align: center; color: #ffffff;">
    <h2 style="color: #fbbf24; margin: 0; font-size: 18px; font-weight: 900;">LXXV CONVENCIÓN NACIONAL</h2>
    <p style="color: #93c5fd; margin: 4px 0 0 0; font-size: 12px;">Club de Leones Quetzaltenango • Folio ${folio}</p>
  </div>
  <div style="padding: 24px; color: #1e293b; font-size: 14px; line-height: 1.6;">
    <div style="white-space: pre-wrap; color: #334155;">${htmlSafeBody}</div>
    <p style="font-size: 12px; color: #94a3b8; border-top: 1px solid #f1f5f9; padding-top: 16px; margin-top: 24px;">
      Club de Leones Quetzaltenango • ${DEFAULT_GMAIL_SENDER}
    </p>
  </div>
</div>
      `.trim();
      return { asunto: asuntoCustom, cuerpoTexto: cuerpoTextoCustom, cuerpoHtml: cuerpoHtmlCustom };
    }

    if (tipo === 'pago_confirmado') {
      const asunto = extra?.customSubject?.trim()
        ? interpolateVars(extra.customSubject.trim())
        : `🎟️ ¡Pago Confirmado y Entrada QR Oficial! - LXXV Convención Nacional Club de Leones (Folio: ${folio})`;
      const cuerpoTexto = `
¡Estimado(a) ${nombre}!

Nos complace informarte que tu pago para la LXXV CONVENCIÓN NACIONAL DE CLUBES DE LEONES - QUETZALTENANGO 2027 ha sido CONFIRMADO Y REGISTRADO EXITOSAMENTE.

DETALLES DE TU ACREDITACIÓN OFICIAL:
----------------------------------------
• Folio de Entrada: ${folio}
• Participante: ${nombre}
• Club: ${club}
• Cargo: ${cargo}
• Paquete: ${paqueteStr}${descuentoAplicado > 0 ? `\n• Tarifa Oficial: Q${subtotalOriginal.toLocaleString()}\n• Descuento Aplicado: -Q${descuentoAplicado.toLocaleString()} (${descuentoEtiqueta})` : ''}
• Monto Pagado: ${montoStr}
• Estado: ACREDITADO / PAGADO OFICIAL

TU ENTRADA QR OFICIAL (ACCESO DIRECTO SIN FORMULARIOS):
Abre tu Pase Digital Oficial para verlo en alta definición, guardarlo en tu galería (para uso sin internet) o imprimirlo:
👉 ${passUrl}

CANAL DE TELEGRAM OFICIAL:
Únete a nuestro bot de Telegram para recibir alertas en tiempo real, mapas de sedes y agenda:
👉 ${botUrl}?start=qr_${folio}

¡Te esperamos con los brazos abiertos en la Ciudad de la Estrella, Quetzaltenango!

Comité Organizador LXXV Convención Nacional
Club de Leones Quetzaltenango
Correo: ${DEFAULT_GMAIL_SENDER}
      `.trim();

      const cuerpoHtml = `
<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);">
  <div style="background: linear-gradient(135deg, #1e3a8a, #0f172a); padding: 32px 24px; text-align: center; color: #ffffff;">
    <h1 style="color: #fbbf24; margin: 0; font-size: 22px; font-weight: 900; letter-spacing: 0.5px;">LXXV CONVENCIÓN NACIONAL</h1>
    <p style="color: #93c5fd; margin: 6px 0 0 0; font-size: 13px; font-weight: 600;">Club de Leones Quetzaltenango 2027</p>
    <div style="margin-top: 14px; display: inline-block; background-color: #10b981; color: #ffffff; padding: 4px 14px; border-radius: 9999px; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px;">
      ✅ Pago Confirmado & Acreditado
    </div>
  </div>

  <div style="padding: 28px 24px; color: #1e293b;">
    <p style="font-size: 16px; font-weight: 700; margin-top: 0;">¡Estimado(a) ${nombre}!</p>
    <p style="font-size: 14px; line-height: 1.6; color: #475569;">
      Confirmamos con gran alegría la recepción de tu pago para la LXXV Convención Nacional. Tu acreditación y cupo están plenamente asegurados.
    </p>

    <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px; margin: 20px 0;">
      <h3 style="margin: 0 0 12px 0; font-size: 13px; color: #1e3a8a; text-transform: uppercase; font-weight: 800; letter-spacing: 0.5px;">Credencial de Acceso Oficial</h3>
      <table style="width: 100%; font-size: 13px; border-collapse: collapse;">
        <tr><td style="padding: 4px 0; color: #64748b; font-weight: 600;">Folio:</td><td style="padding: 4px 0; font-weight: 700; font-family: monospace; color: #0f172a;">${folio}</td></tr>
        <tr><td style="padding: 4px 0; color: #64748b; font-weight: 600;">Participante:</td><td style="padding: 4px 0; font-weight: 700; color: #0f172a;">${nombre}</td></tr>
        <tr><td style="padding: 4px 0; color: #64748b; font-weight: 600;">Club:</td><td style="padding: 4px 0; color: #0f172a;">${club}</td></tr>
        <tr><td style="padding: 4px 0; color: #64748b; font-weight: 600;">Cargo:</td><td style="padding: 4px 0; color: #0f172a;">${cargo}</td></tr>
        <tr><td style="padding: 4px 0; color: #64748b; font-weight: 600;">Paquete:</td><td style="padding: 4px 0; font-weight: 700; color: #b45309;">${paqueteStr}</td></tr>
        ${descuentoAplicado > 0 ? `<tr><td style="padding: 4px 0; color: #64748b; font-weight: 600;">Descuento:</td><td style="padding: 4px 0; font-weight: 800; color: #059669;">-Q${descuentoAplicado.toLocaleString()} (${descuentoEtiqueta})</td></tr>` : ''}
        <tr><td style="padding: 4px 0; color: #64748b; font-weight: 600;">Monto:</td><td style="padding: 4px 0; font-weight: 800; color: #15803d;">${montoStr}</td></tr>
      </table>
    </div>

    <div style="text-align: center; margin: 24px 0 18px 0;">
      <a href="${passUrl}" style="background: #1e3a8a; color: #ffffff; text-decoration: none; padding: 14px 26px; border-radius: 12px; font-weight: 800; font-size: 14px; display: inline-block; box-shadow: 0 4px 12px rgba(30, 58, 138, 0.25);">
        🎟️ Abrir Mi Pase Digital Oficial
      </a>
      <p style="font-size: 11px; color: #64748b; margin: 8px 0 0 0;">
        Abre tu tarjeta interactiva para guardarla en galería (PNG), imprimirla o compartirla.
      </p>
    </div>

    <div style="background-color: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 14px; padding: 18px; margin: 18px 0; text-align: center;">
      <p style="margin: 0 0 10px 0; font-size: 11px; font-weight: 800; color: #1e3a8a; text-transform: uppercase; letter-spacing: 0.8px;">
        Respaldo QR Directo (Útil sin internet o impreso)
      </p>
      <a href="${passUrl}" style="display: inline-block; text-decoration: none;">
        <img src="${qrImageUrl}" alt="Código QR Oficial ${folio}" width="180" height="180" style="display: block; margin: 0 auto; border-radius: 10px; border: 1px solid #e2e8f0; padding: 6px; background: #ffffff;" />
      </a>
      <p style="margin: 10px 0 0 0; font-size: 12px; font-family: monospace; font-weight: 800; color: #0f172a;">
        FOLIO: ${folio}
      </p>
      <p style="margin: 4px 0 0 0; font-size: 11px; color: #64748b;">
        Presenta este código en el módulo de acreditación al llegar al evento.
      </p>
    </div>

    <div style="background-color: #eff6ff; border-left: 4px solid #3b82f6; padding: 12px 16px; border-radius: 8px; margin-top: 20px; font-size: 12px; color: #1e40af;">
      <strong>¿Telegram Activo?</strong> Conéctate a nuestro bot oficial <a href="${botUrl}" style="color: #2563eb; font-weight: bold;">@ConvencionLeonesbot</a> para recibir itinerarios en vivo y novedades de primera mano.
    </div>

    <p style="font-size: 12px; color: #94a3b8; margin-top: 28px; text-align: center; border-top: 1px solid #f1f5f9; padding-top: 16px;">
      Club de Leones Quetzaltenango • Donde la Amistad se Vuelve Servicio<br/>
      Contacto: <a href="mailto:${DEFAULT_GMAIL_SENDER}" style="color: #64748b;">${DEFAULT_GMAIL_SENDER}</a>
    </p>
  </div>
</div>
      `.trim();

      return { asunto, cuerpoTexto, cuerpoHtml };
    }

    if (tipo === 'recordatorio_pago') {
      const payUrl = `https://clubdeleonesquetzaltenango.org/#/convencion?pagar=${encodeURIComponent(folio)}`;
      const asunto = extra?.customSubject?.trim()
        ? interpolateVars(extra.customSubject.trim())
        : `⏳ Recordatorio: Completa tu Pago para la LXXV Convención Nacional (Folio: ${folio})`;
      const cuerpoTexto = `
¡Estimado(a) ${nombre}!

Te recordamos que tu pre-registro a la LXXV CONVENCIÓN NACIONAL DE CLUBES DE LEONES - QUETZALTENANGO 2027 se encuentra registrado con estatus PENDIENTE DE PAGO.

RESUMEN DE REGISTRO:
----------------------------------------
• Folio: ${folio}
• Paquete Seleccionado: ${paqueteStr}
• Monto Total: ${montoStr}
• Club: ${club}

MÉTODOS DE PAGO DISPONIBLES (SIN VOLVER A LLENAR EL FORMULARIO):
1. Pago directo con Tarjeta o Acceso a tus Datos de Pago (Enlace Personal):
   👉 ${payUrl}

2. Depósito o Transferencia Bancaria Oficial (Cuenta Convención):
   - Banco: BAC Credomatic
   - Tipo de Cuenta: Monetaria
   - No. de Cuenta: 908326358
   - A nombre de: Club de Leones Quetzaltenango
   (Favor enviar la fotografía de tu boleta por WhatsApp o a este correo indicando tu folio ${folio}).

¡Asegura tu lugar con tarifa temprana antes del cierre de cupos!

Comité Organizador LXXV Convención Nacional
Club de Leones Quetzaltenango
Correo: ${DEFAULT_GMAIL_SENDER}
      `.trim();

      const cuerpoHtml = `
<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden;">
  <div style="background: linear-gradient(135deg, #1e3a8a, #0f172a); padding: 28px 24px; text-align: center; color: #ffffff;">
    <h1 style="color: #fbbf24; margin: 0; font-size: 20px; font-weight: 900;">LXXV CONVENCIÓN NACIONAL</h1>
    <p style="color: #93c5fd; margin: 4px 0 0 0; font-size: 13px;">Club de Leones Quetzaltenango</p>
    <div style="margin-top: 12px; display: inline-block; background-color: #f59e0b; color: #ffffff; padding: 4px 12px; border-radius: 9999px; font-size: 11px; font-weight: 800; text-transform: uppercase;">
      ⏳ Pendiente de Pago
    </div>
  </div>

  <div style="padding: 24px; color: #1e293b;">
    <p style="font-size: 15px; font-weight: 700;">¡Hola, ${nombre}!</p>
    <p style="font-size: 13px; line-height: 1.6; color: #475569;">
      Te recordamos amablemente que tu lugar para la Convención Nacional está reservado bajo el folio <strong>${folio}</strong>. No necesitas volver a llenar el formulario: completa tu pago de <strong>${montoStr}</strong> directamente desde tu enlace personal o por depósito/transferencia:
    </p>

    <div style="text-align: center; margin: 22px 0;">
      <a href="${payUrl}" style="background: #059669; color: #ffffff; text-decoration: none; padding: 14px 26px; border-radius: 12px; font-weight: 800; font-size: 14px; display: inline-block;">
        💳 Pagar Ahora sin Llenar Formulario (${montoStr})
      </a>
    </div>

    <div style="background-color: #fffbeb; border: 1px solid #fde68a; border-radius: 12px; padding: 16px; margin: 18px 0; font-size: 13px;">
      <strong style="color: #92400e;">Cuenta Bancaria Oficial de Convención para Depósito o Transferencia:</strong>
      <ul style="margin: 8px 0 0 0; padding-left: 20px; color: #78350f; line-height: 1.6;">
        <li><strong>Banco:</strong> BAC Credomatic</li>
        <li><strong>Tipo de Cuenta:</strong> Monetaria</li>
        <li><strong>No. de Cuenta:</strong> <span style="font-family: monospace; font-size: 14px; font-weight: bold; background: #fef3c7; padding: 2px 6px; border-radius: 4px;">908326358</span></li>
        <li><strong>A nombre de:</strong> Club de Leones Quetzaltenango</li>
        <li><strong>En línea con Tarjeta (Visa, Mastercard o AMEX — BAC Credomatic):</strong> Usa el botón verde de arriba (tu folio ya viene precargado)</li>
      </ul>
    </div>

    <p style="font-size: 12px; color: #94a3b8; text-align: center; margin-top: 24px;">
      Club de Leones Quetzaltenango • ${DEFAULT_GMAIL_SENDER}
    </p>
  </div>
</div>
      `.trim();

      return { asunto, cuerpoTexto, cuerpoHtml };
    }

    if (tipo === 'info_sedes_hospedaje') {
      const asunto = extra?.customSubject?.trim()
        ? interpolateVars(extra.customSubject.trim())
        : `🏨 Guía de Sedes, Hospedaje y Clima - LXXV Convención Nacional Quetzaltenango`;
      const cuerpoTexto = `
¡Estimado(a) Compañero(a) León ${nombre}!

Nos complace compartir contigo la información logística clave para tu estadía en Quetzaltenango durante la LXXV Convención Nacional:

SEDE PRINCIPAL:
• Centro de Convenciones Los Altos / Gran Karmel, Quetzaltenango.
• Parqueo privado con seguridad para delegaciones.

HOTELES CON TARIFA ESPECIAL LEONÍSTICA:
• Hotel Pension Bonifaz (Parque Central) - Código descuento: LIONS2027
• Hotel Latam Plaza Pradera Xela - Código descuento: CONVENCIONLEONES
• Hotel Villa Real Plaza - Código descuento: LEONISMOXELA

RECOMENDACIONES DE VESTIMENTA Y CLIMA:
• Clima de Quetzaltenango: Templado durante el día (18°C - 22°C) y fresco por las noches (8°C - 12°C).
• Se sugiere ropa abrigada para eventos nocturnos y traje formal leonístico para la Cena de Gala.

Consulta el programa completo y actualizaciones:
👉 ${webUrl}

Fraternalmente,
Comité de Hospedaje y Logística
Club de Leones Quetzaltenango
      `.trim();

      const cuerpoHtml = `
<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden;">
  <div style="background: linear-gradient(135deg, #1e3a8a, #0f172a); padding: 26px 20px; text-align: center; color: #ffffff;">
    <h1 style="color: #fbbf24; margin: 0; font-size: 20px; font-weight: 900;">GUÍA DE SEDES Y HOSPEDAJE</h1>
    <p style="color: #93c5fd; margin: 4px 0 0 0; font-size: 12px;">LXXV Convención Nacional • Quetzaltenango 2027</p>
  </div>
  <div style="padding: 24px; color: #1e293b; font-size: 13px; line-height: 1.6;">
    <p style="font-weight: bold; font-size: 15px;">¡Estimado(a) ${nombre}!</p>
    <p style="color: #475569;">Compartimos las tarifas especiales de hoteles aliados y detalles de la sede principal para tu comodidad:</p>
    
    <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px; margin: 16px 0;">
      <strong style="color: #1e3a8a;">Hoteles con Convenio Oficial:</strong>
      <ul style="margin: 6px 0 0 0; padding-left: 18px; color: #334155;">
        <li><strong>Hotel Pension Bonifaz</strong> (Centro Histórico) • Código: <code>LIONS2027</code></li>
        <li><strong>Hotel Latam Xela</strong> (Zona Pradera) • Código: <code>CONVENCIONLEONES</code></li>
        <li><strong>Hotel Villa Real Plaza</strong> • Código: <code>LEONISMOXELA</code></li>
      </ul>
    </div>

    <div style="text-align: center; margin: 20px 0;">
      <a href="${webUrl}" style="background: #1e3a8a; color: #ffffff; text-decoration: none; padding: 10px 20px; border-radius: 8px; font-weight: bold; font-size: 13px; display: inline-block;">
        Ver Agenda y Mapa de Sedes
      </a>
    </div>
  </div>
</div>
      `.trim();

      return { asunto, cuerpoTexto, cuerpoHtml };
    }

    if (tipo === 'personalizado') {
      const asunto = extra?.customSubject?.trim()
        ? interpolateVars(extra.customSubject.trim())
        : `Aviso Oficial Convención Leones - ${nombre}`;
      const cuerpoTexto = extra?.customBody
        ? interpolateVars(extra.customBody)
        : `Estimado(a) ${nombre},\n\nNos comunicamos del Club de Leones de Quetzaltenango.`;
      const cuerpoHtml = `
<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden;">
  <div style="background: linear-gradient(135deg, #1e3a8a, #0f172a); padding: 24px; text-align: center; color: #ffffff;">
    <h2 style="color: #fbbf24; margin: 0; font-size: 18px; font-weight: 900;">COMUNICADO OFICIAL</h2>
    <p style="color: #93c5fd; margin: 4px 0 0 0; font-size: 12px;">Club de Leones Quetzaltenango</p>
  </div>
  <div style="padding: 24px; color: #1e293b; font-size: 14px; line-height: 1.6;">
    <p style="white-space: pre-wrap; color: #334155;">${cuerpoTexto}</p>
    <p style="font-size: 12px; color: #94a3b8; border-top: 1px solid #f1f5f9; padding-top: 16px; margin-top: 24px;">
      Club de Leones Quetzaltenango • ${DEFAULT_GMAIL_SENDER}
    </p>
  </div>
</div>
      `.trim();
      return { asunto, cuerpoTexto, cuerpoHtml };
    }

    // Default: 'pre_registro'
    const payUrl = `https://clubdeleonesquetzaltenango.org/#/convencion?pagar=${encodeURIComponent(folio)}`;
    const defaultWelcome = extra?.customWelcomeText || 
      "¡Bienvenido, Compañero León! Tu pre-inscripción a la Convención ha sido registrada con éxito. A partir de este momento recibirás información oportuna de primera mano sobre los avances, actividades y beneficios tempranos por tu confirmación.";

    const asunto = extra?.customSubject?.trim()
      ? interpolateVars(extra.customSubject.trim())
      : `🦁 Confirmación de Pre-Inscripción: LXXV Convención Nacional (Folio: ${folio})`;
    const cuerpoTexto = `
¡Estimado(a) ${nombre}!

${defaultWelcome}

RESUMEN DE REGISTRO:
----------------------------------------
• Folio: ${folio}
• Participante: ${nombre}
• Club: ${club}
• Cargo: ${cargo}
• Paquete: ${paqueteStr}${descuentoAplicado > 0 ? `\n• Tarifa Oficial: Q${subtotalOriginal.toLocaleString()}\n• Descuento Aplicado: -Q${descuentoAplicado.toLocaleString()} (${descuentoEtiqueta})` : ''}
• Monto a Pagar: ${montoStr}
• Estado: ${registro.estadoPago || 'Pendiente'}

CÓMO COMPLETAR TU PAGO (SIN VOLVER A LLENAR EL FORMULARIO):
1. Pago en línea con Tarjeta (Visa, Mastercard o AMEX — BAC Credomatic):
   👉 ${payUrl}

2. Depósito o Transferencia Bancaria Oficial (Cuenta Convención):
   - Banco: BAC Credomatic
   - Tipo de Cuenta: Monetaria
   - No. de Cuenta: 908326358
   - A nombre de: Club de Leones Quetzaltenango
   (Envía tu boleta indicando tu folio ${folio} para confirmar tu Entrada QR).

CONSULTA TU PASE DIGITAL QR (ACCESO DIRECTO):
👉 ${passUrl}

COMUNIDAD EN TELEGRAM:
Te invitamos a sumarte a nuestro canal en Telegram para recibir alertas en vivo:
👉 ${botUrl}?start=qr_${folio}

Comité Organizador LXXV Convención Nacional
Club de Leones Quetzaltenango
Correo Oficial: ${DEFAULT_GMAIL_SENDER}
    `.trim();

    const cuerpoHtml = `
<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden;">
  <div style="background: linear-gradient(135deg, #1e3a8a, #0f172a); padding: 30px 24px; text-align: center; color: #ffffff;">
    <h1 style="color: #fbbf24; margin: 0; font-size: 21px; font-weight: 900;">LXXV CONVENCIÓN NACIONAL</h1>
    <p style="color: #93c5fd; margin: 4px 0 0 0; font-size: 13px;">Club de Leones Quetzaltenango 2027</p>
    <div style="margin-top: 12px; display: inline-block; background-color: #3b82f6; color: #ffffff; padding: 4px 12px; border-radius: 9999px; font-size: 11px; font-weight: 800; text-transform: uppercase;">
      🦁 Pre-Inscripción Registrada con Éxito
    </div>
  </div>

  <div style="padding: 24px; color: #1e293b;">
    <p style="font-size: 15px; font-weight: 700; margin-top: 0;">¡Estimado(a) ${nombre}!</p>
    <p style="font-size: 13px; line-height: 1.6; color: #475569;">
      ${defaultWelcome}
    </p>

    <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin: 18px 0;">
      <table style="width: 100%; font-size: 13px; border-collapse: collapse;">
        <tr><td style="padding: 4px 0; color: #64748b; font-weight: 600;">Folio:</td><td style="padding: 4px 0; font-weight: 700; font-family: monospace;">${folio}</td></tr>
        <tr><td style="padding: 4px 0; color: #64748b; font-weight: 600;">Club:</td><td style="padding: 4px 0;">${club} (${cargo})</td></tr>
        <tr><td style="padding: 4px 0; color: #64748b; font-weight: 600;">Paquete:</td><td style="padding: 4px 0; font-weight: 700; color: #b45309;">${paqueteStr}</td></tr>
        ${descuentoAplicado > 0 ? `<tr><td style="padding: 4px 0; color: #059669; font-weight: 700;">Descuento Aplicado:</td><td style="padding: 4px 0; font-weight: 800; color: #059669;">-Q${descuentoAplicado.toLocaleString()} (${descuentoEtiqueta})</td></tr>` : ''}
        <tr><td style="padding: 4px 0; color: #64748b; font-weight: 600;">Monto a Pagar:</td><td style="padding: 4px 0; font-weight: 800; color: #1e3a8a;">${montoStr}</td></tr>
      </table>
      ${descuentoAplicado > 0 ? `<div style="margin-top: 12px; background-color: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 10px; padding: 10px 12px; font-size: 12px; color: #065f46; font-weight: 700;">🎉 ¡Beneficio aplicado! Se descontaron Q${descuentoAplicado.toLocaleString()}.00 (${descuentoEtiqueta}) sobre la tarifa oficial de Q${subtotalOriginal.toLocaleString()}.00.</div>` : ''}
    </div>

    <div style="text-align: center; margin: 20px 0;">
      <a href="${payUrl}" style="background: #059669; color: #ffffff; text-decoration: none; padding: 13px 24px; border-radius: 10px; font-weight: 800; font-size: 13px; display: inline-block;">
        💳 Completar Pago en Línea (${montoStr}) — Sin Repetir Formulario
      </a>
    </div>

    <div style="background-color: #fffbeb; border: 1px solid #fde68a; border-radius: 12px; padding: 14px 16px; margin: 16px 0; font-size: 12px; color: #78350f;">
      <strong style="color: #92400e; display: block; margin-bottom: 6px;">🏦 O realiza tu Depósito / Transferencia Bancaria Oficial:</strong>
      <strong>Banco:</strong> BAC Credomatic • <strong>Cuenta Monetaria:</strong> <span style="font-family: monospace; font-weight: 800; background: #fef3c7; padding: 2px 6px; border-radius: 4px;">908326358</span><br/>
      <strong>A nombre de:</strong> Club de Leones Quetzaltenango (indica tu folio <strong>${folio}</strong>).
    </div>

    <div style="text-align: center; margin: 18px 0;">
      <a href="${passUrl}" style="background: #1e3a8a; color: #ffffff; text-decoration: none; padding: 10px 20px; border-radius: 10px; font-weight: 700; font-size: 12px; display: inline-block;">
        🎟️ Ver Mi Pase Digital QR Oficial
      </a>
    </div>

    <p style="font-size: 12px; color: #94a3b8; text-align: center; border-top: 1px solid #f1f5f9; padding-top: 16px;">
      Club de Leones Quetzaltenango • ${DEFAULT_GMAIL_SENDER}
    </p>
  </div>
</div>
    `.trim();

    return { asunto, cuerpoTexto, cuerpoHtml };
  },

  /**
   * Envía un correo automático vía Google Apps Script Webhook (desde convencionleones27@gmail.com)
   */
  sendRegistrationEmail: async (
    registro: ConvencionRegistro, 
    tipo: TipoCorreoConvencion = 'pre_registro',
    extra?: { customSubject?: string; customBody?: string; customWelcomeText?: string },
    customScriptUrl?: string
  ): Promise<boolean> => {
    const scriptUrl = (customScriptUrl || '').trim() || 
      (import.meta as any).env?.VITE_GOOGLE_SCRIPT_URL || 
      DEFAULT_GOOGLE_SCRIPT_URL;

    if (!scriptUrl) {
      console.warn("No hay URL de Google Apps Script configurada para el envío de correos.");
      return false;
    }

    if (!registro.email || !registro.email.includes('@')) {
      console.warn("Correo del destinatario no válido:", registro.email);
      return false;
    }

    const template = gmailService.generateTemplate(tipo, registro, extra);

    try {
      await fetch(scriptUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'send_email',
          tipo: tipo,
          id: registro.id,
          nombre: registro.nombre,
          email: registro.email,
          telefono: registro.telefono,
          club: registro.club,
          cargo: registro.cargo,
          distrito: registro.distrito,
          monto: registro.montoPagar,
          estadoPago: registro.estadoPago,
          fechaRegistro: registro.fechaRegistro,
          asunto: template.asunto,
          mensajeBienvenida: template.cuerpoTexto,
          htmlBody: template.cuerpoHtml
        })
      });
      return true;
    } catch (error) {
      console.error("Error enviando correo vía Google Apps Script:", error);
      return false;
    }
  },

  /**
   * Verifica si el Webhook de Google Apps Script está activo y accesible públicamente sin bloqueo de permisos
   */
  checkScriptHealth: async (customScriptUrl?: string): Promise<{ ok: boolean; message: string }> => {
    const scriptUrl = (customScriptUrl || '').trim() || 
      (import.meta as any).env?.VITE_GOOGLE_SCRIPT_URL || 
      DEFAULT_GOOGLE_SCRIPT_URL;

    if (!scriptUrl) {
      return { ok: false, message: 'URL del Webhook de Apps Script no configurada.' };
    }

    try {
      const res = await fetch(scriptUrl, { method: 'GET' });
      const text = await res.text();
      if (text.includes('Necesitas acceso') || text.includes('accounts.google.com') || res.status === 403 || res.status === 401) {
        return {
          ok: false,
          message: 'Permiso denegado por Google: En script.google.com la opción "Quién tiene acceso" debe cambiarse a "Cualquier usuario".'
        };
      }
      return { ok: true, message: 'Webhook de Google Apps Script activo y accesible.' };
    } catch (e: any) {
      // Si el navegador bloquea por CORS la redirección a login de Google
      return {
        ok: false,
        message: 'No se pudo conectar con el Webhook de Google Apps Script. Asegúrate de implementar como Aplicación Web con acceso para "Cualquier usuario".'
      };
    }
  },

  /**
   * Envía un correo de prueba para validar el webhook de Google Apps Script
   */
  sendTestEmail: async (toEmail: string, customScriptUrl?: string): Promise<{ ok: boolean; message?: string }> => {
    const scriptUrl = (customScriptUrl || '').trim() || 
      (import.meta as any).env?.VITE_GOOGLE_SCRIPT_URL || 
      DEFAULT_GOOGLE_SCRIPT_URL;

    if (!scriptUrl || !toEmail) return { ok: false, message: 'Faltan parámetros de destino.' };

    const fechaHora = new Date().toLocaleString('es-GT');
    const asunto = `🧪 Prueba de Conexión Gmail - Club de Leones Quetzaltenango (${fechaHora})`;
    const cuerpo = `Hola,\n\nEste es un correo de prueba enviado automáticamente desde la plataforma administrativa de la Convención mediante Google Apps Script y Gmail (${DEFAULT_GMAIL_SENDER}).\n\nFecha y hora del test: ${fechaHora}\n\n¡La integración con Gmail está funcionando correctamente!`;

    try {
      await fetch(scriptUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'test_connection',
          email: toEmail,
          asunto: asunto,
          mensajeBienvenida: cuerpo,
          htmlBody: `
            <div style="font-family: Arial, sans-serif; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px; max-width: 500px;">
              <h2 style="color: #1e3a8a; margin-top: 0;">🦁 Integración con Gmail Exitosa</h2>
              <p style="color: #334155; font-size: 14px;">Este es un correo de prueba del sistema de la <strong>LXXV Convención Nacional</strong>.</p>
              <div style="background-color: #ecfdf5; border: 1px solid #a7f3d0; color: #065f46; padding: 12px; border-radius: 8px; font-size: 13px;">
                ✅ Conexión con Gmail verificada correctamente: <strong>${toEmail}</strong>
              </div>
              <p style="color: #94a3b8; font-size: 11px; margin-top: 16px;">Hora del test: ${fechaHora}</p>
            </div>
          `
        })
      });
      return { ok: true };
    } catch (e: any) {
      console.error("Error en test de Gmail:", e);
      return { ok: false, message: e.message || 'Error de red' };
    }
  },

  /**
   * Envío masivo de boletines o comunicados informativos con plantillas prediseñadas,
   * reporte de progreso en tiempo real y tasa controlada (rate limiting anti-spam).
   */
  sendMassBroadcast: async (
    destinatarios: ConvencionRegistro[], 
    asunto: string, 
    mensajeBody: string, 
    customScriptUrl?: string,
    tipo: TipoCorreoConvencion = 'personalizado',
    onProgress?: (event: BroadcastProgressEvent) => void,
    useCustomBodyAsFull: boolean = false
  ): Promise<BroadcastResult> => {
    const scriptUrl = (customScriptUrl || '').trim() || 
      (import.meta as any).env?.VITE_GOOGLE_SCRIPT_URL || 
      DEFAULT_GOOGLE_SCRIPT_URL;

    const result: BroadcastResult = {
      total: destinatarios.length,
      enviados: 0,
      omitidos: 0,
      fallidos: 0,
      idsEnviados: []
    };

    if (!scriptUrl || destinatarios.length === 0) return result;

    const validDestinatarios = destinatarios.filter(r => r.email && r.email.includes('@'));
    result.omitidos = destinatarios.length - validDestinatarios.length;

    for (let index = 0; index < validDestinatarios.length; index++) {
      const reg = validDestinatarios[index];
      const currentNumber = index + 1;
      const totalValid = validDestinatarios.length;
      const porcentaje = Math.round((currentNumber / totalValid) * 100);

      if (onProgress) {
        onProgress({
          current: currentNumber,
          total: totalValid,
          email: reg.email,
          nombre: reg.nombre,
          porcentaje
        });
      }

      try {
        const template = gmailService.generateTemplate(tipo, reg, {
          customSubject: asunto,
          customBody: mensajeBody,
          useCustomBodyAsFull
        });

        const res = await fetch(scriptUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'broadcast_email',
            tipo: tipo,
            id: reg.id,
            nombre: reg.nombre,
            email: reg.email,
            telefono: reg.telefono,
            club: reg.club,
            cargo: reg.cargo,
            asunto: template.asunto,
            mensajeBienvenida: template.cuerpoTexto,
            htmlBody: template.cuerpoHtml,
            esBoletinMasivo: true
          })
        });

        let ok = res.ok;
        try {
          const json = await res.json();
          if (json && (json.status === 'error' || json.success === false)) {
            ok = false;
          }
        } catch {
          // Si la respuesta es opaca o texto plano pero HTTP OK, se considera enviada
        }

        if (ok) {
          result.enviados++;
          result.idsEnviados.push(reg.id);
        } else {
          result.fallidos++;
        }

        // Retardo controlado de cortesía (200ms) para respetar rate limits de Google Apps Script y evitar flagging
        if (index < validDestinatarios.length - 1) {
          await new Promise(res => setTimeout(res, 200));
        }
      } catch (e) {
        console.error("Error enviando correo masivo a " + reg.email, e);
        result.fallidos++;
      }
    }

    return result;
  },

  /**
   * Envía el enlace mágico de inicio de sesión directo al correo registrado del socio
   */
  sendMagicLinkEmail: async (
    toEmail: string, 
    nombreSocio: string, 
    magicUrl: string, 
    customScriptUrl?: string
  ): Promise<{ ok: boolean; message?: string }> => {
    const scriptUrl = (customScriptUrl || '').trim() || 
      (import.meta as any).env?.VITE_GOOGLE_SCRIPT_URL || 
      DEFAULT_GOOGLE_SCRIPT_URL;

    if (!scriptUrl || !toEmail || !toEmail.includes('@')) {
      return { ok: false, message: 'Correo de destino inválido o no configurado.' };
    }

    const asunto = `🦁 Tu Enlace de Acceso al Portal - Club de Leones Quetzaltenango`;
    const cuerpoTexto = `Estimado(a) C.L. ${nombreSocio}:\n\nHas solicitado ingresar al Portal del Club de Leones de Quetzaltenango.\n\nPara ingresar directamente a tu cuenta sin necesidad de contraseña, haz clic o toca el siguiente enlace:\n${magicUrl}\n\nSi tú no solicitaste este acceso, puedes ignorar este mensaje de forma segura.\n\nClub de Leones Quetzaltenango\n"Nosotros Servimos"`;

    const htmlBody = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; padding: 30px 15px; text-align: center;">
        <div style="max-width: 520px; margin: 0 auto; background-color: #ffffff; border-radius: 20px; overflow: hidden; box-shadow: 0 4px 15px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; text-align: left;">
          
          <!-- Banner Superior -->
          <div style="background: linear-gradient(135deg, #1e3a8a 0%, #0f172a 100%); padding: 25px 20px; text-align: center;">
            <img src="https://clubdeleonesquetzaltenango.org/images/logo.png" alt="Club Logo" style="width: 55px; height: 55px; margin-bottom: 10px;" />
            <h1 style="color: #ffffff; font-size: 20px; font-weight: 800; margin: 0; letter-spacing: -0.5px;">Club de Leones Quetzaltenango</h1>
            <p style="color: #fbbf24; font-size: 12px; margin: 4px 0 0; font-weight: 600; text-transform: uppercase; letter-spacing: 1px;">Acceso Seguro al Portal</p>
          </div>

          <!-- Contenido -->
          <div style="padding: 30px 25px;">
            <h2 style="color: #0f172a; font-size: 17px; font-weight: 700; margin-top: 0;">¡Hola, C.L. ${nombreSocio}!</h2>
            <p style="color: #475569; font-size: 14px; line-height: 1.6; margin-bottom: 25px;">
              Has solicitado ingresar a tu cuenta de socio en el portal oficial del Club de Leones de Quetzaltenango. Para entrar directamente <strong>sin necesidad de recordar o escribir contraseñas</strong>, presiona el botón abajo:
            </p>

            <!-- Botón Mágico -->
            <div style="text-align: center; margin: 30px 0;">
              <a href="${magicUrl}" target="_blank" style="display: inline-block; background-color: #1e3a8a; color: #ffffff; font-weight: 800; font-size: 14px; text-decoration: none; padding: 14px 28px; border-radius: 12px; box-shadow: 0 4px 12px rgba(30, 58, 138, 0.25); text-transform: uppercase; letter-spacing: 0.5px;">
                Ingresar a mi Cuenta
              </a>
            </div>

            <div style="background-color: #f1f5f9; border-radius: 10px; padding: 12px 15px; font-size: 12px; color: #64748b; line-height: 1.5; margin-top: 25px;">
              🔒 <strong>Seguridad:</strong> Este enlace es personal e intransferible. Si tú no solicitaste este acceso, puedes ignorar este correo; tu cuenta permanece segura.
            </div>

            <p style="color: #94a3b8; font-size: 11px; margin-top: 25px; border-top: 1px solid #f1f5f9; padding-top: 15px; text-align: center;">
              Si el botón no funciona, copia y pega este enlace en tu navegador:<br />
              <a href="${magicUrl}" style="color: #2563eb; word-break: break-all;">${magicUrl}</a>
            </p>
          </div>

          <!-- Footer -->
          <div style="background-color: #f8fafc; padding: 15px 20px; text-align: center; border-top: 1px solid #f1f5f9; font-size: 11px; color: #94a3b8;">
            Club de Leones de Quetzaltenango · Distrito B-4 · Guatemala<br />
            <em>"Nosotros Servimos"</em>
          </div>
        </div>
      </div>
    `;

    try {
      await fetch(scriptUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send_email',
          email: toEmail,
          asunto: asunto,
          mensajeBienvenida: cuerpoTexto,
          htmlBody: htmlBody
        })
      });
      return { ok: true };
    } catch (e: any) {
      console.error("Error al enviar Magic Link por correo vía Google Apps Script:", e);
      return { ok: false, message: e.message || 'Error de conexión' };
    }
  }
};
