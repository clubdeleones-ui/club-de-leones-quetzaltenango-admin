# Backend Serverless: Google Apps Script (Gmail + Pasarela CyberSource / BAC 3DS 2.x)

Este script está instalado y activo en [script.google.com](https://script.google.com/) con la cuenta oficial:
`clubdeleonesquetzaltenango@gmail.com`

**URL de producción activa de la Web App:**
`https://script.google.com/macros/s/AKfycbxHavZC9GLdknX0shmNBOyElfg75WPeJfqnHePpP1i9I2raAsMruyWj37SXdJppMOk/exec`

Cumple una doble función fundamental sin costos de infraestructura:
1. **Envío de correos oficiales mediante Gmail**: Notificaciones, confirmaciones de pre-registro, comprobantes de pago con Entrada QR y recordatorios masivos.
2. **Proxy Seguro para CyberSource / BAC Credomatic con protocolo 3D Secure 2.x completo**:
   - Separa credenciales de **Sandbox** (`apitest.cybersource.com`) y **Producción LIVE** (`api.cybersource.com`).
   - Soporta los 5 pasos oficiales de la *Guía Payer Authentication*:
     1. `cybersource_3ds_setup` (`/risk/v1/authentication-setups`)
     2. Device Data Collection (DDC en navegador)
     3. `cybersource_3ds_enroll_and_pay` (`/risk/v1/authentications` + cobro directo si es *frictionless*, o `PENDING_AUTHENTICATION` si el banco solicita reto OTP/SMS)
     4. Callback `action=3ds_stepup_return` (notifica automáticamente al modal vía `postMessage`)
     5. `cybersource_3ds_validate_and_pay` (`/risk/v1/authentication-results` + `/pts/v2/payments` con `capture: true` en Producción)

---

## Código Completo del Script (`Código.gs`)

Copia y pega este código completo en [script.google.com](https://script.google.com/) reemplazando todo el contenido actual, coloca tus llaves LIVE en `LIVE_KEY_ID` y `LIVE_SHARED_SECRET`, guarda (`Ctrl+S`) y publica una **Nueva versión** en *Implementar → Administrar implementaciones*:

```javascript
/**
 * Backend Webhook Oficial: Club de Leones Quetzaltenango
 * Servicios integrados:
 * 1. Envío de correos por GmailApp (Entradas QR y confirmaciones)
 * 2. Pasarela CyberSource / BAC Credomatic con 3D Secure 2.x completo (DDC + Step-Up Challenge OTP + Validate + Capture)
 */

// ========================================================
// CREDENCIALES CYBERSOURCE BAC — SANDBOX (PRUEBAS)
// ========================================================
var TEST_MERCHANT_ID = "test_bac_gt_clubdeleonesdeqtng";
var TEST_KEY_ID = "e8791aa5-4287-49f7-a74d-619f9be36ccb";
var TEST_SHARED_SECRET = "AJa07UXrBul2OIm5zm8q8xeS7Um2bd+4/PAYyLRTLFY=";

// ========================================================
// CREDENCIALES CYBERSOURCE BAC — PRODUCCIÓN (LIVE)
// 👉 PEGA AQUÍ TUS LLAVES DE PRODUCCIÓN DEL PORTAL EBC
// ========================================================
var LIVE_MERCHANT_ID = "bac_gt_clubdeleonesdeqtng";
var LIVE_KEY_ID = "PEGA_AQUI_TU_KEY_ID_DE_PRODUCCION";
var LIVE_SHARED_SECRET = "PEGA_AQUI_TU_SHARED_SECRET_DE_PRODUCCION";

// ========================================================
// NOTIFICACIONES AUTOMÁTICAS POST-PAGO (CORREO + TELEGRAM)
// ========================================================
var CLUB_NOTIFY_EMAIL = "clubdeleonesquetzaltenango@gmail.com";
var TELEGRAM_CHAT_ID = "1507920109";
var TELEGRAM_BOT_TOKEN_B64 = "ODY0OTUyNTM3OTpBQUVZMXl3SnQycldTQThqUWYxYWtYYkQ0bmRDY3FmVklpRQ==";

function doPost(e) {
  try {
    // ========================================================
    // CALLBACK DEL RETO 3D SECURE (STEP-UP IFRAME DEL BANCO)
    // El banco hace POST application/x-www-form-urlencoded a ?action=3ds_stepup_return
    // ========================================================
    if (e && e.parameter && e.parameter.action === "3ds_stepup_return") {
      var txId = (e.parameter.TransactionId || e.parameter.transactionId || "").toString().replace(/['"<>]/g, "");
      var html = '<!DOCTYPE html><html><body style="font-family:Arial,sans-serif;text-align:center;padding:40px;color:#0f172a;">' +
        '<p style="font-weight:bold;">Verificación completada. Procesando tu pago...</p>' +
        '<script>' +
        'try { window.parent.postMessage({ type: "CYBERSOURCE_3DS_STEPUP_COMPLETE", transactionId: "' + txId + '" }, "*"); } catch(err) {}' +
        '</script></body></html>';
      return HtmlService.createHtmlOutput(html).setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
    }

    var rawData = e.postData ? e.postData.contents : null;
    if (!rawData) {
      return responseJson({ status: "error", message: "No se recibieron datos en la solicitud" });
    }

    var data = JSON.parse(rawData);

    // ========================================================
    // CASO 1: PASARELA CYBERSOURCE / BAC (3DS 2.x COMPLETO)
    // ========================================================
    if (data.action === "cybersource_3ds_setup") {
      return handleCyberSourceSetup(data);
    }
    if (data.action === "cybersource_3ds_enroll_and_pay") {
      return handleCyberSourceEnrollAndPay(data);
    }
    if (data.action === "cybersource_3ds_validate_and_pay") {
      return handleCyberSourceValidateAndPay(data);
    }
    if (data.action === "cybersource_3ds_payment") {
      // Retrocompatibilidad en una sola llamada
      return handleCyberSourceLegacySingleCall(data);
    }

    // ========================================================
    // CASO 2: ENVÍO DE CORREOS AUTOMÁTICOS (GMAIL)
    // ========================================================
    var destinatario = data.email;
    var asunto = data.asunto || "LXXV Convención Nacional - Club de Leones Quetzaltenango";
    var mensajeTexto = data.mensajeBienvenida || "Gracias por comunicarte con el Club de Leones de Quetzaltenango.";
    var htmlBody = data.htmlBody || null;

    if (!destinatario) {
      return responseJson({ status: "error", message: "Falta email destinatario" });
    }

    var options = {
      name: "Club de Leones Quetzaltenango",
      replyTo: "clubdeleonesquetzaltenango@gmail.com"
    };

    if (htmlBody) {
      options.htmlBody = htmlBody;
    }

    GmailApp.sendEmail(destinatario, asunto, mensajeTexto, options);

    return responseJson({
      status: "success",
      message: "Correo enviado con éxito a " + destinatario
    });

  } catch (error) {
    Logger.log("Error general en doPost: " + error.toString());
    return responseJson({ status: "error", message: error.toString() });
  }
}

function getCyberSourceEnv(data) {
  var isTest = data.isTestMode === true;
  var host = isTest ? "apitest.cybersource.com" : "api.cybersource.com";
  var merchantId = isTest ? TEST_MERCHANT_ID : LIVE_MERCHANT_ID;
  var keyId = isTest ? TEST_KEY_ID : LIVE_KEY_ID;
  var sharedSecret = isTest ? TEST_SHARED_SECRET : LIVE_SHARED_SECRET;

  if (!isTest && (keyId.indexOf("PEGA_AQUI") !== -1 || sharedSecret.indexOf("PEGA_AQUI") !== -1)) {
    return {
      error: "Faltan las llaves de Producción (LIVE_KEY_ID / LIVE_SHARED_SECRET) en Google Apps Script."
    };
  }

  return { isTest: isTest, host: host, merchantId: merchantId, keyId: keyId, sharedSecret: sharedSecret };
}

function extractCyberSourceError(body, fallback) {
  if (!body) return fallback;
  if (body.errorInformation && body.errorInformation.message) {
    return body.errorInformation.message + (body.errorInformation.reason ? " (" + body.errorInformation.reason + ")" : "");
  }
  if (body.response && body.response.rmsg) {
    return body.response.rmsg;
  }
  if (body.message) {
    return body.message;
  }
  if (body.reason) {
    return body.reason;
  }
  return fallback;
}

/**
 * PASO 1: 3DS Authentication Setup (/risk/v1/authentication-setups)
 */
function handleCyberSourceSetup(data) {
  var env = getCyberSourceEnv(data);
  if (env.error) return responseJson({ success: false, status: "error", message: env.error });

  var card = data.card;
  var orderCode = data.orderCode || ("ORD-" + new Date().getTime());

  var setupPayload = {
    clientReferenceInformation: { code: orderCode + "-SETUP" },
    paymentInformation: {
      card: {
        type: card.type || "001",
        expirationMonth: card.expirationMonth,
        expirationYear: card.expirationYear,
        number: card.number
      }
    }
  };

  var setupRes = callCyberSource(env.host, "/risk/v1/authentication-setups", setupPayload, env.merchantId, env.keyId, env.sharedSecret);
  if (setupRes.status !== 201) {
    var setupErr = extractCyberSourceError(setupRes.body, "Error en configuración 3DS");
    return responseJson({
      success: false,
      status: "error",
      message: "Fallo en verificación 3DS (" + setupRes.status + "): " + setupErr
    });
  }

  var cai = (setupRes.body && setupRes.body.consumerAuthenticationInformation) ? setupRes.body.consumerAuthenticationInformation : {};
  return responseJson({
    success: true,
    referenceId: cai.referenceId || "",
    accessToken: cai.accessToken || "",
    deviceDataCollectionUrl: cai.deviceDataCollectionUrl || ""
  });
}

/**
 * PASO 3: 3DS Check Enrollment (/risk/v1/authentications)
 * Si devuelve PENDING_AUTHENTICATION -> retorna stepUpUrl y accessToken para el iframe del banco.
 * Si aprueba frictionless -> ejecuta el cobro (/pts/v2/payments) inmediatamente.
 */
function handleCyberSourceEnrollAndPay(data) {
  var env = getCyberSourceEnv(data);
  if (env.error) return responseJson({ success: false, status: "error", message: env.error });

  var card = data.card;
  var customer = data.customer;
  var amount = data.amount;
  var currency = data.currency || "GTQ";
  var orderCode = data.orderCode || ("ORD-" + new Date().getTime());
  var returnUrl = data.returnUrl || "https://clubdeleonesquetzaltenango.org";

  var authPayload = {
    clientReferenceInformation: { code: orderCode + "-3DS" },
    orderInformation: {
      amountDetails: { currency: currency, totalAmount: amount },
      billTo: {
        firstName: customer.firstName,
        lastName: customer.lastName,
        address1: customer.address || "Quetzaltenango",
        locality: customer.city || "Quetzaltenango",
        postalCode: "09001",
        country: customer.country || "GT",
        email: customer.email,
        phoneNumber: customer.phoneNumber || "50200000000"
      }
    },
    paymentInformation: {
      card: {
        type: card.type || "001",
        expirationMonth: card.expirationMonth,
        expirationYear: card.expirationYear,
        number: card.number,
        securityCode: card.securityCode
      }
    },
    consumerAuthenticationInformation: {
      referenceId: data.referenceId || "",
      returnUrl: returnUrl
    },
    deviceInformation: data.device || {
      ipAddress: "186.151.60.10",
      httpAcceptContent: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      httpBrowserLanguage: "es-GT",
      httpBrowserColorDepth: "24",
      httpBrowserScreenHeight: "1080",
      httpBrowserScreenWidth: "1920",
      httpBrowserTimeDifference: "-360",
      userAgentBrowserValue: "Mozilla/5.0",
      httpBrowserJavaEnabled: false,
      httpBrowserJavaScriptEnabled: true
    }
  };

  var authRes = callCyberSource(env.host, "/risk/v1/authentications", authPayload, env.merchantId, env.keyId, env.sharedSecret);
  var authBody = authRes.body || {};
  var cai = authBody.consumerAuthenticationInformation ? authBody.consumerAuthenticationInformation : {};

  // Si el banco emisor requiere reto OTP / SMS al tarjetahabiente
  if (authBody.status === "PENDING_AUTHENTICATION" && cai.stepUpUrl && cai.accessToken) {
    return responseJson({
      success: false,
      status: "PENDING_AUTHENTICATION",
      stepUpUrl: cai.stepUpUrl,
      accessToken: cai.accessToken,
      authenticationTransactionId: cai.authenticationTransactionId || "",
      orderCode: orderCode
    });
  }

  if (authBody.status === "AUTHENTICATION_FAILED") {
    return responseJson({
      success: false,
      status: "DECLINED",
      message: "La autenticación 3D Secure fue rechazada por tu banco emisor."
    });
  }

  // Frictionless o no inscrito: proceder a cobro /pts/v2/payments
  return executeCyberSourcePayment(env, data, cai);
}

/**
 * PASO 5: Validate 3DS (/risk/v1/authentication-results) + Cobro (/pts/v2/payments)
 */
function handleCyberSourceValidateAndPay(data) {
  var env = getCyberSourceEnv(data);
  if (env.error) return responseJson({ success: false, status: "error", message: env.error });

  var card = data.card;
  var orderCode = data.orderCode || ("ORD-" + new Date().getTime());

  var validatePayload = {
    clientReferenceInformation: { code: orderCode + "-VAL" },
    orderInformation: {
      amountDetails: {
        currency: data.currency || "GTQ",
        totalAmount: data.amount
      }
    },
    paymentInformation: {
      card: {
        type: card.type || "001",
        expirationMonth: card.expirationMonth,
        expirationYear: card.expirationYear,
        number: card.number
      }
    },
    consumerAuthenticationInformation: {
      authenticationTransactionId: data.authenticationTransactionId
    }
  };

  var valRes = callCyberSource(env.host, "/risk/v1/authentication-results", validatePayload, env.merchantId, env.keyId, env.sharedSecret);
  var valBody = valRes.body || {};

  if (valRes.status !== 201 || valBody.status === "AUTHENTICATION_FAILED") {
    var valErr = extractCyberSourceError(valBody, "La verificación 3D Secure no fue aprobada por tu banco.");
    return responseJson({
      success: false,
      status: "DECLINED",
      message: valErr
    });
  }

  var cai = valBody.consumerAuthenticationInformation ? valBody.consumerAuthenticationInformation : {};
  return executeCyberSourcePayment(env, data, cai);
}

/**
 * Cobro final /pts/v2/payments con herencia completa de 3DS (ECI, CAVV, UCAF) y capture: !isTest
 */
function executeCyberSourcePayment(env, data, cai) {
  var card = data.card;
  var customer = data.customer;
  var amount = data.amount;
  var currency = data.currency || "GTQ";
  var orderCode = data.orderCode || ("ORD-" + new Date().getTime());

  var cardType = String(card.type || "001");
  var cardNumber = String(card.number || "");
  var commerceIndicator = cai.ecommerceIndicator || cai.indicator;
  var fallbackEci = "05";

  if (cardType === "001" || /^4/.test(cardNumber)) {
    if (!commerceIndicator) commerceIndicator = "vbv";
    fallbackEci = "05";
  } else if (cardType === "002" || /^(5[1-5]|2[2-7])/.test(cardNumber)) {
    if (!commerceIndicator) commerceIndicator = "spa";
    fallbackEci = "02";
  } else if (cardType === "003" || /^3[47]/.test(cardNumber)) {
    if (!commerceIndicator) commerceIndicator = "aesk";
    fallbackEci = "05";
  } else {
    if (!commerceIndicator) commerceIndicator = "internet";
  }

  var payConsumerAuth = {};
  if (cai.authenticationTransactionId) payConsumerAuth.authenticationTransactionId = cai.authenticationTransactionId;
  if (cai.cavv) payConsumerAuth.cavv = cai.cavv;
  if (cai.ucafAuthenticationData) payConsumerAuth.ucafAuthenticationData = cai.ucafAuthenticationData;
  if (cai.ucafCollectionIndicator) payConsumerAuth.ucafCollectionIndicator = cai.ucafCollectionIndicator;
  payConsumerAuth.eciRaw = String(cai.eciRaw || cai.eci || fallbackEci);
  if (cai.xid) payConsumerAuth.xid = cai.xid;
  if (cai.directoryServerTransactionId) payConsumerAuth.directoryServerTransactionId = cai.directoryServerTransactionId;
  if (cai.specificationVersion) payConsumerAuth.specificationVersion = cai.specificationVersion;

  var payPayload = {
    clientReferenceInformation: { code: orderCode + "-PAY" },
    processingInformation: {
      capture: !env.isTest, // true en Producción (cobra y liquida), false en Sandbox
      commerceIndicator: commerceIndicator
    },
    paymentInformation: {
      card: {
        number: card.number,
        expirationMonth: card.expirationMonth,
        expirationYear: card.expirationYear,
        securityCode: card.securityCode
      }
    },
    orderInformation: {
      amountDetails: {
        totalAmount: amount,
        currency: currency
      },
      billTo: {
        firstName: customer.firstName,
        lastName: customer.lastName,
        address1: customer.address || "Quetzaltenango",
        locality: customer.city || "Quetzaltenango",
        postalCode: "09001",
        country: customer.country || "GT",
        email: customer.email,
        phoneNumber: customer.phoneNumber || "50200000000"
      }
    },
    consumerAuthenticationInformation: payConsumerAuth
  };

  var payRes = callCyberSource(env.host, "/pts/v2/payments", payPayload, env.merchantId, env.keyId, env.sharedSecret);
  var payBody = payRes.body || {};

  if (payRes.status === 201 && payBody.status === "AUTHORIZED") {
    var txId = payBody.id;
    var approvalCode = payBody.processorInformation ? payBody.processorInformation.approvalCode : "APROBADA";
    var submitTimeUtc = payBody.submitTimeUtc || new Date().toISOString();

    // Disparar notificaciones automáticas desde servidor (correo oficial al pagador + alerta al Club + Telegram)
    var notifStatus = sendAutomatedPaymentNotifications(env, data, txId, approvalCode, submitTimeUtc);

    return responseJson({
      success: true,
      status: "AUTHORIZED",
      transactionId: txId,
      approvalCode: approvalCode,
      orderCode: orderCode,
      submitTimeUtc: submitTimeUtc,
      emailSentByServer: notifStatus.emailSent,
      telegramSentByServer: notifStatus.telegramSent
    });
  } else {
    var errorMsg = extractCyberSourceError(payBody, "La transacción no pudo ser autorizada por el banco emisor.");
    return responseJson({
      success: false,
      status: payBody.status || "DECLINED",
      message: errorMsg,
      transactionId: payBody.id || null
    });
  }
}

/**
 * Dispara automáticamente correo de comprobante al pagador + copia interna al Club + alerta en Telegram
 * justo en el instante en que CyberSource aprueba el cobro (status === "AUTHORIZED").
 */
function sendAutomatedPaymentNotifications(env, data, transactionId, approvalCode, submitTimeUtc) {
  var emailSent = false;
  var telegramSent = false;
  var customer = data.customer || {};
  var customerEmail = (customer.email || "").toString().trim();
  var customerName = ((customer.firstName || "") + " " + (customer.lastName || "")).trim() || "Amigo León";
  var amountNum = parseFloat(data.amount || "0") || 0;
  var amountStr = "Q" + amountNum.toFixed(2);
  var orderCode = data.orderCode || "";
  var concept = data.concept || "Pago en Línea Club de Leones Quetzaltenango";
  var upperCode = orderCode.toUpperCase();
  var paymentType = data.paymentType || (
    upperCode.indexOf("CONV-") === 0 ? "convencion" :
    upperCode.indexOf("DON-") === 0 ? "donacion" :
    upperCode.indexOf("CUOTA-") === 0 ? "cuota" : "general"
  );
  var modeLabel = env.isTest ? " [SANDBOX PRUEBA]" : "";
  var fechaLocal = Utilities.formatDate(new Date(), "America/Guatemala", "dd/MM/yyyy HH:mm");

  // 1. Correo oficial al pagador
  if (customerEmail && customerEmail.indexOf("@") !== -1) {
    try {
      var titulo = "Comprobante Oficial de Pago";
      var badge = "✅ Pago Aprobado";
      var intro = "Hemos recibido y verificado correctamente tu pago en línea mediante BAC Credomatic / CyberSource.";
      var ctaHtml = "";
      var asuntoCliente = "✅ Pago Confirmado (" + amountStr + ") - Club de Leones Quetzaltenango" + modeLabel;

      if (paymentType === "convencion") {
        var folioConv = orderCode.replace(/^CONV-/i, "");
        titulo = "LXXV CONVENCIÓN NACIONAL";
        badge = "✅ Pago Confirmado & Entrada QR Activa";
        intro = "Confirmamos con alegría la recepción de tu pago para la LXXV Convención Nacional en Quetzaltenango. Tu acreditación está asegurada.";
        asuntoCliente = "🎟️ ¡Pago Confirmado y Entrada QR Oficial! - LXXV Convención (Folio: " + folioConv + ")" + modeLabel;
        ctaHtml = '<div style="text-align:center;margin:20px 0;"><a href="https://clubdeleonesquetzaltenango.org/#/convencion" style="background:#1e3a8a;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:10px;font-weight:800;font-size:13px;display:inline-block;">Ver Mi Entrada QR Oficial</a></div>';
      } else if (paymentType === "donacion") {
        titulo = "RECIBO OFICIAL DE DONACIÓN";
        badge = "💛 ¡Gracias por tu Solidaridad!";
        intro = "Muchas gracias por tu aporte a las obras sociales del Club de Leones Quetzaltenango. Tu donación fue procesada y verificada exitosamente.";
        asuntoCliente = "💛 Recibo Oficial de Donación (" + amountStr + ") - Club de Leones Quetzaltenango" + modeLabel;
      } else if (paymentType === "cuota") {
        titulo = "COMPROBANTE DE CUOTA LEONÍSTICA";
        badge = "✅ Cuota Acreditada";
        intro = "Confirmamos el pago de tu aportación de cuota en línea. A continuación tienes el respaldo bancario oficial.";
        asuntoCliente = "✅ Comprobante de Cuota Pagada (" + amountStr + ") - Club de Leones Quetzaltenango" + modeLabel;
      }

      var htmlCliente =
        '<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">' +
          '<div style="background:linear-gradient(135deg,#1e3a8a,#0f172a);padding:28px 24px;text-align:center;color:#ffffff;">' +
            '<h1 style="color:#fbbf24;margin:0;font-size:20px;font-weight:900;">' + titulo + '</h1>' +
            '<p style="color:#93c5fd;margin:4px 0 0 0;font-size:12px;">Club de Leones Quetzaltenango</p>' +
            '<div style="margin-top:12px;display:inline-block;background:#10b981;color:#ffffff;padding:4px 14px;border-radius:9999px;font-size:11px;font-weight:800;">' + badge + '</div>' +
          '</div>' +
          '<div style="padding:24px;color:#1e293b;">' +
            '<p style="font-size:15px;font-weight:700;margin-top:0;">¡Hola, ' + customerName + '!</p>' +
            '<p style="font-size:13px;line-height:1.6;color:#475569;">' + intro + '</p>' +
            '<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px;margin:18px 0;">' +
              '<table style="width:100%;font-size:13px;border-collapse:collapse;">' +
                '<tr><td style="padding:4px 0;color:#64748b;font-weight:600;">Concepto:</td><td style="padding:4px 0;font-weight:700;color:#0f172a;">' + concept + '</td></tr>' +
                '<tr><td style="padding:4px 0;color:#64748b;font-weight:600;">Monto Cobrado:</td><td style="padding:4px 0;font-weight:800;color:#15803d;">' + amountStr + ' GTQ</td></tr>' +
                '<tr><td style="padding:4px 0;color:#64748b;font-weight:600;">Referencia BAC / EBC:</td><td style="padding:4px 0;font-family:monospace;font-weight:700;">' + transactionId + '</td></tr>' +
                '<tr><td style="padding:4px 0;color:#64748b;font-weight:600;">Código de Aprobación:</td><td style="padding:4px 0;font-family:monospace;font-weight:700;color:#059669;">' + approvalCode + '</td></tr>' +
                '<tr><td style="padding:4px 0;color:#64748b;font-weight:600;">Orden / Folio:</td><td style="padding:4px 0;font-family:monospace;">' + orderCode + '</td></tr>' +
                '<tr><td style="padding:4px 0;color:#64748b;font-weight:600;">Fecha:</td><td style="padding:4px 0;">' + fechaLocal + '</td></tr>' +
              '</table>' +
            '</div>' +
            ctaHtml +
            '<p style="font-size:11px;color:#94a3b8;text-align:center;border-top:1px solid #f1f5f9;padding-top:14px;">Club de Leones Quetzaltenango • ' + CLUB_NOTIFY_EMAIL + '</p>' +
          '</div>' +
        '</div>';

      var textoCliente = "¡Hola, " + customerName + "!\n\n" + intro +
        "\n\n• Concepto: " + concept +
        "\n• Monto: " + amountStr + " GTQ" +
        "\n• Referencia BAC: " + transactionId +
        "\n• Código de Aprobación: " + approvalCode +
        "\n• Orden: " + orderCode +
        "\n• Fecha: " + fechaLocal +
        "\n\nClub de Leones Quetzaltenango";

      GmailApp.sendEmail(customerEmail, asuntoCliente, textoCliente, {
        name: "Club de Leones Quetzaltenango",
        replyTo: CLUB_NOTIFY_EMAIL,
        htmlBody: htmlCliente
      });
      emailSent = true;
    } catch (eMail) {
      Logger.log("Error enviando comprobante al cliente: " + eMail.toString());
    }
  }

  // 2. Correo de alerta interna al Club / Tesorero
  try {
    var tipoEtiqueta = paymentType === "convencion" ? "Convención" : paymentType === "donacion" ? "Donación" : paymentType === "cuota" ? "Cuota Socio" : "Pago Web";
    var asuntoClub = "💳 Nuevo Cobro BAC (" + tipoEtiqueta + " - " + amountStr + ") — " + customerName + modeLabel;
    var cuerpoClub = "Se registró un pago APROBADO en la pasarela BAC / CyberSource:\n\n" +
      "• Tipo: " + tipoEtiqueta + "\n" +
      "• Pagador: " + customerName + " (" + customerEmail + ")\n" +
      "• Concepto: " + concept + "\n" +
      "• Monto: " + amountStr + " GTQ\n" +
      "• Referencia EBC: " + transactionId + "\n" +
      "• Código Aprobación: " + approvalCode + "\n" +
      "• Orden: " + orderCode + "\n" +
      "• Fecha: " + fechaLocal + "\n" +
      "• Correo al pagador: " + (emailSent ? "Enviado automáticamente" : "No enviado");

    GmailApp.sendEmail(CLUB_NOTIFY_EMAIL, asuntoClub, cuerpoClub, {
      name: "Pasarela BAC - Club de Leones"
    });
  } catch (eClub) {
    Logger.log("Error enviando alerta al club: " + eClub.toString());
  }

  // 3. Alerta instantánea por Telegram al chat del Club
  try {
    var botToken = Utilities.newBlob(Utilities.base64Decode(TELEGRAM_BOT_TOKEN_B64)).getDataAsString();
    var tipoEmoji = paymentType === "donacion" ? "💛 DONACIÓN" : paymentType === "convencion" ? "🎟️ CONVENCIÓN" : paymentType === "cuota" ? "🦁 CUOTA SOCIO" : "💳 PAGO WEB";
    var tgText =
      "✅ <b>PAGO APROBADO EN LÍNEA (" + tipoEmoji + ")</b>" + modeLabel + "\n\n" +
      "<b>Pagador:</b> " + customerName + "\n" +
      "<b>Correo:</b> " + (customerEmail || "N/A") + "\n" +
      "<b>Concepto:</b> " + concept + "\n" +
      "<b>Monto:</b> <b>" + amountStr + " GTQ</b>\n" +
      "<b>Ref. BAC:</b> <code>" + transactionId + "</code>\n" +
      "<b>Aprobación:</b> <code>" + approvalCode + "</code>\n" +
      "<b>Comprobante:</b> " + (emailSent ? "✉️ Enviado al cliente" : "⚠️ Sin correo válido") + "\n" +
      "<b>Fecha:</b> " + fechaLocal;

    UrlFetchApp.fetch("https://api.telegram.org/bot" + botToken + "/sendMessage", {
      method: "post",
      contentType: "application/json",
      payload: JSON.stringify({
        chat_id: TELEGRAM_CHAT_ID,
        text: tgText,
        parse_mode: "HTML",
        disable_web_page_preview: true
      }),
      muteHttpExceptions: true
    });
    telegramSent = true;
  } catch (eTg) {
    Logger.log("Error enviando alerta Telegram: " + eTg.toString());
  }

  return { emailSent: emailSent, telegramSent: telegramSent };
}

/**
 * Retrocompatibilidad para clientes con llamada única (cybersource_3ds_payment)
 */
function handleCyberSourceLegacySingleCall(data) {
  var env = getCyberSourceEnv(data);
  if (env.error) return responseJson({ success: false, status: "error", message: env.error });

  var setupOut = JSON.parse(handleCyberSourceSetup(data).getContent());
  if (!setupOut.success) return responseJson(setupOut);

  data.referenceId = setupOut.referenceId;
  return handleCyberSourceEnrollAndPay(data);
}

/**
 * Cliente HTTP con firma HMAC-SHA256 para CyberSource
 */
function callCyberSource(host, resource, payloadObj, merchantId, keyId, sharedSecret) {
  var payloadString = JSON.stringify(payloadObj);
  var date = new Date().toUTCString();

  var digestBytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, payloadString, Utilities.Charset.UTF_8);
  var digest = "SHA-256=" + Utilities.base64Encode(digestBytes);

  var signatureHeaders = "host date (request-target) digest v-c-merchant-id";
  var signatureString = "host: " + host + "\n" +
                        "date: " + date + "\n" +
                        "(request-target): post " + resource + "\n" +
                        "digest: " + digest + "\n" +
                        "v-c-merchant-id: " + merchantId;

  var decodedSecret = Utilities.base64Decode(sharedSecret);
  var signatureBytes = Utilities.newBlob(signatureString).getBytes();
  var hmacBytes = Utilities.computeHmacSha256Signature(signatureBytes, decodedSecret);
  var signature = Utilities.base64Encode(hmacBytes);

  var signatureHeaderValue = 'keyid="' + keyId + '", algorithm="HmacSHA256", headers="' + signatureHeaders + '", signature="' + signature + '"';

  var options = {
    method: "post",
    contentType: "application/json",
    headers: {
      "v-c-merchant-id": merchantId,
      "date": date,
      "digest": digest,
      "signature": signatureHeaderValue
    },
    payload: payloadString,
    muteHttpExceptions: true
  };

  var res = UrlFetchApp.fetch("https://" + host + resource, options);
  var text = res.getContentText();
  var parsedBody = {};
  try {
    parsedBody = JSON.parse(text);
  } catch (e) {
    parsedBody = { message: text };
  }

  return {
    status: res.getResponseCode(),
    body: parsedBody
  };
}

function responseJson(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  return ContentService.createTextOutput("Servidor Proxy de CyberSource BAC 3DS 2.x y Gmail activo.")
    .setMimeType(ContentService.MimeType.TEXT);
}
```
