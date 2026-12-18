import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  LayoutList,
  MapPin,
  MessageCircle,
  Pencil,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {
  Appointment,
  AppointmentStatus,
  STATUS_OPTIONS,
  buildMapsUrl,
  buildWhatsAppUrl,
  createAppointmentId,
  formatDayLabel,
  getNextStatus,
  getStatusMeta,
  getTodayIsoDate,
} from '../types/agenda';
import { AppointmentModal } from './AppointmentModal';
import { type AgendaViewMode } from './SettingsView';
import { WeekCalendarView } from './WeekCalendarView';

interface AgendaViewProps {
  items: Appointment[];
  viewMode: AgendaViewMode;
  onChangeViewMode: (next: AgendaViewMode) => void;
  onSaveItem: (item: Appointment) => void;
  onDeleteItem: (id: string) => void;
  onRestoreItems: (imported: Appointment[]) => number;
}

type FilterValue = 'todos' | AppointmentStatus;

export const AgendaView: React.FC<AgendaViewProps> = ({
  items,
  viewMode,
  onChangeViewMode,
  onSaveItem,
  onDeleteItem,
  onRestoreItems,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterValue>('todos');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Appointment | null>(null);
  const [defaultDate, setDefaultDate] = useState<string | undefined>(undefined);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  React.useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const counts = useMemo(() => {
    const map: Record<FilterValue, number> = {
      todos: items.length,
      pendente: 0,
      agendado: 0,
      concluido: 0,
      cancelado: 0,
    };
    for (const item of items) {
      if (item.status in map) {
        map[item.status] += 1;
      }
    }
    return map;
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter((item) => {
        if (filter !== 'todos' && item.status !== filter) return false;
        if (!q) return true;
        return [item.nome, item.end, item.srv, item.obs, item.tel]
          .join(' ')
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) =>
        `${a.data || '9999'}${a.hora || ''}`.localeCompare(`${b.data || '9999'}${b.hora || ''}`)
      );
  }, [items, filter, query]);

  const groupedDays = useMemo(() => {
    const groups: Array<{ dateKey: string; label: string; items: Appointment[] }> = [];
    for (const item of filteredItems) {
      const key = item.data || '';
      const last = groups[groups.length - 1];
      if (!last || last.dateKey !== key) {
        groups.push({
          dateKey: key,
          label: formatDayLabel(key),
          items: [item],
        });
      } else {
        last.items.push(item);
      }
    }
    return groups;
  }, [filteredItems]);

  const handleOpenNew = (presetDate?: string) => {
    setEditingItem(null);
    setDefaultDate(presetDate);
    setModalOpen(true);
  };

  const handleOpenEdit = (item: Appointment) => {
    setEditingItem(item);
    setDefaultDate(undefined);
    setModalOpen(true);
  };

  const handleCycleStatus = (item: Appointment) => {
    onSaveItem({
      ...item,
      status: getNextStatus(item.status),
    });
  };

  const handleLoadSamples = () => {
    const today = getTodayIsoDate();
    const samples: Appointment[] = [
      {
        id: createAppointmentId(),
        nome: 'Condomínio Residencial Ipê',
        tel: '(11) 99812-4410',
        srv: 'Portão eletrônico',
        end: 'Rua das Paineiras, 420 - Centro',
        data: today,
        hora: '09:00',
        status: 'agendado',
        obs: 'Motor deslizante travando no fim de curso; verificar sensor magnético.',
      },
      {
        id: createAppointmentId(),
        nome: 'Mercado São Lucas',
        tel: '(11) 98744-1120',
        srv: 'Câmeras',
        end: 'Av. Brasil, 1280 - Jardim América',
        data: today,
        hora: '14:30',
        status: 'pendente',
        obs: 'DVR com 2 câmeras do estacionamento sem sinal de vídeo.',
      },
      {
        id: createAppointmentId(),
        nome: 'Marcos Oliveira',
        tel: '(11) 99105-7788',
        srv: 'Cerca elétrica',
        end: 'Rua Acre, 85 - Vila Nova',
        data: today,
        hora: '17:00',
        status: 'concluido',
        obs: 'Troca de 6 hastes e central revisada. Bateria substituída.',
      },
    ];
    onRestoreItems(samples);
    setToastMessage('3 atendimentos de exemplo adicionados à sua agenda.');
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl bg-white dark:bg-[#1b2029] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar cliente, endereço ou serviço"
              className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#f5f6f8] dark:bg-[#14171c] text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-[#1f5fd6]"
            />
          </div>

          <button
            type="button"
            onClick={() => handleOpenNew()}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-[#1f5fd6] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#1950b8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CalendarPlus className="w-4 h-4" />
            <span>Novo atendimento</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setFilter('todos')}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === 'todos'
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-100'
                  : 'bg-white dark:bg-[#14171c] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              Todos <span className="font-mono tabular-nums ml-1">({counts.todos})</span>
            </button>

            {STATUS_OPTIONS.map((opt) => {
              const active = filter === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setFilter(opt.key)}
                  className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? opt.activeClass
                      : 'bg-white dark:bg-[#14171c] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {opt.label}{' '}
                  <span className="font-mono tabular-nums ml-1">({counts[opt.key]})</span>
                </button>
              );
            })}
          </div>

          <div
            className="inline-flex items-center p-1 rounded-xl bg-[#f5f6f8] dark:bg-[#14171c] border border-slate-200 dark:border-slate-800 shrink-0 self-start sm:self-auto"
            role="group"
            aria-label="Alternar layout de visualização"
          >
            <button
              type="button"
              onClick={() => onChangeViewMode('list')}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-white dark:bg-[#1b2029] text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <LayoutList className="w-3.5 h-3.5 shrink-0" />
              <span>Lista</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode('calendar')}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'calendar'
                  ? 'bg-white dark:bg-[#1b2029] text-[#1f5fd6] dark:text-[#5b9bff] shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5 shrink-0" />
              <span>Calendário</span>
            </button>
          </div>
        </div>
      </section>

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

      {viewMode === 'calendar' ? (
        <WeekCalendarView
          items={filteredItems}
          onEditItem={handleOpenEdit}
          onCycleStatus={handleCycleStatus}
          onNewForDate={(dateIso) => handleOpenNew(dateIso)}
        />
      ) : groupedDays.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#1b2029] border border-slate-200 dark:border-slate-800 px-6 py-12 text-center">
          <p className="text-base font-semibold text-slate-800 dark:text-slate-200">
            Nenhum atendimento encontrado
          </p>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
            Cadastre um novo atendimento técnico ou ajuste os filtros acima.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => handleOpenNew()}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#1f5fd6] text-white text-sm font-semibold hover:bg-[#1950b8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              + Novo atendimento
            </button>
            {items.length === 0 && (
              <button
                type="button"
                onClick={handleLoadSamples}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Carregar 3 exemplos
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedDays.map((group) => (
            <section key={group.dateKey || 'sem-data'} className="space-y-3">
              <h2 className="text-xs font-semibold tracking-wide text-slate-500 dark:text-slate-400 capitalize px-1">
                {group.label}
              </h2>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                {group.items.map((item) => {
                  const statusMeta = getStatusMeta(item.status);
                  const waUrl = buildWhatsAppUrl(item.tel);
                  const mapsUrl = buildMapsUrl(item.end);

                  return (
                    <article
                      key={item.id}
                      className="rounded-2xl bg-white dark:bg-[#1b2029] border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-3.5"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-3">
                          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                            {item.nome}
                          </h3>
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

                      <div className="flex items-center gap-2 flex-wrap pt-1 border-t border-slate-100 dark:border-slate-800/80">
                        <button
                          type="button"
                          onClick={() => handleCycleStatus(item)}
                          title="Toque para alternar o status"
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
                          onClick={() => handleOpenEdit(item)}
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
            </section>
          ))}
        </div>
      )}

      <AppointmentModal
        isOpen={modalOpen}
        editingItem={editingItem}
        defaultDate={defaultDate}
        onClose={() => setModalOpen(false)}
        onSave={(saved) => {
          onSaveItem(saved);
          setToastMessage(
            editingItem ? `Atendimento de ${saved.nome} atualizado.` : `Atendimento de ${saved.nome} agendado.`
          );
        }}
        onDelete={(id) => {
          onDeleteItem(id);
          setToastMessage('Atendimento removido da agenda.');
        }}
      />
    </div>
  );
};
