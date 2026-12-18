import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  Appointment,
  AppointmentStatus,
  SERVICE_TYPES,
  STATUS_OPTIONS,
  createAppointmentId,
  getTodayIsoDate,
} from '../types/agenda';

interface AppointmentModalProps {
  isOpen: boolean;
  editingItem: Appointment | null;
  defaultDate?: string;
  onClose: () => void;
  onSave: (item: Appointment) => void;
  onDelete: (id: string) => void;
}

export const AppointmentModal: React.FC<AppointmentModalProps> = ({
  isOpen,
  editingItem,
  defaultDate,
  onClose,
  onSave,
  onDelete,
}) => {
  const [nome, setNome] = useState('');
  const [tel, setTel] = useState('');
  const [srv, setSrv] = useState<string>(SERVICE_TYPES[0]);
  const [end, setEnd] = useState('');
  const [data, setData] = useState(getTodayIsoDate());
  const [hora, setHora] = useState('');
  const [status, setStatus] = useState<AppointmentStatus>('pendente');
  const [obs, setObs] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [nameError, setNameError] = useState(false);

  const nameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (editingItem) {
      setNome(editingItem.nome || '');
      setTel(editingItem.tel || '');
      setSrv(editingItem.srv || SERVICE_TYPES[0]);
      setEnd(editingItem.end || '');
      setData(editingItem.data || getTodayIsoDate());
      setHora(editingItem.hora || '');
      setStatus(editingItem.status || 'pendente');
      setObs(editingItem.obs || '');
    } else {
      setNome('');
      setTel('');
      setSrv(SERVICE_TYPES[0]);
      setEnd('');
      setData(defaultDate || getTodayIsoDate());
      setHora('');
      setStatus('pendente');
      setObs('');
    }
    setConfirmDelete(false);
    setNameError(false);
  }, [isOpen, editingItem, defaultDate]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!confirmDelete) return;
    const timer = window.setTimeout(() => setConfirmDelete(false), 3000);
    return () => window.clearTimeout(timer);
  }, [confirmDelete]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = nome.trim();
    if (!trimmedName) {
      setNameError(true);
      nameInputRef.current?.focus();
      return;
    }

    onSave({
      id: editingItem?.id ?? createAppointmentId(),
      nome: trimmedName,
      tel: tel.trim(),
      srv,
      end: end.trim(),
      data,
      hora,
      status,
      obs: obs.trim(),
    });
    onClose();
  };

  const handleDeleteClick = () => {
    if (!editingItem) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    onDelete(editingItem.id);
    onClose();
  };

  const fieldClass =
    'w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#DCE4F0] dark:border-[#24354F] bg-white dark:bg-[#172438] text-[#0F172A] dark:text-[#F1F5F9] text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB] dark:focus:ring-[#3B82F6]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="appointment-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#F4F7FB] dark:bg-[#0B1220] border-t sm:border border-[#DCE4F0] dark:border-[#24354F] shadow-xl">
        <div className="sm:hidden flex justify-center pt-3 pb-1">
          <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        <div className="flex items-center justify-between px-5 pt-3 sm:pt-5 pb-3 border-b border-[#DCE4F0] dark:border-[#24354F]">
          <h2
            id="appointment-modal-title"
            className="text-lg font-bold text-[#0F172A] dark:text-[#F1F5F9]"
          >
            {editingItem ? 'Editar atendimento' : 'Novo atendimento'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-[#EEF3FA] dark:hover:bg-[#172438] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5">
          <div>
            <label
              htmlFor="f_nome"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
            >
              Cliente
            </label>
            <input
              ref={nameInputRef}
              id="f_nome"
              type="text"
              value={nome}
              onChange={(e) => {
                setNome(e.target.value);
                if (nameError) setNameError(false);
              }}
              placeholder="Nome completo ou condomínio"
              className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border bg-white dark:bg-[#172438] text-[#0F172A] dark:text-[#F1F5F9] text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB] ${
                nameError
                  ? 'border-[#DC2626] dark:border-rose-500'
                  : 'border-[#DCE4F0] dark:border-[#24354F]'
              }`}
            />
            {nameError && (
              <p className="mt-1 text-xs text-[#DC2626] dark:text-rose-400">
                Informe o nome do cliente para salvar.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="f_tel"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
              >
                Telefone / WhatsApp
              </label>
              <input
                id="f_tel"
                type="tel"
                value={tel}
                onChange={(e) => setTel(e.target.value)}
                placeholder="(00) 00000-0000"
                className={fieldClass}
              />
            </div>

            <div>
              <label
                htmlFor="f_srv"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
              >
                Serviço
              </label>
              <select
                id="f_srv"
                value={srv}
                onChange={(e) => setSrv(e.target.value)}
                className={fieldClass}
              >
                {SERVICE_TYPES.map((service) => (
                  <option key={service} value={service}>
                    {service}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="f_end"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
            >
              Endereço
            </label>
            <input
              id="f_end"
              type="text"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
              placeholder="Rua, número, bairro"
              className={fieldClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="f_data"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
              >
                Data
              </label>
              <input
                id="f_data"
                type="date"
                value={data}
                onChange={(e) => setData(e.target.value)}
                className={`${fieldClass} font-mono`}
              />
            </div>

            <div>
              <label
                htmlFor="f_hora"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
              >
                Hora
              </label>
              <input
                id="f_hora"
                type="time"
                value={hora}
                onChange={(e) => setHora(e.target.value)}
                className={`${fieldClass} font-mono`}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="f_st"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
            >
              Status
            </label>
            <select
              id="f_st"
              value={status}
              onChange={(e) => setStatus(e.target.value as AppointmentStatus)}
              className={fieldClass}
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="f_obs"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
            >
              Observações
            </label>
            <textarea
              id="f_obs"
              rows={3}
              value={obs}
              onChange={(e) => setObs(e.target.value)}
              placeholder="Defeito relatado, peças, valor..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE4F0] dark:border-[#24354F] bg-white dark:bg-[#172438] text-[#0F172A] dark:text-[#F1F5F9] text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>

          <div className="flex items-center gap-2.5 pt-2 pb-safe">
            {editingItem && (
              <button
                type="button"
                onClick={handleDeleteClick}
                className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-[#DC2626] dark:text-rose-400 text-sm font-semibold hover:bg-rose-100 dark:hover:bg-rose-950/70 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {confirmDelete ? 'Confirmar?' : 'Excluir'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl border border-[#DCE4F0] dark:border-[#24354F] bg-white dark:bg-[#172438] text-slate-700 dark:text-slate-200 text-sm font-medium hover:bg-[#EEF3FA] dark:hover:bg-[#1E2F49] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Fechar
            </button>
            <button
              type="submit"
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Salvar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
