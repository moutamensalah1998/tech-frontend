import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Store } from '@ngrx/store';
import { Observable, Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import * as WhatsappIntegrationActions from '../../../core/services/whatsapp-integration/ngrx/whatsapp-integration.actions';
import {
  selectIsSigningUp,
  selectIsConnected,
  selectWhatsappIntegrationError,
  selectSuccessMessage,
} from '../../../core/services/whatsapp-integration/ngrx/whatsapp-integration.selectors';
import { MetaSdkService } from '../../../core/services/meta/meta-sdk.service';
import { ApiService } from '../../../core/api/api.service';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin-dashboard.component.html',
  styleUrls: ['./admin-dashboard.component.css']
})
export class AdminDashboardComponent implements OnInit, OnDestroy {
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
    private apiService: ApiService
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

  private loadClientWorkspaces(): void {
    this.clientLoadError = null;
    this.apiService.get<any>('v1/admin/permissions/clients').pipe(
      takeUntil(this.destroy$)
    ).subscribe({
      next: (res) => {
        this.clients = res?.data?.items || [];
        if (!this.selectedClientId && this.clients.length > 0) {
          this.selectedClientId = this.clients[0].client_id;
        }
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
}

