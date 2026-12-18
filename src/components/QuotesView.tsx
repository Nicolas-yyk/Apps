import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  FileDown,
  FileText,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { buildWhatsAppUrl } from '../types/agenda';
import {
  QUOTE_STATUS_OPTIONS,
  createQuoteEntityId,
  formatCurrencyBrl,
  getQuoteStatusMeta,
  type CompanyProfile,
  type Quote,
  type QuoteClient,
  type QuoteStatus,
} from '../types/quotes';
import { generateQuotePdf } from '../utils/quotePdf';
import { QuoteModal } from './QuoteModal';
import {
  Button,
  Card,
  EmptyState,
  FeedbackBanner,
  PageHeader,
} from './ui/Primitives';

interface QuotesViewProps {
  forcedSection?: 'quotes' | 'clients';
  openClientFormSignal?: number;
  company: CompanyProfile;
  clients: QuoteClient[];
  quotes: Quote[];
  onOpenCompanySettings: () => void;
  onSaveClient: (client: QuoteClient) => Promise<void>;
  onDeleteClient: (clientId: string) => Promise<void>;
  onSaveQuote: (quote: Quote) => Promise<void>;
  onDeleteQuote: (quoteId: string) => Promise<void>;
}

type QuotesSubTab = 'quotes' | 'clients';
type QuoteFilterStatus = 'todos' | QuoteStatus;

function getNextQuoteStatus(current: QuoteStatus): QuoteStatus {
  const order: QuoteStatus[] = ['rascunho', 'enviado', 'aprovado', 'recusado'];
  const idx = order.indexOf(current);
  return order[(idx + 1) % order.length];
}

export const QuotesView: React.FC<QuotesViewProps> = ({
  forcedSection,
  openClientFormSignal = 0,
  company,
  clients,
  quotes,
  onOpenCompanySettings,
  onSaveClient,
  onDeleteClient,
  onSaveQuote,
  onDeleteQuote,
}) => {
  const [subTab, setSubTab] = useState<QuotesSubTab>(forcedSection ?? 'quotes');
  const activeView: QuotesSubTab = forcedSection ?? subTab;

  const [quoteSearch, setQuoteSearch] = useState('');
  const [quoteStatusFilter, setQuoteStatusFilter] = useState<QuoteFilterStatus>('todos');
  const [quoteModalOpen, setQuoteModalOpen] = useState(false);
  const [editingQuote, setEditingQuote] = useState<Quote | null>(null);
  const [presetClient, setPresetClient] = useState<QuoteClient | null>(null);
  const [generatingPdfId, setGeneratingPdfId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Clients state
  const [clientSearch, setClientSearch] = useState('');
  const [clientFormOpen, setClientFormOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<QuoteClient | null>(null);
  const [cliName, setCliName] = useState('');
  const [cliPhone, setCliPhone] = useState('');
  const [cliAddress, setCliAddress] = useState('');
  const [cliEmail, setCliEmail] = useState('');
  const [cliNotes, setCliNotes] = useState('');
  const [clientError, setClientError] = useState<string | null>(null);
  const [confirmDeleteClientId, setConfirmDeleteClientId] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
  };

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    if (openClientFormSignal > 0) {
      openClientEditor(null);
    }
  }, [openClientFormSignal]);

  const quoteCounts = useMemo(() => {
    const map: Record<QuoteFilterStatus, number> = {
      todos: quotes.length,
      rascunho: 0,
      enviado: 0,
      aprovado: 0,
      recusado: 0,
    };
    for (const q of quotes) {
      if (q.status in map) map[q.status] += 1;
    }
    return map;
  }, [quotes]);

  const filteredQuotes = useMemo(() => {
    const q = quoteSearch.trim().toLowerCase();
    return quotes.filter((quote) => {
      if (quoteStatusFilter !== 'todos' && quote.status !== quoteStatusFilter) {
        return false;
      }
      if (!q) return true;
      return [
        quote.number,
        quote.clientName,
        quote.clientAddress,
        ...quote.items.map((i) => i.description),
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [quotes, quoteSearch, quoteStatusFilter]);

  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter((c) =>
      [c.name, c.phone, c.address, c.email].join(' ').toLowerCase().includes(q)
    );
  }, [clients, clientSearch]);

  const openClientEditor = (cli: QuoteClient | null) => {
    setEditingClient(cli);
    setCliName(cli?.name || '');
    setCliPhone(cli?.phone || '');
    setCliAddress(cli?.address || '');
    setCliEmail(cli?.email || '');
    setCliNotes(cli?.notes || '');
    setClientFormOpen(true);
    setClientError(null);
  };

  const handleSaveClientForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cliName.trim()) {
      setClientError('Informe o nome do cliente.');
      return;
    }
    const isEdit = Boolean(editingClient);
    await onSaveClient({
      id: editingClient?.id || createQuoteEntityId('cli'),
      name: cliName.trim(),
      phone: cliPhone.trim(),
      address: cliAddress.trim(),
      email: cliEmail.trim(),
      notes: cliNotes.trim(),
    });
    setClientFormOpen(false);
    setClientError(null);
    showToast(isEdit ? 'Dados do cliente atualizados.' : 'Cliente salvo na sua lista.');
  };

  const handleDeleteClientClick = async (id: string) => {
    if (confirmDeleteClientId !== id) {
      setConfirmDeleteClientId(id);
      window.setTimeout(() => {
        setConfirmDeleteClientId((cur) => (cur === id ? null : cur));
      }, 3000);
      return;
    }
    setConfirmDeleteClientId(null);
    await onDeleteClient(id);
    showToast('Cliente removido da lista.');
  };

  const handleCycleQuoteStatus = async (quote: Quote) => {
    const nextStatus = getNextQuoteStatus(quote.status);
    await onSaveQuote({ ...quote, status: nextStatus });
    const label = getQuoteStatusMeta(nextStatus).label;
    showToast(`${quote.number} marcado como ${label}.`);
  };

  const handleDownloadQuotePdf = async (quote: Quote) => {
    setGeneratingPdfId(quote.id);
    try {
      await generateQuotePdf(quote, company);
      showToast(`PDF ${quote.number}.pdf gerado.`);
    } catch {
      showToast('Não foi possível gerar o PDF agora.');
    } finally {
      setGeneratingPdfId(null);
    }
  };

  const buildQuoteWhatsAppUrl = (quote: Quote) => {
    const base = buildWhatsAppUrl(quote.clientPhone);
    if (!base) return null;
    const companyTitle = company.companyName.trim() || 'Agenda Técnica';
    const text = `Olá ${quote.clientName}! Segue o resumo do orçamento ${quote.number} (${companyTitle}) no valor total de ${formatCurrencyBrl(
      quote.total
    )}.`;
    return `${base}?text=${encodeURIComponent(text)}`;
  };

  return (
    <div className="space-y-5">
      {forcedSection ? (
        <PageHeader
          title={forcedSection === 'clients' ? 'Clientes' : 'Orçamentos'}
          subtitle={
            forcedSection === 'clients'
              ? `${clients.length} cliente(s) cadastrado(s) para atendimentos e propostas.`
              : `${quotes.length} orçamento(s) registrado(s) com envio rápido em PDF.`
          }
          action={
            forcedSection === 'quotes' ? (
              <Button
                onClick={() => {
                  setEditingQuote(null);
                  setPresetClient(null);
                  setQuoteModalOpen(true);
                }}
              >
                <Plus className="w-4 h-4" />
                <span>Novo orçamento</span>
              </Button>
            ) : (
              <Button onClick={() => openClientEditor(null)}>
                <UserPlus className="w-4 h-4" />
                <span>Novo cliente</span>
              </Button>
            )
          }
        />
      ) : (
        <Card className="p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F4F7FB] dark:bg-[#0B1220] border border-[#DCE4F0] dark:border-[#24354F] overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={() => setSubTab('quotes')}
              className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'quotes'
                  ? 'bg-white dark:bg-[#172438] text-[#2563EB] dark:text-[#60A5FA] shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
              }`}
            >
              <FileText className="w-4 h-4 shrink-0" />
              <span>
                Orçamentos <span className="font-mono tabular-nums">({quotes.length})</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSubTab('clients')}
              className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'clients'
                  ? 'bg-white dark:bg-[#172438] text-[#2563EB] dark:text-[#60A5FA] shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>
                Clientes <span className="font-mono tabular-nums">({clients.length})</span>
              </span>
            </button>
          </div>

          {activeView === 'quotes' && (
            <Button
              onClick={() => {
                setEditingQuote(null);
                setPresetClient(null);
                setQuoteModalOpen(true);
              }}
            >
              <Plus className="w-4 h-4" />
              <span>Novo orçamento</span>
            </Button>
          )}
        </Card>
      )}

      {toastMessage && (
        <FeedbackBanner
          tone="success"
          message={toastMessage}
          onClose={() => setToastMessage(null)}
        />
      )}

      {activeView === 'quotes' &&
        (company.companyName.trim() ? (
          <Card className="px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {company.logoDataUrl ? (
                <img
                  src={company.logoDataUrl}
                  alt={company.companyName}
                  className="w-10 h-10 rounded-xl object-contain bg-[#F4F7FB] dark:bg-[#0B1220] border border-[#DCE4F0] dark:border-[#24354F] p-1 shrink-0"
                />
              ) : (
                <div className="w-10 h-10 rounded-xl bg-[#F4F7FB] dark:bg-[#0B1220] border border-[#DCE4F0] dark:border-[#24354F] flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5 text-slate-400" />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9] truncate">
                  {company.companyName}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {[company.companyPhone, company.companyDoc, company.companyAddress]
                    .filter(Boolean)
                    .join(' · ') || 'Cabeçalho padrão dos PDFs'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenCompanySettings}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DCE4F0] dark:border-[#24354F] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#EEF3FA] dark:hover:bg-[#1E2F49] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Editar empresa
            </button>
          </Card>
        ) : (
          <Card className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
            <span className="text-slate-600 dark:text-slate-300">
              Configure o nome, logotipo e endereço da sua empresa para o cabeçalho dos PDFs.
            </span>
            <button
              type="button"
              onClick={onOpenCompanySettings}
              className="font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Configurar empresa
            </button>
          </Card>
        ))}

      {/* Lista de Orçamentos */}
      {activeView === 'quotes' && (
        <div className="space-y-4">
          <div className="space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={quoteSearch}
                onChange={(e) => setQuoteSearch(e.target.value)}
                placeholder="Buscar orçamento por cliente, número ou serviço"
                className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl border border-[#DCE4F0] dark:border-[#24354F] bg-white dark:bg-[#172438] text-[#0F172A] dark:text-[#F1F5F9] text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB] dark:focus:ring-[#3B82F6]"
              />
            </div>

            {quotes.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setQuoteStatusFilter('todos')}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    quoteStatusFilter === 'todos'
                      ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1220] dark:border-[#F1F5F9]'
                      : 'bg-white dark:bg-[#172438] text-slate-700 dark:text-slate-300 border-[#DCE4F0] dark:border-[#24354F] hover:bg-[#EEF3FA] dark:hover:bg-[#1E2F49]'
                  }`}
                >
                  Todos <span className="font-mono tabular-nums ml-1">({quoteCounts.todos})</span>
                </button>
                {QUOTE_STATUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setQuoteStatusFilter(opt.key)}
                    className={`min-h-[40px] px-3.5 py-1.5 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      quoteStatusFilter === opt.key
                        ? opt.badgeClass + ' border-transparent'
                        : 'bg-white dark:bg-[#172438] text-slate-700 dark:text-slate-300 border-[#DCE4F0] dark:border-[#24354F] hover:bg-[#EEF3FA] dark:hover:bg-[#1E2F49]'
                    }`}
                  >
                    {opt.label}{' '}
                    <span className="font-mono tabular-nums ml-1">({quoteCounts[opt.key]})</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {filteredQuotes.length === 0 ? (
            <EmptyState
              icon={<FileText className="w-5 h-5" />}
              title={
                quotes.length === 0
                  ? 'Nenhum orçamento criado ainda'
                  : 'Nenhum orçamento neste filtro'
              }
              description="Crie um orçamento selecionando um cliente e os serviços para gerar o PDF profissional na hora."
              action={
                <Button
                  onClick={() => {
                    setEditingQuote(null);
                    setPresetClient(null);
                    setQuoteModalOpen(true);
                  }}
                >
                  <Plus className="w-4 h-4" />
                  <span>Novo orçamento</span>
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              {filteredQuotes.map((quote) => {
                const st = getQuoteStatusMeta(quote.status);
                const waUrl = buildQuoteWhatsAppUrl(quote);
                const isGeneratingPdf = generatingPdfId === quote.id;

                return (
                  <article
                    key={quote.id}
                    className="rounded-2xl bg-white dark:bg-[#172438] border border-[#DCE4F0] dark:border-[#24354F] p-4 flex flex-col justify-between gap-3.5"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {quote.number}
                            {quote.issueDate
                              ? ` · ${quote.issueDate.split('-').reverse().join('/')}`
                              : ''}
                          </p>
                          <h3 className="text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9] truncate">
                            {quote.clientName}
                          </h3>
                        </div>

                        <span className="font-mono tabular-nums text-base font-bold text-[#2563EB] dark:text-[#60A5FA] shrink-0">
                          {formatCurrencyBrl(quote.total)}
                        </span>
                      </div>

                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {quote.items.length} {quote.items.length === 1 ? 'serviço' : 'serviços'}
                        {quote.clientAddress ? ` · ${quote.clientAddress}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap pt-2.5 border-t border-[#DCE4F0]/70 dark:border-[#24354F]">
                      <button
                        type="button"
                        onClick={() => handleCycleQuoteStatus(quote)}
                        title="Toque para alternar o status"
                        className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-opacity hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer ${st.badgeClass}`}
                      >
                        <span>{st.label}</span>
                        <RefreshCw className="w-3 h-3" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDownloadQuotePdf(quote)}
                        disabled={isGeneratingPdf}
                        className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#2563EB] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#1D4ED8] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
                      >
                        <FileDown className="w-3.5 h-3.5" />
                        <span>{isGeneratingPdf ? 'Gerando...' : 'Baixar PDF'}</span>
                      </button>

                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#DCE4F0] dark:border-[#24354F] text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#EEF3FA] dark:hover:bg-[#1E2F49] transition-colors whitespace-nowrap shrink-0"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>WhatsApp</span>
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setEditingQuote(quote);
                          setPresetClient(null);
                          setQuoteModalOpen(true);
                        }}
                        className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#DCE4F0] dark:border-[#24354F] text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#EEF3FA] dark:hover:bg-[#1E2F49] transition-colors whitespace-nowrap shrink-0 ml-auto cursor-pointer"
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
      )}

      {/* Cadastro de Clientes */}
      {activeView === 'clients' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={clientSearch}
                onChange={(e) => setClientSearch(e.target.value)}
                placeholder="Buscar cliente por nome, telefone ou endereço"
                className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl border border-[#DCE4F0] dark:border-[#24354F] bg-white dark:bg-[#172438] text-[#0F172A] dark:text-[#F1F5F9] text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB] dark:focus:ring-[#3B82F6]"
              />
            </div>

            {!forcedSection && (
              <Button onClick={() => openClientEditor(null)}>
                <Plus className="w-4 h-4" />
                <span>Adicionar cliente</span>
              </Button>
            )}
          </div>

          {clientFormOpen && (
            <form
              onSubmit={handleSaveClientForm}
              className="rounded-2xl bg-white dark:bg-[#172438] border border-[#DCE4F0] dark:border-[#24354F] p-4 sm:p-5 space-y-3.5"
            >
              <h3 className="text-base font-bold text-[#0F172A] dark:text-[#F1F5F9]">
                {editingClient ? 'Editar cliente' : 'Novo cliente'}
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Nome completo ou empresa
                  </label>
                  <input
                    type="text"
                    value={cliName}
                    onChange={(e) => setCliName(e.target.value)}
                    placeholder="Nome do cliente"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DCE4F0] dark:border-[#24354F] bg-[#F4F7FB] dark:bg-[#0B1220] text-sm text-[#0F172A] dark:text-[#F1F5F9] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Telefone / WhatsApp
                  </label>
                  <input
                    type="tel"
                    value={cliPhone}
                    onChange={(e) => setCliPhone(e.target.value)}
                    placeholder="(00) 00000-0000"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DCE4F0] dark:border-[#24354F] bg-[#F4F7FB] dark:bg-[#0B1220] text-sm text-[#0F172A] dark:text-[#F1F5F9] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Endereço
                  </label>
                  <input
                    type="text"
                    value={cliAddress}
                    onChange={(e) => setCliAddress(e.target.value)}
                    placeholder="Rua, número, bairro, cidade"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DCE4F0] dark:border-[#24354F] bg-[#F4F7FB] dark:bg-[#0B1220] text-sm text-[#0F172A] dark:text-[#F1F5F9] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    E-mail (opcional)
                  </label>
                  <input
                    type="email"
                    value={cliEmail}
                    onChange={(e) => setCliEmail(e.target.value)}
                    placeholder="cliente@email.com"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DCE4F0] dark:border-[#24354F] bg-[#F4F7FB] dark:bg-[#0B1220] text-sm text-[#0F172A] dark:text-[#F1F5F9] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Observações
                </label>
                <input
                  type="text"
                  value={cliNotes}
                  onChange={(e) => setCliNotes(e.target.value)}
                  placeholder="Referência, contato do síndico, etc."
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DCE4F0] dark:border-[#24354F] bg-[#F4F7FB] dark:bg-[#0B1220] text-sm text-[#0F172A] dark:text-[#F1F5F9] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>

              {clientError && (
                <p className="text-xs font-medium text-[#DC2626] dark:text-rose-400">
                  {clientError}
                </p>
              )}

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-1">
                <Button
                  variant="secondary"
                  onClick={() => setClientFormOpen(false)}
                >
                  Cancelar
                </Button>
                <Button type="submit">
                  Salvar cliente
                </Button>
              </div>
            </form>
          )}

          {filteredClients.length === 0 ? (
            <EmptyState
              icon={<Users className="w-5 h-5" />}
              title={
                clients.length === 0
                  ? 'Nenhum cliente cadastrado ainda'
                  : 'Nenhum cliente encontrado'
              }
              description="Adicione seus clientes para selecioná-los rapidamente ao criar orçamentos."
              action={
                !clientFormOpen ? (
                  <Button onClick={() => openClientEditor(null)}>
                    <UserPlus className="w-4 h-4" />
                    <span>Adicionar cliente</span>
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredClients.map((cli) => {
                const waUrl = buildWhatsAppUrl(cli.phone);
                return (
                  <article
                    key={cli.id}
                    className="rounded-2xl bg-white dark:bg-[#172438] border border-[#DCE4F0] dark:border-[#24354F] p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <h3 className="text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                        {cli.name}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                        {cli.phone || 'Sem telefone'}
                        {cli.address ? ` · ${cli.address}` : ''}
                      </p>
                      {cli.notes && (
                        <p className="text-xs text-slate-500 dark:text-slate-400">{cli.notes}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap pt-2.5 border-t border-[#DCE4F0]/70 dark:border-[#24354F]">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingQuote(null);
                          setPresetClient(cli);
                          setQuoteModalOpen(true);
                        }}
                        className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#2563EB] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#1D4ED8] cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Orçamento</span>
                      </button>

                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#DCE4F0] dark:border-[#24354F] text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-[#EEF3FA] dark:hover:bg-[#1E2F49]"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>WhatsApp</span>
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={() => openClientEditor(cli)}
                        className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#DCE4F0] dark:border-[#24354F] text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-[#EEF3FA] dark:hover:bg-[#1E2F49] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Editar</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteClientClick(cli.id)}
                        className="min-h-[40px] px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-900/60 text-xs font-medium text-[#DC2626] dark:text-rose-400 inline-flex items-center gap-1.5 hover:bg-rose-50 dark:hover:bg-rose-950/30 ml-auto cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{confirmDeleteClientId === cli.id ? 'Confirmar?' : 'Excluir'}</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      <QuoteModal
        isOpen={quoteModalOpen}
        editingQuote={editingQuote}
        initialClient={presetClient}
        existingQuotes={quotes}
        clients={clients}
        company={company}
        onClose={() => {
          setQuoteModalOpen(false);
          setPresetClient(null);
        }}
        onSaveQuote={onSaveQuote}
        onDeleteQuote={onDeleteQuote}
        onCreateClient={async (cli) => {
          await onSaveClient(cli);
          showToast(`Cliente ${cli.name} salvo na lista.`);
        }}
        onActionNotice={showToast}
      />
    </div>
  );
};
