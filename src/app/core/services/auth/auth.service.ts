import { Injectable } from '@angular/core';
import { Store } from '@ngrx/store';
import { Observable, defer } from 'rxjs';
import { finalize, map, shareReplay, take } from 'rxjs/operators';
import { ApiService } from '../../api/api.service';
import {
  AuthResponse,
  LoginCredentials,
} from '../../models/auth.types';
import { AuthState } from './ngrx/auth.reducer';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private basePath = 'v1/auth';
  private refreshInFlight: Observable<AuthResponse> | null = null;
  constructor(
    private apiService: ApiService,
    private store: Store<{ auth: AuthState }>
  ) { }


  get isAuthenticated$(): Observable<boolean> {
    return this.store.select('auth').pipe(
      map(authState => !!authState.response && !!authState.user)
    );
  }

  get currentUser$(): Observable<any> {
    return this.store.select('auth').pipe(
      map(authState => authState.user)
    );
  }

  get authToken$(): Observable<string | null> {
    return this.store.select('auth').pipe(
      map(authState => authState.response)
    );
  }

  get isLoading$(): Observable<boolean> {
    return this.store.select('auth').pipe(
      map(authState => authState.loading)
    );
  }

  get error$(): Observable<string> {
    return this.store.select('auth').pipe(
      map(authState => authState.error || '')
    );
  }

  get isAuthenticated(): boolean {
    let result = false;
    this.store.select('auth').pipe(take(1)).subscribe(authState => {
      result = !!authState.response && !!authState.user;
    });
    return result;
  }

  get currentUser(): any {
    let result = null;
    this.store.select('auth').pipe(take(1)).subscribe(authState => {
      result = authState.user;
    });
    return result;
  }

  get authToken(): string | null {
    let result = null;
    this.store.select('auth').pipe(take(1)).subscribe(authState => {
      result = authState.response;
    });
    return result;
  }

  getAuthTokenAsync(): Observable<string | null> {
    return this.store.select('auth').pipe(
      map(authState => authState.response),
      take(1)
    );
  }

  login(credentials: LoginCredentials): Observable<AuthResponse> {
    return this.apiService.post<AuthResponse>(`${this.basePath}/login`, credentials, { retries: 0 });
  }

  refreshToken(): Observable<AuthResponse> {
    if (!this.refreshInFlight) {
      this.refreshInFlight = defer(() =>
        this.apiService.post<AuthResponse>(`${this.basePath}/refresh`, {}, { retries: 0 })
      ).pipe(
        finalize(() => this.refreshInFlight = null),
        shareReplay({ bufferSize: 1, refCount: false })
      );
    }
    return this.refreshInFlight;
  }

  logout(): Observable<any> {
    return this.apiService.post(`${this.basePath}/logout`, {});
  }

  changePassword(payload: { current_password: string, new_password: string }): Observable<any> {
    return this.apiService.put(`${this.basePath}/change-password`, payload);
  }
}
