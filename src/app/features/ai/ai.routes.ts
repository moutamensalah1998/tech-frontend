import { Routes } from '@angular/router';
import { AiConnectionsComponent } from './pages/ai-connections/ai-connections.component';
import { environment } from '../../core/env/environment';

export const aiRoutes: Routes = [
  ...(environment.byokConnectionsEnabled ? [{
    path: 'ai-connections',
    component: AiConnectionsComponent,
  }] : []),
];