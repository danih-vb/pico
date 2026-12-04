/**
 * Ícones do app. Padrão: SVGs próprios (traço, herdam a cor do texto → funcionam em qualquer tema).
 * Para usar ícones gerados por você: salve o arquivo em `public/icons/<nome>.svg` (ou .png) e
 * acrescente o nome em CUSTOM_ICONS. Ver docs/PROMPTS-ICONES.md.
 */
export const CUSTOM_ICONS: Record<string, string> = {
  hoje: 'hoje.png', escala: 'escala.png', lancar: 'lancar.png', sessoes: 'sessoes.png', relatorios: 'relatorios.png',
  filmes: 'filmes.png', precos: 'precos.png', notas: 'notas.png', calc: 'calc.png', config: 'config.png',
  folga: 'escala-folga.png',
  'nivel-baixo': 'nivel-tranquilo.png', 'nivel-moderado': 'nivel-moderado.png', 'nivel-alto': 'nivel-puxado.png', 'nivel-critico': 'nivel-critico.png',
};

const PATHS: Record<string, string> = {
  hoje: 'M12 3.5 3.5 10.5V20a1 1 0 0 0 1 1H9v-6h6v6h4.5a1 1 0 0 0 1-1v-9.5L12 3.5Z',
  escala: 'M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm4 8 2 2 4-4',
  lancar: 'M3 9a2 2 0 0 0 0 6v3a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-3a2 2 0 0 1 0-6V6a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v3Zm9-3v12M9 12h6',
  sessoes: 'M4 8h16v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V8Zm0 0 2.2-4.2 3.3.7L7.3 8.7M10 4.5l3.3.7L11.1 9.4M14 5.2l3.3.7L15.1 10',
  relatorios: 'M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-3M20 16V6',
  filmes: 'M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8L12 3.8Z',
  precos: 'M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7a1 1 0 0 1 .7.3l7.3 7.3a1 1 0 0 1 0 1.4l-7.7 7.7a1 1 0 0 1-1.4 0l-7.3-7.3a1 1 0 0 1-.3-.7ZM8 8h.01',
  notas: 'M6 3h9l4 4v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm8 0v5h5M8.5 13h7M8.5 17h5',
  calc: 'M7 3h10a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm1.5 4h7M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01',
  config: 'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Zm0-5.5 1.2 2.4 2.6.6 2-1.7 1.8 1.8-1.7 2 .6 2.6L21 12l-2.4 1.2-.6 2.6 1.7 2-1.8 1.8-2-1.7-2.6.6L12 21l-1.2-2.4-2.6-.6-2 1.7-1.8-1.8 1.7-2-.6-2.6L3 12l2.4-1.2.6-2.6-1.7-2 1.8-1.8 2 1.7 2.6-.6L12 3Z',
  decorar: 'M7 4h10a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Zm-2 4H4v11a1 1 0 0 0 1 1h11v-1M9.5 9.5h5M9.5 13h3',
  treino: 'M8 4h8v5a4 4 0 0 1-8 0V4Zm0 2H5v1a3 3 0 0 0 3 3m8-4h3v1a3 3 0 0 1-3 3M12 13v4m-3 3h6m-5-3h4',
  pipoca: 'M6.5 10h11l-1.3 10h-8.4L6.5 10Zm1.8 0 .6 10m3.1-10v10m3.1-10-.6 10M7 10a2.5 2.5 0 0 1 1-4.4A3 3 0 0 1 12 4a3 3 0 0 1 3.6 1.6A2.5 2.5 0 0 1 17 10',
  sync: 'M20 11a8 8 0 0 0-14.5-4M4 5v4h4M4 13a8 8 0 0 0 14.5 4M20 19v-4h-4',
  alerta: 'M12 4 3 19.5h18L12 4Zm0 6v4.5M12 17.2h.01',
  ok: 'm5 12.5 4.5 4.5L19 7.5',
  sala: 'M4 5h16v10H4V5Zm4 14h8M12 15v4',
  ponto: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17Zm0 4.5v4.5l3 1.8',
  mais: 'M5 12h.01M12 12h.01M19 12h.01',
  relogio: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17Zm0 4.5v4.5l3 1.8',
  folga: 'M3 18h18M5 18c0-3.9 3.1-7 7-7s7 3.1 7 7M12 6V3.5M5.6 8.6 4 7M18.4 8.6 20 7',
  trabalho: 'M4 8h16a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Zm5 0V6a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 13h18',
  voucher: 'M4 7h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4V7Zm8 0v12',
};

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 22, className, plain = false }: { name: IconName | string; size?: number; className?: string; plain?: boolean }) {
  const custom = plain ? undefined : CUSTOM_ICONS[name];
  if (custom) return <img src={`./icons/${custom}`} width={size} height={size} alt="" aria-hidden="true" className={`${className ?? ""} ico-img`.trim()} />;
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={PATHS[name] ?? PATHS.filmes} />
    </svg>
  );
}

/** Tela vazia com ilustração. */
export function Empty({ art, children }: { art: 'sessoes' | 'notas'; children: React.ReactNode }) {
  return (
    <div className="empty">
      <img src={`./icons/vazio-${art}.png`} width={120} height={120} alt="" aria-hidden="true" />
      <p className="muted">{children}</p>
    </div>
  );
}
