import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Observable, catchError, finalize, mergeMap, switchMap, tap, throwError } from 'rxjs';
import { TranslatePipe } from '../../../../core/pipes/translate.pipe';
import { TranslationService } from '../../../../core/services/translation/translation.service';
import { AIConnection, AIConnectionService, AIKnowledge, AIProvider, AIUsage } from '../../services/ai-connection.service';

@Component({
  selector: 'app-ai-connections',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslatePipe],
  templateUrl: './ai-connections.component.html',
  styleUrls: ['./ai-connections.component.css'],
})
export class AiConnectionsComponent implements OnInit {
  readonly providers: { id: AIProvider; label: string }[] = [
    { id: 'openai', label: 'OpenAI' },
    { id: 'anthropic', label: 'Anthropic' },
    { id: 'gemini', label: 'Google Gemini' },
    { id: 'deepseek', label: 'DeepSeek' },
    { id: 'groq', label: 'Groq' },
    { id: 'openrouter', label: 'OpenRouter' },
  ];
  connection: AIConnection | null = null;
  usage: AIUsage | null = null;
  knowledgeItems: AIKnowledge[] = [];
  knowledgeLoaded = false;
  knowledgeHasMore = false;
  knowledgeOffset = 0;
  knowledgeKind: 'text' | 'faq' = 'text';
  knowledgeTitle = '';
  knowledgeContent = '';
  editingKnowledgeId: string | null = null;
  provider: AIProvider = 'openai';
  model = '';
  key = '';
  selectedModel = '';
  instructions = '';
  previewPrompt = '';
  previewResult = '';
  availableModels: string[] = [];
  busy = false;
  loaded = false;
  error = '';

  constructor(
    private readonly service: AIConnectionService,
    private readonly translations: TranslationService,
  ) {}

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.run(this.service.get(), connection => {
      this.connection = connection;
      this.selectedModel = connection?.model ?? '';
      this.instructions = connection?.instructions ?? '';
      this.loaded = true;
    });
  }

  save(): void {
    if (this.busy) return;
    if (!this.model.trim() || !this.key.trim()) {
      this.error = 'byokConnections.invalid';
      return;
    }
    const request = this.service.save(this.provider, this.model, this.key);
    this.key = '';
    this.run(request, connection => {
      this.connection = connection;
      this.selectedModel = connection.model;
      this.instructions = connection.instructions;
      this.availableModels = [];
      this.previewResult = '';
    });
  }

  test(): void {
    const request = this.service.test().pipe(
      catchError((error: HttpErrorResponse) => this.service.get().pipe(
        tap(connection => this.connection = connection),
        catchError(refreshError => {
          this.loaded = false;
          return throwError(() => refreshError);
        }),
        mergeMap(() => throwError(() => error)),
      )),
    );
    this.run(request, connection => this.connection = connection);
  }

  discoverModels(): void {
    this.run(this.service.models(), models => this.availableModels = models);
  }

  generatePreview(): void {
    if (this.busy || !this.previewPrompt.trim()) return;
    this.previewResult = '';
    this.run(this.service.preview(this.previewPrompt), result => this.previewResult = result.text);
  }

  loadUsage(): void {
    this.run(this.service.usage(), usage => this.usage = usage);
  }

  loadKnowledge(offset = 0): void {
    this.run(this.service.knowledge(offset), page => {
      this.knowledgeItems = page.items;
      this.knowledgeHasMore = page.has_more;
      this.knowledgeOffset = offset;
      this.knowledgeLoaded = true;
    });
  }

  editKnowledge(item: AIKnowledge): void {
    this.editingKnowledgeId = item.id;
    this.knowledgeKind = item.kind;
    this.knowledgeTitle = item.title;
    this.knowledgeContent = item.content;
  }

  clearKnowledgeForm(): void {
    this.editingKnowledgeId = null;
    this.knowledgeKind = 'text';
    this.knowledgeTitle = '';
    this.knowledgeContent = '';
  }

  saveKnowledge(): void {
    const item = { kind: this.knowledgeKind, title: this.knowledgeTitle, content: this.knowledgeContent };
    const request = this.editingKnowledgeId
      ? this.service.updateKnowledge(this.editingKnowledgeId, item)
      : this.service.createKnowledge(item);
    this.run(request.pipe(
      tap(() => this.clearKnowledgeForm()),
      switchMap(() => this.service.knowledge(0)),
    ), page => {
      this.knowledgeItems = page.items;
      this.knowledgeHasMore = page.has_more;
      this.knowledgeOffset = 0;
      this.knowledgeLoaded = true;
    });
  }

  deleteKnowledge(item: AIKnowledge): void {
    if (!window.confirm(this.translations.translate('byokConnections.confirmDeleteKnowledge'))) return;
    this.run(this.service.deleteKnowledge(item.id).pipe(
      tap(() => {
        this.knowledgeItems = this.knowledgeItems.filter(existing => existing.id !== item.id);
        if (this.editingKnowledgeId === item.id) this.clearKnowledgeForm();
      }),
      switchMap(() => this.service.knowledge(0)),
    ), page => {
      this.knowledgeItems = page.items;
      this.knowledgeHasMore = page.has_more;
      this.knowledgeOffset = 0;
      this.knowledgeLoaded = true;
    });
  }

  async importText(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      if (file.size > 80000) {
        this.error = 'byokConnections.invalidKnowledgeFile';
        return;
      }
      const content = await file.text();
      if (!content.trim() || content.length > 20000) {
        this.error = 'byokConnections.invalidKnowledgeFile';
        return;
      }
      this.knowledgeContent = content;
      this.error = '';
    } catch {
      this.error = 'byokConnections.invalidKnowledgeFile';
    } finally {
      input.value = '';
    }
  }

  saveModel(): void {
    this.run(this.service.setModel(this.selectedModel), connection => this.connection = connection);
  }

  saveInstructions(): void {
    this.run(this.service.setInstructions(this.instructions), connection => this.connection = connection);
  }

  toggle(): void {
    if (!this.connection) return;
    this.run(this.service.setEnabled(!this.connection.enabled), connection => this.connection = connection);
  }

  disconnect(): void {
    if (!window.confirm(this.translations.translate('byokConnections.confirmDisconnect'))) return;
    this.run(this.service.disconnect(), () => {
      this.connection = null;
      this.availableModels = [];
      this.selectedModel = '';
      this.instructions = '';
      this.previewResult = '';
    });
  }

  private run<T>(request: Observable<T>, onSuccess: (value: T) => void): void {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    request.pipe(finalize(() => this.busy = false)).subscribe({
      next: onSuccess,
      error: (error: HttpErrorResponse) => {
        const providerError = typeof error.error?.message === 'string'
          ? error.error.message.match(/^Provider error: (authentication|billing|invalid_request|invalid_response|rate_limited|timeout|unavailable|model_list_too_large|missing_credential)$/)?.[1]
          : null;
        this.error = providerError ? `byokConnections.providerErrors.${providerError}`
          : error.status === 403 ? 'byokConnections.forbidden'
          : error.status === 409 ? 'byokConnections.notReady'
          : error.status === 429 ? 'byokConnections.rateLimited'
          : 'byokConnections.requestFailed';
      },
    });
  }
}
