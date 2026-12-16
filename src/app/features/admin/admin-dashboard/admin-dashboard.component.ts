import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Store } from '@ngrx/store';
import { Observable, Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import * as WhatsappIntegrationActions from '../../../core/services/whatsapp-integration/ngrx/whatsapp-integration.actions';
import * as AuthActions from '../../../core/services/auth/ngrx/auth.action';
import {
  selectIsSigningUp,
  selectIsConnected,
  selectWhatsappIntegrationError,
  selectSuccessMessage,
} from '../../../core/services/whatsapp-integration/ngrx/whatsapp-integration.selectors';
import { MetaSdkService } from '../../../core/services/meta/meta-sdk.service';
import { ApiService } from '../../../core/api/api.service';
import { Router } from '@angular/router';
import { AdminAuthService } from '../../../core/services/auth/admin-auth.service';
import { UserService } from '../../../core/services/auth/user.service';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin-dashboard.component.html',
  styleUrls: ['./admin-dashboard.component.css']
})
export class AdminDashboardComponent implements OnInit, OnDestroy {
  private static readonly OWNER_PHONE_NORMALIZED = '966501229022';
  private static readonly OWNER_BUSINESS_NAME = 'مؤسسة بوابة البرمجة';
  private static readonly SELECTED_WORKSPACE_KEY = 'superAdminSelectedWorkspaceId';

  isSigningUpWhatsApp$: Observable<boolean>;
  isConnectedWhatsApp$: Observable<boolean>;
  whatsappError$: Observable<any>;
  whatsappSuccessMessage$: Observable<string | null>;
  clients: Array<{
    client_id: string;
    client_number?: number;
    business_name?: string;
    phone_number?: string;
  }> = [];
  selectedClientId: string | null = null;
  clientLoadError: string | null = null;
  creatingClient = false;
  connectingError: string | null = null;
  openingWorkspace = false;
  workspaceOpenError: string | null = null;

  // Expose window for template access
  get isHttpsOrLocalhost(): boolean {
    const hostname = window.location.hostname;
    return window.location.protocol === 'https:' ||
           hostname === 'localhost' ||
           hostname === '127.0.0.1' ||
           hostname === '[::1]';
  }

  private destroy$ = new Subject<void>();

  constructor(
    private store: Store,
    private metaSdkService: MetaSdkService,
    private apiService: ApiService,
    private adminAuthService: AdminAuthService,
    private userService: UserService,
    private router: Router
  ) {
    this.isSigningUpWhatsApp$ = this.store.select(selectIsSigningUp);
    this.isConnectedWhatsApp$ = this.store.select(selectIsConnected);
    this.whatsappError$ = this.store.select(selectWhatsappIntegrationError);
    this.whatsappSuccessMessage$ = this.store.select(selectSuccessMessage);
  }

  ngOnInit(): void {
    // Initialize Meta SDK (only if HTTPS or localhost)
    const isLocalhost = window.location.hostname === 'localhost' ||
                        window.location.hostname === '127.0.0.1' ||
                        window.location.hostname === '[::1]';
    const isHttps = window.location.protocol === 'https:';

    if (isHttps || isLocalhost) {
      this.metaSdkService.init().catch((error: any) => {
        console.error('Failed to initialize Meta SDK:', error);
      });
    }
    this.loadClientWorkspaces();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  connectWhatsApp(connectionType: 'cloud_api' | 'coexistence'): void {
    if (!this.selectedClientId) {
      this.connectingError = 'Select or create a tenant workspace before connecting WhatsApp.';
      return;
    }
    this.connectingError = null;
    // SUPER_ADMIN users do not carry a tenant client_id; backend resolves
    // the effective client context from JWT / existing profile linkage.
    this.store.dispatch(
      WhatsappIntegrationActions.startEmbeddedSignup({
        clientId: this.selectedClientId,
        connectionType,
      })
    );
  }

  openWorkspace(): void {
    if (!this.selectedClientId || this.openingWorkspace) {
      return;
    }
    this.openingWorkspace = true;
    this.workspaceOpenError = null;

    this.adminAuthService.createWorkspaceToken(this.selectedClientId).pipe(
      takeUntil(this.destroy$)
    ).subscribe({
      next: (res) => {
        this.openingWorkspace = false;
        const token = res?.data?.access_token;
        if (!token) {
          this.workspaceOpenError = 'Failed to open workspace session.';
          return;
        }
        localStorage.setItem(
          AdminDashboardComponent.SELECTED_WORKSPACE_KEY,
          this.selectedClientId as string
        );
        this.store.dispatch(AuthActions.loginSuccess({ token }));
        this.userService.loadAndSetUser();
        this.router.navigate(['/dashboard/team-inbox'], { replaceUrl: true });
      },
      error: (err) => {
        this.openingWorkspace = false;
        this.workspaceOpenError = err?.error?.message || 'Failed to open selected workspace.';
      }
    });
  }

  private loadClientWorkspaces(): void {
    this.clientLoadError = null;
    this.apiService.get<any>('v1/admin/permissions/clients').pipe(
      takeUntil(this.destroy$)
    ).subscribe({
      next: (res) => {
        this.clients = res?.data?.items || [];
        this.selectedClientId = this.resolveDefaultWorkspaceId(this.clients);
      },
      error: (err) => {
        this.clientLoadError = err?.error?.message || 'Failed to load tenant workspaces.';
      }
    });
  }

  createClientWorkspace(): void {
    if (this.creatingClient) {
      return;
    }
    this.creatingClient = true;
    this.clientLoadError = null;
    this.apiService.post<any>('v1/admin/permissions/clients', {
      label: 'Created from Super Admin dashboard'
    }).pipe(
      takeUntil(this.destroy$)
    ).subscribe({
      next: (res) => {
        this.creatingClient = false;
        const newClient = res?.data;
        if (newClient?.client_id) {
          this.clients = [newClient, ...this.clients];
          this.selectedClientId = newClient.client_id;
          localStorage.setItem(
            AdminDashboardComponent.SELECTED_WORKSPACE_KEY,
            newClient.client_id
          );
        } else {
          this.loadClientWorkspaces();
        }
      },
      error: (err) => {
        this.creatingClient = false;
        this.clientLoadError = err?.error?.message || 'Failed to create tenant workspace.';
      }
    });
  }

  workspaceLabel(client: {
    client_id: string;
    client_number?: number;
    business_name?: string;
    phone_number?: string;
  }): string {
    const number = client.client_number ? `#${client.client_number}` : client.client_id;
    const name = client.business_name || 'Unconfigured workspace';
    const phone = client.phone_number ? ` • ${client.phone_number}` : '';
    return `${number} • ${name}${phone}`;
  }

  onWorkspaceChange(clientId: string | null): void {
    this.selectedClientId = clientId;
    if (clientId) {
      localStorage.setItem(AdminDashboardComponent.SELECTED_WORKSPACE_KEY, clientId);
    } else {
      localStorage.removeItem(AdminDashboardComponent.SELECTED_WORKSPACE_KEY);
    }
  }

  private resolveDefaultWorkspaceId(
    items: Array<{
      client_id: string;
      client_number?: number;
      business_name?: string;
      phone_number?: string;
    }>
  ): string | null {
    if (!items.length) {
      return null;
    }

    const persisted = localStorage.getItem(AdminDashboardComponent.SELECTED_WORKSPACE_KEY);
    if (persisted && items.some(item => item.client_id === persisted)) {
      return persisted;
    }

    const ownerWorkspace = items.find(item => {
      const normalized = (item.phone_number || '').replace(/\D/g, '');
      const businessName = (item.business_name || '').toLowerCase();
      return (
        normalized === AdminDashboardComponent.OWNER_PHONE_NORMALIZED ||
        businessName.includes(AdminDashboardComponent.OWNER_BUSINESS_NAME.toLowerCase())
      );
    });
    if (ownerWorkspace) {
      return ownerWorkspace.client_id;
    }

    const connectedWorkspace = items.find(item => !!item.phone_number);
    if (connectedWorkspace) {
      return connectedWorkspace.client_id;
    }

    return items[0].client_id;
  }
}

