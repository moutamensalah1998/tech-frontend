import { HttpErrorResponse, HttpHandler, HttpRequest } from '@angular/common/http';
import { Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { of, throwError } from 'rxjs';
import { AdminAuthService } from '../services/auth/admin-auth.service';
import * as AuthActions from '../services/auth/ngrx/auth.action';
import { AuthService } from '../services/auth/auth.service';
import { AuthInterceptor } from './interceptor.service';

describe('AuthInterceptor session refresh', () => {
  let auth: jasmine.SpyObj<AuthService>;
  let store: jasmine.SpyObj<Store>;
  let router: jasmine.SpyObj<Router>;
  let handler: jasmine.SpyObj<HttpHandler>;
  let interceptor: AuthInterceptor;

  beforeEach(() => {
    auth = jasmine.createSpyObj<AuthService>('AuthService', ['getAuthTokenAsync', 'refreshToken']);
    auth.getAuthTokenAsync.and.returnValue(of('expired-token'));
    store = jasmine.createSpyObj<Store>('Store', ['dispatch']);
    router = jasmine.createSpyObj<Router>('Router', ['navigate'], { url: '/dashboard' });
    handler = jasmine.createSpyObj<HttpHandler>('HttpHandler', ['handle']);
    interceptor = new AuthInterceptor(store, auth, {} as AdminAuthService, router);
  });

  it('does not log out or revoke the session when refresh is rate limited', () => {
    handler.handle.and.returnValue(throwError(() => new HttpErrorResponse({ status: 401 })));
    auth.refreshToken.and.returnValue(throwError(() => new HttpErrorResponse({ status: 429 })));
    let status = 0;

    interceptor.intercept(new HttpRequest('GET', '/v1/user/'), handler)
      .subscribe({ error: error => status = error.status });

    expect(status).toBe(429);
    expect(store.dispatch).not.toHaveBeenCalledWith(AuthActions.logout());
    expect(store.dispatch).not.toHaveBeenCalledWith(AuthActions.sessionExpired());
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('clears local state without sending logout when the refresh token is invalid', () => {
    handler.handle.and.returnValue(throwError(() => new HttpErrorResponse({ status: 401 })));
    auth.refreshToken.and.returnValue(throwError(() => new HttpErrorResponse({ status: 400 })));

    interceptor.intercept(new HttpRequest('GET', '/v1/user/'), handler)
      .subscribe({ error: () => undefined });

    expect(store.dispatch).toHaveBeenCalledWith(AuthActions.sessionExpired());
    expect(store.dispatch).not.toHaveBeenCalledWith(AuthActions.logout());
    expect(router.navigate).toHaveBeenCalled();
  });

  it('does not log out when the retried request fails with a server error', () => {
    handler.handle.and.returnValues(
      throwError(() => new HttpErrorResponse({ status: 401 })),
      throwError(() => new HttpErrorResponse({ status: 503 })),
    );
    auth.refreshToken.and.returnValue(of({
      success: true,
      data: { access_token: 'fresh-token', token_type: 'Bearer' },
    }));

    interceptor.intercept(new HttpRequest('GET', '/v1/user/'), handler)
      .subscribe({ error: () => undefined });

    expect(store.dispatch).toHaveBeenCalledWith(AuthActions.refreshTokenSuccess({ token: 'fresh-token' }));
    expect(store.dispatch).not.toHaveBeenCalledWith(AuthActions.sessionExpired());
    expect(router.navigate).not.toHaveBeenCalled();
  });
});
