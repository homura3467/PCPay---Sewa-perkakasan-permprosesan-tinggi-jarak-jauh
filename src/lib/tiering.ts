import type { TierType, UseCaseCategory } from '../types.ts';

export const USE_CASE_ORDER: UseCaseCategory[] = ['AI', 'Workstation', 'Gaming', 'Awan'];

export const USE_CASE_LABEL: Record<UseCaseCategory, string> = {
  AI: 'AI & LLM',
  Workstation: 'Workstation',
  Gaming: 'Gaming',
  Awan: 'Awan & Coding',
};

export const USE_CASE_DESC: Record<UseCaseCategory, string> = {
  AI: 'Latihan model & LLM (VRAM tinggi >= 16GB)',
  Workstation: 'Rendering, suntingan video & 3D (teras CPU / RAM besar)',
  Gaming: 'Penstriman latensi rendah (GPU VRAM >= 8GB)',
  Awan: 'Kerja ringan, coding, Docker & pelayar web',
};

export const REMOTE_SOFTWARE_OPTIONS = [
  { value: 'RustDesk', label: 'RustDesk (OSS Percuma)', recommended: true },
  { value: 'Sunshine + Moonlight', label: 'Sunshine + Moonlight (4K 120fps OSS)', recommended: true },
  { value: 'SSH / JupyterLab', label: 'SSH / JupyterLab (AI & Awan / Docker)', recommended: true },
  { value: 'Moonlight', label: 'Moonlight', recommended: false },
  { value: 'Parsec', label: 'Parsec (Had komersial)', recommended: false },
  { value: 'AnyDesk', label: 'AnyDesk', recommended: false },
  { value: 'Lain-lain', label: 'Lain-lain', recommended: false },
] as const;

const KNOWN_GPU_VRAM: [RegExp, number][] = [
  [/\brtx\s*5090\b/i, 32],
  [/\brtx\s*4090\b/i, 24],
  [/\brtx\s*3090(\s*ti)?\b/i, 24],
  [/\ba6000|a100|l40|h100|titan\s*rtx\b/i, 24],
  [/\brx\s*7900\s*xtx\b/i, 24],
  [/\brx\s*7900\s*xt\b/i, 20],
  [/\brtx\s*4080(\s*super)?\b/i, 16],
  [/\brtx\s*5080\b/i, 16],
  [/\brtx\s*4070\s*ti\s*super\b/i, 16],
  [/\brtx\s*4060\s*ti\s*16/i, 16],
  [/\brx\s*6800|rx\s*6900|rx\s*6950|rx\s*7800\s*xt\b/i, 16],
  [/\brtx\s*3080\s*ti\b|\brtx\s*4070(\s*super|\s*ti)?\b|\brtx\s*3060\s*12/i, 12],
  [/\brtx\s*3080\b/i, 10],
  [/\brtx\s*3070(\s*ti)?\b|\brtx\s*3060\s*ti\b|\brtx\s*4060(\s*ti)?\b|\brx\s*6600|\brx\s*7600|\brtx\s*2080\b/i, 8],
  [/\brtx\s*3050\b|\bgtx\s*1660|\bgtx\s*1650|\bgtx\s*1060\b/i, 6],
];

const KNOWN_CPU_CORES: [RegExp, number][] = [
  [/\b(\d{1,3})\s*(?:c|core|cores|teras)\b/i, 0],
  [/threadripper|xeon/i, 24],
  [/ryzen\s*9\s*(?:7950|9950|5950|3950)/i, 16],
  [/i9[- ]?(?:14900|13900)/i, 24],
  [/i9[- ]?12900/i, 16],
  [/ryzen\s*9\s*(?:7900|9900|5900|3900)/i, 12],
  [/i7[- ]?(?:14700|13700)/i, 16],
  [/i7[- ]?12700|i5[- ]?(?:13600|14600)/i, 12],
  [/ryzen\s*7/i, 8],
  [/i7[- ]?(?:11|10|9|8)/i, 8],
  [/ryzen\s*5|i5/i, 6],
];

export function estimateGpuVramGb(gpuText: string): number {
  const safe = (gpuText ?? '').trim();
  if (!safe) return 0;

  const explicit = safe.match(/(\d{1,3})\s*gb\b/i);
  if (explicit) {
    const val = Number(explicit[1]);
    if (Number.isFinite(val) && val > 0 && val <= 256) return val;
  }

  for (const [pattern, vram] of KNOWN_GPU_VRAM) {
    if (pattern.test(safe)) return vram;
  }
  return 0;
}

export function estimateRamGb(ramText: string): number {
  const safe = (ramText ?? '').trim();
  if (!safe) return 0;
  const match = safe.match(/(\d{1,4})\s*gb\b/i);
  if (!match) return 0;
  const val = Number(match[1]);
  return Number.isFinite(val) && val > 0 && val <= 2048 ? val : 0;
}

export function estimateCpuCores(cpuText: string): number {
  const safe = (cpuText ?? '').trim();
  if (!safe) return 0;

  const explicit = safe.match(/\b(\d{1,3})\s*(?:c|core|cores|teras)\b/i);
  if (explicit) {
    const val = Number(explicit[1]);
    if (Number.isFinite(val) && val > 0 && val <= 256) return val;
  }

  for (const [pattern, cores] of KNOWN_CPU_CORES) {
    if (cores > 0 && pattern.test(safe)) return cores;
  }
  return 0;
}

export interface AutoTierResult {
  categories: UseCaseCategory[];
  recommendedTier: TierType;
  gpuVramGb: number;
  cpuCores: number;
  ramGb: number;
}

/**
 * Rule-based auto-tiering matching TODO.md:
 * - VRAM >= 16GB -> AI, Workstation, Gaming, Awan
 * - VRAM >= 8GB & CPU cores >= 6 -> Gaming, Workstation, Awan
 * - CPU cores >= 8 & RAM >= 32GB -> Workstation, Awan
 * - Otherwise -> Awan
 */
export function computeAutoTier(input: {
  cpu: string;
  gpu: string;
  ram: string;
  cpuCores?: number;
  gpuVramGb?: number;
  ramGb?: number;
  fallbackTier?: TierType;
}): AutoTierResult {
  const gpuVramGb =
    typeof input.gpuVramGb === 'number' && input.gpuVramGb > 0
      ? Math.round(input.gpuVramGb)
      : estimateGpuVramGb(input.gpu);
  const ramGb =
    typeof input.ramGb === 'number' && input.ramGb > 0
      ? Math.round(input.ramGb)
      : estimateRamGb(input.ram);
  const cpuCores =
    typeof input.cpuCores === 'number' && input.cpuCores > 0
      ? Math.round(input.cpuCores)
      : estimateCpuCores(input.cpu);

  let categories: UseCaseCategory[];
  let recommendedTier: TierType;

  if (gpuVramGb >= 16) {
    categories = ['AI', 'Workstation', 'Gaming', 'Awan'];
    recommendedTier = 'tier_3';
  } else if (gpuVramGb >= 8 && (cpuCores === 0 || cpuCores >= 6)) {
    categories = ['Gaming', 'Workstation', 'Awan'];
    recommendedTier = 'tier_2';
  } else if (cpuCores >= 8 && ramGb >= 32) {
    categories = ['Workstation', 'Awan'];
    recommendedTier = 'tier_2';
  } else if (input.fallbackTier === 'tier_3' && gpuVramGb === 0 && ramGb === 0) {
    categories = ['AI', 'Workstation', 'Gaming', 'Awan'];
    recommendedTier = 'tier_3';
  } else if (input.fallbackTier === 'tier_2' && gpuVramGb === 0 && ramGb === 0) {
    categories = ['Gaming', 'Workstation', 'Awan'];
    recommendedTier = 'tier_2';
  } else {
    categories = ['Awan'];
    recommendedTier = 'tier_1';
  }

  return {
    categories,
    recommendedTier,
    gpuVramGb,
    cpuCores,
    ramGb,
  };
}

export interface ParsedAgentSpec {
  cpu: string;
  gpu: string;
  ram: string;
  cpuCores?: number;
  gpuVramGb?: number;
  ramGb?: number;
  internetSpeed?: string;
}

export function parseAgentSpecJson(raw: string): ParsedAgentSpec | null {
  try {
    const data = JSON.parse(raw.trim()) as Record<string, unknown>;
    if (!data || typeof data !== 'object') return null;

    const cleanStr = (val: unknown, maxLen = 80): string =>
      typeof val === 'string' ? val.trim().slice(0, maxLen) : '';
    const cleanNum = (val: unknown, maxVal = 2048): number | undefined => {
      const n = Number(val);
      return Number.isFinite(n) && n > 0 && n <= maxVal ? Math.round(n) : undefined;
    };

    const cpu = cleanStr(data['cpu']);
    const gpu = cleanStr(data['gpu']);
    const ram = cleanStr(data['ram']);
    if (!cpu && !gpu && !ram) return null;

    return {
      cpu,
      gpu,
      ram,
      cpuCores: cleanNum(data['cpuCores'] ?? data['cpu_cores'], 256),
      gpuVramGb: cleanNum(data['gpuVramGb'] ?? data['gpu_vram_gb'], 256),
      ramGb: cleanNum(data['ramGb'] ?? data['ram_gb'], 2048),
      internetSpeed: cleanStr(data['internetSpeed'] ?? data['internet_speed'], 60) || undefined,
    };
  } catch {
    return null;
  }
}

export function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
