import { HttpErrorResponse } from '@angular/common/http';
import { NEVER, Subject, of, throwError } from 'rxjs';
import { TranslationService } from '../../../../core/services/translation/translation.service';
import { AIKnowledge, AIStudioService, StudioProvider } from '../../services/ai-studio.service';
import { AIStudioComponent } from './ai-studio.component';

describe('AIStudioComponent agent saving', () => {
  let component: AIStudioComponent;
  let service: jasmine.SpyObj<AIStudioService>;

  beforeEach(() => {
    service = jasmine.createSpyObj<AIStudioService>('AIStudioService', ['saveAgent']);
    service.saveAgent.and.returnValue(NEVER);
    const translations = jasmine.createSpyObj<TranslationService>('TranslationService', ['translate']);
    component = new AIStudioComponent(service, translations);
    component.agentDraft.name = 'Agent';
    component.agentDraft.config.provider_id = 'provider-id';
    component.agentDraft.config.model = 'gemini-model';
  });

  describe('AIStudioComponent strict knowledge errors', () => {
    it('explains that no handoff occurred and preserves the message', () => {
      const service = jasmine.createSpyObj<AIStudioService>('AIStudioService', ['sendMessage']);
      service.sendMessage.and.returnValue(throwError(() => new HttpErrorResponse({
        status: 409, error: { detail: 'No verified answer in assigned knowledge; human assistance is needed' },
      })));
      const component = new AIStudioComponent(service, jasmine.createSpyObj<TranslationService>('TranslationService', ['translate']));
      component.conversation = { id: 'conversation', agent_id: 'agent', messages: [] };
      component.messageDraft = 'Unsupported question';
      component.sendMessage();
      expect(component.error).toBe('studio.insufficientKnowledge');
      expect(component.messageDraft).toBe('Unsupported question');
      expect(component.conversationBusy).toBeFalse();
    });
  });

  describe('AIStudioComponent knowledge saving', () => {
    let component: AIStudioComponent;
    let service: jasmine.SpyObj<AIStudioService>;

    beforeEach(() => {
      service = jasmine.createSpyObj<AIStudioService>('AIStudioService', ['saveKnowledge', 'knowledge']);
      service.knowledge.and.returnValue(of({ items: [], has_more: false }));
      component = new AIStudioComponent(service, jasmine.createSpyObj<TranslationService>('TranslationService', ['translate']));
    });

    describe('AIStudioComponent provider saving', () => {
      let component: AIStudioComponent;
      let service: jasmine.SpyObj<AIStudioService>;

      beforeEach(() => {
        service = jasmine.createSpyObj<AIStudioService>('AIStudioService', ['saveProvider']);
        component = new AIStudioComponent(service, jasmine.createSpyObj<TranslationService>('TranslationService', ['translate']));
      });

      it('explains missing fields without submitting', () => {
        component.saveProvider();
        expect(component.providerFormError).toBe('studio.providerNameRequired');
        component.providerDraft.name = 'Provider';
        component.saveProvider();
        expect(component.providerFormError).toBe('studio.providerKeyRequired');
        expect(service.saveProvider).not.toHaveBeenCalled();
      });

      it('preserves the entered key on failure and clears it only on success', () => {
        const response = new Subject<StudioProvider>();
        service.saveProvider.and.returnValue(response);
        component.providerDraft.name = 'Provider';
        component.providerDraft.key = 'test-key';
        component.saveProvider();
        component.saveProvider();
        expect(service.saveProvider).toHaveBeenCalledTimes(1);
        expect(component.providerSuccess).toBe('');
        response.error(new HttpErrorResponse({ status: 503 }));
        expect(component.providerDraft.key).toBe('test-key');
        expect(component.providerFormError).toBe('studio.providerSaveFailed');

        service.saveProvider.and.returnValue(of({
          id: 'id', name: 'Provider', provider: 'gemini', key_mask: '***', verified: false, created_at: '',
        }));
        component.saveProvider();
        expect(component.providerDraft.key).toBe('');
        expect(component.providerSuccess).toBe('studio.providerSaved');
      });
    });

    it('explains which required field is missing without submitting', () => {
      component.saveKnowledge();
      expect(component.knowledgeFormError).toBe('studio.knowledgeTitleRequired');
      component.knowledgeTitle = 'Title';
      component.saveKnowledge();
      expect(component.knowledgeFormError).toBe('studio.knowledgeContentRequired');
      expect(service.saveKnowledge).not.toHaveBeenCalled();
    });

    it('confirms only after success, prevents duplicates, and refreshes the list', () => {
      const response = new Subject<AIKnowledge>();
      service.saveKnowledge.and.returnValue(response);
      component.knowledgeTitle = 'Title';
      component.knowledgeContent = 'Content';
      component.saveKnowledge();
      component.saveKnowledge();
      expect(service.saveKnowledge).toHaveBeenCalledTimes(1);
      expect(component.busy).toBeTrue();
      expect(component.knowledgeSuccess).toBe('');
      response.next({ id: 'id', kind: 'text', title: 'Title', content: 'Content' });
      response.complete();
      expect(component.busy).toBeFalse();
      expect(component.knowledgeSuccess).toBe('studio.knowledgeSaved');
      expect(component.knowledgeTitle).toBe('');
      expect(service.knowledge).toHaveBeenCalledWith(0);
    });

    it('preserves the form and reports a failed request', () => {
      service.saveKnowledge.and.returnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
      component.knowledgeTitle = 'Title';
      component.knowledgeContent = 'Content';
      component.saveKnowledge();
      expect(component.knowledgeFormError).toBe('studio.knowledgeSaveFailed');
      expect(component.knowledgeSuccess).toBe('');
      expect(component.knowledgeTitle).toBe('Title');
      expect(component.knowledgeContent).toBe('Content');
      expect(component.busy).toBeFalse();
    });

    it('shows a localized field error for backend validation failures', () => {
      service.saveKnowledge.and.returnValue(throwError(() => new HttpErrorResponse({
        status: 422, error: { message: 'Title must contain 1 to 200 characters' },
      })));
      component.knowledgeTitle = 'Title';
      component.knowledgeContent = 'Content';
      component.saveKnowledge();
      expect(component.knowledgeFormError).toBe('studio.knowledgeTitleInvalid');
      expect(component.error).toBe('');
      expect(component.knowledgeTitle).toBe('Title');
    });
  });

  it('sends cleared optional fields as null without mutating the draft', () => {
    component.agentDraft.config.embedding_model = '';
    component.agentDraft.config.avatar = '';

    component.saveAgent();

    const input = service.saveAgent.calls.mostRecent().args[0];
    expect(input.config.embedding_model).toBeNull();
    expect(input.config.avatar).toBeNull();
    expect(component.agentDraft.config.embedding_model).toBe('');
  });

  it('preserves configured optional fields', () => {
    component.agentDraft.config.embedding_model = 'gemini-embedding-model';
    component.agentDraft.config.embedding_provider_id = 'embedding-provider';
    component.agentDraft.config.avatar = 'robot-1';
    component.aiAutoReplyEnabled = false;
    component.transferToHumanOnUnsupported = true;
    component.handoffEmployeeId = 'employee-id';
    component.handoffFallbackMessage = 'Fallback';

    component.saveAgent();

    const input = service.saveAgent.calls.mostRecent().args[0];
    expect(input.config.embedding_model).toBe('gemini-embedding-model');
    expect(input.config.embedding_provider_id).toBe('embedding-provider');
    expect(input.config.avatar).toBe('robot-1');
    expect(input.config.behavior?.['ai_auto_reply_enabled']).toBeFalse();
    expect(input.config.handover?.['transfer_to_human_when_unanswered']).toBeTrue();
    expect(input.config.handover?.['employee_id']).toBe('employee-id');
    expect(input.config.handover?.['fallback_message']).toBe('Fallback');
  });

  it('does not save an embedding model against an unsupported connection', () => {
    component.providers = [{ id: 'provider-id', name: 'Claude', provider: 'anthropic', key_mask: '****', verified: true, created_at: '' }];
    component.providerOptions = [{
      id: 'anthropic', label: 'Anthropic', chat: true, embeddings: false, streaming: false, automatic_retries: false,
    }];
    component.agentDraft.config.embedding_model = 'model';
    component.saveAgent();
    expect(service.saveAgent).not.toHaveBeenCalled();
    expect(component.error).toBe('studio.embeddingUnsupported');
  });

  it('shows an agent-specific validation error for HTTP 422', () => {
    service.saveAgent.and.returnValue(throwError(() => new HttpErrorResponse({ status: 422 })));

    component.saveAgent();

    expect(component.error).toBe('studio.errors.invalidAgent');
    expect(component.errorStatus).toBe(422);
  });
});
