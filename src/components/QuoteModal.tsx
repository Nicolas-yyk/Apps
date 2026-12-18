import React, { useEffect, useMemo, useState } from 'react';
import { FileDown, Plus, Trash2, UserPlus, X } from 'lucide-react';
import { getTodayIsoDate } from '../types/agenda';
import {
  QUOTE_STATUS_OPTIONS,
  addDaysToIso,
  computeQuoteTotals,
  createQuoteEntityId,
  formatCurrencyBrl,
  generateNextQuoteNumber,
  type CompanyProfile,
  type Quote,
  type QuoteClient,
  type QuoteItem,
  type QuoteStatus,
} from '../types/quotes';
import { generateQuotePdf } from '../utils/quotePdf';

interface QuoteModalProps {
  isOpen: boolean;
  editingQuote: Quote | null;
  initialClient?: QuoteClient | null;
  existingQuotes: Quote[];
  clients: QuoteClient[];
  company: CompanyProfile;
  onClose: () => void;
  onSaveQuote: (quote: Quote) => Promise<void>;
  onDeleteQuote: (quoteId: string) => Promise<void>;
  onCreateClient: (client: QuoteClient) => Promise<void>;
  onActionNotice?: (message: string) => void;
}

function makeEmptyItem(): QuoteItem {
  return {
    id: createQuoteEntityId('qi'),
    description: '',
    quantity: 1,
    unitPrice: 0,
  };
}

export const QuoteModal: React.FC<QuoteModalProps> = ({
  isOpen,
  editingQuote,
  initialClient = null,
  existingQuotes,
  clients,
  company,
  onClose,
  onSaveQuote,
  onDeleteQuote,
  onCreateClient,
  onActionNotice,
}) => {
  const [number, setNumber] = useState('');
  const [issueDate, setIssueDate] = useState(getTodayIsoDate());
  const [validUntil, setValidUntil] = useState(addDaysToIso(getTodayIsoDate(), 7));
  const [status, setStatus] = useState<QuoteStatus>('rascunho');

  const [selectedClientId, setSelectedClientId] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientAddress, setClientAddress] = useState('');

  const [showNewClientBox, setShowNewClientBox] = useState(false);
  const [newCliName, setNewCliName] = useState('');
  const [newCliPhone, setNewCliPhone] = useState('');
  const [newCliAddress, setNewCliAddress] = useState('');
  const [savingClient, setSavingClient] = useState(false);

  const [items, setItems] = useState<QuoteItem[]>([makeEmptyItem()]);
  const [discount, setDiscount] = useState<number>(0);
  const [notes, setNotes] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (editingQuote) {
      setNumber(editingQuote.number);
      setIssueDate(editingQuote.issueDate || getTodayIsoDate());
      setValidUntil(editingQuote.validUntil || addDaysToIso(getTodayIsoDate(), 7));
      setStatus(editingQuote.status);
      setSelectedClientId(editingQuote.clientId || '');
      setClientName(editingQuote.clientName || '');
      setClientPhone(editingQuote.clientPhone || '');
      setClientAddress(editingQuote.clientAddress || '');
      setItems(
        editingQuote.items.length > 0
          ? editingQuote.items.map((it) => ({ ...it }))
          : [makeEmptyItem()]
      );
      setDiscount(editingQuote.discount || 0);
      setNotes(editingQuote.notes || '');
    } else {
      const today = getTodayIsoDate();
      setNumber(generateNextQuoteNumber(existingQuotes));
      setIssueDate(today);
      setValidUntil(addDaysToIso(today, 7));
      setStatus('rascunho');
      setSelectedClientId(initialClient?.id || '');
      setClientName(initialClient?.name || '');
      setClientPhone(initialClient?.phone || '');
      setClientAddress(initialClient?.address || '');
      setItems([makeEmptyItem()]);
      setDiscount(0);
      setNotes('Validade da proposta: 7 dias. Garantia de 90 dias nos serviços executados.');
    }
    setShowNewClientBox(false);
    setNewCliName('');
    setNewCliPhone('');
    setNewCliAddress('');
    setConfirmDelete(false);
    setErrorMsg(null);
  }, [isOpen, editingQuote, initialClient, existingQuotes]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, submitting, onClose]);

  useEffect(() => {
    if (!confirmDelete) return;
    const timer = window.setTimeout(() => setConfirmDelete(false), 3000);
    return () => window.clearTimeout(timer);
  }, [confirmDelete]);

  const totals = useMemo(() => computeQuoteTotals(items, discount), [items, discount]);

  if (!isOpen) return null;

  const handleSelectClient = (clientId: string) => {
    setSelectedClientId(clientId);
    const found = clients.find((c) => c.id === clientId);
    if (found) {
      setClientName(found.name);
      setClientPhone(found.phone);
      setClientAddress(found.address);
      setErrorMsg(null);
    }
  };

  const handleSaveInlineClient = async () => {
    const cleanName = newCliName.trim();
    if (!cleanName) {
      setErrorMsg('Informe o nome do novo cliente.');
      return;
    }
    setSavingClient(true);
    setErrorMsg(null);
    try {
      const created: QuoteClient = {
        id: createQuoteEntityId('cli'),
        name: cleanName,
        phone: newCliPhone.trim(),
        address: newCliAddress.trim(),
        email: '',
        notes: '',
      };
      await onCreateClient(created);
      setSelectedClientId(created.id);
      setClientName(created.name);
      setClientPhone(created.phone);
      setClientAddress(created.address);
      setShowNewClientBox(false);
      setNewCliName('');
      setNewCliPhone('');
      setNewCliAddress('');
    } catch {
      setErrorMsg('Não foi possível salvar o cliente agora.');
    } finally {
      setSavingClient(false);
    }
  };

  const handleUpdateItem = (id: string, patch: Partial<QuoteItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => (prev.length <= 1 ? prev : prev.filter((it) => it.id !== id)));
  };

  const handleSaveAndMaybePdf = async (generatePdf: boolean) => {
    if (!clientName.trim()) {
      setErrorMsg('Selecione um cliente da lista ou crie um novo cliente.');
      return;
    }

    const validItems = items
      .map((it) => ({
        ...it,
        description: it.description.trim(),
        quantity: Math.max(0.01, Number(it.quantity) || 1),
        unitPrice: Math.max(0, Number(it.unitPrice) || 0),
      }))
      .filter((it) => it.description.length > 0);

    if (validItems.length === 0) {
      setErrorMsg('Adicione pelo menos um serviço ou material com descrição.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const finalTotals = computeQuoteTotals(validItems, discount);
      const nextStatus: QuoteStatus =
        generatePdf && status === 'rascunho' ? 'enviado' : status;

      const payload: Quote = {
        id: editingQuote?.id || createQuoteEntityId('orc'),
        number: number.trim() || generateNextQuoteNumber(existingQuotes),
        clientId: selectedClientId,
        clientName: clientName.trim(),
        clientPhone: clientPhone.trim(),
        clientAddress: clientAddress.trim(),
        issueDate,
        validUntil,
        status: nextStatus,
        items: validItems,
        discount: finalTotals.discount,
        total: finalTotals.total,
        notes: notes.trim(),
      };

      await onSaveQuote(payload);
      if (generatePdf) {
        await generateQuotePdf(payload, company);
        onActionNotice?.(`Orçamento ${payload.number} salvo e PDF gerado.`);
      } else {
        onActionNotice?.(`Orçamento ${payload.number} salvo.`);
      }
      onClose();
    } catch {
      setErrorMsg('Não foi possível salvar o orçamento. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!editingQuote) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setSubmitting(true);
    try {
      await onDeleteQuote(editingQuote.id);
      onActionNotice?.(`Orçamento ${editingQuote.number} excluído.`);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quote-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="w-full sm:max-w-2xl max-h-[94dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#f5f6f8] dark:bg-[#14171c] border-t sm:border border-slate-200 dark:border-slate-800 shadow-2xl">
        <div className="sm:hidden flex justify-center pt-3 pb-1">
          <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        <div className="flex items-center justify-between px-5 pt-3 sm:pt-5 pb-3 border-b border-slate-200 dark:border-slate-800">
          <h2
            id="quote-modal-title"
            className="text-lg font-bold text-slate-900 dark:text-slate-100"
          >
            {editingQuote ? `Editar ${editingQuote.number}` : 'Novo orçamento'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Identificação e datas */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Número
              </label>
              <input
                type="text"
                value={number}
                onChange={(e) => setNumber(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1d2128] text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1f5fd6]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Emissão
              </label>
              <input
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1d2128] text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1f5fd6]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Validade
              </label>
              <input
                type="date"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1d2128] text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1f5fd6]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as QuoteStatus)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1d2128] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1f5fd6]"
              >
                {QUOTE_STATUS_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Cliente: selecionar da lista ou criar novo na hora */}
          <div className="rounded-2xl bg-white dark:bg-[#1b2029] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Cliente do orçamento
              </span>
              <button
                type="button"
                onClick={() => setShowNewClientBox((prev) => !prev)}
                className="min-h-[36px] px-3 py-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#1f5fd6] dark:text-[#5b9bff] inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{showNewClientBox ? 'Fechar cadastro' : '+ Novo cliente'}</span>
              </button>
            </div>

            {!showNewClientBox && (
              <div className="space-y-3">
                <select
                  value={selectedClientId}
                  onChange={(e) => handleSelectClient(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#f5f6f8] dark:bg-[#14171c] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1f5fd6]"
                >
                  <option value="">
                    {clients.length === 0
                      ? 'Nenhum cliente cadastrado ainda — clique em + Novo cliente'
                      : 'Selecione um cliente salvo...'}
                  </option>
                  {clients.map((cli) => (
                    <option key={cli.id} value={cli.id}>
                      {cli.name}
                      {cli.phone ? ` · ${cli.phone}` : ''}
                    </option>
                  ))}
                </select>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Nome do cliente"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#f5f6f8] dark:bg-[#14171c] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1f5fd6]"
                  />
                  <input
                    type="tel"
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value)}
                    placeholder="Telefone / WhatsApp"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#f5f6f8] dark:bg-[#14171c] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1f5fd6]"
                  />
                </div>
                <input
                  type="text"
                  value={clientAddress}
                  onChange={(e) => setClientAddress(e.target.value)}
                  placeholder="Endereço do cliente"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#f5f6f8] dark:bg-[#14171c] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1f5fd6]"
                />
              </div>
            )}

            {showNewClientBox && (
              <div className="rounded-xl bg-[#f5f6f8] dark:bg-[#14171c] border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Cadastrar cliente e salvar na lista
                </p>
                <input
                  type="text"
                  value={newCliName}
                  onChange={(e) => setNewCliName(e.target.value)}
                  placeholder="Nome completo ou condomínio"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1b2029] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1f5fd6]"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="tel"
                    value={newCliPhone}
                    onChange={(e) => setNewCliPhone(e.target.value)}
                    placeholder="Telefone / WhatsApp"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1b2029] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1f5fd6]"
                  />
                  <input
                    type="text"
                    value={newCliAddress}
                    onChange={(e) => setNewCliAddress(e.target.value)}
                    placeholder="Endereço (rua, número, bairro)"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1b2029] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1f5fd6]"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSaveInlineClient}
                  disabled={savingClient}
                  className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[#1f5fd6] text-white text-xs font-semibold hover:bg-[#1950b8] transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {savingClient ? 'Salvando cliente...' : 'Salvar cliente e usar neste orçamento'}
                </button>
              </div>
            )}
          </div>

          {/* Serviços e valores */}
          <div className="rounded-2xl bg-white dark:bg-[#1b2029] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Serviços e valores
              </span>
              <button
                type="button"
                onClick={() => setItems((prev) => [...prev, makeEmptyItem()])}
                className="min-h-[36px] px-3 py-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#1f5fd6] dark:text-[#5b9bff] inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Adicionar serviço</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {items.map((item, idx) => {
                const rowSub =
                  Math.max(0, Number(item.quantity) || 0) *
                  Math.max(0, Number(item.unitPrice) || 0);
                return (
                  <div
                    key={item.id}
                    className="rounded-xl bg-[#f5f6f8] dark:bg-[#14171c] border border-slate-200 dark:border-slate-800 p-3 space-y-2.5"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={item.description}
                        onChange={(e) =>
                          handleUpdateItem(item.id, { description: e.target.value })
                        }
                        placeholder={`Descrição do serviço ou peça #${idx + 1}`}
                        className="flex-1 min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1b2029] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1f5fd6]"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(item.id)}
                        disabled={items.length <= 1}
                        aria-label="Remover item"
                        className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-35 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5 items-center">
                      <div>
                        <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                          Qtd.
                        </label>
                        <input
                          type="number"
                          min="0.01"
                          step="any"
                          value={item.quantity}
                          onChange={(e) =>
                            handleUpdateItem(item.id, {
                              quantity: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1b2029] text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1f5fd6]"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                          Valor unit. (R$)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.unitPrice}
                          onChange={(e) =>
                            handleUpdateItem(item.id, {
                              unitPrice: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1b2029] text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1f5fd6]"
                        />
                      </div>

                      <div className="text-right">
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                          Subtotal
                        </span>
                        <span className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {formatCurrencyBrl(rowSub)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Desconto (R$)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={discount}
                  onChange={(e) => setDiscount(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#f5f6f8] dark:bg-[#14171c] text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1f5fd6]"
                />
              </div>

              <div className="flex flex-col justify-end items-start sm:items-end">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Total do orçamento
                </span>
                <span className="text-xl font-bold font-mono tabular-nums text-[#1f5fd6] dark:text-[#5b9bff]">
                  {formatCurrencyBrl(totals.total)}
                </span>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Observações e condições de pagamento
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Prazo de execução, formas de pagamento, garantia..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1d2128] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1f5fd6]"
            />
          </div>

          {errorMsg && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{errorMsg}</p>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1b2029] rounded-b-2xl flex flex-wrap items-center gap-2.5 pb-safe">
          {editingQuote && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={submitting}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 text-xs sm:text-sm font-semibold hover:bg-rose-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {confirmDelete ? 'Confirmar?' : 'Excluir'}
            </button>
          )}

          <button
            type="button"
            onClick={() => handleSaveAndMaybePdf(false)}
            disabled={submitting}
            className="flex-1 min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#14171c] text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            Salvar rascunho
          </button>

          <button
            type="button"
            onClick={() => handleSaveAndMaybePdf(true)}
            disabled={submitting}
            className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-[#1f5fd6] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#1950b8] transition-colors whitespace-nowrap cursor-pointer"
          >
            <FileDown className="w-4 h-4 shrink-0" />
            <span>{submitting ? 'Gerando...' : 'Concluir e gerar PDF'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
