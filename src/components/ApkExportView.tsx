import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileCode2,
  FolderArchive,
  Smartphone,
  Upload,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  generateAndroidApkProjectZip,
  isValidAndroidPackageId,
} from '../utils/apkProjectBuilder';
import { PWAInstallButton } from './PWAInstallButton';

const ATTACHED_HTML_PATH = '/assets/aistudio/agenda-tecnica-apk__2__b71533ce.html';

export const ApkExportView: React.FC = () => {
  const { isInstallable, isInstalled, isIOS } = usePWAInstall();

  const [appName, setAppName] = useState('Agenda Técnica');
  const [packageId, setPackageId] = useState('br.com.agendatecnica.app');
  const [versionName, setVersionName] = useState('1.0.0');
  const [versionCode, setVersionCode] = useState(1);
  const [themeColor, setThemeColor] = useState('#1f5fd6');

  const [htmlSource, setHtmlSource] = useState('');
  const [sourceLabel, setSourceLabel] = useState('agenda-tecnica-apk__2__b71533ce.html');
  const [loadingHtml, setLoadingHtml] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [buildingZip, setBuildingZip] = useState(false);
  const [buildFeedback, setBuildFeedback] = useState<string | null>(null);

  useEffect(() => {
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
        setLoadError('Não foi possível carregar o arquivo HTML anexado automaticamente.');
      })
      .finally(() => {
        if (active) setLoadingHtml(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const packageValid = isValidAndroidPackageId(packageId);
  const htmlSizeKb = htmlSource ? Math.max(1, Math.round(new Blob([htmlSource]).size / 1024)) : 0;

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
        setBuildFeedback(`Arquivo "${file.name}" carregado para empacotamento.`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDownloadProjectZip = async () => {
    if (!packageValid || !htmlSource) return;
    setBuildingZip(true);
    setBuildFeedback(null);
    try {
      const zipBlob = await generateAndroidApkProjectZip({
        appName,
        packageId,
        versionName,
        versionCode,
        themeColor,
        htmlContent: htmlSource,
      });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${packageId.replace(/\./g, '-')}-android-apk.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setBuildFeedback(
        'Projeto Android gerado com sucesso! Envie para o GitHub Actions ou abra no Android Studio para compilar o .apk.'
      );
    } catch {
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
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Opção 1: Instalação direta no celular (WebAPK / PWA) */}
        <section className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#1b2029] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#1f5fd6]/10 dark:bg-[#5b9bff]/15 text-[#1f5fd6] dark:text-[#5b9bff] flex items-center justify-center shrink-0">
                <Smartphone className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Instalar no Celular Agora
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Funciona offline na tela inicial sem precisar de PC
                </p>
              </div>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Este aplicativo já está configurado como <strong>PWA instalável</strong> (WebAPK). No
              Android com Chrome, ele é instalado com ícone próprio, tela cheia e funcionamento offline.
            </p>

            {isInstalled ? (
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 p-3.5 flex items-center gap-2.5 text-sm text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Aplicativo já instalado e rodando em modo independente.</span>
              </div>
            ) : (
              <div className="rounded-xl bg-[#f5f6f8] dark:bg-[#14171c] border border-slate-200 dark:border-slate-800 p-4 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                <p className="font-semibold text-slate-800 dark:text-slate-100">
                  Como instalar no Android (Chrome):
                </p>
                <ol className="space-y-1.5 list-decimal list-inside">
                  <li>Toque no botão <strong>Instalar App</strong> abaixo (quando disponível) ou no menu <strong>⋮</strong> do Chrome.</li>
                  <li>Selecione <strong>Adicionar à tela inicial</strong> / <strong>Instalar aplicativo</strong>.</li>
                  <li>Confirme para criar o ícone do app no aparelho.</li>
                </ol>
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            {(isInstallable || isIOS) && !isInstalled && (
              <div className="flex">
                <PWAInstallButton />
              </div>
            )}
            <button
              type="button"
              onClick={handleDownloadStandaloneHtml}
              disabled={!htmlSource}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Baixar HTML original ({htmlSizeKb} KB)</span>
            </button>
          </div>
        </section>

        {/* Opção 2: Pacote Android Studio + GitHub Actions para compilar .apk */}
        <section className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#1b2029] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#1f5fd6]/10 dark:bg-[#5b9bff]/15 text-[#1f5fd6] dark:text-[#5b9bff] flex items-center justify-center shrink-0">
                <FolderArchive className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Gerar Projeto Android (.APK)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Empacota seu HTML em um projeto Kotlin + Gradle pronto para compilar
                </p>
              </div>
            </div>

            <label className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>Trocar HTML</span>
              <input type="file" accept=".html,text/html" onChange={handleUploadCustomHtml} hidden />
            </label>
          </div>

          <div className="rounded-xl bg-[#f5f6f8] dark:bg-[#14171c] border border-slate-200 dark:border-slate-800 px-3.5 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <FileCode2 className="w-4 h-4 text-[#1f5fd6] dark:text-[#5b9bff] shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                  {sourceLabel}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {loadingHtml
                    ? 'Carregando arquivo HTML...'
                    : loadError
                    ? loadError
                    : `Pronto para embutir em app/src/main/assets/index.html · ${htmlSizeKb} KB`}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="apk-name"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
              >
                Nome do aplicativo
              </label>
              <input
                id="apk-name"
                type="text"
                value={appName}
                onChange={(e) => setAppName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#f5f6f8] dark:bg-[#14171c] text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-[#1f5fd6]"
              />
            </div>

            <div>
              <label
                htmlFor="apk-pkg"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
              >
                ID do pacote Android
              </label>
              <input
                id="apk-pkg"
                type="text"
                value={packageId}
                onChange={(e) => setPackageId(e.target.value)}
                className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl border bg-[#f5f6f8] dark:bg-[#14171c] text-slate-900 dark:text-slate-100 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#1f5fd6] ${
                  packageValid
                    ? 'border-slate-200 dark:border-slate-700'
                    : 'border-rose-500 dark:border-rose-500'
                }`}
              />
              {!packageValid && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  Use formato com pontos em minúsculas, ex: br.com.agendatecnica.app
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="apk-ver"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                >
                  Versão
                </label>
                <input
                  id="apk-ver"
                  type="text"
                  value={versionName}
                  onChange={(e) => setVersionName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#f5f6f8] dark:bg-[#14171c] text-slate-900 dark:text-slate-100 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#1f5fd6]"
                />
              </div>

              <div>
                <label
                  htmlFor="apk-code"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                >
                  Build
                </label>
                <input
                  id="apk-code"
                  type="number"
                  min={1}
                  value={versionCode}
                  onChange={(e) => setVersionCode(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#f5f6f8] dark:bg-[#14171c] text-slate-900 dark:text-slate-100 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1f5fd6]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="apk-color"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
              >
                Cor do ícone e barra de status
              </label>
              <div className="flex items-center gap-2.5">
                <input
                  id="apk-color"
                  type="color"
                  value={themeColor}
                  onChange={(e) => setThemeColor(e.target.value)}
                  className="w-12 h-11 p-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#f5f6f8] dark:bg-[#14171c] cursor-pointer"
                />
                <input
                  type="text"
                  value={themeColor}
                  onChange={(e) => setThemeColor(e.target.value)}
                  className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#f5f6f8] dark:bg-[#14171c] text-slate-900 dark:text-slate-100 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#1f5fd6]"
                />
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-[#f5f6f8] dark:bg-[#14171c] border border-slate-200 dark:border-slate-800 p-4 text-xs text-slate-600 dark:text-slate-300 space-y-1.5">
            <p className="font-semibold text-slate-800 dark:text-slate-100">
              O que já vai configurado no pacote ZIP:
            </p>
            <p>
              MainActivity em Kotlin com WebView offline, armazenamento local (<span className="font-mono">localStorage</span>),
              exportação nativa de Backup JSON, seletor de arquivo para Restaurar JSON, abertura
              automática do WhatsApp e Google Maps, ícones em 5 densidades e workflow GitHub Actions
              (<span className="font-mono">.github/workflows/build-apk.yml</span>) que compila o{' '}
              <span className="font-mono">app-debug.apk</span> na nuvem.
            </p>
          </div>

          {buildFeedback && (
            <p className="text-xs font-medium text-[#1f5fd6] dark:text-[#5b9bff]">
              {buildFeedback}
            </p>
          )}

          <button
            type="button"
            onClick={handleDownloadProjectZip}
            disabled={!packageValid || !htmlSource || buildingZip}
            className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#1f5fd6] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#1950b8] transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>
              {buildingZip
                ? 'Gerando pacote Android...'
                : 'Baixar Projeto Android para APK (.zip)'}
            </span>
          </button>
        </section>
      </div>
    </div>
  );
};
