import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { defer, throwError } from 'rxjs';
import { ApiService } from './api.service';

describe('ApiService', () => {
  it('does not retry a POST when retries are disabled', () => {
    let attempts = 0;
    const http = jasmine.createSpyObj<HttpClient>('HttpClient', ['post']);
    http.post.and.returnValue(defer(() => {
      attempts++;
      return throwError(() => new HttpErrorResponse({ status: 502, error: '<html>Bad Gateway</html>' }));
    }));
    const service = new ApiService(http);

    service.post('v1/auth/login', {}, { retries: 0 }).subscribe({ error: () => undefined });

    expect(attempts).toBe(1);
  });
});
