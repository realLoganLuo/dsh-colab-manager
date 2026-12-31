export declare const name: 'dsh-colab-manager';
export declare const inject: string[];
export interface ColabManagerPluginConfig {
  colabBin?: string;
  colabPython?: string;
  bridgeScriptPath?: string;
  dataDir?: string;
  commandTimeoutMs?: number;
  createTimeoutMs?: number;
  allowMockMode?: boolean;
  waitlistIntervalMsOverride?: number;
  waitlistAutoReleaseMsOverride?: number;
}
export declare function apply(ctx: unknown, config?: ColabManagerPluginConfig): void;
