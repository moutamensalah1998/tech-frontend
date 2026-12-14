import { Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Actions, getEffectsMetadata } from '@ngrx/effects';
import { Action, Store } from '@ngrx/store';
import { Subject, of, throwError } from 'rxjs';
import { AuthService } from '../auth.service';
import { UserService } from '../user.service';
import * as AuthActions from './auth.action';
import { AuthEffects } from './auth.effect';

describe('AuthEffects', () => {
  let actions: Subject<Action>;
  let authService: jasmine.SpyObj<AuthService>;
  let effects: AuthEffects;

  beforeEach(() => {
    actions = new Subject<Action>();
    authService = jasmine.createSpyObj<AuthService>('AuthService', ['login', 'logout', 'refreshToken']);
    const userService = jasmine.createSpyObj<UserService>('UserService', ['loadAndSetUser']);
    const router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    const store = jasmine.createSpyObj<Store>('Store', ['dispatch']);
    effects = new AuthEffects(new Actions(actions), authService, userService, router, store);
  });

  it('reports an unavailable backend without displaying HTML', () => {
    authService.login.and.returnValue(throwError(() => new HttpErrorResponse({
      status: 502,
      error: '<html>Bad Gateway</html>'
    })));
    const results: Action[] = [];
    effects.login$.subscribe(result => results.push(result));

    actions.next(AuthActions.login({ email: 'test@example.com', password: 'password', client_id: '123' }));

    expect(results).toEqual([AuthActions.loginFailure({ error: 'auth.signIn.serviceUnavailable' })]);
  });

  it('reports invalid credentials and malformed success responses separately', () => {
    authService.login.and.returnValues(
      throwError(() => new HttpErrorResponse({ status: 401 })),
      throwError(() => new HttpErrorResponse({ status: 200, error: { error: new SyntaxError(), text: '<html>' } }))
    );
    const results: Action[] = [];
    effects.login$.subscribe(result => results.push(result));
    const credentials = { email: 'test@example.com', password: 'password', client_id: '123' };

    actions.next(AuthActions.login(credentials));
    actions.next(AuthActions.login(credentials));

    expect(results).toEqual([
      AuthActions.loginFailure({ error: 'auth.signIn.invalidCredentials' }),
      AuthActions.loginFailure({ error: 'auth.signIn.invalidResponse' })
    ]);
  });

  it('emits logout results and remains active after a failure', () => {
    const error = new Error('logout failed');
    authService.logout.and.returnValues(throwError(() => error), of({}));
    const results: Action[] = [];
    effects.logout$.subscribe(result => results.push(result));

    actions.next(AuthActions.logout());
    actions.next(AuthActions.logout());

    expect(getEffectsMetadata(effects).logout$?.dispatch).toBeTrue();
    expect(results).toEqual([
      AuthActions.logoutFailure({ error }),
      AuthActions.logoutSuccess()
    ]);
  });

  it('refreshes without writing an access token into a cookie', () => {
    authService.refreshToken.and.returnValue(of({
      success: true,
      data: { access_token: 'access-token', token_type: 'Bearer' }
    }));
    const originalCookies = document.cookie;
    const results: Action[] = [];
    effects.refreshToken$.subscribe(result => results.push(result));

    actions.next(AuthActions.refreshToken());

    expect(results).toEqual([AuthActions.refreshTokenSuccess({ token: 'access-token' })]);
    expect(document.cookie).toBe(originalCookies);
  });
});
