import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  MapPin,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
} from 'lucide-react';
import {
  Appointment,
  buildMapsUrl,
  buildWhatsAppUrl,
  formatDayLabel,
  getStatusMeta,
  getTodayIsoDate,
} from '../types/agenda';

interface WeekCalendarViewProps {
  items: Appointment[];
  onEditItem: (item: Appointment) => void;
  onCycleStatus: (item: Appointment) => void;
  onNewForDate: (dateIso: string) => void;
}

const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
}

function getWeekStart(iso: string): Date {
  const dt = parseIsoDate(iso);
  dt.setDate(dt.getDate() - dt.getDay());
  return dt;
}

function addDays(date: Date, days: number): Date {
  const copy = new Date(date.getTime());
  copy.setDate(copy.getDate() + days);
  return copy;
}

function formatWeekRangeLabel(start: Date, end: Date): string {
  const sameMonth = start.getMonth() === end.getMonth();
  const sameYear = start.getFullYear() === end.getFullYear();

  if (sameMonth && sameYear) {
    const monthYear = end.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    return `${start.getDate()} a ${end.getDate()} de ${monthYear}`;
  }

  const startStr = start.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
  const endStr = end.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  return `${startStr} – ${endStr}`;
}

export const WeekCalendarView: React.FC<WeekCalendarViewProps> = ({
  items,
  onEditItem,
  onCycleStatus,
  onNewForDate,
}) => {
  const todayIso = getTodayIsoDate();
  const [weekStartDate, setWeekStartDate] = useState<Date>(() => getWeekStart(todayIso));
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);

  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, idx) => {
      const date = addDays(weekStartDate, idx);
      const iso = toIsoDate(date);
      return {
        iso,
        weekdayShort: WEEKDAY_SHORT[date.getDay()],
        dayNumber: date.getDate(),
        isToday: iso === todayIso,
      };
    });
  }, [weekStartDate, todayIso]);

  const itemsByDate = useMemo(() => {
    const map = new Map<string, Appointment[]>();
    const undated: Appointment[] = [];

    const sorted = [...items].sort((a, b) =>
      `${a.data || '9999'}${a.hora || ''}`.localeCompare(`${b.data || '9999'}${b.hora || ''}`)
    );

    for (const item of sorted) {
      if (!item.data) {
        undated.push(item);
        continue;
      }
      const list = map.get(item.data) || [];
      list.push(item);
      map.set(item.data, list);
    }

    return { map, undated };
  }, [items]);

  const handleShiftWeek = (deltaDays: number) => {
    const nextStart = addDays(weekStartDate, deltaDays);
    setWeekStartDate(nextStart);
    const nextSelected = addDays(parseIsoDate(selectedDate), deltaDays);
    setSelectedDate(toIsoDate(nextSelected));
  };

  const handleGoToday = () => {
    setWeekStartDate(getWeekStart(todayIso));
    setSelectedDate(todayIso);
  };

  const weekEnd = addDays(weekStartDate, 6);
  const weekRangeLabel = formatWeekRangeLabel(weekStartDate, weekEnd);
  const selectedDayItems = itemsByDate.map.get(selectedDate) || [];

  return (
    <div className="space-y-4">
      {/* Navegação da semana */}
      <div className="rounded-2xl bg-white dark:bg-[#1b2029] border border-slate-200 dark:border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Visualização semanal
          </p>
          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 capitalize">
            {weekRangeLabel}
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleShiftWeek(-7)}
            aria-label="Semana anterior"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#14171c] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleGoToday}
            className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#14171c] text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Hoje
          </button>

          <button
            type="button"
            onClick={() => handleShiftWeek(7)}
            aria-label="Próxima semana"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#14171c] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Desktop: Grade semanal de 7 colunas */}
      <div className="hidden lg:grid lg:grid-cols-7 gap-3 items-stretch">
        {weekDays.map((day) => {
          const dayItems = itemsByDate.map.get(day.iso) || [];
          return (
            <div
              key={day.iso}
              className={`rounded-2xl bg-white dark:bg-[#1b2029] border p-3 flex flex-col gap-2.5 min-h-[340px] ${
                day.isToday
                  ? 'border-[#1f5fd6] dark:border-[#5b9bff]'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <p
                    className={`text-xs font-medium ${
                      day.isToday
                        ? 'text-[#1f5fd6] dark:text-[#5b9bff]'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {day.weekdayShort}
                  </p>
                  <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 leading-tight">
                    {day.dayNumber}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onNewForDate(day.iso)}
                  aria-label={`Novo atendimento em ${day.iso}`}
                  title="Novo atendimento neste dia"
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {dayItems.length === 0 ? (
                <p className="text-xs text-slate-400 dark:text-slate-500 py-4 text-center">
                  Sem agendamentos
                </p>
              ) : (
                <div className="space-y-2 flex-1">
                  {dayItems.map((item) => {
                    const statusMeta = getStatusMeta(item.status);
                    return (
                      <div
                        key={item.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#f5f6f8] dark:bg-[#14171c] p-2.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-mono tabular-nums text-xs font-semibold text-slate-800 dark:text-slate-200">
                            {item.hora || '--:--'}
                          </span>
                          <button
                            type="button"
                            onClick={() => onCycleStatus(item)}
                            title="Toque para alternar o status"
                            className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${statusMeta.buttonClass}`}
                          >
                            {statusMeta.label}
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => onEditItem(item)}
                          className="w-full text-left space-y-0.5 cursor-pointer group"
                        >
                          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 group-hover:text-[#1f5fd6] dark:group-hover:text-[#5b9bff] line-clamp-2">
                            {item.nome}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {item.srv}
                          </p>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Mobile / Tablet: Seletor de dias da semana + lista do dia selecionado */}
      <div className="lg:hidden space-y-4">
        <div className="grid grid-cols-7 gap-1.5">
          {weekDays.map((day) => {
            const count = (itemsByDate.map.get(day.iso) || []).length;
            const active = selectedDate === day.iso;
            return (
              <button
                key={day.iso}
                type="button"
                onClick={() => setSelectedDate(day.iso)}
                className={`min-h-[68px] py-2 px-1 rounded-2xl border flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1f5fd6] text-white border-[#1f5fd6]'
                    : day.isToday
                    ? 'bg-white dark:bg-[#1b2029] text-[#1f5fd6] dark:text-[#5b9bff] border-[#1f5fd6] dark:border-[#5b9bff]'
                    : 'bg-white dark:bg-[#1b2029] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800'
                }`}
              >
                <span className="text-[11px] font-medium opacity-85">{day.weekdayShort}</span>
                <span className="text-sm font-bold font-mono tabular-nums">{day.dayNumber}</span>
                <span
                  className={`text-[10px] font-mono tabular-nums ${
                    active ? 'text-white/90' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {count > 0 ? `${count}x` : '·'}
                </span>
              </button>
            );
          })}
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3 px-1">
            <h3 className="text-xs font-semibold tracking-wide text-slate-500 dark:text-slate-400 capitalize">
              {formatDayLabel(selectedDate)}
            </h3>
            <button
              type="button"
              onClick={() => onNewForDate(selectedDate)}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#1f5fd6] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#1950b8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Agendar neste dia</span>
            </button>
          </div>

          {selectedDayItems.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#1b2029] border border-slate-200 dark:border-slate-800 px-5 py-8 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Nenhum atendimento neste dia.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {selectedDayItems.map((item) => {
                const statusMeta = getStatusMeta(item.status);
                const waUrl = buildWhatsAppUrl(item.tel);
                const mapsUrl = buildMapsUrl(item.end);

                return (
                  <article
                    key={item.id}
                    className="rounded-2xl bg-white dark:bg-[#1b2029] border border-slate-200 dark:border-slate-800 p-4 space-y-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-start justify-between gap-3">
                        <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                          {item.nome}
                        </h4>
                        {item.hora && (
                          <span className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                            {item.hora}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        <span>{item.srv}</span>
                        {item.end && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span>{item.end}</span>
                          </>
                        )}
                      </p>
                      {item.obs && (
                        <p className="text-sm text-slate-500 dark:text-slate-400 pt-1">
                          {item.obs}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap pt-2 border-t border-slate-100 dark:border-slate-800/80">
                      <button
                        type="button"
                        onClick={() => onCycleStatus(item)}
                        className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${statusMeta.buttonClass}`}
                      >
                        <span>{statusMeta.label}</span>
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>

                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>WhatsApp</span>
                        </a>
                      )}

                      {mapsUrl && (
                        <a
                          href={mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          <span>Mapa</span>
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={() => onEditItem(item)}
                        className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 ml-auto cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Editar</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {itemsByDate.undated.length > 0 && (
        <section className="rounded-2xl bg-white dark:bg-[#1b2029] border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
          <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Sem data definida ({itemsByDate.undated.length})
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {itemsByDate.undated.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onEditItem(item)}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-[#f5f6f8] dark:bg-[#14171c] p-3 hover:border-[#1f5fd6] transition-colors cursor-pointer"
              >
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {item.nome}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {item.srv}
                </p>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
