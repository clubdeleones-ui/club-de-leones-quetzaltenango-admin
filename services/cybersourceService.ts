/**
 * Servicio de Integración Oficial con CyberSource / BAC Credomatic
 * Soporte para pagos de contado y Programa de Cuotas BAC con protocolo 3D Secure 2.x
 */

import { safeSetItem } from '../utils/storage';
import { DEFAULT_GOOGLE_SCRIPT_URL } from './gmailService';

export interface CardDetails {
  number: string;
  expirationMonth: string; // "MM" (01-12)
  expirationYear: string;  // "YYYY"
  securityCode: string;    // CVV (3 o 4 dígitos)
  cardholderName: string;
}

export interface CustomerBillingDetails {
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber?: string;
  address?: string;
  city?: string;
  country?: string; // Default: 'GT'
}

export interface ProcessPaymentParams {
  amount: number;
  currency?: 'GTQ' | 'USD';
  orderCode: string;
  concept: string; // 'convencion' | 'cuota_socio' | 'alquiler_salon' | 'donacion'
  customer: CustomerBillingDetails;
  card: CardDetails;
  cuotas?: number; // 0 o 1 = Contado, 3, 6, 10, 12, 18, 24 = Cuotas BAC
  onProgress?: (message: string, step: 'setup' | 'auth' | 'pay' | 'done' | 'error') => void;
}

export interface ThreeDSSetupResult {
  referenceId: string;
  accessToken?: string;
  deviceDataCollectionUrl?: string;
}

export interface ThreeDSChallengeData {
  stepUpUrl: string;
  accessToken: string;
  authenticationTransactionId: string;
  orderCode: string;
}

export interface CyberSourcePaymentResult {
  success: boolean;
  transactionId: string;
  authId?: string;
  approvalCode?: string;
  status: 'AUTHORIZED' | 'DECLINED' | 'ERROR' | 'PENDING_AUTHENTICATION';
  brand: 'Visa' | 'MasterCard' | 'American Express' | 'Desconocida';
  last4: string;
  amount: number;
  currency: string;
  orderCode: string;
  submitTimeUtc: string;
  message?: string;
  challenge?: ThreeDSChallengeData;
  emailSentByServer?: boolean;
  telegramSentByServer?: boolean;
  rawResponse?: any;
}

export const CYBERSOURCE_DEFAULT_CONFIG = {
  merchantIdTest: 'test_bac_gt_clubdeleonesdeqtng',
  merchantIdLive: 'bac_gt_clubdeleonesdeqtng',
  isTestMode: false,
  hostTest: 'apitest.cybersource.com',
  hostLive: 'api.cybersource.com',
  googleScriptUrl: DEFAULT_GOOGLE_SCRIPT_URL,
};

class CyberSourceService {
  private config = { ...CYBERSOURCE_DEFAULT_CONFIG };

  constructor() {
    try {
      const savedMode = localStorage.getItem('cybersource_test_mode');
      if (savedMode !== null) {
        this.config.isTestMode = savedMode === 'true';
      }
      const savedProxy = localStorage.getItem('cybersource_proxy_url');
      if (savedProxy) {
        this.config.googleScriptUrl = savedProxy;
      }
    } catch (_) {}
  }

  public setTestMode(testMode: boolean) {
    this.config.isTestMode = testMode;
    safeSetItem('cybersource_test_mode', String(testMode));
  }

  public getTestMode(): boolean {
    return this.config.isTestMode;
  }

  public setProxyUrl(url: string) {
    if (url) {
      this.config.googleScriptUrl = url;
      safeSetItem('cybersource_proxy_url', url);
    }
  }

  public getProxyUrl(): string {
    return this.config.googleScriptUrl;
  }

  public getMerchantId(): string {
    return this.config.isTestMode ? this.config.merchantIdTest : this.config.merchantIdLive;
  }

  /**
   * Detecta la marca de tarjeta según su prefijo y longitud
   */
  public detectCardBrand(cardNumber: string): { brand: 'Visa' | 'MasterCard' | 'American Express' | 'Desconocida'; typeCode: string } {
    const clean = cardNumber.replace(/\D/g, '');
    if (/^4/.test(clean)) {
      return { brand: 'Visa', typeCode: '001' };
    }
    if (/^(5[1-5]|2[2-7])/.test(clean)) {
      return { brand: 'MasterCard', typeCode: '002' };
    }
    if (/^3[47]/.test(clean)) {
      return { brand: 'American Express', typeCode: '003' };
    }
    return { brand: 'Desconocida', typeCode: '001' };
  }

  /**
   * Validación del algoritmo de Luhn (Módulo 10)
   */
  public validateLuhn(cardNumber: string): boolean {
    const clean = cardNumber.replace(/\D/g, '');
    if (clean.length < 13 || clean.length > 19) return false;
    let sum = 0;
    let shouldDouble = false;
    for (let i = clean.length - 1; i >= 0; i--) {
      let digit = parseInt(clean.charAt(i), 10);
      if (shouldDouble) {
        digit *= 2;
        if (digit > 9) digit -= 9;
      }
      sum += digit;
      shouldDouble = !shouldDouble;
    }
    return sum % 10 === 0;
  }

  /**
   * Validación obligatoria de BINs para el programa de Cuotas BAC
   * Mensaje reglamentario de BAC cuando la tarjeta no aplica a cuotas
   */
  public validateBacCuotasEligibility(cardNumber: string, cuotas?: number): { eligible: boolean; message?: string } {
    if (!cuotas || cuotas <= 1) {
      return { eligible: true }; // Pagos de contado siempre aplican para cualquier tarjeta
    }

    const clean = cardNumber.replace(/\D/g, '');
    const bin6 = clean.slice(0, 6);

    // BINs conocidos de BAC Credomatic (Guatemala y Regionales de prueba y producción)
    // Ampliable dinámicamente mediante lista oficial
    const bacBinPrefixes = [
      '400000', '445653', '411111', '406859', '428800', '428801', '428802',
      '555555', '520000', '542418', '516847', '525628', '530691', '546540',
      '378282', '370000', '377798', '377799', '376678', '376679', '340000'
    ];

    const isBac = bacBinPrefixes.some(p => bin6.startsWith(p));
    if (!isBac) {
      return {
        eligible: false,
        message: 'La tarjeta ingresada no pertenece a BAC, por lo cual no puede utilizar el programa de cuotas.'
      };
    }

    return { eligible: true };
  }

  private buildBasePayload(params: ProcessPaymentParams) {
    const { card, customer, amount, currency = 'GTQ', orderCode, cuotas = 1 } = params;
    const cleanCardNumber = card.number.replace(/\D/g, '');
    const { brand, typeCode } = this.detectCardBrand(cleanCardNumber);
    const last4 = cleanCardNumber.slice(-4);

    if (!this.validateLuhn(cleanCardNumber)) {
      throw new Error('El número de tarjeta ingresado no es válido. Verifica los dígitos.');
    }

    const cuotasCheck = this.validateBacCuotasEligibility(cleanCardNumber, cuotas);
    if (!cuotasCheck.eligible) {
      throw new Error(cuotasCheck.message || 'La tarjeta no es elegible para cuotas.');
    }

    const nameParts = (card.cardholderName || customer.firstName || 'Socio').trim().split(/\s+/);
    const firstName = nameParts[0] || 'Socio';
    const lastName = nameParts.slice(1).join(' ') || (customer.lastName || 'León');

    const orderUpper = (orderCode || '').toUpperCase();
    const paymentType = orderUpper.startsWith('CONV-')
      ? 'convencion'
      : orderUpper.startsWith('DON-')
        ? 'donacion'
        : orderUpper.startsWith('CUOTA-')
          ? 'cuota'
          : 'general';

    return {
      brand,
      last4,
      amount,
      currency,
      orderCode,
      base: {
        isTestMode: this.config.isTestMode,
        merchantId: this.getMerchantId(),
        orderCode,
        paymentType,
        concept: params.concept,
        cuotas,
        amount: amount.toFixed(2),
        currency,
        card: {
          number: cleanCardNumber,
          type: typeCode,
          expirationMonth: card.expirationMonth.padStart(2, '0'),
          expirationYear: card.expirationYear.length === 2 ? `20${card.expirationYear}` : card.expirationYear,
          securityCode: card.securityCode
        },
        customer: {
          firstName,
          lastName,
          email: customer.email || 'socio@clubdeleonesquetzaltenango.org',
          phoneNumber: customer.phoneNumber || '50200000000',
          address: customer.address || 'Quetzaltenango',
          city: customer.city || 'Quetzaltenango',
          country: customer.country || 'GT'
        },
        device: {
          ipAddress: '186.151.60.10',
          httpAcceptContent: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          httpBrowserLanguage: typeof navigator !== 'undefined' ? (navigator.language || 'es-GT') : 'es-GT',
          httpBrowserColorDepth: typeof window !== 'undefined' ? String(window.screen?.colorDepth || 24) : '24',
          httpBrowserScreenHeight: typeof window !== 'undefined' ? String(window.screen?.height || 1080) : '1080',
          httpBrowserScreenWidth: typeof window !== 'undefined' ? String(window.screen?.width || 1920) : '1920',
          httpBrowserTimeDifference: String(new Date().getTimezoneOffset()),
          userAgentBrowserValue: typeof navigator !== 'undefined' ? navigator.userAgent : 'Mozilla/5.0',
          httpBrowserJavaEnabled: false,
          httpBrowserJavaScriptEnabled: true
        }
      }
    };
  }

  private async postToProxy(payload: Record<string, any>): Promise<any> {
    const proxyUrl = this.config.googleScriptUrl || DEFAULT_GOOGLE_SCRIPT_URL;
    const response = await fetch(proxyUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8', // Requerido por Google Apps Script para evitar preflight CORS estricto
      },
      body: JSON.stringify(payload)
    });

    const responseText = await response.text();
    try {
      return JSON.parse(responseText);
    } catch {
      console.warn('Respuesta no JSON del proxy de Google Apps Script:', responseText);
      throw new Error('No se recibió respuesta válida del procesador de pagos. Verifica la conexión con el servidor.');
    }
  }

  /**
   * PASO 1 (3DS 2.x): Authentication Setup -> devuelve referenceId, accessToken y deviceDataCollectionUrl
   */
  public async setup3DS(params: ProcessPaymentParams): Promise<ThreeDSSetupResult> {
    const { base } = this.buildBasePayload(params);
    params.onProgress?.('Iniciando verificación 3D Secure con BAC...', 'setup');
    const resultData = await this.postToProxy({
      ...base,
      action: 'cybersource_3ds_setup'
    });

    if (resultData.status === 'error' || resultData.success === false) {
      throw new Error(resultData.message || resultData.reason || 'Error iniciando verificación 3D Secure.');
    }

    return {
      referenceId: resultData.referenceId || '',
      accessToken: resultData.accessToken || '',
      deviceDataCollectionUrl: resultData.deviceDataCollectionUrl || ''
    };
  }

  /**
   * PASO 3 (3DS 2.x): Check Enrollment y Pago directo (si es frictionless) o reto OTP (si devuelve PENDING_AUTHENTICATION)
   */
  public async enrollAndPay3DS(params: ProcessPaymentParams, referenceId: string): Promise<CyberSourcePaymentResult> {
    const { base, brand, last4, amount, currency, orderCode } = this.buildBasePayload(params);
    const proxyUrl = this.config.googleScriptUrl || DEFAULT_GOOGLE_SCRIPT_URL;
    params.onProgress?.('Autenticando tarjeta con 3D Secure 2.0...', 'auth');

    const resultData = await this.postToProxy({
      ...base,
      action: 'cybersource_3ds_enroll_and_pay',
      referenceId,
      returnUrl: `${proxyUrl}?action=3ds_stepup_return`
    });

    if (resultData.status === 'PENDING_AUTHENTICATION' && resultData.stepUpUrl && resultData.accessToken) {
      return {
        success: false,
        status: 'PENDING_AUTHENTICATION',
        transactionId: resultData.authenticationTransactionId || '',
        brand,
        last4,
        amount,
        currency,
        orderCode,
        submitTimeUtc: new Date().toISOString(),
        challenge: {
          stepUpUrl: resultData.stepUpUrl,
          accessToken: resultData.accessToken,
          authenticationTransactionId: resultData.authenticationTransactionId,
          orderCode
        },
        rawResponse: resultData
      };
    }

    if (resultData.status === 'error' || resultData.success === false) {
      const errorMsg = resultData.message || resultData.reason || 'La transacción fue declinada por el banco emisor.';
      params.onProgress?.(errorMsg, 'error');
      throw new Error(errorMsg);
    }

    params.onProgress?.('¡Pago Aprobado y Confirmado!', 'done');
    return {
      success: true,
      transactionId: resultData.transactionId || resultData.id || `cs-${Date.now()}`,
      authId: resultData.authId,
      approvalCode: resultData.approvalCode || resultData.processorInformation?.approvalCode || 'APROBADA',
      status: 'AUTHORIZED',
      brand,
      last4,
      amount,
      currency,
      orderCode,
      submitTimeUtc: resultData.submitTimeUtc || new Date().toISOString(),
      emailSentByServer: !!resultData.emailSentByServer,
      telegramSentByServer: !!resultData.telegramSentByServer,
      rawResponse: resultData
    };
  }

  /**
   * PASO 5 (3DS 2.x): Validar reto OTP/SMS (/risk/v1/authentication-results) y completar cobro (/pts/v2/payments)
   */
  public async validateAndPay3DS(
    params: ProcessPaymentParams,
    authenticationTransactionId: string
  ): Promise<CyberSourcePaymentResult> {
    const { base, brand, last4, amount, currency, orderCode } = this.buildBasePayload(params);
    params.onProgress?.('Validando autenticación bancaria y completando pago...', 'pay');

    const resultData = await this.postToProxy({
      ...base,
      action: 'cybersource_3ds_validate_and_pay',
      authenticationTransactionId
    });

    if (resultData.status === 'error' || resultData.success === false) {
      const errorMsg = resultData.message || resultData.reason || 'No se pudo completar la autenticación 3D Secure.';
      params.onProgress?.(errorMsg, 'error');
      throw new Error(errorMsg);
    }

    params.onProgress?.('¡Pago Aprobado y Confirmado!', 'done');
    return {
      success: true,
      transactionId: resultData.transactionId || resultData.id || `cs-${Date.now()}`,
      authId: resultData.authId,
      approvalCode: resultData.approvalCode || resultData.processorInformation?.approvalCode || 'APROBADA',
      status: 'AUTHORIZED',
      brand,
      last4,
      amount,
      currency,
      orderCode,
      submitTimeUtc: resultData.submitTimeUtc || new Date().toISOString(),
      emailSentByServer: !!resultData.emailSentByServer,
      telegramSentByServer: !!resultData.telegramSentByServer,
      rawResponse: resultData
    };
  }

  /**
   * Procesa el pago en una sola llamada (retrocompatible para integraciones simples)
   */
  public async processPayment(params: ProcessPaymentParams): Promise<CyberSourcePaymentResult> {
    const { base, brand, last4, amount, currency, orderCode } = this.buildBasePayload(params);
    params.onProgress?.('Iniciando conexión segura con CyberSource / BAC...', 'setup');
    params.onProgress?.('Autenticando con 3D Secure...', 'auth');

    try {
      const resultData = await this.postToProxy({
        ...base,
        action: 'cybersource_3ds_payment'
      });

      if (resultData.status === 'error' || resultData.success === false) {
        const errorMsg = resultData.message || resultData.reason || 'La transacción fue declinada por el banco emisor.';
        params.onProgress?.(errorMsg, 'error');
        throw new Error(errorMsg);
      }

      params.onProgress?.('¡Pago Aprobado y Confirmado!', 'done');
      return {
        success: true,
        transactionId: resultData.transactionId || resultData.id || `cs-${Date.now()}`,
        authId: resultData.authId,
        approvalCode: resultData.approvalCode || resultData.processorInformation?.approvalCode || 'APROBADA',
        status: 'AUTHORIZED',
        brand,
        last4,
        amount,
        currency,
        orderCode,
        submitTimeUtc: resultData.submitTimeUtc || new Date().toISOString(),
        rawResponse: resultData
      };
    } catch (err: any) {
      console.error('Error en pasarela CyberSource / BAC:', err);
      throw err;
    }
  }
}

export const cybersourceService = new CyberSourceService();

