import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DataService } from './data.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  selector: 'app-auth',
  styleUrl: './auth.scss',
  templateUrl: './auth.html',
})
export class AuthComponent {
  private readonly dataService = inject(DataService);
  private readonly router = inject(Router);
  protected mode = signal<'login' | 'register'>('login');
  protected username = '';
  protected password = '';
  protected displayName = '';
  protected message = signal('');
  protected error = signal('');

  constructor() {
    this.mode.set(this.router.url.startsWith('/register') ? 'register' : 'login');
  }

  protected submit(): void {
    this.message.set(''); this.error.set('');
    if (this.mode() === 'register') {
      this.dataService.register(this.username, this.password, this.displayName).subscribe({ next: (response) => { this.message.set(response.message); this.mode.set('login'); }, error: (error: { error?: { message?: string } }) => this.error.set(error.error?.message ?? 'No se pudo completar el registro.') });
      return;
    }
    this.dataService.login(this.username, this.password).subscribe({ next: (response) => { localStorage.setItem('prevesuy_token', response.token); localStorage.setItem('prevesuy_user', JSON.stringify(response.user)); this.router.navigateByUrl('/admin'); }, error: (error: { error?: { message?: string } }) => this.error.set(error.error?.message ?? 'No se pudo iniciar sesión.') });
  }
}
