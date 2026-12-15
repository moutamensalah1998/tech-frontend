import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TranslationService } from './translation.service';

describe('TranslationService', () => {
  it('revalidates cached translation files', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const service = TestBed.inject(TranslationService);
    const http = TestBed.inject(HttpTestingController);
    const request = http.expectOne(`/assets/i18n/${service.getCurrentLangSync()}.json`);
    expect(request.request.headers.get('Cache-Control')).toBe('no-cache');
    request.flush({ studio: { title: 'AI Studio' } });
    expect(service.translate('studio.title')).toBe('AI Studio');
    http.verify();
  });
});
