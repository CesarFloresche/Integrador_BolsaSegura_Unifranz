import { Component, computed, inject, signal } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';

type InterfacePage = 'detection' | 'records' | 'training' | 'users';
type AuthState = 'checking' | 'setup' | 'login' | 'authenticated' | 'error';

interface BioScanUser {
  id: number;
  nombre: string;
  correo: string;
  rol: 'administrador' | 'supervisor' | 'operador';
}

interface ManagedUser extends BioScanUser {
  activo: number;
  creado_en: string;
}

interface ApiError {
  error?: string;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

const API_BASE = 'http://127.0.0.1:8000';
const YOLO_API_BASE = 'http://127.0.0.1:5000';

@Component({
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  private readonly sanitizer = inject(DomSanitizer);
  protected readonly authState = signal<AuthState>('checking');
  protected readonly authError = signal('');
  protected readonly activePage = signal<InterfacePage>('detection');
  protected readonly user = signal<BioScanUser | null>(null);
  protected readonly menuCollapsed = signal(false);
  protected readonly mobileMenuOpen = signal(false);
  protected readonly users = signal<ManagedUser[]>([]);
  protected readonly usersError = signal('');
  protected readonly usersLoading = signal(false);
  protected readonly createUserError = signal('');
  protected readonly createUserSuccess = signal('');
  protected readonly loginBusy = signal(false);
  protected readonly createUserBusy = signal(false);
  protected readonly chatOpen = signal(false);
  protected readonly chatModels = signal<string[]>([]);
  protected readonly chatModel = signal('');
  protected readonly chatMessages = signal<ChatMessage[]>([
    {
      role: 'assistant',
      content: 'Hola. Puedo ayudarte con el uso del sistema y la interpretación de sus registros.',
    },
  ]);
  protected readonly chatDraft = signal('');
  protected readonly chatStatus = signal('Conectando con Ollama local…');
  protected readonly chatBusy = signal(false);
  private readonly chatConversation: ChatMessage[] = [];

  private readonly pages: Record<Exclude<InterfacePage, 'users'>, { title: string; url: string }> = {
    detection: {
      title: 'Detección y clasificación',
      url: `${API_BASE}/index.php?section=detection`,
    },
    records: {
      title: 'Registro de inspecciones',
      url: `${API_BASE}/index.php?section=records`,
    },
    training: {
      title: 'Entrenamiento YOLO',
      url: 'http://127.0.0.1:5000/entrenar',
    },
  };

  protected readonly activeUrl = computed(() => {
    const page = this.activePage();
    return page === 'users'
      ? null
      : this.sanitizer.bypassSecurityTrustResourceUrl(this.pages[page].url);
  });
  protected readonly activeTitle = computed(() => {
    const page = this.activePage();
    return page === 'users' ? 'Administración de usuarios' : this.pages[page].title;
  });
  protected readonly initials = computed(() => {
    const name = this.user()?.nombre.trim() || 'BioScan';
    return name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toLocaleUpperCase() || '')
      .join('');
  });

  constructor() {
    void this.checkSession();
  }

  protected async checkSession(): Promise<void> {
    this.authState.set('checking');
    this.authError.set('');
    try {
      const response = await fetch(`${API_BASE}/api/auth/session.php`, {
        credentials: 'include',
      });
      const data = await this.readJson<{ user: BioScanUser | null; setup_required: boolean }>(response);
      if (data.user) {
        this.user.set(data.user);
        this.authState.set('authenticated');
        void this.loadChatModels();
        return;
      }
      this.authState.set(data.setup_required ? 'setup' : 'login');
    } catch (error) {
      this.authState.set('error');
      this.authError.set(this.errorMessage(error));
    }
  }

  protected async login(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    const values = new FormData(form);
    this.loginBusy.set(true);
    this.authError.set('');
    try {
      const response = await fetch(`${API_BASE}/api/auth/login.php`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          correo: values.get('correo'),
          contrasena: values.get('contrasena'),
        }),
      });
      const data = await this.readJson<{ user: BioScanUser }>(response);
      this.user.set(data.user);
      this.authState.set('authenticated');
      void this.loadChatModels();
      form.reset();
    } catch (error) {
      this.authError.set(this.errorMessage(error));
    } finally {
      this.loginBusy.set(false);
    }
  }

  protected async logout(): Promise<void> {
    this.authError.set('');
    try {
      const response = await fetch(`${API_BASE}/api/auth/logout.php`, {
        method: 'POST',
        credentials: 'include',
      });
      await this.readJson(response);
      this.user.set(null);
      this.users.set([]);
      this.activePage.set('detection');
      this.chatOpen.set(false);
      this.chatConversation.length = 0;
      this.chatMessages.set([{
        role: 'assistant',
        content: 'Hola. Puedo ayudarte con el uso del sistema y la interpretación de sus registros.',
      }]);
      this.chatDraft.set('');
      this.authState.set('login');
    } catch (error) {
      this.authError.set(this.errorMessage(error));
    }
  }

  protected selectPage(page: InterfacePage): void {
    if (page === 'users' && this.user()?.rol !== 'administrador') return;
    this.activePage.set(page);
    this.mobileMenuOpen.set(false);
    if (page === 'users') void this.loadUsers();
  }

  protected toggleMenu(): void {
    this.menuCollapsed.update((collapsed) => !collapsed);
  }

  protected toggleMobileMenu(): void {
    this.mobileMenuOpen.update((open) => !open);
  }

  protected toggleChatbot(): void {
    this.chatOpen.update((open) => !open);
  }

  protected closeChatbot(): void {
    this.chatOpen.set(false);
  }

  protected setChatDraft(event: Event): void {
    this.chatDraft.set((event.target as HTMLInputElement).value);
  }

  protected setChatModel(event: Event): void {
    this.chatModel.set((event.target as HTMLSelectElement).value);
  }

  protected async sendChatMessage(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const content = this.chatDraft().trim();
    const model = this.chatModel();
    if (!content || !model || this.chatBusy()) return;

    const userMessage: ChatMessage = { role: 'user', content };
    this.chatConversation.push(userMessage);
    this.chatMessages.update((messages) => [...messages, userMessage]);
    this.chatDraft.set('');
    this.chatBusy.set(true);
    this.chatStatus.set('BioScan AI está respondiendo…');
    try {
      const response = await fetch(`${YOLO_API_BASE}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, messages: this.chatConversation.slice(-12) }),
      });
      const data = await this.readJson<{
        response: string;
        model: string;
        database_context: 'available' | 'unavailable';
      }>(response);
      const assistantMessage: ChatMessage = { role: 'assistant', content: data.response };
      this.chatConversation.push(assistantMessage);
      this.chatMessages.update((messages) => [...messages, assistantMessage]);
      this.chatStatus.set(data.database_context === 'available'
        ? `Responde con ${data.model} y consultó el historial actual de MySQL.`
        : `Responde con ${data.model}; MySQL no estuvo disponible, así que no consultó registros.`);
    } catch (error) {
      this.chatStatus.set(`No se pudo consultar Ollama: ${this.errorMessage(error)}`);
    } finally {
      this.chatBusy.set(false);
    }
  }

  protected async loadUsers(): Promise<void> {
    this.usersLoading.set(true);
    this.usersError.set('');
    try {
      const response = await fetch(`${API_BASE}/api/auth/users.php`, {
        credentials: 'include',
      });
      const data = await this.readJson<{ users: ManagedUser[] }>(response);
      this.users.set(data.users);
    } catch (error) {
      this.usersError.set(this.errorMessage(error));
    } finally {
      this.usersLoading.set(false);
    }
  }

  protected async createUser(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    const values = new FormData(form);
    this.createUserBusy.set(true);
    this.createUserError.set('');
    this.createUserSuccess.set('');
    try {
      const response = await fetch(`${API_BASE}/api/auth/users.php`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nombre: values.get('nombre'),
          correo: values.get('correo'),
          rol: values.get('rol'),
          contrasena: values.get('contrasena'),
        }),
      });
      await this.readJson(response);
      form.reset();
      this.createUserSuccess.set('Cuenta creada correctamente.');
      await this.loadUsers();
    } catch (error) {
      this.createUserError.set(this.errorMessage(error));
    } finally {
      this.createUserBusy.set(false);
    }
  }

  protected roleName(role: BioScanUser['rol']): string {
    return {
      administrador: 'Administrador',
      supervisor: 'Supervisor',
      operador: 'Operador',
    }[role];
  }

  private async loadChatModels(): Promise<void> {
    try {
      const response = await fetch(`${YOLO_API_BASE}/ollama/models`);
      const data = await this.readJson<{ models: string[] }>(response);
      this.chatModels.set(data.models);
      this.chatModel.set(data.models[0] || '');
      this.chatStatus.set(data.models.length
        ? 'Conectado a Ollama en este equipo; los mensajes permanecen locales.'
        : 'Ollama está activo, pero no hay modelos descargados.');
    } catch (error) {
      this.chatModels.set([]);
      this.chatModel.set('');
      this.chatStatus.set(`Ollama no está disponible: ${this.errorMessage(error)}`);
    }
  }

  private async readJson<T = Record<string, never>>(response: Response): Promise<T> {
    const data = (await response.json()) as T & ApiError;
    if (!response.ok) {
      throw new Error(data.error || `Error HTTP ${response.status}`);
    }
    return data;
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : 'Ocurrió un error inesperado.';
  }
}
