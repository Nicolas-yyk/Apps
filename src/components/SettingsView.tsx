import React, { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  Bell,
  BellOff,
  BellRing,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  ImagePlus,
  LayoutList,
  LogOut,
  Moon,
  Send,
  Smartphone,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  loadPreferredReminderTime,
  savePreferredReminderTime,
  type NotificationSettingsState,
} from '../services/notifications';
import {
  Appointment,
  buildBackupPayload,
  getTodayIsoDate,
  parseBackupImport,
} from '../types/agenda';
import { compressLogoFileToDataUrl, type CompanyProfile } from '../types/quotes';

export type AgendaViewMode = 'list' | 'calendar';

interface SettingsViewProps {
  user: User;
  darkMode: boolean;
  onChangeDarkMode: (next: boolean) => void;
  agendaViewMode: AgendaViewMode;
  onChangeAgendaViewMode: (next: AgendaViewMode) => void;
  notificationSettings: NotificationSettingsState | null;
  onEnableNotifications: (hour: number, minute: number) => Promise<void>;
  onEnableDirectPhoneChannel: (hour: number, minute: number) => Promise<void>;
  onUpdateNotificationTime: (hour: number, minute: number) => Promise<void>;
  onDisableNotifications: () => Promise<void>;
  onSendTestNotification: () => Promise<void>;
  onSendTestNtfy: () => Promise<void>;
  company: CompanyProfile;
  onSaveCompany: (profile: CompanyProfile) => Promise<void>;
  items: Appointment[];
  onRestoreItems: (imported: Appointment[]) => number;
  onSignOut: () => Promise<void>;
  openedFromQuotes?: boolean;
  onReturnToQuotes?: () => void;
}

function formatTimeValue(hour: number, minute: number): string {
  const h = String(Math.max(0, Math.min(23, hour))).padStart(2, '0');
  const m = String(Math.max(0, Math.min(59, minute))).padStart(2, '0');
  return `${h}:${m}`;
}

function parseTimeValue(val: string): { hour: number; minute: number } {
  const match = /^(\d{1,2}):(\d{2})$/.exec(val.trim());
  if (!match) return { hour: 7, minute: 0 };
  const hour = Math.max(0, Math.min(23, Number.parseInt(match[1], 10)));
  const minute = Math.max(0, Math.min(59, Number.parseInt(match[2], 10)));
  return { hour, minute };
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  darkMode,
  onChangeDarkMode,
  agendaViewMode,
  onChangeAgendaViewMode,
  notificationSettings,
  onEnableNotifications,
  onEnableDirectPhoneChannel,
  onUpdateNotificationTime,
  onDisableNotifications,
  onSendTestNotification,
  onSendTestNtfy,
  company,
  onSaveCompany,
  items,
  onRestoreItems,
  onSignOut,
  openedFromQuotes = false,
  onReturnToQuotes,
}) => {
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Notifications state
  const [notifBusy, setNotifBusy] = useState(false);
  const [notifError, setNotifError] = useState<string | null>(null);
  const [notifStatus, setNotifStatus] = useState<string | null>(null);
  const [copiedTopic, setCopiedTopic] = useState(false);
  const [reminderTime, setReminderTime] = useState<string>(() => {
    if (notificationSettings) {
      return formatTimeValue(notificationSettings.notifyHour, notificationSettings.notifyMinute);
    }
    const pref = loadPreferredReminderTime();
    return formatTimeValue(pref.hour, pref.minute);
  });

  // Company profile state
  const [companyName, setCompanyName] = useState(company.companyName);
  const [companyDoc, setCompanyDoc] = useState(company.companyDoc);
  const [companyPhone, setCompanyPhone] = useState(company.companyPhone);
  const [companyAddress, setCompanyAddress] = useState(company.companyAddress);
  const [logoDataUrl, setLogoDataUrl] = useState(company.logoDataUrl);
  const [savingCompany, setSavingCompany] = useState(false);
  const [companyError, setCompanyError] = useState<string | null>(null);

  // Backup state
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const companySectionRef = useRef<HTMLElement | null>(null);

  const { isInstallable, isInstalled, isInIframe, install } = usePWAInstall();

  useEffect(() => {
    if (!notificationSettings) return;
    setReminderTime(
      formatTimeValue(notificationSettings.notifyHour, notificationSettings.notifyMinute)
    );
    savePreferredReminderTime(notificationSettings.notifyHour, notificationSettings.notifyMinute);
  }, [notificationSettings?.notifyHour, notificationSettings?.notifyMinute]);

  useEffect(() => {
    setCompanyName(company.companyName);
    setCompanyDoc(company.companyDoc);
    setCompanyPhone(company.companyPhone);
    setCompanyAddress(company.companyAddress);
    setLogoDataUrl(company.logoDataUrl);
  }, [company]);

  useEffect(() => {
    if (openedFromQuotes && companySectionRef.current) {
      companySectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [openedFromQuotes]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const pushActive = Boolean(notificationSettings?.pushEnabled);
  const ntfyActive = Boolean(notificationSettings?.ntfyEnabled && notificationSettings?.ntfyTopic);
  const localActive = Boolean(notificationSettings?.enabled && notificationSettings?.mode === 'local');
  const notifActive = pushActive || ntfyActive || localActive;

  const handleEnableNotif = async () => {
    const { hour, minute } = parseTimeValue(reminderTime);
    savePreferredReminderTime(hour, minute);
    setNotifBusy(true);
    setNotifError(null);
    setNotifStatus(null);
    try {
      await onEnableNotifications(hour, minute);
      const msg = `Notificações automáticas ativadas para às ${formatTimeValue(hour, minute)}.`;
      setNotifStatus(msg);
      setToastMessage(msg);
    } catch (err) {
      setNotifError(err instanceof Error ? err.message : 'Não foi possível ativar as notificações.');
    } finally {
      setNotifBusy(false);
    }
  };

  const handleEnableDirectPhone = async () => {
    const { hour, minute } = parseTimeValue(reminderTime);
    savePreferredReminderTime(hour, minute);
    setNotifBusy(true);
    setNotifError(null);
    setNotifStatus(null);
    try {
      await onEnableDirectPhoneChannel(hour, minute);
      const msg = 'Canal automático direto ativado! Conecte em 1 passo no aplicativo ntfy do celular.';
      setNotifStatus(msg);
      setToastMessage(msg);
    } catch (err) {
      setNotifError(err instanceof Error ? err.message : 'Não foi possível ativar o canal direto.');
    } finally {
      setNotifBusy(false);
    }
  };

  const handleTimeChange = async (nextTime: string) => {
    setReminderTime(nextTime);
    const { hour, minute } = parseTimeValue(nextTime);
    savePreferredReminderTime(hour, minute);
    if (!notifActive) return;
    setNotifBusy(true);
    setNotifError(null);
    setNotifStatus(null);
    try {
      await onUpdateNotificationTime(hour, minute);
      setNotifStatus(`Horário automático atualizado para ${formatTimeValue(hour, minute)}.`);
    } catch (err) {
      setNotifError(err instanceof Error ? err.message : 'Erro ao atualizar o horário.');
    } finally {
      setNotifBusy(false);
    }
  };

  const handleTestNotif = async () => {
    setNotifBusy(true);
    setNotifError(null);
    setNotifStatus(null);
    try {
      await onSendTestNotification();
      setNotifStatus('Notificação de teste enviada para este telefone.');
    } catch (err) {
      setNotifError(err instanceof Error ? err.message : 'Falha ao enviar teste.');
    } finally {
      setNotifBusy(false);
    }
  };

  const handleTestDirectPhone = async () => {
    setNotifBusy(true);
    setNotifError(null);
    setNotifStatus(null);
    try {
      await onSendTestNtfy();
      setNotifStatus('Teste enviado para o canal direto no celular!');
    } catch (err) {
      setNotifError(err instanceof Error ? err.message : 'Falha ao enviar teste.');
    } finally {
      setNotifBusy(false);
    }
  };

  const handleDisableNotif = async () => {
    setNotifBusy(true);
    setNotifError(null);
    setNotifStatus(null);
    try {
      await onDisableNotifications();
      setNotifStatus('Notificações automáticas desativadas.');
    } catch {
      setNotifError('Não foi possível desativar agora.');
    } finally {
      setNotifBusy(false);
    }
  };

  const handleCopyTopic = async (topic: string) => {
    try {
      await navigator.clipboard.writeText(topic);
      setCopiedTopic(true);
      window.setTimeout(() => setCopiedTopic(false), 2500);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressLogoFileToDataUrl(file);
      setLogoDataUrl(compressed);
      setCompanyError(null);
    } catch {
      setCompanyError('Não foi possível processar essa imagem. Use PNG ou JPG.');
    }
    e.target.value = '';
  };

  const handleUseNkLogo = async () => {
    try {
      const response = await fetch('/assets/aistudio/nk_icone_fundo_preto_redondo_ac7afd34.png');
      const blob = await response.blob();
      const file = new File([blob], 'nk-logo.png', { type: blob.type || 'image/png' });
      const compressed = await compressLogoFileToDataUrl(file);
      setLogoDataUrl(compressed);
      setCompanyError(null);
    } catch {
      setCompanyError('Não foi possível carregar a logotipo NK.');
    }
  };

  const handleSaveCompanyForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim()) {
      setCompanyError('Informe o nome da empresa antes de salvar.');
      return;
    }
    setSavingCompany(true);
    setCompanyError(null);
    try {
      await onSaveCompany({
        companyName: companyName.trim(),
        companyAddress: companyAddress.trim(),
        companyPhone: companyPhone.trim(),
        companyDoc: companyDoc.trim(),
        logoDataUrl,
      });
      if (openedFromQuotes && onReturnToQuotes) {
        onReturnToQuotes();
        return;
      }
      setToastMessage('Dados da empresa salvos para os seus orçamentos em PDF.');
    } catch {
      setCompanyError('Erro ao salvar os dados da empresa.');
    } finally {
      setSavingCompany(false);
    }
  };

  const handleExportBackup = () => {
    const payload = buildBackupPayload(items);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `agenda-tecnica-backup-${getTodayIsoDate()}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    setBackupNotice(`Backup exportado com ${items.length} atendimento(s).`);
  };

  const handleRestoreChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseBackupImport(text);
      if (imported.length === 0) {
        setBackupNotice('Nenhum atendimento válido encontrado nesse arquivo.');
      } else {
        const added = onRestoreItems(imported);
        setBackupNotice(
          added > 0
            ? `${added} atendimento(s) restaurado(s) e sincronizado(s).`
            : 'Todos os atendimentos desse backup já estavam na sua agenda.'
        );
      }
    } catch {
      setBackupNotice('Não foi possível ler o arquivo de backup JSON.');
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Configurações
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Personalize notificações, aparência, empresa dos orçamentos e backup dos seus dados.
          </p>
        </div>

        {openedFromQuotes && onReturnToQuotes && (
          <button
            type="button"
            onClick={onReturnToQuotes}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1b2029] text-sm font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar para Orçamentos</span>
          </button>
        )}
      </div>

      {toastMessage && (
        <div
          role="status"
          className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm text-emerald-900 dark:text-emerald-200"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="font-medium">{toastMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            aria-label="Fechar aviso"
            className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Coluna 1: Notificações, Preferências e Backup */}
        <div className="lg:col-span-6 space-y-5">
          {/* 1. Notificações automáticas no telefone */}
          <section className="rounded-2xl bg-white dark:bg-[#1b2029] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#1f5fd6]/10 dark:bg-[#5b9bff]/15 text-[#1f5fd6] dark:text-[#5b9bff] flex items-center justify-center shrink-0">
                  {notifActive ? <BellRing className="w-5 h-5" /> : <Bell className="w-5 h-5" />}
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Notificações automáticas
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {notifActive
                      ? `Ativo · Envio automático às ${reminderTime} nos dias com atendimento`
                      : `Desativado · Avise no telefone automaticamente às ${reminderTime}`}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <label
                htmlFor="settings-notif-time"
                className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Horário do aviso diário
              </label>
              <input
                id="settings-notif-time"
                type="time"
                value={reminderTime}
                disabled={notifBusy}
                onChange={(e) => void handleTimeChange(e.target.value)}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#f5f6f8] dark:bg-[#14171c] text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1f5fd6] sm:w-36"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {!notifActive ? (
                <button
                  type="button"
                  onClick={handleEnableNotif}
                  disabled={notifBusy}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#1f5fd6] text-white text-sm font-semibold inline-flex items-center gap-2 hover:bg-[#1950b8] transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <BellRing className="w-4 h-4 shrink-0" />
                  <span>{notifBusy ? 'Ativando...' : 'Ativar notificações automáticas'}</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleTestNotif}
                    disabled={notifBusy}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#1f5fd6] text-[#1f5fd6] dark:text-[#5b9bff] dark:border-[#5b9bff] text-sm font-semibold inline-flex items-center gap-2 hover:bg-[#1f5fd6]/5 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="w-4 h-4 shrink-0" />
                    <span>{notifBusy ? 'Enviando...' : 'Testar envio agora'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleDisableNotif}
                    disabled={notifBusy}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium inline-flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <BellOff className="w-4 h-4 shrink-0" />
                    <span>Desativar</span>
                  </button>
                </>
              )}
            </div>

            {notifError && (
              <p className="text-xs font-medium text-rose-600 dark:text-rose-400 leading-relaxed">
                {notifError}
              </p>
            )}

            {notifStatus && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 leading-relaxed">
                {notifStatus}
              </p>
            )}

            {ntfyActive && notificationSettings?.ntfyTopic ? (
              <div className="rounded-xl bg-[#f5f6f8] dark:bg-[#14171c] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <div>
                  <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Canal direto sem bloqueio ativo
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                    Para receber na tela bloqueada sem depender do navegador, instale o app gratuito{' '}
                    <span className="font-semibold text-slate-700 dark:text-slate-200">ntfy</span> no
                    celular e adicione seu canal exclusivo abaixo (só precisa fazer 1 vez):
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <code className="px-3 py-2 rounded-lg bg-white dark:bg-[#1b2029] border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-800 dark:text-slate-200 select-all">
                    {notificationSettings.ntfyTopic}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopyTopic(notificationSettings.ntfyTopic!)}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1b2029] text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {copiedTopic ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copiar canal</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={`https://ntfy.sh/${encodeURIComponent(notificationSettings.ntfyTopic)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#1f5fd6] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#1950b8] transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Abrir canal ntfy</span>
                  </a>
                  {pushActive && (
                    <button
                      type="button"
                      onClick={handleTestDirectPhone}
                      disabled={notifBusy}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1b2029] text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Testar canal ntfy</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="pt-1 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Prefere envio direto sem depender do navegador?
                </p>
                <button
                  type="button"
                  onClick={handleEnableDirectPhone}
                  disabled={notifBusy}
                  className="text-xs font-semibold text-[#1f5fd6] dark:text-[#5b9bff] hover:underline cursor-pointer disabled:opacity-50"
                >
                  Ativar canal direto (ntfy)
                </button>
              </div>
            )}
          </section>

          {/* 2. Aparência e Agenda */}
          <section className="rounded-2xl bg-white dark:bg-[#1b2029] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Aparência e Agenda
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Escolha o tema visual e o formato de abertura da sua agenda.
              </p>
            </div>

            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  Tema do aplicativo
                </span>
                <div className="inline-flex items-center p-1 rounded-xl bg-[#f5f6f8] dark:bg-[#14171c] border border-slate-200 dark:border-slate-800 self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => onChangeDarkMode(false)}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      !darkMode
                        ? 'bg-white dark:bg-[#1b2029] text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    <Sun className="w-3.5 h-3.5" />
                    <span>Claro</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeDarkMode(true)}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      darkMode
                        ? 'bg-white dark:bg-[#1b2029] text-[#5b9bff] shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    <Moon className="w-3.5 h-3.5" />
                    <span>Escuro</span>
                  </button>
                </div>
              </div>

              <div className="h-px bg-slate-100 dark:bg-slate-800" />

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  Visualização da agenda
                </span>
                <div className="inline-flex items-center p-1 rounded-xl bg-[#f5f6f8] dark:bg-[#14171c] border border-slate-200 dark:border-slate-800 self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => onChangeAgendaViewMode('list')}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      agendaViewMode === 'list'
                        ? 'bg-white dark:bg-[#1b2029] text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    <LayoutList className="w-3.5 h-3.5" />
                    <span>Lista</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeAgendaViewMode('calendar')}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      agendaViewMode === 'calendar'
                        ? 'bg-white dark:bg-[#1b2029] text-[#1f5fd6] dark:text-[#5b9bff] shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    <CalendarDays className="w-3.5 h-3.5" />
                    <span>Calendário</span>
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* 3. Dados e Backup */}
          <section className="rounded-2xl bg-white dark:bg-[#1b2029] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Backup e restauração
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Exporte uma cópia de segurança dos seus{' '}
                <span className="font-mono tabular-nums font-semibold">{items.length}</span>{' '}
                atendimento(s) ou restaure um arquivo JSON.
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleRestoreChange}
              hidden
            />

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleExportBackup}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#14171c] text-slate-700 dark:text-slate-200 text-sm font-medium inline-flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Exportar backup</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#14171c] text-slate-700 dark:text-slate-200 text-sm font-medium inline-flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Restaurar backup</span>
              </button>
            </div>

            {backupNotice && (
              <p className="text-xs font-medium text-[#1f5fd6] dark:text-[#5b9bff]">{backupNotice}</p>
            )}
          </section>
        </div>

        {/* Coluna 2: Minha Empresa e Conta / App */}
        <div className="lg:col-span-6 space-y-5">
          {/* 4. Dados fixos da Empresa (para Orçamentos PDF) */}
          <section
            ref={companySectionRef}
            className="rounded-2xl bg-white dark:bg-[#1b2029] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4"
          >
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Empresa para orçamentos em PDF
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Nome, logotipo e endereço fixos impressos no cabeçalho dos seus orçamentos.
              </p>
            </div>

            <form onSubmit={handleSaveCompanyForm} className="space-y-4">
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                <div className="w-20 h-20 rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#f5f6f8] dark:bg-[#14171c] flex items-center justify-center overflow-hidden shrink-0">
                  {logoDataUrl ? (
                    <img
                      src={logoDataUrl}
                      alt="Logotipo da empresa"
                      className="w-full h-full object-contain p-1.5"
                    />
                  ) : (
                    <Building2 className="w-7 h-7 text-slate-400" />
                  )}
                </div>

                <div className="space-y-2">
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleLogoFileChange}
                    hidden
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#14171c] text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <ImagePlus className="w-4 h-4" />
                      <span>{logoDataUrl ? 'Trocar logo' : 'Enviar logo'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleUseNkLogo}
                      className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#14171c] text-xs font-medium text-[#1f5fd6] dark:text-[#5b9bff] hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Usar logo NK
                    </button>
                    {logoDataUrl && (
                      <button
                        type="button"
                        onClick={() => setLogoDataUrl('')}
                        className="min-h-[40px] px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-900/60 text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                      >
                        Remover
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Nome da empresa
                  </label>
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Ex: NK Segurança Eletrônica"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#f5f6f8] dark:bg-[#14171c] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1f5fd6]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    CPF ou CNPJ (opcional)
                  </label>
                  <input
                    type="text"
                    value={companyDoc}
                    onChange={(e) => setCompanyDoc(e.target.value)}
                    placeholder="00.000.000/0001-00"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#f5f6f8] dark:bg-[#14171c] text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1f5fd6]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Telefone / WhatsApp
                  </label>
                  <input
                    type="tel"
                    value={companyPhone}
                    onChange={(e) => setCompanyPhone(e.target.value)}
                    placeholder="(00) 00000-0000"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#f5f6f8] dark:bg-[#14171c] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1f5fd6]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Endereço completo
                  </label>
                  <input
                    type="text"
                    value={companyAddress}
                    onChange={(e) => setCompanyAddress(e.target.value)}
                    placeholder="Rua, número, bairro, cidade - UF"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#f5f6f8] dark:bg-[#14171c] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1f5fd6]"
                  />
                </div>
              </div>

              {companyError && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{companyError}</p>
              )}

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="submit"
                  disabled={savingCompany}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#1f5fd6] text-white text-sm font-semibold hover:bg-[#1950b8] transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {savingCompany
                    ? 'Salvando...'
                    : openedFromQuotes
                    ? 'Salvar e voltar para Orçamentos'
                    : 'Salvar dados da empresa'}
                </button>
              </div>
            </form>
          </section>

          {/* 5. Aplicativo e Conta */}
          <section className="rounded-2xl bg-white dark:bg-[#1b2029] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Aplicativo e conta
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                Conectado como <span className="font-medium text-slate-700 dark:text-slate-200">{user.email}</span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {!isInstalled && (
                isInstallable ? (
                  <button
                    type="button"
                    onClick={() => void install()}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1f5fd6] text-white text-sm font-semibold inline-flex items-center gap-2 hover:bg-[#1950b8] transition-colors cursor-pointer"
                  >
                    <Smartphone className="w-4 h-4 shrink-0" />
                    <span>Instalar aplicativo</span>
                  </button>
                ) : isInIframe ? (
                  <a
                    href={typeof window !== 'undefined' ? window.location.href : '/'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-[#1f5fd6] text-[#1f5fd6] dark:text-[#5b9bff] dark:border-[#5b9bff] text-sm font-semibold inline-flex items-center gap-2 hover:bg-[#1f5fd6]/5 transition-colors"
                  >
                    <ExternalLink className="w-4 h-4 shrink-0" />
                    <span>Abrir para instalar no celular</span>
                  </a>
                ) : null
              )}

              <button
                type="button"
                onClick={() => void onSignOut()}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-400 text-sm font-medium inline-flex items-center gap-2 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>Sair da conta</span>
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
