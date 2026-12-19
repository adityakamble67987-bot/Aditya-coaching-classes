import type { User } from 'firebase/auth';
import type {
  BulkMessagingChannel,
  MessageCampaign,
  MessageCategory,
  MessageLogEntry,
} from '../types/meridian';

export interface ProviderStatusResponse {
  whatsappCloudConfigured: boolean;
  whatsappPhoneNumberIdMasked?: string | null;
  whatsappPhoneNumberMasked?: string | null;
  smsProviderConfigured?: boolean;
  smsProviderName?: string | null;
  smsSenderIdMasked?: string | null;
  rateLimitDelayMs: number;
  maxAttempts: number;
  reachable: boolean;
}

export interface CampaignBackendResponse {
  campaign: MessageCampaign;
  logs: MessageLogEntry[];
}

async function authHeaders(firebaseUser: User | null): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (firebaseUser) {
    try {
      const token = await firebaseUser.getIdToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    } catch {
      // Sandbox or unauthenticated fallback
    }
  }
  return headers;
}

export async function fetchMessagingProviderStatus(params: {
  firebaseUser: User | null;
  whatsappPhoneNumberId?: string;
}): Promise<ProviderStatusResponse> {
  try {
    const queryStr = params.whatsappPhoneNumberId
      ? `?whatsappPhoneNumberId=${encodeURIComponent(params.whatsappPhoneNumberId)}`
      : '';
    const res = await fetch(`/api/messaging/health${queryStr}`, {
      headers: await authHeaders(params.firebaseUser),
    });
    if (!res.ok) {
      return {
        whatsappCloudConfigured: false,
        smsProviderConfigured: false,
        rateLimitDelayMs: 650,
        maxAttempts: 3,
        reachable: false,
      };
    }
    const data = (await res.json()) as Partial<ProviderStatusResponse>;
    return {
      whatsappCloudConfigured: Boolean(data.whatsappCloudConfigured),
      whatsappPhoneNumberIdMasked:
        data.whatsappPhoneNumberIdMasked || data.whatsappPhoneNumberMasked || null,
      smsProviderConfigured: Boolean(data.smsProviderConfigured),
      smsProviderName: data.smsProviderName || null,
      smsSenderIdMasked: data.smsSenderIdMasked || null,
      rateLimitDelayMs: typeof data.rateLimitDelayMs === 'number' ? data.rateLimitDelayMs : 650,
      maxAttempts: typeof data.maxAttempts === 'number' ? data.maxAttempts : 3,
      reachable: true,
    };
  } catch {
    return {
      whatsappCloudConfigured: false,
      smsProviderConfigured: false,
      rateLimitDelayMs: 650,
      maxAttempts: 3,
      reachable: false,
    };
  }
}

export async function dispatchCampaignViaBackend(params: {
  firebaseUser: User | null;
  campaignId: string;
  channel: BulkMessagingChannel;
  category: MessageCategory;
  logs: MessageLogEntry[];
  whatsappPhoneNumberId?: string;
}): Promise<CampaignBackendResponse> {
  const res = await fetch('/api/messaging/campaigns/dispatch', {
    method: 'POST',
    headers: await authHeaders(params.firebaseUser),
    body: JSON.stringify({
      campaignId: params.campaignId,
      channel: params.channel,
      category: params.category,
      whatsappPhoneNumberId: params.whatsappPhoneNumberId,
      logs: params.logs,
    }),
  });
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || `Messaging backend returned HTTP ${res.status}`);
  }
  const data = (await res.json()) as CampaignBackendResponse;
  return {
    campaign: data.campaign,
    logs: Array.isArray(data.logs) ? data.logs : [],
  };
}

export async function pollCampaignFromBackend(
  firebaseUser: User | null,
  campaignId: string
): Promise<CampaignBackendResponse> {
  const res = await fetch(`/api/messaging/campaigns/${encodeURIComponent(campaignId)}`, {
    headers: await authHeaders(firebaseUser),
  });
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || `Unable to read campaign job (${res.status}).`);
  }
  const data = (await res.json()) as CampaignBackendResponse;
  return {
    campaign: data.campaign,
    logs: Array.isArray(data.logs) ? data.logs : [],
  };
}

export async function retryCampaignViaBackend(
  firebaseUser: User | null,
  campaignId: string
): Promise<CampaignBackendResponse> {
  const res = await fetch(`/api/messaging/campaigns/${encodeURIComponent(campaignId)}/retry`, {
    method: 'POST',
    headers: await authHeaders(firebaseUser),
  });
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || 'Unable to retry failed deliveries.');
  }
  const data = (await res.json()) as CampaignBackendResponse;
  return {
    campaign: data.campaign,
    logs: Array.isArray(data.logs) ? data.logs : [],
  };
}
