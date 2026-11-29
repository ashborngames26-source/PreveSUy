import { Routes } from '@angular/router';
import { AdminComponent } from './admin';
import { AuthComponent } from './auth';

export const routes: Routes = [
	{ path: '', pathMatch: 'full', children: [] },
	{ path: 'auth', redirectTo: 'login', pathMatch: 'full' },
	{ path: 'login', component: AuthComponent },
	{ path: 'register', component: AuthComponent },
	{ path: 'admin', component: AdminComponent },
	{ path: '**', redirectTo: '' },
];
