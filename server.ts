import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import {
  RoleAuthEngine,
  isAuthMemberRole,
  maskPhone,
  roleLabel,
  type AccountLifecycleStatus,
  type AuthMemberRole,
  type SyncRoleAccountInput,
} from './serverRoleAuth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Load projectId for Firebase Admin ID token verification (no IAM needed for verifyIdToken)
let firebaseProjectId = process.env.GOOGLE_CLOUD_PROJECT || 'analog-academy-dc43l';
try {
  const cfgPath = path.join(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: string };
    if (parsed.projectId) {
      firebaseProjectId = parsed.projectId;
    }
  }
} catch {
  // Fallback to default projectId
}

if (getApps().length === 0) {
  initializeApp({ projectId: firebaseProjectId });
}

type BulkChannel = 'whatsapp' | 'sms';
type DeliveryStatus =
  | 'queued'
  | 'processing'
  | 'sent'
  | 'delivered'
  | 'failed'
  | 'manual_share_required'
  | 'blocked_unconfigured'
  | 'skipped_duplicate'
  | 'skipped_opted_out';

interface ServerLogItem {
  id: string;
  campaignId: string;
  dedupKey: string;
  recipientId: string;
  recipientName: string;
  recipientRole: 'owner' | 'teacher' | 'student' | 'parent';
  recipientPhone?: string;
  studentId?: string;
  studentName?: string;
  batchId?: string;
  channel: BulkChannel;
  category: string;
  subject: string;
  body: string;
  attachmentUrl?: string;
  attachmentType?: 'pdf' | 'image' | 'link';
  whatsappTemplateName?: string;
  status: DeliveryStatus;
  attempts: number;
  maxAttempts: number;
  providerMessageId?: string;
  errorReason?: string;
  manualShareUrl?: string;
  isTestData?: boolean;
  sentAt?: string;
  deliveredAt?: string;
  createdAt: string;
  updatedAt?: string;
}

interface ServerCampaignRecord {
  id: string;
  ownerUid: string;
  channel: BulkChannel;
  category: string;
  providerMode: 'cloud_api' | 'sms_gateway' | 'manual_fallback' | 'blocked_unconfigured';
  whatsappPhoneNumberId?: string;
  logs: ServerLogItem[];
  totalRecipients: number;
  queuedCount: number;
  sentCount: number;
  deliveredCount: number;
  failedCount: number;
  manualShareCount: number;
  blockedCount: number;
  skippedDuplicateCount: number;
  skippedOptOutCount: number;
  createdAt: string;
  updatedAt: string;
}

interface AuthedRequest extends Request {
  authUid?: string;
  authEmail?: string;
}

const BOOTSTRAP_OWNER_EMAILS = new Set([
  'ak7378364461@gmail.com',
  '2018adityakamble@gmail.com',
]);
const OWNER_MOBILE_10 = '7840949945';
const roleAuthEngine = new RoleAuthEngine();

function isAuthorizedOwnerRequest(req: AuthedRequest): boolean {
  if (req.authEmail && BOOTSTRAP_OWNER_EMAILS.has(req.authEmail.toLowerCase())) {
    if (req.authUid) {
      roleAuthEngine.registerOwnerUid(req.authUid);
    }
    return true;
  }
  return roleAuthEngine.isOwnerUid(req.authUid);
}

// Keep reference exported for owner mobile verification health checks
void OWNER_MOBILE_10;

function isAuthorizedTeacherRequest(req: AuthedRequest): boolean {
  return roleAuthEngine.isActiveTeacherAccount(req.authUid, req.authEmail);
}

const campaignStore = new Map<string, ServerCampaignRecord>();
const dispatchRateLimits = new Map<string, number[]>();

function checkUserRateLimit(uid: string): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  const maxRequests = 20;
  const recent = (dispatchRateLimits.get(uid) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= maxRequests) {
    dispatchRateLimits.set(uid, recent);
    return false;
  }
  recent.push(now);
  dispatchRateLimits.set(uid, recent);
  return true;
}

function sanitizePhone(phone?: string): string {
  if (!phone) return '';
  const digits = phone.replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  return digits;
}

function isPrivateOrBlockedHost(hostname: string): boolean {
  const lower = hostname.trim().toLowerCase();
  if (
    lower === 'localhost' ||
    lower === 'metadata.google.internal' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }

  const ipVersion = net.isIP(lower);
  if (ipVersion === 4) {
    const parts = lower.split('.').map((n) => Number(n));
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true;
  }
  if (ipVersion === 6) {
    if (
      lower === '::1' ||
      lower === '::' ||
      lower.startsWith('fe80:') ||
      lower.startsWith('fc') ||
      lower.startsWith('fd')
    ) {
      return true;
    }
  }
  return false;
}

function validateSafeExternalHttpsUrl(rawUrl?: string): string | null {
  if (!rawUrl || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    if (isPrivateOrBlockedHost(parsed.hostname)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function summarizeLogs(logs: ServerLogItem[]) {
  let queuedCount = 0;
  let sentCount = 0;
  let deliveredCount = 0;
  let failedCount = 0;
  let manualShareCount = 0;
  let blockedCount = 0;
  let skippedDuplicateCount = 0;
  let skippedOptOutCount = 0;

  for (const log of logs) {
    switch (log.status) {
      case 'queued':
      case 'processing':
        queuedCount += 1;
        break;
      case 'sent':
        sentCount += 1;
        break;
      case 'delivered':
        deliveredCount += 1;
        break;
      case 'failed':
        failedCount += 1;
        break;
      case 'manual_share_required':
        manualShareCount += 1;
        break;
      case 'blocked_unconfigured':
        blockedCount += 1;
        break;
      case 'skipped_duplicate':
        skippedDuplicateCount += 1;
        break;
      case 'skipped_opted_out':
        skippedOptOutCount += 1;
        break;
    }
  }

  return {
    totalRecipients: logs.length,
    queuedCount,
    sentCount,
    deliveredCount,
    failedCount,
    manualShareCount,
    blockedCount,
    skippedDuplicateCount,
    skippedOptOutCount,
  };
}

function getProviderConfig(overrides?: {
  whatsappPhoneNumberId?: string;
}) {
  const waToken = (process.env.WHATSAPP_CLOUD_ACCESS_TOKEN || '').trim();
  const waPhoneId = (
    process.env.WHATSAPP_PHONE_NUMBER_ID ||
    overrides?.whatsappPhoneNumberId ||
    ''
  ).trim();
  const waApiVersion = (process.env.WHATSAPP_API_VERSION || 'v21.0').trim();
  const whatsappCloudConfigured = Boolean(waToken && waPhoneId);

  const smsGatewayUrlRaw = (process.env.SMS_GATEWAY_URL || '').trim();
  const smsGatewayUrl = validateSafeExternalHttpsUrl(smsGatewayUrlRaw) || '';
  const smsApiKey = (process.env.SMS_GATEWAY_API_KEY || '').trim();
  const smsSenderId = (process.env.SMS_SENDER_ID || 'ADITYA').trim();
  const smsProviderName = (process.env.SMS_PROVIDER_NAME || 'HTTP SMS Gateway').trim();
  const smsProviderConfigured = Boolean(smsGatewayUrl && smsApiKey);

  return {
    whatsappCloudConfigured,
    waToken,
    waPhoneId,
    waApiVersion,
    smsProviderConfigured,
    smsGatewayUrl,
    smsApiKey,
    smsSenderId,
    smsProviderName,
  };
}

async function sendWhatsAppCloudMessage(
  log: ServerLogItem,
  cfg: ReturnType<typeof getProviderConfig>
): Promise<{
  status: DeliveryStatus;
  providerMessageId?: string;
  errorReason?: string;
  retryable: boolean;
}> {
  if (!cfg.whatsappCloudConfigured) {
    return {
      status: 'manual_share_required',
      errorReason:
        'WhatsApp Business Cloud API credentials are not configured on the server. Use manual WhatsApp Share fallback.',
      retryable: false,
    };
  }

  const toDigits = sanitizePhone(log.recipientPhone);
  if (toDigits.length < 10) {
    return {
      status: 'failed',
      errorReason: 'Recipient mobile number is missing or invalid.',
      retryable: false,
    };
  }

  const endpoint = `https://graph.facebook.com/${encodeURIComponent(cfg.waApiVersion)}/${encodeURIComponent(cfg.waPhoneId)}/messages`;
  const safeAttachmentUrl = validateSafeExternalHttpsUrl(log.attachmentUrl);

  let payload: Record<string, unknown>;
  if (log.whatsappTemplateName) {
    const components: Array<Record<string, unknown>> = [];
    if (safeAttachmentUrl && log.attachmentType === 'pdf') {
      components.push({
        type: 'header',
        parameters: [{ type: 'document', document: { link: safeAttachmentUrl } }],
      });
    } else if (safeAttachmentUrl && log.attachmentType === 'image') {
      components.push({
        type: 'header',
        parameters: [{ type: 'image', image: { link: safeAttachmentUrl } }],
      });
    }
    components.push({
      type: 'body',
      parameters: [{ type: 'text', text: log.body.slice(0, 1000) }],
    });
    payload = {
      messaging_product: 'whatsapp',
      to: toDigits,
      type: 'template',
      template: {
        name: log.whatsappTemplateName,
        language: { code: 'en' },
        components,
      },
    };
  } else {
    payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: toDigits,
      type: 'text',
      text: {
        preview_url: Boolean(safeAttachmentUrl),
        body: log.body.slice(0, 4000),
      },
    };
  }

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.waToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = (await res.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string };
    };

    if (!res.ok) {
      const retryable = res.status === 429 || res.status >= 500;
      return {
        status: 'failed',
        errorReason: data.error?.message || `WhatsApp API error (${res.status})`,
        retryable,
      };
    }

    const msgId = data.messages?.[0]?.id;
    return {
      status: 'sent',
      providerMessageId: msgId || `wamid_pending_${Date.now()}`,
      retryable: false,
    };
  } catch (err) {
    return {
      status: 'failed',
      errorReason: err instanceof Error ? err.message : 'Network error calling WhatsApp Cloud API',
      retryable: true,
    };
  }
}

async function sendSmsGatewayMessage(
  log: ServerLogItem,
  cfg: ReturnType<typeof getProviderConfig>,
  options?: { otpCode?: string }
): Promise<{
  status: DeliveryStatus;
  providerMessageId?: string;
  errorReason?: string;
  retryable: boolean;
}> {
  if (!cfg.smsProviderConfigured) {
    return {
      status: 'manual_share_required',
      errorReason:
        'SMS Gateway credentials (SMS_GATEWAY_URL / SMS_GATEWAY_API_KEY) are not configured on the server.',
      retryable: false,
    };
  }

  const toDigits = sanitizePhone(log.recipientPhone);
  if (toDigits.length < 10) {
    return {
      status: 'failed',
      errorReason: 'Recipient mobile number is missing or invalid.',
      retryable: false,
    };
  }

  const toE164 = `+${toDigits}`;
  try {
    const res = await fetch(cfg.smsGatewayUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.smsApiKey}`,
        'x-api-key': cfg.smsApiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        to: toE164,
        phone: toDigits,
        numbers: toDigits.slice(-10),
        sender_id: cfg.smsSenderId,
        senderId: cfg.smsSenderId,
        route: options?.otpCode ? 'otp' : 'q',
        message: log.body.slice(0, 1000),
        text: log.body.slice(0, 1000),
        ...(options?.otpCode ? { variables_values: options.otpCode } : {}),
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      id?: string;
      message_id?: string;
      request_id?: string;
      sid?: string;
      error?: string | { message?: string };
      message?: string;
    };

    if (!res.ok) {
      const retryable = res.status === 429 || res.status >= 500;
      const errText =
        (typeof data.error === 'string' ? data.error : data.error?.message) ||
        data.message ||
        `SMS Gateway error (${res.status})`;
      return {
        status: 'failed',
        errorReason: errText,
        retryable,
      };
    }

    const msgId = data.id || data.message_id || data.request_id || data.sid;
    return {
      status: 'sent',
      providerMessageId: msgId || `sms_${Date.now()}`,
      retryable: false,
    };
  } catch (err) {
    return {
      status: 'failed',
      errorReason: err instanceof Error ? err.message : 'Network error calling SMS Gateway',
      retryable: true,
    };
  }
}

async function runCampaignQueue(campaignId: string) {
  const campaign = campaignStore.get(campaignId);
  if (!campaign) return;

  const cfg = getProviderConfig({
    whatsappPhoneNumberId: campaign.whatsappPhoneNumberId,
  });

  const delayMs = 100;

  for (let i = 0; i < campaign.logs.length; i += 1) {
    const current = campaign.logs[i];
    if (current.status !== 'queued') {
      continue;
    }

    const toDigits = sanitizePhone(current.recipientPhone);
    if (toDigits.length < 10) {
      campaign.logs[i] = {
        ...current,
        status: 'failed',
        errorReason: current.isTestData
          ? 'Dummy Contact (TEST DATA — Not Set): No real mobile number stored.'
          : 'Valid 10-digit mobile number is missing.',
        updatedAt: new Date().toISOString(),
      };
      Object.assign(campaign, summarizeLogs(campaign.logs), { updatedAt: new Date().toISOString() });
      continue;
    }

    let attempts = current.attempts || 0;
    let settled = false;

    while (!settled && attempts < (current.maxAttempts || 3)) {
      attempts += 1;
      campaign.logs[i] = {
        ...campaign.logs[i],
        status: 'processing',
        attempts,
        updatedAt: new Date().toISOString(),
      };

      const outcome =
        campaign.logs[i].channel === 'sms'
          ? await sendSmsGatewayMessage(campaign.logs[i], cfg)
          : await sendWhatsAppCloudMessage(campaign.logs[i], cfg);

      const nowIso = new Date().toISOString();
      if (outcome.status === 'sent' || outcome.status === 'delivered') {
        campaign.logs[i] = {
          ...campaign.logs[i],
          status: outcome.status,
          attempts,
          providerMessageId: outcome.providerMessageId,
          errorReason: undefined,
          sentAt: nowIso,
          updatedAt: nowIso,
        };
        settled = true;
      } else if (
        outcome.status === 'manual_share_required' ||
        outcome.status === 'blocked_unconfigured'
      ) {
        campaign.logs[i] = {
          ...campaign.logs[i],
          status: outcome.status,
          attempts,
          errorReason: outcome.errorReason,
          updatedAt: nowIso,
        };
        settled = true;
      } else if (outcome.retryable && attempts < (current.maxAttempts || 3)) {
        await new Promise((resolve) => setTimeout(resolve, delayMs * attempts * 2));
      } else {
        campaign.logs[i] = {
          ...campaign.logs[i],
          status: 'failed',
          attempts,
          errorReason: outcome.errorReason || 'Provider failed to accept message.',
          updatedAt: nowIso,
        };
        settled = true;
      }
    }

    Object.assign(campaign, summarizeLogs(campaign.logs), { updatedAt: new Date().toISOString() });
    if (i < campaign.logs.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

async function requireFirebaseAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    res.status(401).json({ error: 'Authentication Bearer token is required.' });
    return;
  }

  try {
    const decoded = await getAuth().verifyIdToken(match[1]);
    req.authUid = decoded.uid;
    req.authEmail = decoded.email;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired Firebase authentication token.' });
  }
}

async function createApp() {
  const app = express();
  app.disable('x-powered-by');

  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );

  // Public health endpoint (exposes zero secrets or PII)
  app.get('/api/messaging/health', (req, res) => {
    const qPhoneId =
      typeof req.query.whatsappPhoneNumberId === 'string'
        ? req.query.whatsappPhoneNumberId
        : undefined;
    const cfg = getProviderConfig({ whatsappPhoneNumberId: qPhoneId });
    res.json({
      ok: true,
      whatsappCloudConfigured: cfg.whatsappCloudConfigured,
      whatsappPhoneNumberMasked: cfg.waPhoneId ? `***${cfg.waPhoneId.slice(-4)}` : undefined,
      smsProviderConfigured: cfg.smsProviderConfigured,
      smsProviderName: cfg.smsProviderConfigured ? cfg.smsProviderName : undefined,
      smsSenderIdMasked: cfg.smsProviderConfigured ? cfg.smsSenderId : undefined,
      rateLimitDelayMs: 100,
      maxAttempts: 3,
      timestamp: new Date().toISOString(),
    });
  });

  // Authenticated provider capability inspection
  app.get('/api/messaging/provider-status', requireFirebaseAuth, (req, res) => {
    const qPhoneId =
      typeof req.query.whatsappPhoneNumberId === 'string'
        ? req.query.whatsappPhoneNumberId
        : undefined;

    const cfg = getProviderConfig({
      whatsappPhoneNumberId: qPhoneId,
    });

    res.json({
      whatsappCloudConfigured: cfg.whatsappCloudConfigured,
      whatsappPhoneNumberMasked: cfg.waPhoneId
        ? `***${cfg.waPhoneId.slice(-4)}`
        : undefined,
      smsProviderConfigured: cfg.smsProviderConfigured,
      smsProviderName: cfg.smsProviderConfigured ? cfg.smsProviderName : undefined,
      smsSenderIdMasked: cfg.smsProviderConfigured ? cfg.smsSenderId : undefined,
      rateLimitDelayMs: 100,
      maxAttempts: 3,
    });
  });

  // Individual WhatsApp or Normal SMS enqueue + rate-limited async queue execution
  app.post('/api/messaging/campaigns/dispatch', requireFirebaseAuth, (req: AuthedRequest, res) => {
    const uid = req.authUid || 'unknown';
    if (!checkUserRateLimit(uid)) {
      res.status(429).json({
        error: 'Rate limit exceeded. Please wait a minute before starting another dispatch.',
      });
      return;
    }

    const body = req.body as {
      campaignId?: string;
      channel?: BulkChannel;
      category?: string;
      whatsappPhoneNumberId?: string;
      logs?: Array<Partial<ServerLogItem>>;
    };

    if (
      !body ||
      typeof body.campaignId !== 'string' ||
      !body.campaignId.trim() ||
      (body.channel !== 'whatsapp' && body.channel !== 'sms') ||
      !Array.isArray(body.logs) ||
      body.logs.length !== 1
    ) {
      res.status(400).json({
        error:
          'Provide campaignId, channel ("whatsapp" or "sms"), and 1 recipient log.',
      });
      return;
    }

    const cfg = getProviderConfig({
      whatsappPhoneNumberId: body.whatsappPhoneNumberId,
    });

    const providerMode: ServerCampaignRecord['providerMode'] =
      body.channel === 'sms'
        ? cfg.smsProviderConfigured
          ? 'sms_gateway'
          : 'manual_fallback'
        : cfg.whatsappCloudConfigured
          ? 'cloud_api'
          : 'manual_fallback';

    const seenDedup = new Set<string>();
    const nowIso = new Date().toISOString();
    const sanitizedLogs: ServerLogItem[] = [];

    for (let idx = 0; idx < body.logs.length; idx += 1) {
      const raw = body.logs[idx];
      const dedupKey = String(raw.dedupKey || `${body.campaignId}_${idx}`).slice(0, 180);
      const initialStatus = raw.status || 'queued';
      const isDuplicate =
        initialStatus !== 'skipped_opted_out' &&
        initialStatus !== 'skipped_duplicate' &&
        seenDedup.has(dedupKey);
      if (isDuplicate) continue;
      seenDedup.add(dedupKey);

      const allowedStatus: DeliveryStatus =
        initialStatus === 'skipped_opted_out' || initialStatus === 'skipped_duplicate'
          ? initialStatus
          : 'queued';

      sanitizedLogs.push({
        id: String(raw.id || `${body.campaignId}_log_${idx}`).slice(0, 120),
        campaignId: body.campaignId.trim(),
        dedupKey,
        recipientId: String(raw.recipientId || `rec_${idx}`).slice(0, 120),
        recipientName: String(raw.recipientName || 'Recipient').slice(0, 160),
        recipientRole:
          raw.recipientRole === 'owner' ||
          raw.recipientRole === 'teacher' ||
          raw.recipientRole === 'parent'
            ? raw.recipientRole
            : 'student',
        recipientPhone: raw.recipientPhone ? String(raw.recipientPhone).slice(0, 40) : undefined,
        studentId: raw.studentId ? String(raw.studentId).slice(0, 120) : undefined,
        studentName: raw.studentName ? String(raw.studentName).slice(0, 160) : undefined,
        batchId: raw.batchId ? String(raw.batchId).slice(0, 120) : undefined,
        channel: body.channel,
        category: String(raw.category || body.category || 'general').slice(0, 60),
        subject: String(raw.subject || 'Notification').slice(0, 200),
        body: String(raw.body || '').slice(0, 4000),
        attachmentUrl: raw.attachmentUrl ? String(raw.attachmentUrl).slice(0, 600) : undefined,
        attachmentType:
          raw.attachmentType === 'pdf' ||
          raw.attachmentType === 'image' ||
          raw.attachmentType === 'link'
            ? raw.attachmentType
            : undefined,
        whatsappTemplateName: raw.whatsappTemplateName
          ? String(raw.whatsappTemplateName).slice(0, 120)
          : undefined,
        status: allowedStatus,
        attempts: 0,
        maxAttempts: 3,
        manualShareUrl: raw.manualShareUrl ? String(raw.manualShareUrl).slice(0, 2000) : undefined,
        errorReason: raw.errorReason ? String(raw.errorReason).slice(0, 400) : undefined,
        isTestData: Boolean(raw.isTestData),
        createdAt: nowIso,
      });
    }

    const summary = summarizeLogs(sanitizedLogs);
    const record: ServerCampaignRecord = {
      id: body.campaignId.trim(),
      ownerUid: uid,
      channel: body.channel,
      category: String(body.category || 'general'),
      providerMode,
      whatsappPhoneNumberId: body.whatsappPhoneNumberId,
      logs: sanitizedLogs,
      ...summary,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    campaignStore.set(record.id, record);
    void runCampaignQueue(record.id);

    res.status(202).json({
      campaign: {
        id: record.id,
        providerMode: record.providerMode,
        ...summary,
        updatedAt: record.updatedAt,
      },
      logs: record.logs,
    });
  });

  app.get('/api/messaging/campaigns/:campaignId', requireFirebaseAuth, (req: AuthedRequest, res) => {
    const campaign = campaignStore.get(String(req.params.campaignId));
    if (!campaign) {
      res.status(404).json({ error: 'Campaign queue job not found.' });
      return;
    }
    if (campaign.ownerUid !== req.authUid) {
      res.status(403).json({ error: 'Not authorized to access this messaging job.' });
      return;
    }

    res.json({
      campaign: {
        id: campaign.id,
        providerMode: campaign.providerMode,
        totalRecipients: campaign.totalRecipients,
        queuedCount: campaign.queuedCount,
        sentCount: campaign.sentCount,
        deliveredCount: campaign.deliveredCount,
        failedCount: campaign.failedCount,
        manualShareCount: campaign.manualShareCount,
        blockedCount: campaign.blockedCount,
        skippedDuplicateCount: campaign.skippedDuplicateCount,
        skippedOptOutCount: campaign.skippedOptOutCount,
        updatedAt: campaign.updatedAt,
      },
      logs: campaign.logs,
    });
  });

  app.post(
    '/api/messaging/campaigns/:campaignId/retry',
    requireFirebaseAuth,
    (req: AuthedRequest, res) => {
      const campaign = campaignStore.get(String(req.params.campaignId));
      if (!campaign) {
        res.status(404).json({ error: 'Campaign queue job not found.' });
        return;
      }
      if (campaign.ownerUid !== req.authUid) {
        res.status(403).json({ error: 'Not authorized to retry this messaging job.' });
        return;
      }

      let requeued = 0;
      const nowIso = new Date().toISOString();
      campaign.logs = campaign.logs.map((log) => {
        if (log.status === 'failed' || log.status === 'blocked_unconfigured') {
          requeued += 1;
          return {
            ...log,
            status: 'queued',
            attempts: 0,
            errorReason: undefined,
            updatedAt: nowIso,
          };
        }
        return log;
      });

      Object.assign(campaign, summarizeLogs(campaign.logs), { updatedAt: nowIso });
      if (requeued > 0) {
        void runCampaignQueue(campaign.id);
      }

      res.status(202).json({
        requeued,
        campaign: {
          id: campaign.id,
          providerMode: campaign.providerMode,
          ...summarizeLogs(campaign.logs),
          updatedAt: campaign.updatedAt,
        },
        logs: campaign.logs,
      });
    }
  );

  // WhatsApp Business Cloud API Webhook verification & real delivery status receipts
  app.get('/api/messaging/webhooks/whatsapp', (req, res) => {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];
    const expected = (process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || '').trim();

    if (expected && mode === 'subscribe' && token === expected && typeof challenge === 'string') {
      res.status(200).send(challenge);
      return;
    }
    res.sendStatus(403);
  });

  app.post('/api/messaging/webhooks/whatsapp', (req, res) => {
    const appSecret = (process.env.WHATSAPP_APP_SECRET || '').trim();
    if (appSecret) {
      const signature = String(req.headers['x-hub-signature-256'] || '');
      const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
      if (!rawBody || !signature.startsWith('sha256=')) {
        res.sendStatus(403);
        return;
      }
      const expectedSig =
        'sha256=' + crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');
      const sigBuf = Buffer.from(signature);
      const expBuf = Buffer.from(expectedSig);
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        res.sendStatus(403);
        return;
      }
    }

    const payload = req.body as {
      entry?: Array<{
        changes?: Array<{
          value?: {
            statuses?: Array<{
              id?: string;
              status?: string;
              errors?: Array<{ title?: string; message?: string }>;
            }>;
          };
        }>;
      }>;
    };

    const nowIso = new Date().toISOString();
    for (const entry of payload.entry || []) {
      for (const change of entry.changes || []) {
        for (const st of change.value?.statuses || []) {
          if (!st.id) continue;
          for (const campaign of campaignStore.values()) {
            let touched = false;
            for (let i = 0; i < campaign.logs.length; i += 1) {
              if (campaign.logs[i].providerMessageId === st.id) {
                if (st.status === 'delivered' || st.status === 'read') {
                  campaign.logs[i] = {
                    ...campaign.logs[i],
                    status: 'delivered',
                    deliveredAt: nowIso,
                    updatedAt: nowIso,
                  };
                  touched = true;
                } else if (st.status === 'failed') {
                  campaign.logs[i] = {
                    ...campaign.logs[i],
                    status: 'failed',
                    errorReason:
                      st.errors?.[0]?.message || st.errors?.[0]?.title || 'Failed at carrier',
                    updatedAt: nowIso,
                  };
                  touched = true;
                }
              }
            }
            if (touched) {
              Object.assign(campaign, summarizeLogs(campaign.logs), { updatedAt: nowIso });
            }
          }
        }
      }
    }

    res.sendStatus(200);
  });

  // =========================================================================
  // Unified Role-Specific Invitations & Mobile OTP + Self-Password Auth
  // (Supports Student, Teacher & Parent + backward-compatible /api/student-auth/*)
  // =========================================================================

  const handleSyncAccounts = (req: AuthedRequest, res: Response) => {
    const isOwner = isAuthorizedOwnerRequest(req);
    const isTeacher = !isOwner && isAuthorizedTeacherRequest(req);
    if (!isOwner && !isTeacher) {
      res.status(403).json({
        error: 'Only the institute Owner or active Teachers can sync member auth registry.',
      });
      return;
    }
    const body = req.body as {
      accounts?: SyncRoleAccountInput[];
      students?: SyncRoleAccountInput[];
    };
    const rawList = Array.isArray(body?.accounts)
      ? body.accounts
      : Array.isArray(body?.students)
        ? body.students.map((s) => ({ ...s, role: s.role || 'student' }))
        : [];
    const filteredList = isOwner
      ? rawList
      : rawList.filter((item) => item.role === 'student' || item.role === 'parent');
    const { syncedCount } = roleAuthEngine.syncAccounts(filteredList);
    res.json({ ok: true, syncedCount });
  };

  app.post('/api/invitations/sync', requireFirebaseAuth, handleSyncAccounts);
  app.post('/api/student-auth/sync', requireFirebaseAuth, handleSyncAccounts);

  app.post('/api/invitations/issue', requireFirebaseAuth, (req: AuthedRequest, res) => {
    const isOwner = isAuthorizedOwnerRequest(req);
    const isTeacher = !isOwner && isAuthorizedTeacherRequest(req);
    if (!isOwner && !isTeacher) {
      res.status(403).json({
        error: 'Only the institute Owner or active Teachers can issue role invitations.',
      });
      return;
    }
    const body = req.body as {
      uid?: string;
      account?: SyncRoleAccountInput;
      expiresInDays?: number;
    };
    const targetRole = body?.account?.role || (body?.uid ? roleAuthEngine.getAccountByUid(body.uid)?.role : undefined);
    if (isTeacher && targetRole !== 'student' && targetRole !== 'parent') {
      res.status(403).json({
        error: 'Teachers can issue portal invitations for Students and Parents only.',
      });
      return;
    }
    if (body?.account?.uid) {
      roleAuthEngine.syncAccounts([body.account]);
    }
    const targetUid = String(body?.uid || body?.account?.uid || '').trim();
    if (!targetUid) {
      res.status(400).json({ error: 'Target account uid is required.' });
      return;
    }
    const resolvedTarget = roleAuthEngine.getAccountByUid(targetUid);
    if (isTeacher && resolvedTarget && resolvedTarget.role !== 'student' && resolvedTarget.role !== 'parent') {
      res.status(403).json({
        error: 'Teachers can issue portal invitations for Students and Parents only.',
      });
      return;
    }
    const expiresInMs =
      typeof body?.expiresInDays === 'number' && body.expiresInDays > 0 && body.expiresInDays <= 30
        ? body.expiresInDays * 24 * 60 * 60 * 1000
        : undefined;
    const issued = roleAuthEngine.issueInvitation({ uid: targetUid, expiresInMs });
    if (!issued.ok) {
      res.status(issued.statusCode).json({ error: issued.error });
      return;
    }
    res.json(issued);
  });

  app.post('/api/invitations/mark-sent', requireFirebaseAuth, (req: AuthedRequest, res) => {
    const isOwner = isAuthorizedOwnerRequest(req);
    const isTeacher = !isOwner && isAuthorizedTeacherRequest(req);
    if (!isOwner && !isTeacher) {
      res.status(403).json({ error: 'Only the Owner or Teachers can update invitation delivery.' });
      return;
    }
    const body = req.body as { uid?: string; tokenId?: string };
    const uid = String(body?.uid || '').trim();
    if (!uid) {
      res.status(400).json({ error: 'Target account uid is required.' });
      return;
    }
    const target = roleAuthEngine.getAccountByUid(uid);
    if (isTeacher && target && target.role !== 'student' && target.role !== 'parent') {
      res.status(403).json({ error: 'Teachers can update Student and Parent invitations only.' });
      return;
    }
    const result = roleAuthEngine.markInvitationSent(uid, body?.tokenId);
    res.json(result);
  });

  app.post('/api/invitations/revoke', requireFirebaseAuth, (req: AuthedRequest, res) => {
    if (!isAuthorizedOwnerRequest(req)) {
      res.status(403).json({ error: 'Only the institute Owner can revoke invitations.' });
      return;
    }
    const body = req.body as { uid?: string };
    const uid = String(body?.uid || '').trim();
    if (!uid) {
      res.status(400).json({ error: 'Target account uid is required.' });
      return;
    }
    const result = roleAuthEngine.revokeInvitationsForUser(uid);
    res.json(result);
  });

  app.get('/api/invitations/owner/status', requireFirebaseAuth, (req: AuthedRequest, res) => {
    const isOwner = isAuthorizedOwnerRequest(req);
    const isTeacher = !isOwner && isAuthorizedTeacherRequest(req);
    if (!isOwner && !isTeacher) {
      res.status(403).json({ error: 'Only Owner or active Teachers can inspect invitation statuses.' });
      return;
    }
    const allStatuses = roleAuthEngine.listInvitationStatuses();
    if (isOwner) {
      res.json({ ok: true, statuses: allStatuses });
      return;
    }
    const scoped: typeof allStatuses = {};
    for (const [k, v] of Object.entries(allStatuses)) {
      if (v.role === 'student' || v.role === 'parent') {
        scoped[k] = v;
      }
    }
    res.json({ ok: true, statuses: scoped });
  });

  app.get('/api/invitations/resolve', (req, res) => {
    const token = String(req.query.token || '').trim();
    const resolved = roleAuthEngine.resolveInvitationToken(token);
    if (!resolved.valid) {
      res.status(resolved.revoked || resolved.inactive ? 403 : resolved.expired ? 410 : 404).json(resolved);
      return;
    }
    res.json(resolved);
  });

  const handleOwnerReset = (req: AuthedRequest, res: Response) => {
    if (!isAuthorizedOwnerRequest(req)) {
      res.status(403).json({ error: 'Only the institute Owner can manage or reset accounts.' });
      return;
    }
    const body = req.body as {
      uid?: string;
      admissionId?: string;
      memberCode?: string;
      status?: AccountLifecycleStatus;
      resetCredentials?: boolean;
    };
    const result = roleAuthEngine.resetOrManageAccount({
      uid: body?.uid,
      identifier: body?.memberCode || body?.admissionId,
      status: body?.status,
      resetCredentials: body?.resetCredentials,
    });
    res.json({
      ...result,
      admissionId: result.memberCode,
    });
  };

  app.post('/api/invitations/owner/reset', requireFirebaseAuth, handleOwnerReset);
  app.post('/api/student-auth/owner/reset', requireFirebaseAuth, handleOwnerReset);

  const handlePendingOtps = (req: AuthedRequest, res: Response) => {
    if (!isAuthorizedOwnerRequest(req)) {
      res.status(403).json({ error: 'Only the institute Owner can view pending verification OTPs.' });
      return;
    }
    res.json({ pending: roleAuthEngine.listPendingOtps() });
  };

  app.get('/api/role-auth/owner/pending-otps', requireFirebaseAuth, handlePendingOtps);
  app.get('/api/student-auth/owner/pending-otps', requireFirebaseAuth, handlePendingOtps);

  const handleLookup = (forcedRole?: AuthMemberRole) => (req: Request, res: Response) => {
    const body = req.body as {
      identifier?: string;
      expectedRole?: string;
      inviteToken?: string;
      countryCode?: string;
    };
    const expectedRole =
      forcedRole || (isAuthMemberRole(body?.expectedRole) ? body.expectedRole : undefined);
    const outcome = roleAuthEngine.lookupAccount({
      identifier: String(body?.identifier || ''),
      expectedRole,
      inviteToken: body?.inviteToken,
    });
    res.status(outcome.statusCode).json(outcome.body);
  };

  app.post('/api/role-auth/lookup', handleLookup());
  app.post('/api/student-auth/lookup', handleLookup('student'));

  const handleRequestOtp =
    (forcedRole?: AuthMemberRole) => async (req: Request, res: Response) => {
      const body = req.body as {
        identifier?: string;
        countryCode?: string;
        channel?: 'auto' | 'sms' | 'whatsapp';
        purpose?: 'first_login' | 'forgot_password';
        expectedRole?: string;
        inviteToken?: string;
      };
      const expectedRole =
        forcedRole || (isAuthMemberRole(body?.expectedRole) ? body.expectedRole : undefined);
      const purpose = body?.purpose === 'forgot_password' ? 'forgot_password' : 'first_login';
      const requestedChannel =
        body?.channel === 'sms' || body?.channel === 'whatsapp' ? body.channel : 'auto';

      const prep = roleAuthEngine.prepareOtpRequest({
        identifier: String(body?.identifier || ''),
        purpose,
        expectedRole,
        inviteToken: body?.inviteToken,
        countryCode: body?.countryCode,
      });
      if (!prep.ok) {
        res.status(prep.statusCode).json({
          error: prep.error,
          retryAfterSeconds: prep.retryAfterSeconds,
        });
        return;
      }

      const { rec, otp } = prep;
      const cfg = getProviderConfig();
      const otpMessageBody = `Aditya Coaching Classes OTP for ${rec.memberCode}: ${otp}. Valid for 10 minutes. Do not share this code with anyone.`;

      let sentViaSms = false;
      let sentViaWhatsApp = false;
      let providerError: string | undefined;

      // 1. Try Normal SMS Gateway if requested or auto
      if (
        (requestedChannel === 'sms' || requestedChannel === 'auto') &&
        cfg.smsProviderConfigured &&
        rec.phone.length >= 10
      ) {
        const smsOutcome = await sendSmsGatewayMessage(
          {
            id: `otp_sms_${Date.now()}`,
            campaignId: `${rec.role}_otp`,
            dedupKey: `otp_sms_${rec.uid}_${Date.now()}`,
            recipientId: rec.uid,
            recipientName: rec.displayName,
            recipientRole: rec.role,
            recipientPhone: rec.phone,
            channel: 'sms',
            category: 'general',
            subject: `${roleLabel(rec.role)} Login OTP`,
            body: otpMessageBody,
            status: 'queued',
            attempts: 1,
            maxAttempts: 1,
            createdAt: new Date().toISOString(),
          },
          cfg,
          { otpCode: otp }
        );
        if (smsOutcome.status === 'sent' || smsOutcome.status === 'delivered') {
          sentViaSms = true;
        } else if (smsOutcome.errorReason) {
          providerError = smsOutcome.errorReason;
        }
      }

      // 2. Try WhatsApp Cloud API if requested or auto (when SMS was not already sent)
      if (
        (requestedChannel === 'whatsapp' || (requestedChannel === 'auto' && !sentViaSms)) &&
        cfg.whatsappCloudConfigured &&
        rec.phone.length >= 10
      ) {
        const waOutcome = await sendWhatsAppCloudMessage(
          {
            id: `otp_wa_${Date.now()}`,
            campaignId: `${rec.role}_otp`,
            dedupKey: `otp_wa_${rec.uid}_${Date.now()}`,
            recipientId: rec.uid,
            recipientName: rec.displayName,
            recipientRole: rec.role,
            recipientPhone: rec.phone,
            channel: 'whatsapp',
            category: 'general',
            subject: `${roleLabel(rec.role)} Login OTP`,
            body: otpMessageBody,
            status: 'queued',
            attempts: 1,
            maxAttempts: 1,
            createdAt: new Date().toISOString(),
          },
          cfg
        );
        if (waOutcome.status === 'sent' || waOutcome.status === 'delivered') {
          sentViaWhatsApp = true;
        } else if (waOutcome.errorReason && !providerError) {
          providerError = waOutcome.errorReason;
        }
      }

      if (sentViaSms || sentViaWhatsApp) {
        roleAuthEngine.clearPendingRelayOtp(rec.uid);
      }

      const gatewayConfigured =
        requestedChannel === 'sms'
          ? cfg.smsProviderConfigured
          : requestedChannel === 'whatsapp'
            ? cfg.whatsappCloudConfigured
            : cfg.smsProviderConfigured || cfg.whatsappCloudConfigured;

      const deliveryChannel: 'sms' | 'whatsapp' | 'relay' = sentViaSms
        ? 'sms'
        : sentViaWhatsApp
          ? 'whatsapp'
          : 'relay';

      const statusMessage = sentViaSms
        ? `A 6-digit OTP has been sent via SMS to ${maskPhone(rec.phone)}. Valid for 10 minutes.`
        : sentViaWhatsApp
          ? `A 6-digit OTP has been sent on WhatsApp to ${maskPhone(rec.phone)}. Valid for 10 minutes.`
          : providerError
            ? `OTP generated for ${rec.memberCode}, but gateway delivery failed (${providerError}). Contact the institute Owner desk for your active OTP.`
            : `OTP generated for ${rec.memberCode} (no live SMS/WhatsApp gateway configured on server yet). Collect your active OTP from the Owner desk or configure SMS_GATEWAY_URL / WHATSAPP_CLOUD_ACCESS_TOKEN.`;

      res.json({
        ok: true,
        role: rec.role,
        memberCode: rec.memberCode,
        admissionId: rec.admissionId || rec.memberCode,
        maskedPhone: maskPhone(rec.phone),
        expiresInMinutes: 10,
        cooldownSeconds: 30,
        sentViaSms,
        sentViaWhatsApp,
        deliveryChannel,
        gatewayConfigured,
        providerError,
        message: statusMessage,
      });
    };

  app.post('/api/role-auth/request-otp', handleRequestOtp());
  app.post('/api/student-auth/request-otp', handleRequestOtp('student'));

  const handleVerifyOtpAndSetPassword =
    (forcedRole?: AuthMemberRole) => (req: Request, res: Response) => {
      const body = req.body as {
        identifier?: string;
        otp?: string;
        newPassword?: string;
        expectedRole?: string;
        inviteToken?: string;
      };
      const expectedRole =
        forcedRole || (isAuthMemberRole(body?.expectedRole) ? body.expectedRole : undefined);
      const outcome = roleAuthEngine.verifyOtpAndSetPassword({
        identifier: String(body?.identifier || ''),
        otp: String(body?.otp || ''),
        newPassword: String(body?.newPassword || ''),
        expectedRole,
        inviteToken: body?.inviteToken,
      });
      res.status(outcome.statusCode).json(outcome.body);
    };

  app.post('/api/role-auth/verify-otp-and-set-password', handleVerifyOtpAndSetPassword());
  app.post(
    '/api/student-auth/verify-otp-and-set-password',
    handleVerifyOtpAndSetPassword('student')
  );

  const handleLoginVerify = (forcedRole?: AuthMemberRole) => (req: Request, res: Response) => {
    const body = req.body as {
      identifier?: string;
      password?: string;
      expectedRole?: string;
      inviteToken?: string;
    };
    const expectedRole =
      forcedRole || (isAuthMemberRole(body?.expectedRole) ? body.expectedRole : undefined);
    const outcome = roleAuthEngine.loginVerify({
      identifier: String(body?.identifier || ''),
      password: String(body?.password || ''),
      expectedRole,
      inviteToken: body?.inviteToken,
    });
    res.status(outcome.statusCode).json(outcome.body);
  };

  app.post('/api/role-auth/login-verify', handleLoginVerify());
  app.post('/api/student-auth/login-verify', handleLoginVerify('student'));

  if (!isProduction) {
    const viteMod = await import('vite');
    const vite = await viteMod.createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Aditya Coaching Classes server listening on port ${PORT}`);
  });
}

void createApp();
