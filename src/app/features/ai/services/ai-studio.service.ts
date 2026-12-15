import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../core/env/environment';

export type StudioProviderName = 'openai' | 'anthropic' | 'gemini' | 'deepseek' | 'groq' | 'openrouter' | 'mistral';

export interface StudioProviderCapability {
  id: StudioProviderName;
  label: string;
  chat: boolean;
  embeddings: boolean;
  streaming: boolean;
  automatic_retries: boolean;
}

export interface AIKnowledge {
  id: string;
  kind: 'text' | 'faq';
  title: string;
  content: string;
}

export type AIKnowledgeInput = Omit<AIKnowledge, 'id'>;

export interface AIStoredDocument {
  id: string;
  filename: string;
  media_type: string;
  size_bytes: number;
  status: 'uploading' | 'available' | 'upload_failed' | 'queued' | 'processing' | 'indexed' | 'failed' | 'deleting';
  error_code?: string | null;
  index_jobs?: {
    agent_id: string;
    embedding_provider: string;
    embedding_model: string;
    status: string;
    attempt_count: number;
    chunk_count: number;
    error_code: string | null;
    created_at: string;
    updated_at: string;
  }[];
  created_at: string;
}

export interface StudioSource {
  document_id: string;
  filename: string;
  chunk_index: number;
  start_offset: number;
  end_offset: number;
  score: number;
}

export interface StudioProvider {
  id: string;
  name: string;
  provider: StudioProviderName;
  key_mask: string;
  verified: boolean;
  created_at: string;
}

export interface StudioAgentConfig {
  provider_id: string;
  model: string;
  embedding_model?: string | null;
  embedding_provider_id?: string | null;
  strict_knowledge?: boolean;
  personality?: string;
  language?: string;
  tone?: string;
  role?: string;
  description?: string;
  system_instructions?: string;
  avatar?: string | null;
  knowledge_ids?: string[];
  document_ids?: string[];
  training?: Record<string, unknown>;
  business_info?: Record<string, unknown>;
  behavior?: Record<string, unknown>;
  handover?: Record<string, unknown>;
  automation_permissions?: Record<string, unknown>;
}

export interface StudioAgent {
  id: string;
  name: string;
  active: boolean;
  config: StudioAgentConfig;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface StudioAgentVersion {
  version: number;
  name: string;
  active: boolean;
  config: StudioAgentConfig;
  created_at: string;
}

export interface StudioConversation {
  id: string;
  agent_id: string;
  messages: {
    role: 'user' | 'assistant'; content: string; sources?: StudioSource[];
    knowledge_sources?: { id: string; title: string }[]; grounded?: boolean;
  }[];
  created_at?: string;
}

export interface StudioProviderInput {
  name: string;
  provider: StudioProviderName;
  key: string;
}

export interface StudioAgentInput {
  name: string;
  active: boolean;
  config: StudioAgentConfig;
}

export interface StudioAnalytics {
  agents: { total: number; active: number };
  providers: { total: number; verified: number };
  knowledge: { total: number };
  playground: {
    conversations: number;
    requests: number;
    success: number;
    failed: number;
    processing: number;
    suppressed: number;
    input_tokens: number;
    output_tokens: number;
  };
  documents: {
    total: number;
    by_status: Record<string, number>;
    recent_jobs: {
      id: string;
      status: string;
      attempt_count: number;
      chunk_count: number;
      error_code: string | null;
      updated_at: string;
    }[];
  };
}

export interface StudioActivityItem {
  kind: 'generation' | 'document' | 'action';
  id: string;
  at: string;
  status: string;
  provider: string | null;
  model: string | null;
  action?: string;
  error_code: string | null;
}

@Injectable({ providedIn: 'root' })
export class AIStudioService {
  private readonly url = `${environment.apiUrl.replace(/\/+$/, '')}/v1/ai-studio`;
  private readonly documentsUrl = `${environment.apiUrl.replace(/\/+$/, '')}/v1/ai-studio/documents`;

  constructor(private readonly http: HttpClient) {}

  providerCapabilities(): Observable<{ items: StudioProviderCapability[] }> {
    return this.http.get<{ items: StudioProviderCapability[] }>(`${this.url}/provider-capabilities`);
  }

  providers(): Observable<{ items: StudioProvider[] }> {
    return this.http.get<{ items: StudioProvider[] }>(`${this.url}/providers`);
  }

  saveProvider(input: StudioProviderInput, id?: string): Observable<StudioProvider> {
    const url = id ? `${this.url}/providers/${encodeURIComponent(id)}` : `${this.url}/providers`;
    return id
      ? this.http.put<StudioProvider>(url, input)
      : this.http.post<StudioProvider>(url, input);
  }

  testProvider(id: string): Observable<StudioProvider> {
    return this.http.post<StudioProvider>(`${this.url}/providers/${encodeURIComponent(id)}/test`, {});
  }

  providerModels(id: string): Observable<{ items: string[] }> {
    return this.http.get<{ items: string[] }>(`${this.url}/providers/${encodeURIComponent(id)}/models`);
  }

  deleteProvider(id: string): Observable<{ deleted: boolean }> {
    return this.http.delete<{ deleted: boolean }>(`${this.url}/providers/${encodeURIComponent(id)}`);
  }

  agents(): Observable<{ items: StudioAgent[] }> {
    return this.http.get<{ items: StudioAgent[] }>(`${this.url}/agents`);
  }

  analytics(): Observable<StudioAnalytics> {
    return this.http.get<StudioAnalytics>(`${this.url}/analytics`);
  }

  activity(limit = 50): Observable<{ items: StudioActivityItem[] }> {
    return this.http.get<{ items: StudioActivityItem[] }>(`${this.url}/activity`, {
      params: { limit },
    });
  }

  agent(id: string): Observable<StudioAgent> {
    return this.http.get<StudioAgent>(`${this.url}/agents/${encodeURIComponent(id)}`);
  }

  saveAgent(input: StudioAgentInput, id?: string): Observable<StudioAgent> {
    const url = id ? `${this.url}/agents/${encodeURIComponent(id)}` : `${this.url}/agents`;
    return id
      ? this.http.put<StudioAgent>(url, input)
      : this.http.post<StudioAgent>(url, input);
  }

  agentVersions(id: string): Observable<{ items: StudioAgentVersion[] }> {
    return this.http.get<{ items: StudioAgentVersion[] }>(
      `${this.url}/agents/${encodeURIComponent(id)}/versions`,
    );
  }

  deleteAgent(id: string): Observable<{ deleted: boolean }> {
    return this.http.delete<{ deleted: boolean }>(`${this.url}/agents/${encodeURIComponent(id)}`);
  }

  createConversation(agentId: string): Observable<StudioConversation> {
    return this.http.post<StudioConversation>(`${this.url}/playground`, { agent_id: agentId });
  }

  conversation(id: string): Observable<StudioConversation> {
    return this.http.get<StudioConversation>(`${this.url}/playground/${encodeURIComponent(id)}`);
  }

  sendMessage(id: string, content: string): Observable<{ role: 'assistant'; content: string; sources: StudioSource[] }> {
    return this.http.post<{ role: 'assistant'; content: string; sources: StudioSource[] }>(
      `${this.url}/playground/${encodeURIComponent(id)}/messages`,
      { content },
    );
  }

  deleteConversation(id: string): Observable<{ deleted: boolean }> {
    return this.http.delete<{ deleted: boolean }>(`${this.url}/playground/${encodeURIComponent(id)}`);
  }

  knowledge(offset = 0): Observable<{ items: AIKnowledge[]; has_more: boolean }> {
    return this.http.get<{ items: AIKnowledge[]; has_more: boolean }>(
      `${this.url}/knowledge?offset=${offset}&limit=20`,
    );
  }

  saveKnowledge(input: AIKnowledgeInput, id?: string): Observable<AIKnowledge> {
    const url = id ? `${this.url}/knowledge/${encodeURIComponent(id)}` : `${this.url}/knowledge`;
    return id ? this.http.put<AIKnowledge>(url, input) : this.http.post<AIKnowledge>(url, input);
  }

  deleteKnowledge(id: string): Observable<{ deleted: boolean }> {
    return this.http.delete<{ deleted: boolean }>(`${this.url}/knowledge/${encodeURIComponent(id)}`);
  }

  documents(offset = 0, agentId?: string): Observable<{ items: AIStoredDocument[]; has_more: boolean }> {
    return this.http.get<{ items: AIStoredDocument[]; has_more: boolean }>(
      `${this.documentsUrl}?offset=${offset}&limit=20`,
      { headers: agentId ? { 'X-Agent-ID': agentId } : undefined },
    );
  }

  uploadDocument(file: File, agentId: string): Observable<{ id: string; status: string }> {
    return this.http.post<{ id: string; status: string }>(this.documentsUrl, file, {
      headers: { 'X-Document-Name': encodeURIComponent(file.name), 'X-Agent-ID': agentId },
    });
  }

  retryDocument(id: string, agentId: string): Observable<{ queued: boolean }> {
    return this.http.post<{ queued: boolean }>(
      `${this.documentsUrl}/${encodeURIComponent(id)}/index`, {},
      { headers: { 'X-Agent-ID': agentId } },
    );
  }

  deleteDocument(id: string): Observable<{ deleted: boolean }> {
    return this.http.delete<{ deleted: boolean }>(`${this.documentsUrl}/${encodeURIComponent(id)}`);
  }
}
