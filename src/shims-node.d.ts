declare module 'fs' {
  export function existsSync(path: string): boolean;
  export function mkdirSync(path: string, options?: any): void;
  export function readdirSync(path: string): string[];
  export function readFileSync(path: string, options?: any): string;
  export function writeFileSync(path: string, data: string, options?: any): void;
  export function appendFileSync(path: string, data: string, options?: any): void;
}

declare module 'path' {
  export function join(...paths: string[]): string;
  export function basename(path: string, ext?: string): string;
}

declare const __dirname: string;

declare const process: {
  argv: string[];
  exitCode?: number;
  env: Record<string, string | undefined>;
};

declare interface FetchResponse {
  ok: boolean;
  status: number;
  text(): Promise<string>;
  json(): Promise<any>;
}

declare function fetch(input: string, init?: {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
}): Promise<FetchResponse>;
