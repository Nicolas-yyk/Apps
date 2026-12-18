import React, { useMemo } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarCheck2,
  CalendarPlus,
  CheckCircle2,
  Clock,
  CreditCard,
  FilePlus2,
  FileText,
  Moon,
  Settings,
  Sun,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import type { UserTrialProfile } from '../services/firestoreAgenda';
import {
  Appointment,
  getStatusMeta,
  getTodayIsoDate,
} from '../types/agenda';
import {
  formatCurrencyBrl,
  type CompanyProfile,
  type Quote,
  type QuoteClient,
} from '../types/quotes';
import type { NavSection } from './AppShell';
import type { BillingStatusData } from './BillingView';
import {
  Button,
  Card,
  EmptyState,
  MetricCard,
  SectionHeader,
} from './ui/Primitives';

interface DashboardViewProps {
  user: User;
  company: CompanyProfile;
  items: Appointment[];
  clients: QuoteClient[];
  quotes: Quote[];
  trialProfile: UserTrialProfile | null;
  billing: BillingStatusData | null;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onNavigate: (section: NavSection) => void;
  onNewAppointment: () => void;
  onOpenAppointment: (item: Appointment) => void;
  onNewQuote: () => void;
  onNewClient: () => void;
}

function getGreetingByHour(hour: number): string {
  if (hour >= 5 && hour < 12) return 'Bom dia';
  if (hour >= 12 && hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

function formatCurrentDateLabel(date: Date): string {
  const formatted = date.toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

function formatShortDateLabel(isoDate: string, todayIso: string): string {
  if (!isoDate) return 'Sem data';
  if (isoDate === todayIso) return 'Hoje';
  const [y, m, d] = isoDate.split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}`;
}

interface DashboardAlert {
  id: string;
  title: string;
  description: string;
  tone: 'warning' | 'info';
  actionLabel: string;
  onClick: () => void;
  icon: React.ReactNode;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  user,
  company,
  items,
  clients,
  quotes,
  trialProfile,
  billing,
  darkMode,
  onToggleDarkMode,
  onNavigate,
  onNewAppointment,
  onOpenAppointment,
  onNewQuote,
  onNewClient,
}) => {
  const now = new Date();
  const todayIso = getTodayIsoDate();
  const greeting = getGreetingByHour(now.getHours());
  const dateLabel = formatCurrentDateLabel(now);
  const displayName =
    user.displayName?.trim() ||
    company.companyName?.trim() ||
    user.email?.split('@')[0] ||
    'Profissional';

  const metrics = useMemo(() => {
    const todayActive = items.filter(
      (item) => item.data === todayIso && item.status !== 'cancelado'
    );
    const todayPending = todayActive.filter(
      (item) => item.status === 'pendente' || item.status === 'agendado'
    ).length;

    const approvedQuotes = quotes.filter((q) => q.status === 'aprovado');
    const approvedRevenue = approvedQuotes.reduce(
      (acc, q) => acc + (Number(q.total) || 0),
      0
    );

    const openQuotes = quotes.filter(
      (q) => q.status === 'rascunho' || q.status === 'enviado'
    );
    const openQuotesTotal = openQuotes.reduce(
      (acc, q) => acc + (Number(q.total) || 0),
      0
    );

    const sentQuotesCount = quotes.filter((q) => q.status === 'enviado').length;

    const overdueAppointments = items.filter(
      (item) =>
        Boolean(item.data) &&
        item.data < todayIso &&
        (item.status === 'pendente' || item.status === 'agendado')
    ).length;

    const upcoming = items
      .filter(
        (item) =>
          (item.status === 'pendente' || item.status === 'agendado') &&
          (!item.data || item.data >= todayIso)
      )
      .sort((a, b) =>
        `${a.data || '9999'}${a.hora || '99:99'}`.localeCompare(
          `${b.data || '9999'}${b.hora || '99:99'}`
        )
      )
      .slice(0, 5);

    return {
      todayCount: todayActive.length,
      todayPending,
      approvedCount: approvedQuotes.length,
      approvedRevenue,
      openQuotesCount: openQuotes.length,
      openQuotesTotal,
      sentQuotesCount,
      overdueAppointments,
      upcoming,
    };
  }, [items, quotes, todayIso]);

  const alerts = useMemo<DashboardAlert[]>(() => {
    const list: DashboardAlert[] = [];
    const isPaidActive = billing?.planStatus === 'active';

    if (metrics.overdueAppointments > 0) {
      list.push({
        id: 'overdue-appointments',
        title: `${metrics.overdueAppointments} ${
          metrics.overdueAppointments === 1
            ? 'atendimento em atraso'
            : 'atendimentos em atraso'
        }`,
        description:
          'Revise atendimentos anteriores que ainda estão como pendentes ou agendados.',
        tone: 'warning',
        actionLabel: 'Ver agenda',
        onClick: () => onNavigate('agenda'),
        icon: <AlertTriangle className="w-4 h-4 text-[#D97706] dark:text-amber-400 shrink-0" />,
      });
    }

    if (metrics.sentQuotesCount > 0) {
      list.push({
        id: 'awaiting-quotes',
        title: `${metrics.sentQuotesCount} ${
          metrics.sentQuotesCount === 1
            ? 'orçamento aguardando resposta'
            : 'orçamentos aguardando resposta'
        }`,
        description:
          'Acompanhe seus clientes pelo WhatsApp ou atualize o status após aprovação.',
        tone: 'info',
        actionLabel: 'Ver orçamentos',
        onClick: () => onNavigate('quotes'),
        icon: <FileText className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA] shrink-0" />,
      });
    }

    if (!company.companyName.trim()) {
      list.push({
        id: 'company-profile',
        title: 'Dados da empresa não configurados',
        description:
          'Preencha nome e logotipo para gerar orçamentos em PDF personalizados.',
        tone: 'info',
        actionLabel: 'Configurar',
        onClick: () => onNavigate('settings'),
        icon: <Building2 className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA] shrink-0" />,
      });
    }

    if (
      trialProfile &&
      !isPaidActive &&
      trialProfile.trialActive &&
      trialProfile.trialRemainingDays <= 3
    ) {
      list.push({
        id: 'trial-expiring',
        title: `Teste grátis encerra em ${trialProfile.trialRemainingDays} ${
          trialProfile.trialRemainingDays === 1 ? 'dia' : 'dias'
        }`,
        description:
          'Garanta a continuidade da sua agenda técnica e backup na nuvem.',
        tone: 'warning',
        actionLabel: 'Ver plano',
        onClick: () => onNavigate('billing'),
        icon: <CreditCard className="w-4 h-4 text-[#D97706] dark:text-amber-400 shrink-0" />,
      });
    }

    return list;
  }, [
    billing?.planStatus,
    company.companyName,
    metrics.overdueAppointments,
    metrics.sentQuotesCount,
    onNavigate,
    trialProfile,
  ]);

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Cabeçalho do painel */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {dateLabel}
          </p>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F9] truncate mt-0.5">
            {greeting}, {displayName}
          </h1>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-label={darkMode ? 'Ativar tema claro' : 'Ativar tema escuro'}
            className="hidden md:inline-flex min-h-[42px] px-3 py-2 rounded-xl border border-[#DCE4F0] dark:border-[#24354F] bg-white dark:bg-[#172438] text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9] items-center gap-1.5 hover:border-[#3B82F6] transition-colors cursor-pointer"
          >
            {darkMode ? (
              <>
                <Sun className="w-4 h-4 text-[#D97706]" />
                <span>Claro</span>
              </>
            ) : (
              <>
                <Moon className="w-4 h-4 text-[#2563EB]" />
                <span>Escuro</span>
              </>
            )}
          </button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => onNavigate('settings')}
            className="min-h-[42px]"
          >
            <Settings className="w-4 h-4" />
            <span>Configurações</span>
          </Button>
        </div>
      </div>

      {/* Indicadores reais (2x2 no celular, 4 colunas no desktop) */}
      <section aria-label="Indicadores principais">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <MetricCard
            label="Atendimentos hoje"
            value={metrics.todayCount}
            hint={
              metrics.todayCount === 0
                ? 'Sem serviços hoje'
                : `${metrics.todayPending} pendente(s)`
            }
            icon={<CalendarCheck2 className="w-5 h-5" />}
            tone="primary"
            onClick={() => onNavigate('agenda')}
          />

          <MetricCard
            label="Orçamentos aprovados"
            value={formatCurrencyBrl(metrics.approvedRevenue)}
            hint={
              metrics.approvedCount === 0
                ? 'Nenhum aprovado ainda'
                : `${metrics.approvedCount} aprovado(s)`
            }
            icon={<TrendingUp className="w-5 h-5" />}
            tone="success"
            onClick={() => onNavigate('quotes')}
          />

          <MetricCard
            label="Orçamentos abertos"
            value={metrics.openQuotesCount}
            hint={
              metrics.openQuotesCount === 0
                ? 'Nenhum pendente'
                : formatCurrencyBrl(metrics.openQuotesTotal)
            }
            icon={<FileText className="w-5 h-5" />}
            tone="warning"
            onClick={() => onNavigate('quotes')}
          />

          <MetricCard
            label="Total de clientes"
            value={clients.length}
            hint={clients.length === 0 ? 'Cadastre clientes' : 'Base cadastrada'}
            icon={<Users className="w-5 h-5" />}
            tone="neutral"
            onClick={() => onNavigate('clients')}
          />
        </div>
      </section>

      {/* Acesso rápido */}
      <section aria-label="Acesso rápido" className="space-y-2.5">
        <SectionHeader title="Acesso rápido" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
          <Button
            variant="primary"
            fullWidth
            onClick={onNewAppointment}
            className="justify-start sm:justify-center"
          >
            <CalendarPlus className="w-4 h-4 shrink-0" />
            <span>Novo atendimento</span>
          </Button>

          <Button
            variant="secondary"
            fullWidth
            onClick={onNewQuote}
            className="justify-start sm:justify-center"
          >
            <FilePlus2 className="w-4 h-4 shrink-0 text-[#2563EB] dark:text-[#60A5FA]" />
            <span>Novo orçamento</span>
          </Button>

          <Button
            variant="secondary"
            fullWidth
            onClick={onNewClient}
            className="justify-start sm:justify-center"
          >
            <UserPlus className="w-4 h-4 shrink-0 text-[#2563EB] dark:text-[#60A5FA]" />
            <span>Novo cliente</span>
          </Button>
        </div>
      </section>

      {/* Conteúdo principal: Próximos atendimentos + Alertas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 space-y-3">
          <SectionHeader
            title="Próximos atendimentos"
            subtitle={
              metrics.upcoming.length > 0
                ? 'Toque em um atendimento para ver ou editar os detalhes.'
                : undefined
            }
            action={
              <button
                type="button"
                onClick={() => onNavigate('agenda')}
                className="min-h-[36px] px-2 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] inline-flex items-center gap-1 hover:underline cursor-pointer"
              >
                <span>Ver agenda</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            }
          />

          {metrics.upcoming.length === 0 ? (
            <EmptyState
              icon={<CalendarCheck2 className="w-5 h-5" />}
              title="Nenhum atendimento próximo"
              description="Sua agenda está livre no momento. Cadastre um novo atendimento de CFTV, alarme, cerca ou portão."
              action={
                <Button size="sm" onClick={onNewAppointment}>
                  <CalendarPlus className="w-4 h-4" />
                  <span>Agendar atendimento</span>
                </Button>
              }
            />
          ) : (
            <Card padded={false}>
              <div className="divide-y divide-[#DCE4F0] dark:divide-[#24354F]">
                {metrics.upcoming.map((item) => {
                  const statusMeta = getStatusMeta(item.status);
                  const dateShort = formatShortDateLabel(item.data, todayIso);

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onOpenAppointment(item)}
                      className="w-full min-h-[68px] px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F4F7FB] dark:hover:bg-[#1E2F49]/60 transition-colors cursor-pointer first:rounded-t-2xl last:rounded-b-2xl"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-14 shrink-0 text-left">
                          <p className="font-mono tabular-nums text-sm font-bold text-[#0F172A] dark:text-[#F1F5F9]">
                            {item.hora || '--:--'}
                          </p>
                          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            {dateShort}
                          </p>
                        </div>

                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9] truncate">
                            {item.nome}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {item.srv}
                            {item.end ? ` · ${item.end}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className={`text-xs font-semibold ${statusMeta.textClass}`}>
                          {statusMeta.label}
                        </span>
                        <ArrowRight className="w-4 h-4 text-slate-400" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </Card>
          )}
        </div>

        {/* Alertas reais */}
        <div className="lg:col-span-5 space-y-3">
          <SectionHeader title="Alertas e pendências" />

          {alerts.length === 0 ? (
            <Card>
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#16A34A]/10 dark:bg-emerald-500/15 text-[#16A34A] dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    Tudo em ordem
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                    {items.length === 0 && quotes.length === 0
                      ? 'Comece cadastrando seu primeiro atendimento ou orçamento pelos botões de acesso rápido.'
                      : 'Nenhum atendimento atrasado ou pendência crítica encontrada.'}
                  </p>
                </div>
              </div>
            </Card>
          ) : (
            <div className="space-y-2.5">
              {alerts.map((alert) => (
                <Card key={alert.id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="mt-0.5">{alert.icon}</div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                          {alert.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                          {alert.description}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={alert.onClick}
                      className="min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:bg-[#2563EB]/10 dark:hover:bg-[#3B82F6]/15 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {alert.actionLabel}
                    </button>
                  </div>
                </Card>
              ))}
            </div>
          )}

          {/* Resumo rápido do dia */}
          <Card>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Clock className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA] shrink-0" />
                <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                  Total registrado: <strong className="font-mono tabular-nums text-[#0F172A] dark:text-[#F1F5F9]">{items.length}</strong> atendimento(s) · <strong className="font-mono tabular-nums text-[#0F172A] dark:text-[#F1F5F9]">{quotes.length}</strong> orçamento(s)
                </p>
              </div>
              {alerts.some((a) => a.tone === 'warning') && (
                <AlertCircle className="w-4 h-4 text-[#D97706] shrink-0" />
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};
