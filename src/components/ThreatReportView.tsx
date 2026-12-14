import React, { useState } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  Copy,
  Check,
  ExternalLink,
  GitBranch,
  Terminal,
  Wifi,
  Sparkles,
  RefreshCw,
  Lock,
  Eye,
  Info
} from 'lucide-react';
import { ThreatAnalysis, ThreatLevel } from '../types/security';

interface ThreatReportViewProps {
  analysis: ThreatAnalysis;
  rawContent: string;
  onReset: () => void;
  onGenerateCleanQr?: (text: string) => void;
}

export const ThreatReportView: React.FC<ThreatReportViewProps> = ({
  analysis,
  rawContent,
  onReset,
  onGenerateCleanQr,
}) => {
  const [copied, setCopied] = useState(false);
  const [showSandboxModal, setShowSandboxModal] = useState(false);
  const [showRawBytes, setShowRawBytes] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(rawContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const getThreatBadge = (level: ThreatLevel) => {
    switch (level) {
      case 'critical':
        return {
          bg: 'bg-red-500/10 border-red-500/30 text-red-400',
          icon: <ShieldAlert className="w-5 h-5 text-red-400" />,
          title: 'Критическая Угроза',
          description: 'Обнаружен активный вредоносный вектор, фишинг или эксплойт.',
        };
      case 'danger':
        return {
          bg: 'bg-rose-500/10 border-rose-500/30 text-rose-400',
          icon: <AlertTriangle className="w-5 h-5 text-rose-400" />,
          title: 'Высокий Риск Вреда',
          description: 'Содержимое содержит признаки вредоносного ПО или подозрительного скрипта.',
        };
      case 'suspicious':
        return {
          bg: 'bg-amber-500/10 border-amber-500/30 text-amber-400',
          icon: <AlertTriangle className="w-5 h-5 text-amber-400" />,
          title: 'Подозрительное Содержимое',
          description: 'Обнаружены скрытые редиректы, сомнительная зона или слабые параметры.',
        };
      case 'low':
        return {
          bg: 'bg-yellow-500/10 border-yellow-500/30 text-yellow-400',
          icon: <Info className="w-5 h-5 text-yellow-400" />,
          title: 'Низкий Риск',
          description: 'Базовые параметры безопасны, но присутствуют незначительные замечания.',
        };
      default:
        return {
          bg: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400',
          icon: <ShieldCheck className="w-5 h-5 text-emerald-400" />,
          title: 'Угроз Не Обнаружено',
          description: 'Содержимое прошло проверку: безопасные протоколы, легитимные адреса.',
        };
    }
  };

  const badge = getThreatBadge(analysis.threatLevel);

  return (
    <div className="space-y-6">
      {/* Top Threat Banner */}
      <div className={`p-6 rounded-xl border ${badge.bg} transition-all`}>
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-700/50 shrink-0">
              {badge.icon}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-xl font-bold tracking-tight text-white">
                  {badge.title}
                </h3>
                <span className="text-xs text-slate-400 font-mono">
                  · {new Date(analysis.timestamp).toLocaleTimeString()}
                </span>
              </div>
              <p className="text-sm text-slate-300 mt-1 max-w-2xl">
                {analysis.verdict || badge.description}
              </p>
            </div>
          </div>

          <div className="flex flex-row sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-800">
            <div className="text-xs uppercase tracking-wider text-slate-400 font-medium">
              Индекс Безопасности
            </div>
            <div className="text-3xl font-extrabold font-mono tabular-nums text-white">
              {analysis.score}
              <span className="text-sm font-normal text-slate-500">/100</span>
            </div>
          </div>
        </div>
      </div>

      {/* Decoded Content Inspection Card */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
            <Terminal className="w-4 h-4 text-emerald-400" />
            <span>Распознанное Содержимое QR-кода</span>
            <span className="text-xs text-slate-500 font-mono">
              ({rawContent.length} симв.)
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowRawBytes(!showRawBytes)}
              className="text-xs px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors flex items-center gap-1 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{showRawBytes ? 'Текст' : 'HEX/Байты'}</span>
            </button>
            <button
              onClick={handleCopy}
              className="text-xs px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors flex items-center gap-1 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-400">Скопировано</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Копировать</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Content Box */}
        <div className="bg-slate-950 p-4 rounded-lg border border-slate-800 font-mono text-sm break-all text-slate-200 select-all overflow-x-auto max-h-48">
          {showRawBytes ? (
            <div className="text-xs text-slate-400 space-y-1">
              <div>
                UTF-8 HEX:{' '}
                {Array.from(new TextEncoder().encode(rawContent))
                  .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
                  .join(' ')}
              </div>
              <div>Base64: {btoa(encodeURIComponent(rawContent))}</div>
            </div>
          ) : (
            rawContent
          )}
        </div>

        {/* Quick sandbox preview trigger */}
        <div className="mt-3 flex items-center justify-between text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-slate-500" />
            <span>
              Тип данных:{' '}
              <span className="text-slate-200 font-medium">
                {analysis.category === 'github_repo'
                  ? 'GitHub Репозиторий'
                  : analysis.category === 'url'
                  ? 'Веб-ссылка (URL)'
                  : analysis.category === 'exploit_uri'
                  ? 'Схема URI / Эксплойт'
                  : analysis.category === 'wifi'
                  ? 'Wi-Fi Конфигурация'
                  : analysis.category === 'crypto'
                  ? 'Крипто-кошелёк'
                  : 'Текстовые данные'}
              </span>
            </span>
          </div>

          <button
            onClick={() => setShowSandboxModal(true)}
            className="text-emerald-400 hover:text-emerald-300 font-medium flex items-center gap-1 cursor-pointer"
          >
            <span>Изолированная песочница (Sandbox)</span>
            <ExternalLink className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* GitHub Repository Audit Section (If applicable) */}
      {analysis.githubDetails && (
        <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <GitBranch className="w-5 h-5 text-indigo-400" />
              <h4 className="text-base font-semibold text-white">
                Аудит GitHub-репозитория: {analysis.githubDetails.repo}
              </h4>
            </div>
            <span
              className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${
                analysis.githubDetails.threatLevel === 'safe'
                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                  : 'bg-red-500/10 text-red-400 border border-red-500/30'
              }`}
            >
              {analysis.githubDetails.threatLevel === 'safe'
                ? 'Репозиторий чист'
                : 'Подозрительный код'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
            <div className="p-3 bg-slate-950 rounded-lg border border-slate-800">
              <div className="text-xs text-slate-400">Звёзды GitHub</div>
              <div className="text-lg font-bold font-mono text-white tabular-nums">
                {analysis.githubDetails.details.stars}
              </div>
            </div>
            <div className="p-3 bg-slate-950 rounded-lg border border-slate-800">
              <div className="text-xs text-slate-400">Форки</div>
              <div className="text-lg font-bold font-mono text-white tabular-nums">
                {analysis.githubDetails.details.forks}
              </div>
            </div>
            <div className="p-3 bg-slate-950 rounded-lg border border-slate-800">
              <div className="text-xs text-slate-400">Открытые Issues</div>
              <div className="text-lg font-bold font-mono text-white tabular-nums">
                {analysis.githubDetails.details.openIssues}
              </div>
            </div>
            <div className="p-3 bg-slate-950 rounded-lg border border-slate-800">
              <div className="text-xs text-slate-400">Лицензия</div>
              <div className="text-sm font-semibold text-slate-200 truncate">
                {analysis.githubDetails.details.license}
              </div>
            </div>
          </div>

          {analysis.githubDetails.details.description && (
            <p className="text-xs text-slate-400 mb-3 italic">
              «{analysis.githubDetails.details.description}»
            </p>
          )}

          {analysis.githubDetails.safetyHighlights.length > 0 && (
            <div className="space-y-1.5 mb-2">
              <div className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">
                Положительные факторы верификации:
              </div>
              {analysis.githubDetails.safetyHighlights.map((hl, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-2 text-xs text-slate-300"
                >
                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{hl}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Detected Risks & Vector Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Risks */}
        <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            <h4 className="text-sm font-semibold text-white">
              Обнаруженные сигналы риска (
              {analysis.detectedRisks.length})
            </h4>
          </div>

          {analysis.detectedRisks.length === 0 ? (
            <div className="p-4 rounded-lg bg-emerald-500/5 border border-emerald-500/20 text-xs text-emerald-300 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-400" />
              <span>
                Угрозы не выявлены: домен, протокол и структура соответствуют стандартам безопасности.
              </span>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {analysis.detectedRisks.map((risk, index) => (
                <li
                  key={index}
                  className="p-3 rounded-lg bg-red-950/20 border border-red-900/30 text-xs text-red-300 flex items-start gap-2.5"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-red-400 mt-1.5 shrink-0" />
                  <span>{risk}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Recommendations */}
        <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <Lock className="w-4 h-4 text-emerald-400" />
            <h4 className="text-sm font-semibold text-white">
              Рекомендации эксперта по кибербезопасности
            </h4>
          </div>

          <ul className="space-y-2.5">
            {analysis.recommendations.map((rec, index) => (
              <li
                key={index}
                className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-300 flex items-start gap-2.5"
              >
                <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{rec}</span>
              </li>
            ))}
            {analysis.threatLevel === 'safe' && (
              <li className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-400 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  Ссылка использует защищённый канал HTTPS и принадлежит подтверждённому сервису.
                </span>
              </li>
            )}
          </ul>
        </div>
      </div>

      {/* AI Cyber Defense Assessment */}
      {analysis.aiExplanation && (
        <div className="p-5 rounded-xl border border-indigo-500/20 bg-indigo-950/10">
          <div className="flex items-center gap-2 text-sm font-semibold text-indigo-300 mb-2">
            <Sparkles className="w-4 h-4 text-indigo-400" />
            <span>AI-Анализ Поведения и Скрытых Угроз (Gemini)</span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            {analysis.aiExplanation}
          </p>
        </div>
      )}

      {/* Action Footer */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-800">
        <button
          onClick={onReset}
          className="flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Сканировать Другой Код</span>
        </button>

        <div className="flex items-center gap-3">
          {onGenerateCleanQr && (
            <button
              onClick={() => onGenerateCleanQr(rawContent)}
              className="flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              <span>Создать Безопасный QR</span>
            </button>
          )}

          {analysis.threatLevel === 'safe' && (rawContent.startsWith('http://') || rawContent.startsWith('https://')) && (
            <a
              href={rawContent}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-900 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors cursor-pointer"
            >
              <span>Открыть Проверенную Ссылку</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      </div>

      {/* Isolated Sandbox Modal */}
      {showSandboxModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-white font-semibold text-base">
                <Lock className="w-4 h-4 text-emerald-400" />
                <span>Изолированная среда песочницы</span>
              </div>
              <button
                onClick={() => setShowSandboxModal(false)}
                className="text-slate-400 hover:text-white text-xs px-2 py-1 rounded bg-slate-800 cursor-pointer"
              >
                Закрыть
              </button>
            </div>

            <p className="text-xs text-slate-400">
              В песочнице URL разбирается без выполнения сетевых запросов и без открытия в браузере. Вы можете безопасно исследовать домен и параметры.
            </p>

            <div className="bg-slate-950 p-4 rounded-lg border border-slate-800 font-mono text-xs space-y-2">
              <div className="text-slate-500">// Параметры URL и заголовки</div>
              <div className="text-slate-300">
                <span className="text-emerald-400">Сырая строка:</span> {rawContent}
              </div>
              {rawContent.startsWith('http') && (
                <>
                  <div className="text-slate-300">
                    <span className="text-indigo-400">Хост:</span>{' '}
                    {(() => {
                      try {
                        return new URL(rawContent).hostname;
                      } catch {
                        return 'Ошибка разбора хоста';
                      }
                    })()}
                  </div>
                  <div className="text-slate-300">
                    <span className="text-indigo-400">Протокол:</span>{' '}
                    {(() => {
                      try {
                        return new URL(rawContent).protocol;
                      } catch {
                        return 'N/A';
                      }
                    })()}
                  </div>
                  <div className="text-slate-300">
                    <span className="text-indigo-400">Query-параметры:</span>{' '}
                    {(() => {
                      try {
                        const search = new URL(rawContent).search;
                        return search || 'Нет параметров';
                      } catch {
                        return 'N/A';
                      }
                    })()}
                  </div>
                </>
              )}
            </div>

            <div className="text-right">
              <button
                onClick={() => setShowSandboxModal(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs rounded-lg cursor-pointer"
              >
                Понятно
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
