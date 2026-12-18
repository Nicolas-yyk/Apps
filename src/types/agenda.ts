export type AppointmentStatus = 'pendente' | 'agendado' | 'concluido' | 'cancelado';

export interface Appointment {
  id: string;
  nome: string;
  tel: string;
  srv: string;
  end: string;
  data: string;
  hora: string;
  status: AppointmentStatus;
  obs: string;
}

export const STATUS_OPTIONS: ReadonlyArray<{
  key: AppointmentStatus;
  label: string;
  activeClass: string;
  buttonClass: string;
}> = [
  {
    key: 'pendente',
    label: 'Pendente',
    activeClass: 'bg-amber-600 text-white border-amber-600',
    buttonClass: 'bg-amber-600 hover:bg-amber-700 text-white',
  },
  {
    key: 'agendado',
    label: 'Agendado',
    activeClass: 'bg-[#1f5fd6] text-white border-[#1f5fd6]',
    buttonClass: 'bg-[#1f5fd6] hover:bg-[#1950b8] text-white',
  },
  {
    key: 'concluido',
    label: 'Concluído',
    activeClass: 'bg-emerald-600 text-white border-emerald-600',
    buttonClass: 'bg-emerald-600 hover:bg-emerald-700 text-white',
  },
  {
    key: 'cancelado',
    label: 'Cancelado',
    activeClass: 'bg-rose-600 text-white border-rose-600',
    buttonClass: 'bg-rose-600 hover:bg-rose-700 text-white',
  },
];

export const SERVICE_TYPES: ReadonlyArray<string> = [
  'Portão eletrônico',
  'Cerca elétrica',
  'Câmeras',
  'Alarme',
  'Interfone',
  'Outro',
];

export const STORAGE_KEY = 'agenda-tecnica-v1';

export function getStatusMeta(status: AppointmentStatus) {
  return STATUS_OPTIONS.find((item) => item.key === status) ?? STATUS_OPTIONS[0];
}

export function getNextStatus(current: AppointmentStatus): AppointmentStatus {
  const keys = STATUS_OPTIONS.map((item) => item.key);
  const idx = keys.indexOf(current);
  return keys[(idx + 1) % keys.length];
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

export function formatDayLabel(dateStr: string): string {
  if (!dateStr) return 'Sem data';
  const parsed = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  const formatted = parsed.toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
  });
  return dateStr === getTodayIsoDate() ? `Hoje · ${formatted}` : formatted;
}

export function digitsOnly(value: string): string {
  return String(value || '').replace(/\D/g, '');
}

export function buildWhatsAppUrl(phone: string): string | null {
  const clean = digitsOnly(phone).replace(/^55/, '');
  return clean ? `https://wa.me/55${clean}` : null;
}

export function buildMapsUrl(address: string): string | null {
  const trimmed = address.trim();
  return trimmed
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(trimmed)}`
    : null;
}

export function loadAppointments(): Appointment[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveAppointments(items: Appointment[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function createAppointmentId(): string {
  return `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function buildBackupPayload(items: Appointment[]): Appointment[] {
  return items;
}

export function parseBackupImport(rawJson: string): Appointment[] {
  const parsed = JSON.parse(rawJson);
  if (Array.isArray(parsed)) {
    return parsed.filter(
      (item): item is Appointment =>
        Boolean(item && typeof item === 'object' && typeof item.id === 'string' && typeof item.nome === 'string')
    );
  }
  if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { items?: unknown }).items)) {
    return ((parsed as { items: unknown[] }).items).filter(
      (item): item is Appointment =>
        Boolean(
          item &&
            typeof item === 'object' &&
            typeof (item as Appointment).id === 'string' &&
            typeof (item as Appointment).nome === 'string'
        )
    );
  }
  return [];
}
