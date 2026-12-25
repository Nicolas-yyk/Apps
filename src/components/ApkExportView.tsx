import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  FolderArchive,
  Globe,
  KeyRound,
  RefreshCw,
  Smartphone,
  Upload,
  WifiOff,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useAppUpdates } from '../services/appUpdates';
import {
  generateAndroidApkProjectZip,
  getDefaultPublishedAppUrl,
  isValidAndroidPackageId,
  isValidAppUrl,
  type ApkMode,
} from '../utils/apkProjectBuilder';
import { PWAInstallButton } from './PWAInstallButton';
import { Button, Card, FeedbackBanner, PageHeader } from './ui/Primitives';

const ATTACHED_HTML_PATH = '/assets/aistudio/agenda-tecnica-apk__2__b71533ce.html';
const DEFAULT_PUBLISHED_URL =
  'https://ais-pre-vsmv2jagswqr43qparm2oy-411006051149.us-west2.run.app';

interface ApkExportViewProps {
  onBack?: () => void;
}

export const ApkExportView: React.FC<ApkExportViewProps> = ({ onBack }) => {
  const { isInstallable, isInstalled, isIOS } = usePWAInstall();
  const { currentVersion } = useAppUpdates();

  const [mode, setMode] = useState<ApkMode>('online');
  const [appName, setAppName] = useState('Agenda Técnica');
  const [packageId, setPackageId] = useState('br.com.agendatecnica.app');
  const [versionName, setVersionName] = useState(currentVersion || '2.1.0');
  const [versionCode, setVersionCode] = useState(2);
  const [themeColor, setThemeColor] = useState('#2563EB');
  const [appUrl, setAppUrl] = useState(() => {
    const origin = getDefaultPublishedAppUrl();
    if (origin.includes('ais-dev-')) return DEFAULT_PUBLISHED_URL;
    return origin;
  });

  const [htmlSource, setHtmlSource] = useState('');
  const [sourceLabel, setSourceLabel] = useState('agenda-tecnica-apk__2__b71533ce.html');
  const [loadingHtml, setLoadingHtml] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [buildingZip, setBuildingZip] = useState(false);
  const [buildFeedback, setBuildFeedback] = useState<string | null>(null);
  const [buildTone, setBuildTone] = useState<'success' | 'error' | 'info'>('info');
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  const termuxCommand = `pkg install openssl-tool -y && openssl req -x509 -newkey rsa:2048 -keyout key.pem -out cert.pem -days 10000 -nodes -subj "/CN=Agenda Tecnica" && openssl pkcs12 -export -in cert.pem -inkey key.pem -out agenda-tecnica-release.jks -name agenda-tecnica && base64 -w 0 agenda-tecnica-release.jks > agenda-tecnica-base64.txt`;
  const termuxUpdateCommand = `NEW_ZIP=$(ls -t ~/storage/downloads/*online-android-apk*.zip | head -n 1) && cd ~/agenda-apk && rm -rf app gradle .github build.gradle.kts settings.gradle.kts gradle.properties README.md .gitignore && unzip -o "$NEW_ZIP" -d ~/agenda-apk && git add -A && git commit -m "Atualiza APK" && git push`;

  const handleCopyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedCmd(key);
      window.setTimeout(() => setCopiedCmd(null), 2200);
    } catch {
      setBuildTone('error');
      setBuildFeedback('Não foi possível copiar automaticamente. Selecione o texto e copie manualmente.');
    }
  };

  useEffect(() => {
    if (mode !== 'offline' || htmlSource) return;
    let active = true;
    setLoadingHtml(true);
    fetch(ATTACHED_HTML_PATH)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      })
      .then((text) => {
        if (!active) return;
        setHtmlSource(text);
        setLoadError(null);
      })
      .catch(() => {
        if (!active) return;
        setLoadError(
          'Nenhum HTML padrão encontrado. Envie seu próprio arquivo .html acima para empacotar.'
        );
      })
      .finally(() => {
        if (active) setLoadingHtml(false);
      });
    return () => {
      active = false;
    };
  }, [mode, htmlSource]);

  const packageValid = isValidAndroidPackageId(packageId);
  const urlValid = mode === 'offline' || isValidAppUrl(appUrl);
  const offlineReady = mode === 'online' || Boolean(htmlSource);
  const canBuild = packageValid && urlValid && offlineReady && !buildingZip;
  const htmlSizeKb = htmlSource
    ? Math.max(1, Math.round(new Blob([htmlSource]).size / 1024))
    : 0;

  const handleUploadCustomHtml = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      if (content.trim()) {
        setHtmlSource(content);
        setSourceLabel(file.name);
        setLoadError(null);
        setBuildTone('success');
        setBuildFeedback(`Arquivo "${file.name}" carregado para empacotamento.`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDownloadProjectZip = async () => {
    if (!canBuild) return;
    setBuildingZip(true);
    setBuildFeedback(null);
    try {
      const zipBlob = await generateAndroidApkProjectZip({
        mode,
        appName,
        packageId,
        versionName,
        versionCode,
        themeColor,
        appUrl: mode === 'online' ? appUrl.trim() : undefined,
        htmlContent: mode === 'offline' ? htmlSource : undefined,
      });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${packageId.replace(/\./g, '-')}-${mode}-android-apk.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      setBuildTone('success');
      setBuildFeedback(
        'Pacote Android gerado com sucesso! Envie para o GitHub e rode a aba Actions para baixar seu app-debug.apk.'
      );
    } catch {
      setBuildTone('error');
      setBuildFeedback('Erro ao montar o pacote ZIP do projeto Android.');
    } finally {
      setBuildingZip(false);
    }
  };

  const handleDownloadStandaloneHtml = () => {
    if (!htmlSource) return;
    const blob = new Blob([htmlSource], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'agenda-tecnica.html';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const inputClass =
    'w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DCE4F0] dark:border-[#24354F] bg-[#F4F7FB] dark:bg-[#0B1220] text-[#0F172A] dark:text-[#F1F5F9] text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB] dark:focus:ring-[#3B82F6]';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Versão Android (APK)"
        subtitle="Instale direto no telefone ou gere o projeto Android pronto para compilar o arquivo .apk."
        action={
          onBack ? (
            <Button variant="secondary" onClick={onBack}>
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar</span>
            </Button>
          ) : undefined
        }
      />

      {buildFeedback && (
        <FeedbackBanner
          tone={buildTone}
          message={buildFeedback}
          onClose={() => setBuildFeedback(null)}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Opção 1: Instalação instantânea no telefone (PWA / WebAPK) */}
        <Card className="lg:col-span-5 flex flex-col justify-between gap-5 p-5 sm:p-6">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <img
                src="/pwa-512x512.png"
                alt="Ícone Agenda Técnica"
                className="w-12 h-12 rounded-2xl object-cover ring-1 ring-[#2563EB]/25 dark:ring-[#3B82F6]/35 shadow-sm shrink-0"
              />
              <div>
                <h2 className="text-base font-bold text-[#0F172A] dark:text-[#F1F5F9]">
                  Instalar direto no celular
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Pronto para uso imediato · Sem computador
                </p>
              </div>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              O Agenda Técnica já funciona como <strong>aplicativo instalável (WebAPK)</strong> no
              Android e iPhone, com tela cheia, ícone próprio,{' '}
              <strong>login com o Google em 1 toque</strong> e{' '}
              <strong>atualização automática</strong> dentro do app — sem Termux e sem GitHub.
            </p>

            {isInstalled ? (
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 p-3.5 flex items-center gap-2.5 text-xs sm:text-sm text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-[#16A34A]" />
                <span>Aplicativo já instalado e rodando em tela cheia neste aparelho.</span>
              </div>
            ) : (
              <div className="rounded-xl bg-[#F4F7FB] dark:bg-[#0B1220] border border-[#DCE4F0] dark:border-[#24354F] p-4 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                <p className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  Jeito mais fácil (3 toques, sem erro):
                </p>
                <ol className="space-y-1.5 list-decimal list-inside leading-relaxed">
                  <li>
                    Toque em <strong>Instalar App</strong> abaixo ou no menu <strong>⋮</strong> do
                    Chrome.
                  </li>
                  <li>
                    Escolha <strong>Instalar aplicativo</strong> ou{' '}
                    <strong>Adicionar à tela inicial</strong>.
                  </li>
                  <li>
                    Pronto: ele abre em tela cheia, entra com Google em 1 toque e se atualiza sozinho.
                  </li>
                </ol>
              </div>
            )}

            <div className="rounded-xl bg-[#EFF6FF] dark:bg-[#1E2F49]/60 border border-[#2563EB]/20 dark:border-[#3B82F6]/25 p-3.5 flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-200">
              <RefreshCw className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA] shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                No modo <strong>Online</strong> do APK ao lado, todas as melhorias publicadas no
                sistema chegam automaticamente no celular sem precisar compilar um novo arquivo{' '}
                <span className="font-mono">.apk</span>.
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {(isInstallable || isIOS || !isInstalled) && (
              <div className="flex">
                <PWAInstallButton />
              </div>
            )}
            {mode === 'offline' && htmlSource && (
              <Button
                variant="secondary"
                fullWidth
                onClick={handleDownloadStandaloneHtml}
              >
                <Download className="w-4 h-4" />
                <span>Baixar HTML offline ({htmlSizeKb} KB)</span>
              </Button>
            )}
          </div>
        </Card>

        {/* Opção 2: Pacote Android (.APK) para GitHub Actions / Android Studio */}
        <Card className="lg:col-span-7 space-y-5 p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#2563EB]/10 dark:bg-[#3B82F6]/15 text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                <FolderArchive className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#0F172A] dark:text-[#F1F5F9]">
                  Gerar Projeto Android (.APK)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Pacote Kotlin + Gradle com workflow pronto para compilar na nuvem
                </p>
              </div>
            </div>
          </div>

          {/* Seletor de modo */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setMode('online')}
              className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                mode === 'online'
                  ? 'border-[#2563EB] dark:border-[#3B82F6] bg-[#EFF6FF] dark:bg-[#2563EB]/15'
                  : 'border-[#DCE4F0] dark:border-[#24354F] bg-[#F4F7FB] dark:bg-[#0B1220] hover:border-[#2563EB]/50'
              }`}
            >
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA]" />
                <span className="text-xs font-bold text-[#0F172A] dark:text-[#F1F5F9]">
                  Online · Chrome / TWA
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                Recomendado. Login com Google em 1 toque, notificações e atualizações automáticas.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setMode('offline')}
              className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                mode === 'offline'
                  ? 'border-[#2563EB] dark:border-[#3B82F6] bg-[#EFF6FF] dark:bg-[#2563EB]/15'
                  : 'border-[#DCE4F0] dark:border-[#24354F] bg-[#F4F7FB] dark:bg-[#0B1220] hover:border-[#2563EB]/50'
              }`}
            >
              <div className="flex items-center gap-2">
                <WifiOff className="w-4 h-4 text-[#D97706] dark:text-amber-400" />
                <span className="text-xs font-bold text-[#0F172A] dark:text-[#F1F5F9]">
                  HTML Offline embutido
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                Avançado. Empacota um arquivo HTML estático dentro do APK.
              </p>
            </button>
          </div>

          {mode === 'online' ? (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="apk-url"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Endereço do aplicativo (URL publicada)
                </label>
                <button
                  type="button"
                  onClick={() => setAppUrl(DEFAULT_PUBLISHED_URL)}
                  className="text-[11px] font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer"
                >
                  Usar link oficial
                </button>
              </div>
              <input
                id="apk-url"
                type="url"
                value={appUrl}
                onChange={(e) => setAppUrl(e.target.value)}
                placeholder="https://seu-app.run.app"
                className={`${inputClass} font-mono text-xs ${
                  urlValid ? '' : 'border-[#DC2626] dark:border-rose-500'
                }`}
              />
              {!urlValid && (
                <p className="text-xs text-[#DC2626] dark:text-rose-400">
                  Informe uma URL válida começando com https:// ou http://.
                </p>
              )}
            </div>
          ) : (
            <div className="rounded-xl bg-[#F4F7FB] dark:bg-[#0B1220] border border-[#DCE4F0] dark:border-[#24354F] px-3.5 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileCode2 className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA] shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9] truncate">
                    {sourceLabel}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {loadingHtml
                      ? 'Carregando arquivo HTML...'
                      : loadError
                      ? loadError
                      : `Pronto para embutir em assets/index.html · ${htmlSizeKb} KB`}
                  </p>
                </div>
              </div>

              <label className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DCE4F0] dark:border-[#24354F] bg-white dark:bg-[#172438] text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-[#EEF3FA] dark:hover:bg-[#1D2D46] cursor-pointer shrink-0">
                <Upload className="w-3.5 h-3.5" />
                <span>Trocar HTML</span>
                <input
                  type="file"
                  accept=".html,text/html"
                  onChange={handleUploadCustomHtml}
                  hidden
                />
              </label>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="apk-name"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
              >
                Nome do aplicativo
              </label>
              <input
                id="apk-name"
                type="text"
                value={appName}
                onChange={(e) => setAppName(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label
                htmlFor="apk-pkg"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
              >
                ID do pacote Android
              </label>
              <input
                id="apk-pkg"
                type="text"
                value={packageId}
                onChange={(e) => setPackageId(e.target.value)}
                className={`${inputClass} font-mono ${
                  packageValid ? '' : 'border-[#DC2626] dark:border-rose-500'
                }`}
              />
              {!packageValid && (
                <p className="mt-1 text-xs text-[#DC2626] dark:text-rose-400">
                  Use letras minúsculas e pontos (ex: br.com.agendatecnica.app).
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="apk-ver"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  Versão
                </label>
                <input
                  id="apk-ver"
                  type="text"
                  value={versionName}
                  onChange={(e) => setVersionName(e.target.value)}
                  className={`${inputClass} font-mono`}
                />
              </div>

              <div>
                <label
                  htmlFor="apk-code"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  Build
                </label>
                <input
                  id="apk-code"
                  type="number"
                  min={1}
                  value={versionCode}
                  onChange={(e) => setVersionCode(Math.max(1, Number(e.target.value) || 1))}
                  className={`${inputClass} font-mono tabular-nums`}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="apk-color"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
              >
                Cor da barra superior
              </label>
              <div className="flex items-center gap-2.5">
                <input
                  id="apk-color"
                  type="color"
                  value={themeColor}
                  onChange={(e) => setThemeColor(e.target.value)}
                  className="w-12 h-11 p-1 rounded-xl border border-[#DCE4F0] dark:border-[#24354F] bg-[#F4F7FB] dark:bg-[#0B1220] cursor-pointer"
                />
                <input
                  type="text"
                  value={themeColor}
                  onChange={(e) => setThemeColor(e.target.value)}
                  className={`${inputClass} flex-1 font-mono`}
                />
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-[#F4F7FB] dark:bg-[#0B1220] border border-[#DCE4F0] dark:border-[#24354F] p-4 text-xs text-slate-600 dark:text-slate-300 space-y-1.5 leading-relaxed">
            <p className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              O que já vai incluso no pacote ZIP:
            </p>
            <p>
              Ícone oficial em 5 densidades Android, motor <strong>Chrome / TWA</strong> (no modo
              online) com <strong>login Google em 1 toque</strong> sem erro de sessão, suporte a{' '}
              <span className="font-mono">assetlinks.json</span>, <span className="font-mono">.gitignore</span>{' '}
              e workflow <span className="font-mono">.github/workflows/build-apk.yml</span> pronto
              para assinar <span className="font-mono">app-release.apk</span> com sua chave fixa (ou{' '}
              <span className="font-mono">app-debug.apk</span> se os secrets ainda não existirem).
            </p>
          </div>

          <Button
            fullWidth
            onClick={() => void handleDownloadProjectZip()}
            disabled={!canBuild}
            className="min-h-[48px]"
          >
            <Download className="w-4 h-4" />
            <span>
              {buildingZip
                ? 'Montando pacote Android...'
                : 'Baixar Projeto Android (.zip)'}
            </span>
          </Button>
        </Card>
      </div>

      {/* Guia rápido para gerar o APK sem PC */}
      <Card className="p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#16A34A]/10 dark:bg-emerald-500/15 text-[#16A34A] dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#0F172A] dark:text-[#F1F5F9]">
              Como transformar o ZIP em arquivo .APK pelo celular
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              O navegador não compila APK diretamente — o GitHub Actions gera o arquivo pronto gratuitamente.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs text-slate-600 dark:text-slate-300">
          {[
            {
              step: '1',
              title: 'Baixe o pacote ZIP',
              desc: 'Clique em "Baixar Projeto Android (.zip)" acima e descompacte os arquivos.',
            },
            {
              step: '2',
              title: 'Envie para o GitHub',
              desc: 'Crie um repositório no GitHub e faça upload de todas as pastas do ZIP.',
            },
            {
              step: '3',
              title: 'Rode a aba Actions',
              desc: 'O workflow "Gerar APK Android" compila o arquivo app-debug.apk automaticamente.',
            },
            {
              step: '4',
              title: 'Instale no Android',
              desc: 'Baixe o artefato gerado (release ou debug) e toque no .apk para instalar no celular.',
            },
          ].map((item) => (
            <div
              key={item.step}
              className="rounded-xl bg-[#F4F7FB] dark:bg-[#0B1220] border border-[#DCE4F0] dark:border-[#24354F] p-3.5 space-y-1"
            >
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-[#2563EB] text-white font-mono text-[11px] font-bold">
                {item.step}
              </span>
              <p className="font-bold text-[#0F172A] dark:text-[#F1F5F9] pt-1">{item.title}</p>
              <p className="leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </Card>

      {/* Chave fixa de assinatura (Termux + GitHub Secrets) */}
      <Card className="p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#2563EB]/10 dark:bg-[#3B82F6]/15 text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#0F172A] dark:text-[#F1F5F9]">
                Chave fixa de assinatura (Termux + GitHub Secrets)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Crie uma única vez para instalar futuras versões do APK por cima da antiga sem perder dados.
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl bg-[#0B1220] border border-[#24354F] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Atualizar APK já criado (1 comando no Termux)
            </span>
            <button
              type="button"
              onClick={() => void handleCopyText('termux-update', termuxUpdateCommand)}
              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#172438] border border-[#24354F] text-[11px] font-semibold text-[#F1F5F9] inline-flex items-center gap-1.5 hover:border-[#3B82F6] transition-colors cursor-pointer"
            >
              {copiedCmd === 'termux-update' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copiar</span>
                </>
              )}
            </button>
          </div>
          <pre className="text-[11px] sm:text-xs font-mono text-slate-200 whitespace-pre-wrap break-all leading-relaxed">
            {termuxUpdateCommand}
          </pre>
        </div>

        <div className="rounded-xl bg-[#0B1220] border border-[#24354F] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Criar chave fixa (só na 1ª vez · usa OpenSSL)
            </span>
            <button
              type="button"
              onClick={() => void handleCopyText('termux', termuxCommand)}
              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#172438] border border-[#24354F] text-[11px] font-semibold text-[#F1F5F9] inline-flex items-center gap-1.5 hover:border-[#3B82F6] transition-colors cursor-pointer"
            >
              {copiedCmd === 'termux' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copiar</span>
                </>
              )}
            </button>
          </div>
          <pre className="text-[11px] sm:text-xs font-mono text-slate-200 whitespace-pre-wrap break-all leading-relaxed">
            {termuxCommand}
          </pre>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            Secrets para adicionar no GitHub (Settings → Secrets and variables → Actions):
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            {[
              {
                name: 'KEYSTORE_BASE64',
                desc: 'Conteúdo completo do arquivo agenda-tecnica-base64.txt',
              },
              {
                name: 'KEYSTORE_PASSWORD',
                desc: 'Senha que você definiu ao gerar o arquivo .jks',
              },
              {
                name: 'KEY_ALIAS',
                desc: 'Valor exato: agenda-tecnica',
              },
              {
                name: 'KEY_PASSWORD',
                desc: 'Senha da chave (pode ser igual à do .jks)',
              },
            ].map((secret) => (
              <div
                key={secret.name}
                className="rounded-xl bg-[#F4F7FB] dark:bg-[#0B1220] border border-[#DCE4F0] dark:border-[#24354F] p-3 flex items-start justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="font-mono font-bold text-[#2563EB] dark:text-[#60A5FA] break-all">
                    {secret.name}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                    {secret.desc}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyText(secret.name, secret.name)}
                  aria-label={`Copiar nome ${secret.name}`}
                  className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-[#DCE4F0] dark:border-[#24354F] bg-white dark:bg-[#172438] text-slate-600 dark:text-slate-300 hover:text-[#2563EB] shrink-0 cursor-pointer"
                >
                  {copiedCmd === secret.name ? (
                    <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-[#D97706] dark:text-amber-400 font-medium leading-relaxed">
            Guarde o arquivo agenda-tecnica-release.jks e as senhas fora do GitHub em um backup privado.
            Nunca envie o .jks para o repositório.
          </p>
        </div>
      </Card>
    </div>
  );
};
