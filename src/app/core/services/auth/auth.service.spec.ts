import { Store } from '@ngrx/store';
import { Subject, of, throwError } from 'rxjs';
import { ApiService } from '../../api/api.service';
import { AuthResponse } from '../../models/auth.types';
import { AuthService } from './auth.service';
import { AuthState } from './ngrx/auth.reducer';

describe('AuthService', () => {
  let api: jasmine.SpyObj<ApiService>;
  let service: AuthService;

  beforeEach(() => {
    api = jasmine.createSpyObj<ApiService>('ApiService', ['post']);
    const store = jasmine.createSpyObj<Store<{ auth: AuthState }>>('Store', ['select']);
    service = new AuthService(api, store);
  });

  it('continues to refresh after multiple successful refreshes', () => {
    const response: AuthResponse = {
      success: true,
      data: { access_token: 'access-token', token_type: 'Bearer' }
    };
    api.post.and.returnValue(of(response));

    for (let i = 0; i < 5; i++) {
      service.refreshToken().subscribe(result => expect(result).toEqual(response));
    }

    expect(api.post).toHaveBeenCalledTimes(5);
    expect(api.post).toHaveBeenCalledWith('v1/auth/refresh', {}, { retries: 0 });
  });

  it('does not retry login requests', () => {
    api.post.and.returnValue(of({ success: false }));
    const credentials = { email: 'test@example.com', password: 'password', client_id: '123' };

    service.login(credentials).subscribe();

    expect(api.post).toHaveBeenCalledWith('v1/auth/login', credentials, { retries: 0 });
  });

  it('allows a later refresh after failed attempts', () => {
    api.post.and.returnValues(
      throwError(() => new Error('unavailable')),
      throwError(() => new Error('unavailable')),
      throwError(() => new Error('unavailable')),
      of({ success: true, data: { access_token: 'new-token', token_type: 'Bearer' } })
    );

    for (let i = 0; i < 3; i++) {
      service.refreshToken().subscribe({ error: () => undefined });
    }
    service.refreshToken().subscribe(result => expect(result.data?.access_token).toBe('new-token'));

    expect(api.post).toHaveBeenCalledTimes(4);
  });

  it('shares one in-flight refresh between concurrent callers', () => {
    const response = new Subject<AuthResponse>();
    api.post.and.returnValue(response);
    const results: AuthResponse[] = [];

    service.refreshToken().subscribe(value => results.push(value));
    service.refreshToken().subscribe(value => results.push(value));
    expect(api.post).toHaveBeenCalledTimes(1);

    response.next({ success: true, data: { access_token: 'access-token', token_type: 'Bearer' } });
    response.complete();
    expect(results.length).toBe(2);
    service.refreshToken().subscribe();
    expect(api.post).toHaveBeenCalledTimes(2);
  });
});
