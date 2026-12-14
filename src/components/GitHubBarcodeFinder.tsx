import React, { useState } from 'react';
import {
  Search,
  GitBranch,
  Barcode,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  ExternalLink,
  Sparkles,
  AlertCircle,
  FolderGit2,
  CheckCircle2,
  Cpu
} from 'lucide-react';
import { GitHubUserRepo, GitHubRepoAudit } from '../types/security';
import { fetchGitHubUserRepos, inspectGitHubRepo } from '../utils/securityEngine';

interface GitHubBarcodeFinderProps {
  onScanRepoUrl: (url: string) => void;
  onGenerateQrForRepo: (url: string) => void;
}

export const GitHubBarcodeFinder: React.FC<GitHubBarcodeFinderProps> = ({
  onScanRepoUrl,
  onGenerateQrForRepo,
}) => {
  const [username, setUsername] = useState('koka-money');
  const [loading, setLoading] = useState(false);
  const [repos, setRepos] = useState<GitHubUserRepo[]>([]);
  const [searchedUser, setSearchedUser] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [barcodeCount, setBarcodeCount] = useState(0);

  // Active repo being inspected
  const [inspectingRepo, setInspectingRepo] = useState<string | null>(null);
  const [auditResults, setAuditResults] = useState<Record<string, GitHubRepoAudit>>({});

  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!username.trim()) return;

    setLoading(true);
    setError(null);

    const result = await fetchGitHubUserRepos(username.trim());
    if (result && result.success) {
      setRepos(result.repos);
      setBarcodeCount(result.barcodeReposCount);
      setSearchedUser(result.username);
    } else {
      setError(
        result?.error ||
          `Пользователь "${username}" не найден на GitHub или у него нет публичных репозиториев.`
      );
      setRepos([]);
      setBarcodeCount(0);
      setSearchedUser(username);
    }
    setLoading(false);
  };

  const handleDeepAudit = async (repoFullName: string, htmlUrl: string) => {
    setInspectingRepo(repoFullName);
    const audit = await inspectGitHubRepo(htmlUrl);
    if (audit) {
      setAuditResults((prev) => ({
        ...prev,
        [repoFullName]: audit,
      }));
    }
    setInspectingRepo(null);
  };

  const popularExamples = [
    { name: 'zxing-js (Сканер баркодов)', user: 'zxing-js' },
    { name: 'hubgit (Генератор кодов)', user: 'soldair' },
    { name: 'kazuhikoarase (QR библиотека)', user: 'kazuhikoarase' },
  ];

  return (
    <div className="space-y-6">
      {/* Header Info */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Barcode className="w-5 h-5 text-emerald-400" />
              <h3 className="text-base font-semibold text-white">
                Поиск Баркодов и QR-кодов в GitHub («Найди баркоде в моем гидхабе»)
              </h3>
            </div>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
              Введите имя аккаунта GitHub для автоматического поиска проектов, связанных с баркодами (1D Barcode, Code 128, EAN-13, QR-кодами), и проведения ревизии безопасности на скрытый вредоносный код.
            </p>
          </div>
        </div>

        {/* Search Bar */}
        <form onSubmit={handleSearch} className="mt-4 flex gap-2">
          <div className="relative flex-1">
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Введите никнейм GitHub (например: koka-money, torvalds, facebook)..."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-400 font-mono transition-colors"
            />
          </div>
          <button
            type="submit"
            disabled={!username.trim() || loading}
            className="px-4 py-2.5 bg-emerald-400 hover:bg-emerald-300 disabled:opacity-50 text-slate-950 text-xs font-semibold rounded-xl transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
            <span>{loading ? 'Поиск...' : 'Найти в GitHub'}</span>
          </button>
        </form>

        {/* Quick test suggestion tags */}
        <div className="flex items-center gap-2 mt-3 text-xs text-slate-400 flex-wrap">
          <span>Примеры для поиска:</span>
          {popularExamples.map((ex, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setUsername(ex.user);
              }}
              className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-mono text-[11px] cursor-pointer"
            >
              {ex.name}
            </button>
          ))}
        </div>
      </div>

      {/* Error state */}
      {error && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-center gap-3">
          <AlertCircle className="w-5 h-5 shrink-0 text-amber-400" />
          <div>
            <div className="font-semibold">Информация поиска:</div>
            <div>{error}</div>
            <div className="text-slate-400 mt-1">
              Вы также можете проверить проект нашего приложения или просканировать любой баркод через камеру/файл.
            </div>
          </div>
        </div>
      )}

      {/* Results view */}
      {searchedUser && !error && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FolderGit2 className="w-4 h-4 text-emerald-400" />
              <h4 className="text-sm font-semibold text-white">
                Репозитории пользователя @{searchedUser} ({repos.length})
              </h4>
            </div>

            <div className="text-xs text-slate-400 font-mono">
              Найдено баркод/QR проектов:{' '}
              <span className="text-emerald-400 font-semibold">{barcodeCount}</span>
            </div>
          </div>

          {repos.length === 0 ? (
            <div className="p-8 text-center bg-slate-900/40 border border-slate-800 rounded-xl text-slate-400 text-xs">
              Публичных репозиториев у данного пользователя пока не найдено.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {repos.map((repo) => {
                const audit = auditResults[repo.fullName];
                const isInspecting = inspectingRepo === repo.fullName;

                return (
                  <div
                    key={repo.id}
                    className={`p-4 rounded-xl border transition-all flex flex-col justify-between ${
                      repo.isBarcodeRelated
                        ? 'bg-emerald-950/15 border-emerald-500/40 shadow-[0_0_15px_rgba(16,185,129,0.07)]'
                        : 'bg-slate-900/60 border-slate-800'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2">
                          {repo.isBarcodeRelated ? (
                            <Barcode className="w-4 h-4 text-emerald-400 shrink-0" />
                          ) : (
                            <GitBranch className="w-4 h-4 text-slate-400 shrink-0" />
                          )}
                          <a
                            href={repo.htmlUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-bold text-xs text-white hover:text-emerald-400 transition-colors truncate max-w-[200px]"
                          >
                            {repo.name}
                          </a>
                        </div>

                        {repo.isBarcodeRelated && (
                          <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shrink-0">
                            Баркод / QR найден
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-400 line-clamp-2 mb-3">
                        {repo.description}
                      </p>

                      <div className="flex items-center gap-3 text-[11px] text-slate-500 font-mono mb-3">
                        <span>★ {repo.stars}</span>
                        <span>·</span>
                        <span>{repo.language}</span>
                        <span>·</span>
                        <span>Обновлён: {new Date(repo.updatedAt).toLocaleDateString()}</span>
                      </div>
                    </div>

                    {/* Audit Status if checked */}
                    {audit && (
                      <div
                        className={`p-2.5 rounded-lg mb-3 border text-xs ${
                          audit.threatLevel === 'safe'
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                            : 'bg-red-500/10 border-red-500/30 text-red-300'
                        }`}
                      >
                        <div className="flex items-center justify-between font-semibold mb-1">
                          <span className="flex items-center gap-1.5">
                            {audit.threatLevel === 'safe' ? (
                              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <ShieldAlert className="w-3.5 h-3.5 text-red-400" />
                            )}
                            <span>
                              {audit.threatLevel === 'safe'
                                ? 'Вреда не найдено'
                                : 'Обнаружен риск'}
                            </span>
                          </span>
                          <span className="font-mono">{audit.threatScore}/100</span>
                        </div>
                        {audit.hasBarcodeSupport && (
                          <div className="text-[11px] text-emerald-400">
                            Библиотеки: {audit.barcodeLibrariesFound?.join(', ')}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Action buttons */}
                    <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-xs">
                      <button
                        onClick={() => handleDeepAudit(repo.fullName, repo.htmlUrl)}
                        disabled={isInspecting}
                        className="text-emerald-400 hover:text-emerald-300 font-medium flex items-center gap-1 cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>
                          {isInspecting ? 'Проверка...' : audit ? 'Перепроверить' : 'Найти вред'}
                        </span>
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => onScanRepoUrl(repo.htmlUrl)}
                          className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[11px] cursor-pointer"
                        >
                          В сканер
                        </button>
                        <button
                          onClick={() => onGenerateQrForRepo(repo.htmlUrl)}
                          className="px-2.5 py-1 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 rounded text-[11px] cursor-pointer"
                        >
                          Создать QR
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
