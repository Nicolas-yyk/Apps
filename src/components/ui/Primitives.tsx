import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
}

const BUTTON_VARIANT_MAP: Record<ButtonVariant, string> = {
  primary:
    'bg-[#2563EB] hover:bg-[#1D4ED8] text-white border border-transparent shadow-xs',
  secondary:
    'bg-white dark:bg-[#172438] text-[#0F172A] dark:text-[#F1F5F9] border border-[#DCE4F0] dark:border-[#24354F] hover:bg-[#EEF3FA] dark:hover:bg-[#1E2F49]',
  ghost:
    'bg-transparent text-slate-600 dark:text-slate-300 border border-transparent hover:bg-[#EEF3FA] dark:hover:bg-[#1E2F49]',
  danger:
    'bg-rose-50 dark:bg-rose-950/40 text-[#DC2626] dark:text-rose-400 border border-rose-200 dark:border-rose-900/60 hover:bg-rose-100 dark:hover:bg-rose-950/60',
};

const BUTTON_SIZE_MAP: Record<ButtonSize, string> = {
  sm: 'min-h-[40px] px-3.5 py-2 text-xs',
  md: 'min-h-[44px] px-4 py-2.5 text-sm',
};

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className = '',
  type = 'button',
  children,
  ...rest
}) => {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] dark:focus-visible:ring-[#3B82F6] ${
        BUTTON_VARIANT_MAP[variant]
      } ${BUTTON_SIZE_MAP[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
};

interface CardProps {
  children: React.ReactNode;
  className?: string;
  padded?: boolean;
}

export const Card: React.FC<CardProps> = ({
  children,
  className = '',
  padded = true,
}) => {
  return (
    <section
      className={`rounded-2xl bg-white dark:bg-[#172438] border border-[#DCE4F0] dark:border-[#24354F] ${
        padded ? 'p-4 sm:p-5' : ''
      } ${className}`}
    >
      {children}
    </section>
  );
};

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  action,
}) => {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F9]">
          {title}
        </h1>
        {subtitle && (
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
            {subtitle}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
};

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  subtitle,
  action,
}) => {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-base font-bold text-[#0F172A] dark:text-[#F1F5F9] truncate">
          {title}
        </h2>
        {subtitle && (
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {subtitle}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
};

interface MetricCardProps {
  label: string;
  value: string | number;
  hint?: string;
  icon: React.ReactNode;
  tone?: 'primary' | 'success' | 'warning' | 'neutral';
  onClick?: () => void;
}

const METRIC_ICON_TONE: Record<NonNullable<MetricCardProps['tone']>, string> = {
  primary: 'bg-[#2563EB]/10 dark:bg-[#3B82F6]/15 text-[#2563EB] dark:text-[#60A5FA]',
  success: 'bg-[#16A34A]/10 dark:bg-emerald-500/15 text-[#16A34A] dark:text-emerald-400',
  warning: 'bg-[#D97706]/10 dark:bg-amber-500/15 text-[#D97706] dark:text-amber-400',
  neutral: 'bg-[#EEF3FA] dark:bg-[#0B1220] text-slate-700 dark:text-slate-300',
};

export const MetricCard: React.FC<MetricCardProps> = ({
  label,
  value,
  hint,
  icon,
  tone = 'primary',
  onClick,
}) => {
  const content = (
    <div className="flex items-start justify-between gap-3 text-left">
      <div className="min-w-0 space-y-1">
        <p className="text-xs font-medium text-slate-600 dark:text-slate-400 truncate">
          {label}
        </p>
        <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums tracking-tight text-[#0F172A] dark:text-[#F1F5F9] truncate">
          {value}
        </p>
        {hint && (
          <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
            {hint}
          </p>
        )}
      </div>
      <div
        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${METRIC_ICON_TONE[tone]}`}
      >
        {icon}
      </div>
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="w-full rounded-2xl bg-white dark:bg-[#172438] border border-[#DCE4F0] dark:border-[#24354F] p-4 hover:border-[#3B82F6] dark:hover:border-[#3B82F6] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
      >
        {content}
      </button>
    );
  }

  return (
    <div className="rounded-2xl bg-white dark:bg-[#172438] border border-[#DCE4F0] dark:border-[#24354F] p-4">
      {content}
    </div>
  );
};

interface InputFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string | null;
  leadingIcon?: React.ReactNode;
}

export const InputField: React.FC<InputFieldProps> = ({
  label,
  error,
  leadingIcon,
  id,
  className = '',
  ...rest
}) => {
  return (
    <div className="space-y-1.5">
      {label && (
        <label
          htmlFor={id}
          className="block text-xs font-medium text-slate-600 dark:text-slate-300"
        >
          {label}
        </label>
      )}
      <div className="relative">
        {leadingIcon && (
          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
            {leadingIcon}
          </span>
        )}
        <input
          id={id}
          className={`w-full min-h-[44px] ${
            leadingIcon ? 'pl-10 pr-3.5' : 'px-3.5'
          } py-2.5 rounded-xl border bg-[#F4F7FB] dark:bg-[#0B1220] text-[#0F172A] dark:text-[#F1F5F9] placeholder:text-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB] dark:focus:ring-[#3B82F6] ${
            error
              ? 'border-[#DC2626] dark:border-rose-500'
              : 'border-[#DCE4F0] dark:border-[#24354F]'
          } ${className}`}
          {...rest}
        />
      </div>
      {error && (
        <p className="text-xs font-medium text-[#DC2626] dark:text-rose-400">{error}</p>
      )}
    </div>
  );
};

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
}) => {
  return (
    <div className="rounded-2xl bg-white dark:bg-[#172438] border border-[#DCE4F0] dark:border-[#24354F] px-5 py-8 sm:py-10 text-center flex flex-col items-center">
      <div className="w-11 h-11 rounded-xl bg-[#EEF3FA] dark:bg-[#0B1220] text-[#2563EB] dark:text-[#3B82F6] flex items-center justify-center mb-3">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
        {title}
      </h3>
      <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-sm leading-relaxed">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
};

export type FeedbackTone = 'success' | 'warning' | 'error' | 'info';

interface FeedbackBannerProps {
  tone?: FeedbackTone;
  message: string;
  onClose?: () => void;
  action?: React.ReactNode;
}

const FEEDBACK_TONE_CLASSES: Record<FeedbackTone, string> = {
  success:
    'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/60 text-emerald-900 dark:text-emerald-200',
  warning:
    'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900/60 text-amber-900 dark:text-amber-200',
  error:
    'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900/60 text-rose-900 dark:text-rose-200',
  info:
    'bg-[#EEF3FA] dark:bg-[#172438] border-[#DCE4F0] dark:border-[#24354F] text-[#0F172A] dark:text-[#F1F5F9]',
};

const FEEDBACK_ICONS: Record<FeedbackTone, React.ReactNode> = {
  success: <CheckCircle2 className="w-4 h-4 text-[#16A34A] dark:text-emerald-400 shrink-0" />,
  warning: <AlertTriangle className="w-4 h-4 text-[#D97706] dark:text-amber-400 shrink-0" />,
  error: <AlertCircle className="w-4 h-4 text-[#DC2626] dark:text-rose-400 shrink-0" />,
  info: <Info className="w-4 h-4 text-[#2563EB] dark:text-[#3B82F6] shrink-0" />,
};

export const FeedbackBanner: React.FC<FeedbackBannerProps> = ({
  tone = 'info',
  message,
  onClose,
  action,
}) => {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`rounded-2xl border px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm ${FEEDBACK_TONE_CLASSES[tone]}`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {FEEDBACK_ICONS[tone]}
        <span className="font-medium leading-snug">{message}</span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {action}
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar aviso"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
};

interface LoadingSkeletonProps {
  lines?: number;
}

export const LoadingSkeleton: React.FC<LoadingSkeletonProps> = ({ lines = 3 }) => {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Carregando conteúdo">
      {Array.from({ length: lines }).map((_, idx) => (
        <div
          key={idx}
          className="h-16 rounded-2xl bg-white dark:bg-[#172438] border border-[#DCE4F0] dark:border-[#24354F] opacity-70"
        />
      ))}
    </div>
  );
};
