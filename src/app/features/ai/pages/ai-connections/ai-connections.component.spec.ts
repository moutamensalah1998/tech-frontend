import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { TranslationService } from '../../../../core/services/translation/translation.service';
import { AIConnection, AIConnectionService } from '../../services/ai-connection.service';
import { AiConnectionsComponent } from './ai-connections.component';

describe('AiConnectionsComponent', () => {
  let service: jasmine.SpyObj<AIConnectionService>;
  let component: AiConnectionsComponent;
  const connection: AIConnection = {
    provider: 'openai', model: 'model', instructions: '', key_mask: '****1234',
    verified: false, enabled: false, last_error: null, last_verified_at: null,
  };

  beforeEach(() => {
    service = jasmine.createSpyObj<AIConnectionService>('AIConnectionService', [
      'get', 'save', 'test', 'preview', 'models', 'setModel', 'setInstructions', 'setEnabled', 'disconnect', 'usage',
      'knowledge', 'createKnowledge', 'updateKnowledge', 'deleteKnowledge',
    ]);
    const translations = jasmine.createSpyObj<TranslationService>('TranslationService', ['translate']);
    component = new AiConnectionsComponent(service, translations);
  });

  describe('AiConnectionsComponent layout', () => {
    it('keeps the bottom of the page reachable in the dashboard', async () => {
      const service = jasmine.createSpyObj<AIConnectionService>('AIConnectionService', ['get']);
      service.get.and.returnValue(of(null));
      const translations = {
        translate: (key: string) => key,
        getCurrentLang: () => of('en'),
        getTranslationsLoaded$: () => of('en'),
      };
      await TestBed.configureTestingModule({
        imports: [AiConnectionsComponent],
        providers: [
          { provide: AIConnectionService, useValue: service },
          { provide: TranslationService, useValue: translations },
        ],
      }).compileComponents();
      const fixture = TestBed.createComponent(AiConnectionsComponent);
      const container = document.createElement('div');
      const desktop = window.matchMedia('(min-width: 768px)').matches;
      container.style.cssText = desktop
        ? 'height: 300px; width: 100%; overflow: hidden'
        : 'width: 100%; overflow: visible';
      document.body.appendChild(container);
      container.appendChild(fixture.nativeElement);
      try {
        fixture.detectChanges();
        const host: HTMLElement = fixture.nativeElement;
        const lastCard: HTMLElement = host.querySelector('.card:last-child')!;
        if (desktop) {
          expect(getComputedStyle(host).overflowY).toBe('auto');
          expect(host.scrollHeight).toBeGreaterThan(host.clientHeight);
          host.scrollTop = host.scrollHeight;
          expect(host.scrollTop).toBeGreaterThan(0);
        } else {
          expect(getComputedStyle(host).overflowY).toBe('visible');
          expect(host.scrollHeight).toBe(host.clientHeight);
        }
        expect(host.scrollWidth).toBeLessThanOrEqual(host.clientWidth + 1);
        expect(lastCard.getBoundingClientRect().bottom).toBeLessThanOrEqual(host.getBoundingClientRect().bottom + 1);
      } finally {
        fixture.destroy();
        container.remove();
      }
    });
  });

  it('clears the key immediately and shows the saved masked connection', () => {
    const result = new Subject<AIConnection>();
    service.save.and.returnValue(result);
    component.model = 'model';
    component.key = 'customer-private-key';
    component.save();
    expect(component.key).toBe('');
    expect(component.busy).toBeTrue();
    result.next(connection);
    result.complete();
    expect(component.connection?.key_mask).toBe('****1234');
    expect(component.busy).toBeFalse();
  });

  it('refreshes connection state after a failed test and keeps the error visible', () => {
    service.test.and.returnValue(throwError(() => new HttpErrorResponse({ status: 422 })));
    service.get.and.returnValue(of({ ...connection, last_error: 'authentication' }));
    component.test();
    expect(component.connection?.last_error).toBe('authentication');
    expect(component.error).toBe('byokConnections.requestFailed');
    expect(component.busy).toBeFalse();
  });

  it('hides potentially stale state if refreshing after a failed test also fails', () => {
    service.test.and.returnValue(throwError(() => new HttpErrorResponse({ status: 422 })));
    service.get.and.returnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    component.loaded = true;
    component.test();
    expect(component.loaded).toBeFalse();
    expect(component.error).toBe('byokConnections.requestFailed');
  });

  it('clears a saved knowledge form even if reloading the list fails', () => {
    service.createKnowledge.and.returnValue(of({ id: 'item', kind: 'text', title: 'Title', content: 'Content' }));
    service.knowledge.and.returnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    component.knowledgeTitle = 'Title';
    component.knowledgeContent = 'Content';
    component.saveKnowledge();
    expect(component.knowledgeTitle).toBe('');
    expect(component.knowledgeContent).toBe('');
    expect(component.error).toBe('byokConnections.requestFailed');
  });

  it('displays the provider preview without sending a WhatsApp message', () => {
    service.preview.and.returnValue(of({ text: 'Assistant answer', request_id: 'request' }));
    component.previewPrompt = 'Customer question';
    component.generatePreview();
    expect(service.preview).toHaveBeenCalledOnceWith('Customer question');
    expect(component.previewResult).toBe('Assistant answer');
  });

  it('displays a safe provider error instead of a generic failure', () => {
    service.preview.and.returnValue(throwError(() => new HttpErrorResponse({
      status: 422, error: { message: 'Provider error: authentication' },
    })));
    component.previewPrompt = 'Question';
    component.generatePreview();
    expect(component.error).toBe('byokConnections.providerErrors.authentication');
  });
});
