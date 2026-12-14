import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AIStudioService } from './ai-studio.service';
import { environment } from '../../../core/env/environment';

describe('AIStudioService', () => {
  let service: AIStudioService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        AIStudioService,
      ],
    });
    service = TestBed.inject(AIStudioService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the documented tenant-scoped providers and agents routes', () => {
    service.providers().subscribe();
    const providers = http.expectOne(`${environment.apiUrl}/v1/ai-studio/providers`);
    expect(providers.request.method).toBe('GET');
    providers.flush({ items: [] });

    service.agents().subscribe();
    const agents = http.expectOne(`${environment.apiUrl}/v1/ai-studio/agents`);
    expect(agents.request.method).toBe('GET');
    agents.flush({ items: [] });
  });

  it('saves versioned agent configuration and sends playground prompts only to Studio', () => {
    const input = {
      name: 'Support agent',
      active: false,
      config: { provider_id: 'provider-id', model: 'model-name', knowledge_ids: [], document_ids: [] },
    };
    service.saveAgent(input).subscribe();
    const create = http.expectOne(`${environment.apiUrl}/v1/ai-studio/agents`);
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual(input);
    create.flush({ id: 'agent-id', ...input, version: 1 });

    service.sendMessage('conversation-id', 'A test prompt').subscribe();
    const message = http.expectOne(
      `${environment.apiUrl}/v1/ai-studio/playground/conversation-id/messages`,
    );
    expect(message.request.method).toBe('POST');
    expect(message.request.body).toEqual({ content: 'A test prompt' });
    message.flush({ role: 'assistant', content: 'Provider response' });
    http.expectNone((request) => request.url.includes('whatsapp'));
  });

  it('loads analytics and activity from the tenant-scoped Studio endpoints', () => {
    service.analytics().subscribe(result => expect(result.agents.active).toBe(1));
    const analytics = http.expectOne(`${environment.apiUrl}/v1/ai-studio/analytics`);
    expect(analytics.request.method).toBe('GET');
    analytics.flush({
      agents: { total: 2, active: 1 },
      providers: { total: 1, verified: 1 },
      playground: {
        conversations: 1, requests: 2, success: 1, failed: 1, processing: 0,
        suppressed: 0, input_tokens: 10, output_tokens: 5,
      },
      documents: { total: 0, by_status: {}, recent_jobs: [] },
    });

    service.activity().subscribe(result => expect(result.items.length).toBe(1));
    const activity = http.expectOne(request =>
      request.url === `${environment.apiUrl}/v1/ai-studio/activity` &&
      request.params.get('limit') === '50',
    );
    expect(activity.request.method).toBe('GET');
    activity.flush({
      items: [{
        kind: 'generation', id: 'request-id', at: '2026-01-01T00:00:00Z',
        status: 'success', provider: 'openai', model: 'model', error_code: null,
      }],
    });
  });

  it('uses Studio knowledge routes and scopes document indexing to an agent', () => {
    service.knowledge().subscribe();
    const knowledge = http.expectOne(`${environment.apiUrl}/v1/ai-studio/knowledge?offset=0&limit=20`);
    expect(knowledge.request.method).toBe('GET');
    knowledge.flush({ items: [], has_more: false });

    const file = new File(['business facts'], 'facts.txt', { type: 'text/plain' });
    service.uploadDocument(file, 'agent-id').subscribe();
    const upload = http.expectOne(`${environment.apiUrl}/v1/ai-studio/documents`);
    expect(upload.request.method).toBe('POST');
    expect(upload.request.headers.get('X-Agent-ID')).toBe('agent-id');
    expect(upload.request.headers.get('X-Document-Name')).toBe('facts.txt');
    upload.flush({ id: 'document-id', status: 'queued' });

    service.retryDocument('document-id', 'agent-id').subscribe();
    const retry = http.expectOne(`${environment.apiUrl}/v1/ai-studio/documents/document-id/index`);
    expect(retry.request.method).toBe('POST');
    expect(retry.request.headers.get('X-Agent-ID')).toBe('agent-id');
    retry.flush({ queued: true });
  });
});
