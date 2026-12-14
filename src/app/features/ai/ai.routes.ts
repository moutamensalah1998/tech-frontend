import { Routes } from '@angular/router';

export const aiRoutes: Routes = [
  {
    path: 'ai-studio',
    loadComponent: () => import('./pages/ai-studio/ai-studio.component').then(m => m.AIStudioComponent),
  },
  { path: 'ai-connections', redirectTo: 'ai-studio', pathMatch: 'full' },
];