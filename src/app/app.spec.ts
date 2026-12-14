import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, vi } from 'vitest';
import { App } from './app';

describe('App', () => {
  const adminUser = {
    id: 1,
    nombre: 'Admin BioScan',
    correo: 'admin@bioscan.local',
    rol: 'administrador',
  };

  beforeEach(async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ user: adminUser, setup_required: false }),
      }),
    );
    await TestBed.configureTestingModule({
      imports: [App],
    })
      .compileComponents();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should show the protected sidebar after loading the saved session', async () => {
    const fixture = TestBed.createComponent(App);
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.side-navigation')?.textContent).toContain('Detección y clasificación');
    expect(compiled.querySelector('.side-navigation')?.textContent).toContain('Registro');
    expect(compiled.querySelector('.side-navigation')?.textContent).not.toContain('Simulador');
    expect(compiled.querySelector('.side-navigation')?.textContent).toContain('Usuarios');
    expect(compiled.querySelector('iframe')?.getAttribute('title')).toBe('Detección y clasificación');
    expect(compiled.querySelector('iframe')?.getAttribute('src')).toContain('section=detection');
    expect(compiled.querySelector('.chatbot-toggle')?.textContent).toContain('Chatbot BioScan');

    const recordsButton = Array.from(compiled.querySelectorAll<HTMLButtonElement>('.side-navigation button'))
      .find((button) => button.textContent?.includes('Registro'));
    recordsButton?.click();
    fixture.detectChanges();
    expect(compiled.querySelector('iframe')?.getAttribute('title')).toBe('Registro de inspecciones');
    expect(compiled.querySelector('iframe')?.getAttribute('src')).toContain('section=records');

    compiled.querySelector<HTMLButtonElement>('.chatbot-toggle')?.click();
    fixture.detectChanges();
    expect(compiled.querySelector('.chatbot-panel')).toBeTruthy();
  });

  it('should show administrator setup instructions before the first account exists', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ user: null, setup_required: true }),
      }),
    );
    const fixture = TestBed.createComponent(App);
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('npm run create-admin');
  });
});
