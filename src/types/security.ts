export type ThreatLevel = 'safe' | 'low' | 'suspicious' | 'danger' | 'critical';

export type ContentCategory =
  | 'url'
  | 'github_repo'
  | 'wifi'
  | 'exploit_uri'
  | 'text'
  | 'contact'
  | 'crypto'
  | 'unknown';

export interface ThreatAnalysis {
  threatLevel: ThreatLevel;
  score: number; // 0 (dangerous) - 100 (safe)
  verdict: string;
  category: ContentCategory;
  detectedRisks: string[];
  recommendations: string[];
  aiExplanation?: string | null;
  timestamp: string;
  githubDetails?: GitHubRepoAudit | null;
}

export interface ScanItem {
  id: string;
  content: string;
  category: ContentCategory;
  threatLevel: ThreatLevel;
  score: number;
  timestamp: string;
  analysis: ThreatAnalysis;
}

export interface GitHubRepoAudit {
  repo: string;
  owner: string;
  name: string;
  url: string;
  threatLevel: 'safe' | 'suspicious' | 'danger';
  threatScore: number;
  detectedRisks: string[];
  safetyHighlights: string[];
  hasBarcodeSupport?: boolean;
  barcodeLibrariesFound?: string[];
  details: {
    stars: number;
    forks: number;
    openIssues: number;
    description: string;
    license: string;
    isArchived: boolean;
    createdAt?: string;
    updatedAt?: string;
  };
  hasPackageJson: boolean;
}

export interface GitHubUserRepo {
  id: number;
  name: string;
  fullName: string;
  htmlUrl: string;
  description: string;
  stars: number;
  language: string;
  updatedAt: string;
  isBarcodeRelated: boolean;
  matchedKeyword: string | null;
  fork: boolean;
}

export type BarcodeFormat =
  | 'QR_CODE'
  | 'CODE_128'
  | 'EAN_13'
  | 'UPC_A'
  | 'CODE_39';

export interface ProjectAuditResult {
  success: boolean;
  timestamp: string;
  appName: string;
  projectHealth: 'secure' | 'warning' | 'compromised';
  overallScore: number;
  totalDependencies: number;
  auditedDependencies: Array<{
    name: string;
    version: string;
    status: 'clean' | 'infected';
    details: string;
    vendorVerified: boolean;
  }>;
  fileAudit: Array<{
    file: string;
    status: 'clean' | 'warning';
    detail: string;
  }>;
  summary: string;
}

