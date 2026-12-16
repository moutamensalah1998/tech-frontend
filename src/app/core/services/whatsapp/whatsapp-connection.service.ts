import { Injectable } from '@angular/core';
import { ApiService } from '../../api/api.service';
import { environment } from '../../env/environment';
import { Observable } from 'rxjs';

export interface ExchangeTokenResponse {
  success: boolean;
  message?: string;
  waba_id?: string;
  phone_number_id?: string;
  business_phone_number?: string;
  business_name?: string;
  token?: string;
}

@Injectable({
  providedIn: 'root'
})
export class WhatsAppConnectionService {
  private readonly configId = environment.meta.configId;
  private readonly coexistenceConfigId = environment.meta.coexistenceConfigId || environment.meta.configId;

  constructor(private apiService: ApiService) {}

  getConfigId(): string {
    return this.configId;
  }

  getCoexistenceConfigId(): string {
    return this.coexistenceConfigId;
  }

  /**
   * Exchange the authorization code with the backend.
   * The backend will handle token exchange with Meta and save
   * the WABA connection to the currently authenticated customer account.
   *
   * @param code The authorization code from Meta Embedded Signup
   * @param options Optional coexistence flag and session-info IDs (waba_id /
   *   phone_number_id) reported by the Embedded Signup postMessage event.
   */
  exchangeToken(
    code: string,
    options?: { coexistence?: boolean; waba_id?: string | null; phone_number_id?: string | null }
  ): Observable<ExchangeTokenResponse> {
    const url = 'v1/embedded-signup/exchange-token';
    const body: Record<string, unknown> = {
      code: code
    };
    if (typeof options?.coexistence === 'boolean') {
      body['coexistence'] = options.coexistence;
    }
    if (options?.waba_id) {
      body['waba_id'] = options.waba_id;
    }
    if (options?.phone_number_id) {
      body['phone_number_id'] = options.phone_number_id;
    }
    return this.apiService.post<ExchangeTokenResponse>(url, body, { isJson: true, retries: 0 });
  }
}