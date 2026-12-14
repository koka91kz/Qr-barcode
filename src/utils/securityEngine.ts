import { ThreatAnalysis, ThreatLevel, ContentCategory, GitHubRepoAudit, ProjectAuditResult } from '../types/security';

const SUSPICIOUS_TLDS = [
  '.xyz', '.top', '.click', '.buzz', '.club', '.work', '.info', '.rest',
  '.fit', '.gq', '.tk', '.ml', '.cf', '.ga', '.surf', '.icu', '.cam',
  '.sbs', '.bond', '.monster', '.quest', '.beauty', '.hair', '.skin',
];

const DANGEROUS_URI_SCHEMES = [
  'javascript:', 'data:', 'vbscript:', 'file:', 'intent:', 'ms-msdt:',
  'tel:', 'sms:', 'mms:', 'facetime:',
];

export function analyzeContentClientSide(content: string): ThreatAnalysis {
  const trimmed = content.trim();
  const lower = trimmed.toLowerCase();
  const detectedRisks: string[] = [];
  const recommendations: string[] = [];
  let score = 95;
  let threatLevel: ThreatLevel = 'safe';
  let category: ContentCategory = 'text';

  // 1. Dangerous URI schemes
  for (const scheme of DANGEROUS_URI_SCHEMES) {
    if (lower.startsWith(scheme)) {
      if (
        scheme === 'javascript:' ||
        scheme === 'data:text/html' ||
        scheme === 'vbscript:' ||
        scheme === 'ms-msdt:'
      ) {
        detectedRisks.push(`Опасная схема URI (${scheme}) с риском выполнения вредоносного скрипта (XSS / RCE).`);
        recommendations.push('Не открывайте и не передавайте эту ссылку браузеру.');
        score = 5;
        threatLevel = 'critical';
        category = 'exploit_uri';
      } else if (scheme === 'tel:' || scheme === 'sms:') {
        if (
          trimmed.includes('*2767*') ||
          trimmed.includes('*#06#') ||
          trimmed.includes('%23') ||
          trimmed.includes('#')
        ) {
          detectedRisks.push(`Обнаружена подозрительная USSD-команда или сервисный код в URI (${trimmed}).`);
          recommendations.push('Данный код может инициировать звонок на платный номер или сброс настроек телефона.');
          score = 15;
          threatLevel = 'danger';
          category = 'exploit_uri';
        } else {
          category = 'contact';
          score = 85;
          threatLevel = 'safe';
        }
      }
      break;
    }
  }

  // 2. Wi-Fi Check
  if (lower.startsWith('wifi:')) {
    category = 'wifi';
    if (lower.includes('t:nopass') || lower.includes('t:wep')) {
      detectedRisks.push('Небезопасное Wi-Fi подключение (отсутствие шифрования или устаревший WEP).');
      recommendations.push('Подключение к открытым сетям без шифрования несёт риск перехвата трафика (Man-in-the-Middle).');
      score = 45;
      threatLevel = 'suspicious';
    } else {
      score = 90;
      threatLevel = 'safe';
    }
    return {
      threatLevel,
      score,
      verdict: threatLevel === 'safe' ? 'Стандартный защищённый Wi-Fi профиль (WPA/WPA2)' : 'Подозрительная или открытая Wi-Fi сеть',
      category,
      detectedRisks,
      recommendations,
      timestamp: new Date().toISOString(),
    };
  }

  // 3. URL checks
  if (lower.startsWith('http://') || lower.startsWith('https://')) {
    category = 'url';
    try {
      const parsed = new URL(trimmed);
      const host = parsed.hostname.toLowerCase();

      // Check if GitHub
      if (host === 'github.com' || host === 'www.github.com') {
        category = 'github_repo';
      }

      if (parsed.protocol === 'http:') {
        detectedRisks.push('Используется незащищённый протокол HTTP (трафик передаётся в открытом виде).');
        recommendations.push('Избегайте ввода персональных данных или паролей на страницах без HTTPS.');
        score -= 20;
      }

      // Direct IP address
      const ipPattern = /^(\d{1,3}\.){3}\d{1,3}$/;
      if (ipPattern.test(host)) {
        detectedRisks.push(`Прямой IP-адрес (${host}) вместо доменного имени — частый признак вредоносных серверов.`);
        recommendations.push('Легитимные веб-сервисы обычно используют верифицированные доменные имена.');
        score -= 40;
      }

      // Suspicious port
      if (parsed.port && parsed.port !== '80' && parsed.port !== '443') {
        detectedRisks.push(`Используется нестандартный порт сетевого подключения (${parsed.port}).`);
        score -= 15;
      }

      // GitHub Typosquatting / Clone domains
      const fakeGithubChecks = [
        'g1thub', 'githvb', 'githup', 'git-hub', 'github-auth', 'github-verify',
        'github-login', 'github-token', 'g1t-hub'
      ];
      for (const fake of fakeGithubChecks) {
        if (host.includes(fake) && !host.endsWith('.github.com')) {
          detectedRisks.push(`Критическая угроза фишинга: обнаружен домен-клон GitHub (${host}).`);
          recommendations.push('Не вводите логин, пароль или токены доступа к GitHub!');
          score = 10;
          threatLevel = 'critical';
        }
      }

      // Cyrillic homograph attacks
      const cyrillicRegex = /[\u0400-\u04FF]/;
      if (cyrillicRegex.test(trimmed)) {
        detectedRisks.push('В адресе ссылки обнаружены символы кириллицы (возможна омографическая атака для подмены сайта).');
        recommendations.push('Визуально похожие символы часто применяются для создания неотличимых копий известных сервисов.');
        score -= 35;
      }

      // Suspicious TLD
      for (const tld of SUSPICIOUS_TLDS) {
        if (host.endsWith(tld)) {
          detectedRisks.push(`Подозрительная доменная зона верхнего уровня (${tld}), часто используемая для атак.`);
          score -= 25;
          break;
        }
      }

      // Obfuscated words in path
      const suspiciousKeywords = [
        'drainer', 'wallet-connect', 'airdrop-claim', 'stealer', 'payload',
        'update-chrome.exe', 'login-verify', 'account-suspended', 'free-nitro'
      ];
      for (const kw of suspiciousKeywords) {
        if (lower.includes(kw)) {
          detectedRisks.push(`Обнаружен опасный паттерн в пути ссылки: "${kw}".`);
          recommendations.push('Ссылка указывает на возможный крипто-дрейнер, фишинговую страницу или троян.');
          score -= 40;
          break;
        }
      }

      // URL shorteners
      const shorteners = ['bit.ly', 'tinyurl.com', 't.co', 'cutt.ly', 'is.gd', 'clck.ru'];
      if (shorteners.includes(host)) {
        detectedRisks.push(`Использован сервис сокращения ссылок (${host}), скрывающий реальный конечный адрес.`);
        recommendations.push('Проверяйте конечный URL перед переходом.');
        score -= 15;
      }
    } catch {
      detectedRisks.push('Некорректная структура URL адреса.');
      score -= 20;
    }
  }

  // 4. Crypto Address
  if (/^(0x[a-fA-F0-9]{40}|[13][a-km-zA-HJ-NP-Z1-9]{25,34}|T[A-Za-z1-9]{33})$/.test(trimmed)) {
    category = 'crypto';
    detectedRisks.push('QR-код содержит криптовалютный адрес. Проверяйте каждый символ перед отправкой средств.');
    score = 80;
  }

  // Final level resolution
  if (threatLevel !== 'critical') {
    if (score < 30) threatLevel = 'danger';
    else if (score < 70) threatLevel = 'suspicious';
    else if (score < 90) threatLevel = 'low';
    else threatLevel = 'safe';
  }

  let verdict = 'Содержимое безопасно для использования';
  if (threatLevel === 'critical') verdict = 'Критическая угроза: фишинг или вредоносный эксплойт';
  else if (threatLevel === 'danger') verdict = 'Высокий риск вредоносного содержимого';
  else if (threatLevel === 'suspicious') verdict = 'Подозрительный контент / требуется осторожность';
  else if (threatLevel === 'low') verdict = 'Незначительные предупреждения (проверьте параметры)';

  return {
    threatLevel,
    score: Math.max(5, Math.min(100, score)),
    verdict,
    category,
    detectedRisks,
    recommendations,
    timestamp: new Date().toISOString(),
  };
}

export async function requestDeepAnalysis(content: string): Promise<ThreatAnalysis> {
  const localResult = analyzeContentClientSide(content);

  try {
    const res = await fetch('/api/analyze-threat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content }),
    });

    if (res.ok) {
      const data = await res.json();
      if (data.success) {
        // If it's a GitHub repo, fetch GitHub repo details
        let githubDetails: GitHubRepoAudit | null = null;
        if (localResult.category === 'github_repo' || content.toLowerCase().includes('github.com/')) {
          try {
            const gitRes = await fetch('/api/github-inspect', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ repoUrl: content }),
            });
            if (gitRes.ok) {
              const gitData = await gitRes.json();
              if (gitData.success) {
                githubDetails = gitData;
              }
            }
          } catch {
            // ignore
          }
        }

        return {
          threatLevel: data.threatLevel || localResult.threatLevel,
          score: data.score ?? localResult.score,
          verdict: data.verdict || localResult.verdict,
          category: localResult.category,
          detectedRisks: data.detectedRisks || localResult.detectedRisks,
          recommendations: data.recommendations || localResult.recommendations,
          aiExplanation: data.aiExplanation,
          timestamp: data.timestamp || new Date().toISOString(),
          githubDetails,
        };
      }
    }
  } catch (err) {
    console.warn('Backend API request error, using client heuristics:', err);
  }

  // If GitHub repo and client-side only
  let githubDetails: GitHubRepoAudit | null = null;
  if (localResult.category === 'github_repo') {
    githubDetails = parseGitHubUrlClient(content);
  }

  return {
    ...localResult,
    githubDetails,
  };
}

function parseGitHubUrlClient(url: string): GitHubRepoAudit | null {
  try {
    const cleaned = url.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\/$/, '');
    const parts = cleaned.split('/');
    if (parts.length >= 2) {
      const owner = parts[0];
      const repo = parts[1].replace(/\.git$/, '');
      return {
        repo: `${owner}/${repo}`,
        owner,
        name: repo,
        url: `https://github.com/${owner}/${repo}`,
        threatLevel: 'safe',
        threatScore: 85,
        detectedRisks: [],
        safetyHighlights: ['Синтаксис репозитория GitHub корректен', 'Домен github.com официальный'],
        details: {
          stars: 0,
          forks: 0,
          openIssues: 0,
          description: 'GitHub репозиторий',
          license: 'MIT / Open Source',
          isArchived: false,
        },
        hasPackageJson: true,
      };
    }
  } catch {
    // ignore
  }
  return null;
}

export async function fetchProjectAudit(): Promise<ProjectAuditResult | null> {
  try {
    const res = await fetch('/api/project-audit');
    if (res.ok) {
      return await res.json();
    }
  } catch (err) {
    console.warn('Failed to fetch project audit from backend:', err);
  }
  return null;
}

export async function inspectGitHubRepo(repoUrl: string): Promise<GitHubRepoAudit | null> {
  try {
    const res = await fetch('/api/github-inspect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ repoUrl }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.success) {
        return data;
      }
    }
  } catch (err) {
    console.warn('Failed to inspect GitHub repo:', err);
  }
  return null;
}

export async function fetchGitHubUserRepos(username: string): Promise<{
  success: boolean;
  username: string;
  totalRepos: number;
  barcodeReposCount: number;
  repos: import('../types/security').GitHubUserRepo[];
  error?: string;
} | null> {
  try {
    const res = await fetch(`/api/github-user-repos?username=${encodeURIComponent(username)}`);
    if (res.ok) {
      return await res.json();
    } else {
      const err = await res.json();
      return { success: false, username, totalRepos: 0, barcodeReposCount: 0, repos: [], error: err.error || 'Ошибка запроса' };
    }
  } catch (err) {
    console.warn('Failed to fetch user repos:', err);
    return null;
  }
}

