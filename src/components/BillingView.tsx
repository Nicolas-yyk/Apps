import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  QrCode,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type { User } from 'firebase/auth';

export interface BillingStatusData {
  gatewayConfigured: boolean;
  priceBrl: number;
  trialDays: number;
  planStatus: 'none' | 'active' | 'past_due' | 'canceled';
  paymentMethod: 'none' | 'card' | 'pix';
  autoRenew: boolean;
  currentPeriodEnd: string | null;
}

interface BillingViewProps {
  user: User;
  trialEndsAt: Date | null;
  trialRemainingDays: number;
  trialActive: boolean;
  billing: BillingStatusData | null;
  onRefreshBilling: () => Promise<void>;
}

interface PixCheckoutState {
  paymentId: string;
  qrCode: string;
  qrCodeBase64: string | null;
  expiresAt: string | null;
}

export const BillingView: React.FC<BillingViewProps> = ({
  user,
  trialEndsAt,
  trialRemainingDays,
  trialActive,
  billing,
  onRefreshBilling,
}) => {
  const [methodTab, setMethodTab] = useState<'card' | 'pix'>('card');
  const [pixAutoRenew, setPixAutoRenew] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [cardCheckoutUrl, setCardCheckoutUrl] = useState<string | null>(null);
  const [pixData, setPixData] = useState<PixCheckoutState | null>(null);
  const [copiedPix, setCopiedPix] = useState(false);

  const isPaidActive = billing?.planStatus === 'active';
  const gatewayConfigured = billing?.gatewayConfigured ?? false;

  const formatDate = (isoOrDate: string | Date | null) => {
    if (!isoOrDate) return '—';
    const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };

  const handleStartCardSubscription = async () => {
    setLoading(true);
    setError(null);
    setInfo(null);
    setCardCheckoutUrl(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/billing/create-card-subscription', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
      const data = (await res.json()) as {
        initPoint?: string;
        error?: string;
        requiresSetup?: boolean;
      };
      if (!res.ok || !data.initPoint) {
        setError(data.error || 'Não foi possível iniciar a assinatura no cartão.');
        return;
      }
      setCardCheckoutUrl(data.initPoint);
      setInfo('Link seguro de assinatura gerado. Toque no botão abaixo para autorizar a cobrança mensal de R$ 9,80.');
    } catch {
      setError('Falha ao conectar com o servidor de cobrança.');
    } finally {
      setLoading(false);
    }
  };

  const handleGeneratePix = async () => {
    setLoading(true);
    setError(null);
    setInfo(null);
    setPixData(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/billing/create-pix-payment', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ autoRenew: pixAutoRenew }),
      });
      const data = (await res.json()) as {
        paymentId?: string;
        qrCode?: string;
        qrCodeBase64?: string | null;
        expiresAt?: string | null;
        error?: string;
      };
      if (!res.ok || !data.paymentId || !data.qrCode) {
        setError(data.error || 'Não foi possível gerar o QR Code Pix.');
        return;
      }
      setPixData({
        paymentId: data.paymentId,
        qrCode: data.qrCode,
        qrCodeBase64: data.qrCodeBase64 || null,
        expiresAt: data.expiresAt || null,
      });
    } catch {
      setError('Falha ao gerar cobrança Pix.');
    } finally {
      setLoading(false);
    }
  };

  const handleCheckPix = async () => {
    if (!pixData) return;
    setLoading(true);
    setError(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`/api/billing/check-pix/${pixData.paymentId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as { paid?: boolean; status?: string; error?: string };
      if (!res.ok) {
        setError(data.error || 'Erro ao verificar pagamento.');
        return;
      }
      if (data.paid) {
        setInfo('Pagamento Pix confirmado! Sua assinatura mensal está ativa.');
        setPixData(null);
        await onRefreshBilling();
      } else {
        setInfo('Pagamento ainda pendente. Assim que concluir no banco, toque novamente em Verificar.');
      }
    } catch {
      setError('Não foi possível consultar o pagamento Pix.');
    } finally {
      setLoading(false);
    }
  };

  const handleCancelAutoRenew = async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/billing/cancel', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        setError('Não foi possível cancelar a renovação automática.');
        return;
      }
      setInfo('Renovação automática desativada.');
      await onRefreshBilling();
    } catch {
      setError('Erro ao comunicar com o servidor.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyPix = async () => {
    if (!pixData?.qrCode) return;
    try {
      await navigator.clipboard.writeText(pixData.qrCode);
      setCopiedPix(true);
      window.setTimeout(() => setCopiedPix(false), 2500);
    } catch {
      setError('Não foi possível copiar o código automaticamente.');
    }
  };

  return (
    <div className="space-y-6">
      {!trialActive && !isPaidActive && (
        <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 p-4 sm:p-5">
          <h2 className="text-base font-bold text-amber-900 dark:text-amber-200">
            Seu período gratuito de 7 dias terminou
          </h2>
          <p className="mt-1 text-sm text-amber-800 dark:text-amber-300">
            Ative a assinatura mensal de <strong>R$ 9,80</strong> via Cartão ou Pix para continuar
            acessando sua agenda técnica e sincronização na nuvem.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Status atual da conta e do teste */}
        <section className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#1b2029] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#1f5fd6]/10 dark:bg-[#5b9bff]/15 text-[#1f5fd6] dark:text-[#5b9bff] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Plano Agenda Técnica
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {user.email}
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-[#f5f6f8] dark:bg-[#14171c] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Valor mensal
                </span>
                <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  R$ 9,80
                  <span className="text-xs font-sans font-normal text-slate-500 dark:text-slate-400">
                    /mês
                  </span>
                </span>
              </div>

              <div className="h-px bg-slate-200 dark:bg-slate-800" />

              {isPaidActive ? (
                <div className="space-y-1.5 text-sm">
                  <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-semibold">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Assinatura ativa</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Forma: {billing?.paymentMethod === 'card' ? 'Cartão de Crédito' : 'Pix'} ·
                    Renovação automática: {billing?.autoRenew ? 'Ativada' : 'Desativada'}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Próximo vencimento: <span className="font-mono">{formatDate(billing?.currentPeriodEnd || null)}</span>
                  </p>
                </div>
              ) : trialActive ? (
                <div className="space-y-1.5 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#1f5fd6] dark:text-[#5b9bff]">
                      Teste gratuito ativo
                    </span>
                    <span className="font-mono tabular-nums text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {trialRemainingDays} {trialRemainingDays === 1 ? 'dia restante' : 'dias restantes'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Válido até <span className="font-mono">{formatDate(trialEndsAt)}</span>. Você pode
                    configurar o pagamento agora ou ao final dos 7 dias.
                  </p>
                </div>
              ) : (
                <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                  Período de 7 dias encerrado. Escolha Cartão ou Pix ao lado para reativar.
                </p>
              )}
            </div>

            <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
              <li>• Backup na nuvem por conta Google ou e-mail/senha</li>
              <li>• Agenda completa de portões, cercas, câmeras, alarme e interfone</li>
              <li>• Links diretos de WhatsApp e rota no Google Maps</li>
              <li>• Aplicativo instalável no celular com suporte offline</li>
            </ul>
          </div>

          {isPaidActive && billing?.autoRenew && (
            <button
              type="button"
              onClick={handleCancelAutoRenew}
              disabled={loading}
              className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-400 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors disabled:opacity-50 cursor-pointer"
            >
              Cancelar renovação automática
            </button>
          )}
        </section>

        {/* Escolha entre Cartão (recorrente) ou Pix */}
        <section className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#1b2029] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Assinar por R$ 9,80/mês com renovação automática
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Escolha entre cobrança recorrente no cartão de crédito ou pagamento mensal via Pix.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#f5f6f8] dark:bg-[#14171c] border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                setMethodTab('card');
                setError(null);
                setInfo(null);
              }}
              className={`min-h-[44px] px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                methodTab === 'card'
                  ? 'bg-white dark:bg-[#1b2029] text-[#1f5fd6] dark:text-[#5b9bff] shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <CreditCard className="w-4 h-4 shrink-0" />
              <span>Cartão de Crédito</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMethodTab('pix');
                setError(null);
                setInfo(null);
              }}
              className={`min-h-[44px] px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                methodTab === 'pix'
                  ? 'bg-white dark:bg-[#1b2029] text-[#1f5fd6] dark:text-[#5b9bff] shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <QrCode className="w-4 h-4 shrink-0" />
              <span>Pix</span>
            </button>
          </div>

          {!gatewayConfigured && (
            <div className="rounded-xl bg-[#f5f6f8] dark:bg-[#14171c] border border-slate-200 dark:border-slate-800 p-4 text-xs text-slate-600 dark:text-slate-300 space-y-1.5">
              <p className="font-semibold text-slate-800 dark:text-slate-100">
                Pagamentos online em ativação
              </p>
              <p>
                A cobrança online por Cartão e Pix ainda está sendo habilitada para este aplicativo.
                Enquanto isso, aproveite o acesso gratuito sem necessidade de cadastrar cartão ou chaves.
              </p>
            </div>
          )}

          {methodTab === 'card' ? (
            <div className="space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                A assinatura no cartão renova automaticamente todo mês no valor de{' '}
                <strong>R$ 9,80</strong> em ambiente seguro do Mercado Pago (seus dados de cartão não
                passam pelo servidor do app).
              </p>

              <button
                type="button"
                onClick={handleStartCardSubscription}
                disabled={loading || !gatewayConfigured}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#1f5fd6] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#1950b8] transition-colors disabled:opacity-50 cursor-pointer"
              >
                <CreditCard className="w-4 h-4" />
                <span>
                  {loading
                    ? 'Gerando assinatura...'
                    : 'Ativar renovação automática no cartão (R$ 9,80/mês)'}
                </span>
              </button>

              {cardCheckoutUrl && (
                <a
                  href={cardCheckoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-[#1f5fd6] text-[#1f5fd6] dark:text-[#5b9bff] dark:border-[#5b9bff] text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#1f5fd6]/5 transition-colors"
                >
                  <span>Abrir checkout seguro do Cartão</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Pague <strong>R$ 9,80</strong> via QR Code ou Pix Copia e Cola com confirmação
                instantânea.
              </p>

              <label className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pixAutoRenew}
                  onChange={(e) => setPixAutoRenew(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-[#1f5fd6] focus:ring-[#1f5fd6]"
                />
                <span>Ativar renovação automática mensal (cobrança Pix todo mês)</span>
              </label>

              {!pixData ? (
                <button
                  type="button"
                  onClick={handleGeneratePix}
                  disabled={loading || !gatewayConfigured}
                  className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#1f5fd6] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#1950b8] transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <QrCode className="w-4 h-4" />
                  <span>
                    {loading ? 'Gerando Pix...' : 'Gerar QR Code Pix (R$ 9,80)'}
                  </span>
                </button>
              ) : (
                <div className="rounded-xl bg-[#f5f6f8] dark:bg-[#14171c] border border-slate-200 dark:border-slate-800 p-4 space-y-4">
                  {pixData.qrCodeBase64 && (
                    <div className="flex justify-center">
                      <img
                        src={`data:image/png;base64,${pixData.qrCodeBase64}`}
                        alt="QR Code Pix R$ 9,80"
                        className="w-44 h-44 rounded-xl bg-white p-2 border border-slate-200"
                      />
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Pix Copia e Cola
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        readOnly
                        value={pixData.qrCode}
                        className="flex-1 min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1b2029] text-xs font-mono text-slate-800 dark:text-slate-200"
                      />
                      <button
                        type="button"
                        onClick={handleCopyPix}
                        className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1b2029] text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {copiedPix ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                        <span>{copiedPix ? 'Copiado' : 'Copiar'}</span>
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleCheckPix}
                    disabled={loading}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-emerald-700 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>{loading ? 'Verificando...' : 'Já paguei, confirmar Pix'}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {error && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>
          )}
          {info && (
            <p className="text-xs font-medium text-[#1f5fd6] dark:text-[#5b9bff]">{info}</p>
          )}
        </section>
      </div>
    </div>
  );
};
