import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../core/env/environment';

export type AIProvider = 'openai' | 'anthropic' | 'gemini' | 'deepseek' | 'groq' | 'openrouter';

export interface AIConnection {
  provider: AIProvider;
  model: string;
  instructions: string;
  key_mask: string;
  verified: boolean;
  enabled: boolean;
  last_error: string | null;
  last_verified_at: string | null;
}

export interface AIUsage {
  totals: { requests: number; successful: number; failed: number; input_tokens: number; output_tokens: number };
  recent: {
    provider: AIProvider;
    model: string;
    status: string;
    error_code: string | null;
    input_tokens: number | null;
    output_tokens: number | null;
    duration_ms: number | null;
    created_at: string;
  }[];
}

export interface AIKnowledge {
  id: string;
  kind: 'text' | 'faq';
  title: string;
  content: string;
}

export type AIKnowledgeInput = Omit<AIKnowledge, 'id'>;

@Injectable({ providedIn: 'root' })
export class AIConnectionService {
  private readonly url = `${environment.apiUrl.replace(/\/+$/, '')}/v1/ai-connections`;

  constructor(private readonly http: HttpClient) {}

  get(): Observable<AIConnection | null> {
    return this.http.get<AIConnection | null>(this.url);
  }

  save(provider: AIProvider, model: string, key: string): Observable<AIConnection> {
    return this.http.put<AIConnection>(this.url, { provider, model, key });
  }

  test(): Observable<AIConnection> {
    return this.http.post<AIConnection>(`${this.url}/test`, {});
  }

  preview(prompt: string): Observable<{ text: string; request_id: string }> {
    return this.http.post<{ text: string; request_id: string }>(`${this.url}/preview`, { prompt });
  }

  models(): Observable<string[]> {
    return this.http.get<string[]>(`${this.url}/models`);
  }

  usage(): Observable<AIUsage> {
    return this.http.get<AIUsage>(`${this.url}/usage`);
  }

  knowledge(offset: number): Observable<{ items: AIKnowledge[]; has_more: boolean }> {
    return this.http.get<{ items: AIKnowledge[]; has_more: boolean }>(
      `${this.url}/knowledge?offset=${offset}&limit=20`,
    );
  }

  createKnowledge(item: AIKnowledgeInput): Observable<AIKnowledge> {
    return this.http.post<AIKnowledge>(`${this.url}/knowledge`, item);
  }

  updateKnowledge(id: string, item: AIKnowledgeInput): Observable<AIKnowledge> {
    return this.http.put<AIKnowledge>(`${this.url}/knowledge/${encodeURIComponent(id)}`, item);
  }

  deleteKnowledge(id: string): Observable<{ deleted: boolean }> {
    return this.http.delete<{ deleted: boolean }>(`${this.url}/knowledge/${encodeURIComponent(id)}`);
  }

  setModel(model: string): Observable<AIConnection> {
    return this.http.put<AIConnection>(`${this.url}/model`, { model });
  }

  setEnabled(enabled: boolean): Observable<AIConnection> {
    return this.http.put<AIConnection>(`${this.url}/enabled`, { enabled });
  }

  setInstructions(instructions: string): Observable<AIConnection> {
    return this.http.put<AIConnection>(`${this.url}/instructions`, { instructions });
  }

  disconnect(): Observable<{ disconnected: boolean }> {
    return this.http.delete<{ disconnected: boolean }>(this.url);
  }
}
