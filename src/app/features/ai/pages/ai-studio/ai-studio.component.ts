import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslationService } from '../../../../core/services/translation/translation.service';
import {
  AIKnowledge,
  AIStoredDocument,
  AIStudioService,
  StudioAgent,
  StudioAgentConfig,
  StudioAgentInput,
  StudioAgentVersion,
  StudioActivityItem,
  StudioAnalytics,
  StudioConversation,
  StudioProvider,
  StudioProviderCapability,
  StudioProviderInput,
} from '../../services/ai-studio.service';
import { TranslatePipe } from '../../../../core/pipes/translate.pipe';

type StudioSection =
  | 'overview' | 'agents' | 'knowledge' | 'training' | 'providers'
  | 'playground' | 'automation' | 'analytics' | 'activity' | 'settings';
type AgentTemplate = 'custom' | 'receptionist' | 'sales' | 'support' | 'technical';

@Component({
  selector: 'app-ai-studio',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslatePipe],
  templateUrl: './ai-studio.component.html',
  styleUrls: ['./ai-studio.component.css'],
})
export class AIStudioComponent implements OnInit {
  readonly agentTemplates: { id: AgentTemplate; label: string; name: string; role: string; description: string; personality: string; tone: string; instructions: string }[] = [
    {
      id: 'receptionist', label: 'studio.templates.receptionist', name: 'AI Receptionist',
      role: 'Welcome visitors and route requests to the right team.',
      description: 'A helpful first point of contact for incoming questions.',
      personality: 'Warm, attentive, and concise.',
      tone: 'Welcoming and professional.',
      instructions: 'Greet the customer, understand their request, and collect only information needed to route or answer it.',
    },
    {
      id: 'sales', label: 'studio.templates.sales', name: 'AI Sales Agent',
      role: 'Help prospective customers understand suitable products and services.',
      description: 'A consultative sales assistant focused on customer needs.',
      personality: 'Curious, helpful, and respectful.',
      tone: 'Confident and informative, never pushy.',
      instructions: 'Ask brief questions to understand the customer need. Use only approved business information for product and pricing claims.',
    },
    {
      id: 'support', label: 'studio.templates.support', name: 'AI Customer Support',
      role: 'Resolve customer questions using approved support information.',
      description: 'A customer support assistant that prioritizes accurate answers.',
      personality: 'Patient, empathetic, and practical.',
      tone: 'Clear and reassuring.',
      instructions: 'Give concise steps supported by the assigned knowledge sources. Escalate when the answer is uncertain or the customer requests a person.',
    },
    {
      id: 'technical', label: 'studio.templates.technical', name: 'AI Technical Support',
      role: 'Help diagnose technical issues with safe, clear troubleshooting.',
      description: 'A technical support assistant for structured troubleshooting.',
      personality: 'Methodical, calm, and precise.',
      tone: 'Direct and supportive.',
      instructions: 'Clarify the symptoms, suggest one safe step at a time, and avoid unsupported claims or destructive instructions.',
    },
  ];
  readonly sections: { id: StudioSection; label: string }[] = [
    { id: 'overview', label: 'studio.sections.overview' },
    { id: 'agents', label: 'studio.sections.agents' },
    { id: 'knowledge', label: 'studio.sections.knowledge' },
    { id: 'training', label: 'studio.sections.training' },
    { id: 'providers', label: 'studio.sections.providers' },
    { id: 'playground', label: 'studio.sections.playground' },
    { id: 'automation', label: 'studio.sections.automation' },
    { id: 'analytics', label: 'studio.sections.analytics' },
    { id: 'activity', label: 'studio.sections.activity' },
    { id: 'settings', label: 'studio.sections.settings' },
  ];
  providerOptions: StudioProviderCapability[] = [];
  capabilitiesError = false;

  activeSection: StudioSection = 'overview';
  providers: StudioProvider[] = [];
  agents: StudioAgent[] = [];
  knowledgeItems: AIKnowledge[] = [];
  documents: (AIStoredDocument & { error_code?: string | null })[] = [];
  knowledgeOffset = 0;
  documentOffset = 0;
  knowledgeHasMore = false;
  documentsHasMore = false;
  agentVersions: StudioAgentVersion[] = [];
  conversation: StudioConversation | null = null;
  selectedAgentId = '';
  playgroundAgentId = '';
  loading = true;
  agentsLoaded = false;
  providersLoaded = false;
  knowledgeLoaded = false;
  documentsLoaded = false;
  busy = false;
  loadedReads = 0;
  error = '';
  errorStatus: number | null = null;
  agentsErrorStatus: number | null = null;
  providersErrorStatus: number | null = null;
  knowledgeErrorStatus: number | null = null;
  documentsErrorStatus: number | null = null;

  providerDraft: StudioProviderInput = { name: '', provider: 'openai', key: '' };
  editingProviderId: string | null = null;
  providerModels: Record<string, string[]> = {};
  providerActionId = '';
  providerSuccess = '';
  providerFormError = '';

  agentDraft: StudioAgentInput = this.emptyAgent();
  agentTemplate: AgentTemplate = 'custom';
  editingAgentId: string | null = null;
  agentEditorOpen = false;
  agentActionId = '';
  agentSuccess = '';
  trainingJson = '{}';
  businessInfoJson = '{}';
  behaviorJson = '{}';
  handoverJson = '{}';
  automationPermissionsJson = '{}';
  aiAutoReplyEnabled = true;
  transferToHumanOnUnsupported = false;
  handoffEmployeeId = '';
  handoffFallbackMessage = '';
  knowledgeKind: 'text' | 'faq' = 'text';
  knowledgeTitle = '';
  knowledgeContent = '';
  editingKnowledgeId: string | null = null;
  knowledgeSuccess = '';
  knowledgeFormError = '';
  selectedFile: File | null = null;
  messageDraft = '';
  conversationBusy = false;
  documentDownloadLink = '';
  analytics: StudioAnalytics | null = null;
  activityItems: StudioActivityItem[] = [];
  analyticsLoading = false;
  activityLoading = false;
  analyticsErrorStatus: number | null = null;
  activityErrorStatus: number | null = null;

  constructor(
    private readonly service: AIStudioService,
    private readonly translations: TranslationService,
  ) {}

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.loadedReads = 0;
    this.agentsLoaded = false;
    this.providersLoaded = false;
    this.knowledgeLoaded = false;
    this.documentsLoaded = false;
    this.error = '';
    this.service.providerCapabilities().subscribe({
      next: result => {
        this.providerOptions = result.items;
        this.capabilitiesError = false;
      },
      error: () => {
        this.providerOptions = [];
        this.capabilitiesError = true;
      },
    });
    this.read(this.service.providers(), result => {
      this.providers = result.items;
      this.providersLoaded = true;
      this.providersErrorStatus = null;
      if (!this.providerDraft.provider && result.items.length) {
        this.providerDraft.provider = result.items[0].provider;
      }
    }, status => {
      this.providersLoaded = true;
      this.providersErrorStatus = status;
    });
    this.read(this.service.agents(), result => {
      this.agents = result.items;
      this.agentsLoaded = true;
      this.agentsErrorStatus = null;
      if (!result.items.some(agent => agent.id === this.selectedAgentId)) this.selectedAgentId = result.items[0]?.id ?? '';
      if (!result.items.some(agent => agent.id === this.playgroundAgentId)) this.playgroundAgentId = result.items[0]?.id ?? '';
      this.loadDocuments(0);
    }, status => {
      this.agentsLoaded = true;
      this.agentsErrorStatus = status;
      this.loadDocuments(0);
    });
    this.loadKnowledge();
    this.loadAnalytics();
    if (this.activeSection === 'activity') this.loadActivity();
  }

  loadAnalytics(): void {
    this.analyticsLoading = true;
    this.analytics = null;
    this.service.analytics().subscribe({
      next: result => {
        this.analytics = result;
        this.analyticsErrorStatus = null;
      },
      error: error => {
        this.analyticsErrorStatus = this.statusOf(error);
        this.analyticsLoading = false;
      },
      complete: () => this.analyticsLoading = false,
    });
  }

  loadActivity(): void {
    this.activityLoading = true;
    this.service.activity().subscribe({
      next: result => {
        this.activityItems = result.items;
        this.activityErrorStatus = null;
      },
      error: error => {
        this.activityErrorStatus = this.statusOf(error);
        this.activityLoading = false;
      },
      complete: () => this.activityLoading = false,
    });
  }

  selectSection(section: StudioSection): void {
    this.activeSection = section;
    if (section === 'training' || section === 'automation') this.syncEditorSelection();
    if (section === 'overview' || section === 'analytics') this.loadAnalytics();
    if (section === 'activity') this.loadActivity();
  }

  get selectedAgent(): StudioAgent | undefined {
    return this.agents.find(agent => agent.id === this.selectedAgentId);
  }

  get verifiedProviders(): StudioProvider[] {
    return this.providers.filter(provider => provider.verified);
  }

  get selectedProvider(): StudioProvider | undefined {
    return this.providers.find(provider => provider.id === this.agentDraft.config.provider_id);
  }

  get embeddingUnsupported(): boolean {
    const id = this.agentDraft.config.embedding_provider_id || this.agentDraft.config.provider_id;
    const provider = this.providers.find(item => item.id === id);
    const capability = this.providerOptions.find(item => item.id === provider?.provider);
    return !!this.agentDraft.config.embedding_model?.trim() && capability?.embeddings === false;
  }

  get selectedFileTooLarge(): boolean {
    return !!this.selectedFile && this.selectedFile.size > 10 * 1024 * 1024;
  }

  isSelected(resource: 'knowledge_ids' | 'document_ids', id: string): boolean {
    return (this.agentDraft.config[resource] ?? []).includes(id);
  }

  toggleResource(resource: 'knowledge_ids' | 'document_ids', id: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    const ids = this.agentDraft.config[resource] ?? [];
    this.agentDraft.config[resource] = checked
      ? [...ids, id]
      : ids.filter(existing => existing !== id);
  }

  startAgent(): void {
    this.agentSuccess = '';
    this.editingAgentId = null;
    this.agentEditorOpen = true;
    this.agentDraft = this.emptyAgent();
    this.agentTemplate = 'custom';
    this.agentDraft.config.provider_id = this.providers[0]?.id ?? '';
    this.aiAutoReplyEnabled = true;
    this.transferToHumanOnUnsupported = false;
    this.handoffEmployeeId = '';
    this.handoffFallbackMessage = '';
    this.syncConfigEditors(this.agentDraft.config);
    this.activeSection = 'agents';
  }

  applyAgentTemplate(templateId: AgentTemplate): void {
    this.agentTemplate = templateId;
    const template = this.agentTemplates.find(item => item.id === templateId);
    if (!template) return;
    this.agentDraft.name = template.name;
    this.agentDraft.config.role = template.role;
    this.agentDraft.config.description = template.description;
    this.agentDraft.config.personality = template.personality;
    this.agentDraft.config.tone = template.tone;
    this.agentDraft.config.system_instructions = template.instructions;
  }

  editAgent(agent: StudioAgent): void {
    this.agentSuccess = '';
    this.editingAgentId = agent.id;
    this.agentEditorOpen = true;
    this.agentDraft = {
      name: agent.name,
      active: agent.active,
      config: this.copyConfig(agent.config),
    };
    this.selectedAgentId = agent.id;
    this.applyRuntimeControlsFromConfig(agent.config);
    this.syncConfigEditors(agent.config);
    this.loadVersions(agent.id);
    this.loadDocuments(0);
  }

  cancelAgent(): void {
    this.agentEditorOpen = false;
    this.editingAgentId = null;
  }

  saveAgent(): void {
    if (this.busy) return;
    this.agentSuccess = '';
    try {
      this.agentDraft.config.training = this.parseObject(this.trainingJson);
      this.agentDraft.config.business_info = this.parseObject(this.businessInfoJson);
      this.agentDraft.config.behavior = this.parseObject(this.behaviorJson);
      this.agentDraft.config.handover = this.parseObject(this.handoverJson);
      this.agentDraft.config.automation_permissions = this.parseObject(this.automationPermissionsJson);
      this.agentDraft.config.behavior = {
        ...(this.agentDraft.config.behavior ?? {}),
        ai_auto_reply_enabled: this.aiAutoReplyEnabled,
      };
      this.agentDraft.config.handover = {
        ...(this.agentDraft.config.handover ?? {}),
        transfer_to_human_when_unanswered: this.transferToHumanOnUnsupported,
        employee_id: this.handoffEmployeeId.trim() || null,
        fallback_message: this.handoffFallbackMessage.trim(),
      };
    } catch {
      this.error = 'studio.errors.invalidJson';
      return;
    }
    if (!this.agentDraft.name.trim() || !this.agentDraft.config.provider_id || !this.agentDraft.config.model?.trim()) {
      this.error = 'studio.errors.agentRequired';
      return;
    }
    if (this.embeddingUnsupported) {
      this.error = 'studio.embeddingUnsupported';
      return;
    }
    const id = this.editingAgentId ?? undefined;
    const input: StudioAgentInput = {
      ...this.agentDraft,
      config: {
        ...this.agentDraft.config,
        embedding_model: this.agentDraft.config.embedding_model?.trim() ? this.agentDraft.config.embedding_model : null,
        embedding_provider_id: this.agentDraft.config.embedding_model?.trim()
          ? this.agentDraft.config.embedding_provider_id || null : null,
        avatar: this.agentDraft.config.avatar?.trim() ? this.agentDraft.config.avatar : null,
      },
    };
    this.run(this.service.saveAgent(input, id), agent => {
      this.selectedAgentId = agent.id;
      this.agentDraft = { name: agent.name, active: agent.active, config: this.copyConfig(agent.config) };
      this.editingAgentId = agent.id;
      this.agentEditorOpen = true;
      this.agentSuccess = 'studio.agentSaved';
      this.applyRuntimeControlsFromConfig(agent.config);
      this.syncConfigEditors(agent.config);
      this.loadAgents();
      this.loadVersions(agent.id);
    }, error => {
      if (error instanceof HttpErrorResponse && error.status === 422) {
        this.error = 'studio.errors.invalidAgent';
      }
    });
  }

  setActivation(agent: StudioAgent, active: boolean): void {
    if (this.busy) return;
    this.agentSuccess = '';
    const input: StudioAgentInput = {
      name: agent.name,
      active,
      config: this.copyConfig(agent.config),
    };
    this.run(this.service.saveAgent(input, agent.id), () => {
      this.agentSuccess = active ? 'studio.agentActivated' : 'studio.agentDeactivated';
      this.loadAgents();
    });
  }

  removeAgent(agent: StudioAgent): void {
    if (!window.confirm(this.translations.translate('studio.confirmDeleteAgent'))) return;
    this.run(this.service.deleteAgent(agent.id), () => {
      this.agentSuccess = 'studio.agentDeleted';
      this.agents = this.agents.filter(item => item.id !== agent.id);
      if (this.selectedAgentId === agent.id) {
        this.selectedAgentId = this.agents[0]?.id ?? '';
        this.editingAgentId = null;
        this.agentEditorOpen = false;
      }
      if (this.playgroundAgentId === agent.id) this.playgroundAgentId = this.agents[0]?.id ?? '';
      this.agentVersions = [];
    });
  }

  loadVersions(id = this.selectedAgentId): void {
    if (!id) {
      this.agentVersions = [];
      return;
    }
    this.read(this.service.agentVersions(id), result => this.agentVersions = result.items);
  }

  providerChanged(): void {
    this.agentDraft.config.model = '';
  }

  saveProvider(): void {
    if (this.busy) return;
    this.providerSuccess = '';
    this.providerFormError = '';
    this.error = '';
    this.errorStatus = null;
    if (!this.providerDraft.name.trim()) {
      this.providerFormError = 'studio.providerNameRequired';
      return;
    }
    if (!this.providerDraft.key.trim()) {
      this.providerFormError = 'studio.providerKeyRequired';
      return;
    }
    const input = { ...this.providerDraft };
    const id = this.editingProviderId ?? undefined;
    this.run(this.service.saveProvider(input, id), provider => {
      this.editingProviderId = null;
      this.providerDraft = { name: '', provider: 'openai', key: '' };
      this.providerSuccess = 'studio.providerSaved';
      this.providers = [provider, ...this.providers.filter(item => item.id !== provider.id)];
      this.providersErrorStatus = null;
    }, error => this.providerFormError = error instanceof HttpErrorResponse && error.status === 409
      ? 'studio.providerInUse' : 'studio.providerSaveFailed');
  }

  editProvider(provider: StudioProvider): void {
    this.providerSuccess = '';
    this.providerFormError = '';
    this.editingProviderId = provider.id;
    this.providerDraft = { name: provider.name, provider: provider.provider, key: '' };
  }

  cancelProviderEdit(): void {
    this.providerSuccess = '';
    this.providerFormError = '';
    this.editingProviderId = null;
    this.providerDraft = { name: '', provider: 'openai', key: '' };
  }

  testProvider(provider: StudioProvider): void {
    this.providerActionId = provider.id;
    this.run(this.service.testProvider(provider.id), updated => {
      this.updateProvider(updated);
      this.providerActionId = '';
    }, () => this.providerActionId = '');
  }

  loadProviderModels(provider: StudioProvider): void {
    this.providerActionId = provider.id;
    this.read(this.service.providerModels(provider.id), result => {
      this.providerModels[provider.id] = result.items;
      this.providerActionId = '';
    }, status => {
      this.providerActionId = '';
      this.error = 'studio.errors.requestFailed';
      this.errorStatus = status;
    });
  }

  deleteProvider(provider: StudioProvider): void {
    if (!window.confirm(this.translations.translate('studio.confirmDeleteProvider'))) return;
    this.run(this.service.deleteProvider(provider.id), () => {
      this.providerSuccess = 'studio.providerDeleted';
      this.providers = this.providers.filter(item => item.id !== provider.id);
      this.providerModels = { ...this.providerModels, [provider.id]: [] };
    });
  }

  chooseModel(model: string): void {
    this.agentDraft.config.model = model;
  }

  loadKnowledge(offset = 0): void {
    this.read(this.service.knowledge(offset), result => {
      this.knowledgeItems = result.items;
      this.knowledgeLoaded = true;
      this.knowledgeOffset = offset;
      this.knowledgeHasMore = result.has_more;
      this.knowledgeErrorStatus = null;
    }, status => {
      this.knowledgeLoaded = true;
      this.knowledgeErrorStatus = status;
    });
  }

  saveKnowledge(): void {
    if (this.busy) return;
    this.knowledgeSuccess = '';
    this.knowledgeFormError = '';
    this.error = '';
    this.errorStatus = null;
    if (!this.knowledgeTitle.trim()) {
      this.knowledgeFormError = 'studio.knowledgeTitleRequired';
      return;
    }
    if (!this.knowledgeContent.trim()) {
      this.knowledgeFormError = 'studio.knowledgeContentRequired';
      return;
    }
    const input = { kind: this.knowledgeKind, title: this.knowledgeTitle, content: this.knowledgeContent };
    this.run(this.service.saveKnowledge(input, this.editingKnowledgeId ?? undefined), () => {
      this.clearKnowledgeForm();
      this.knowledgeSuccess = 'studio.knowledgeSaved';
      this.loadKnowledge(0);
    }, error => {
      this.error = '';
      this.knowledgeFormError = 'studio.knowledgeSaveFailed';
      if (error instanceof HttpErrorResponse && error.status === 422) {
        this.knowledgeFormError = 'studio.knowledgeInvalid';
        const body: unknown = error.error;
        if (body && typeof body === 'object') {
          const message = 'message' in body ? body.message : 'detail' in body ? body.detail : null;
          if (message === 'Title must contain 1 to 200 characters') this.knowledgeFormError = 'studio.knowledgeTitleInvalid';
          if (message === 'Content must contain 1 to 20000 characters') this.knowledgeFormError = 'studio.knowledgeContentInvalid';
        }
      }
    });
  }

  editKnowledge(item: AIKnowledge): void {
    this.knowledgeSuccess = '';
    this.knowledgeFormError = '';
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
    this.knowledgeFormError = '';
    this.knowledgeSuccess = '';
  }

  removeKnowledge(item: AIKnowledge): void {
    if (!window.confirm(this.translations.translate('studio.confirmDeleteKnowledge'))) return;
    this.run(this.service.deleteKnowledge(item.id), () => {
      this.knowledgeItems = this.knowledgeItems.filter(existing => existing.id !== item.id);
      if (this.editingKnowledgeId === item.id) this.clearKnowledgeForm();
      this.knowledgeSuccess = 'studio.knowledgeDeleted';
    });
  }

  loadDocuments(offset = 0): void {
    this.read(this.service.documents(offset, this.selectedAgentId || undefined), result => {
      this.documents = result.items;
      this.documentsLoaded = true;
      this.documentOffset = offset;
      this.documentsHasMore = result.has_more;
      this.documentsErrorStatus = null;
      this.documentDownloadLink = '';
    }, status => {
      this.documentsLoaded = true;
      this.documentsErrorStatus = status;
    });
  }

  selectFile(event: Event): void {
    this.selectedFile = (event.target as HTMLInputElement).files?.[0] ?? null;
  }

  uploadDocument(): void {
    if (!this.selectedFile || !this.selectedAgentId || this.busy) return;
    const file = this.selectedFile;
    this.run(this.service.uploadDocument(file, this.selectedAgentId), () => {
      this.selectedFile = null;
      this.loadDocuments(0);
    });
  }

  retryDocument(document: AIStoredDocument): void {
    if (!this.selectedAgentId) return;
    this.run(this.service.retryDocument(document.id, this.selectedAgentId), () => this.loadDocuments(this.documentOffset));
  }

  removeDocument(document: AIStoredDocument): void {
    if (!window.confirm(this.translations.translate('studio.confirmDeleteDocument'))) return;
    this.run(this.service.deleteDocument(document.id), () => {
      this.documents = this.documents.filter(item => item.id !== document.id);
    });
  }

  newPlayground(): void {
    if (!this.playgroundAgentId) return;
    this.conversationBusy = true;
    this.error = '';
    this.service.createConversation(this.playgroundAgentId).subscribe({
      next: conversation => {
        this.conversation = conversation;
        this.conversationBusy = false;
      },
      error: error => {
        this.setError(error);
        this.conversationBusy = false;
      },
    });
  }

  sendMessage(): void {
    const content = this.messageDraft.trim();
    if (!content || !this.conversation || this.conversationBusy) return;
    this.conversationBusy = true;
    this.error = '';
    this.service.sendMessage(this.conversation.id, content).subscribe({
      next: () => {
        this.messageDraft = '';
        this.service.conversation(this.conversation!.id).subscribe({
          next: conversation => {
            this.conversation = conversation;
            this.conversationBusy = false;
          },
          error: error => {
            this.setError(error);
            this.conversationBusy = false;
          },
        });
      },
      error: error => {
        this.setError(error);
        const body: unknown = error instanceof HttpErrorResponse ? error.error : null;
        if (error instanceof HttpErrorResponse && error.status === 409 && body && typeof body === 'object'
          && (('message' in body && body.message === 'No verified answer in assigned knowledge; human assistance is needed')
            || ('detail' in body && body.detail === 'No verified answer in assigned knowledge; human assistance is needed'))) {
          this.error = 'studio.insufficientKnowledge';
        }
        this.conversationBusy = false;
      },
    });
  }

  closePlayground(): void {
    if (!this.conversation || this.conversationBusy) return;
    const id = this.conversation.id;
    this.conversationBusy = true;
    this.run(this.service.deleteConversation(id), () => {
      this.conversation = null;
      this.conversationBusy = false;
    }, () => this.conversationBusy = false);
  }

  syncEditorSelection(): void {
    const agent = this.selectedAgent;
    if (!agent) return;
    this.editAgent(agent);
  }

  providerName(id: string): string {
    return this.providers.find(provider => provider.id === id)?.name ?? id;
  }

  private loadAgents(): void {
    this.read(this.service.agents(), result => {
      this.agents = result.items;
      this.agentsErrorStatus = null;
      if (!result.items.some(agent => agent.id === this.selectedAgentId)) this.selectedAgentId = result.items[0]?.id ?? '';
      if (!result.items.some(agent => agent.id === this.playgroundAgentId)) this.playgroundAgentId = result.items[0]?.id ?? '';
      this.loadDocuments(0);
    }, status => {
      this.agentsErrorStatus = status;
      this.loadDocuments(0);
    });
  }

  private updateProvider(updated: StudioProvider): void {
    this.providers = this.providers.map(item => item.id === updated.id ? updated : item);
  }

  private read<T>(
    request: import('rxjs').Observable<T>,
    success: (value: T) => void,
    failure?: (status: number) => void,
  ): void {
    this.loadedReads += 1;
    request.subscribe({
      next: success,
      error: error => {
        failure?.(this.statusOf(error));
        if (!failure) this.setError(error);
        this.finishRead();
      },
      complete: () => this.finishRead(),
    });
  }

  private finishRead(): void {
    if (this.loading && this.loadedReads >= 4) this.loading = false;
  }

  private run<T>(
    request: import('rxjs').Observable<T>,
    success: (value: T) => void,
    failure?: (error: unknown) => void,
  ): void {
    this.busy = true;
    this.error = '';
    this.errorStatus = null;
    request.subscribe({
      next: value => success(value),
      error: error => {
        this.setError(error);
        failure?.(error);
        this.busy = false;
      },
      complete: () => this.busy = false,
    });
  }

  private setError(error: unknown): void {
    this.error = 'studio.errors.requestFailed';
    this.errorStatus = this.statusOf(error);
  }

  private statusOf(error: unknown): number {
    return error instanceof HttpErrorResponse ? error.status : 0;
  }

  private parseObject(value: string): Record<string, unknown> {
    const parsed: unknown = JSON.parse(value || '{}');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Expected object');
    return parsed as Record<string, unknown>;
  }

  private syncConfigEditors(config: StudioAgentConfig): void {
    this.trainingJson = JSON.stringify(config.training ?? {}, null, 2);
    this.businessInfoJson = JSON.stringify(config.business_info ?? {}, null, 2);
    this.behaviorJson = JSON.stringify(config.behavior ?? {}, null, 2);
    this.handoverJson = JSON.stringify(config.handover ?? {}, null, 2);
    this.automationPermissionsJson = JSON.stringify(config.automation_permissions ?? {}, null, 2);
  }

  private applyRuntimeControlsFromConfig(config: StudioAgentConfig): void {
    const behavior = config.behavior ?? {};
    const handover = config.handover ?? {};
    this.aiAutoReplyEnabled = behavior['ai_auto_reply_enabled'] !== false;
    this.transferToHumanOnUnsupported = handover['transfer_to_human_when_unanswered'] === true;
    this.handoffEmployeeId = typeof handover['employee_id'] === 'string' ? handover['employee_id'] : '';
    this.handoffFallbackMessage = typeof handover['fallback_message'] === 'string'
      ? handover['fallback_message'] : '';
  }

  private copyConfig(config: StudioAgentConfig): StudioAgentConfig {
    return {
      ...config,
      strict_knowledge: config.strict_knowledge ?? true,
      knowledge_ids: [...(config.knowledge_ids ?? [])],
      document_ids: [...(config.document_ids ?? [])],
      training: { ...(config.training ?? {}) },
      business_info: { ...(config.business_info ?? {}) },
      behavior: { ...(config.behavior ?? {}) },
      handover: { ...(config.handover ?? {}) },
      automation_permissions: { ...(config.automation_permissions ?? {}) },
    };
  }

  private emptyAgent(): StudioAgentInput {
    return {
      name: '',
      active: false,
      config: {
        provider_id: '',
        model: '',
        embedding_model: null,
        embedding_provider_id: null,
        strict_knowledge: true,
        avatar: null,
        personality: '',
        language: '',
        tone: '',
        role: '',
        description: '',
        system_instructions: '',
        knowledge_ids: [],
        document_ids: [],
        training: {},
        business_info: {},
        behavior: {},
        handover: {},
        automation_permissions: {},
      },
    };
  }
}
