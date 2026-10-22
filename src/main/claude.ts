import { execFile, execFileSync, spawn } from 'child_process';
import { existsSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';
import type { Options, Query, SDKUserMessage, ModelInfo, WarmQuery } from '@anthropic-ai/claude-agent-sdk';
import { CONFIG_DIR } from './config';
import { AuthError, NetworkError, QuotaError, TimeoutError, ClaudeCliMissingError } from './errors';
import log from './logger';

// Claude Code CLI cold start is much slower than a plain HTTP call, so allow more time.
const CLAUDE_TIMEOUT_MS = 120_000;
const LOGIN_TIMEOUT_MS = 5 * 60_000;

const CANDIDATE_PATHS = [
  join(homedir(), '.local', 'bin', 'claude'),
  join(homedir(), '.claude', 'local', 'claude'),
  '/opt/homebrew/bin/claude',
  '/usr/local/bin/claude',
];

let cachedPath: string | null = null;

// Apps launched from Finder get a minimal PATH, so look in the usual install
// locations first and fall back to asking a login shell.
export function resolveClaudePath(): string {
  if (cachedPath && existsSync(cachedPath)) return cachedPath;

  cachedPath = CANDIDATE_PATHS.find(p => existsSync(p)) ?? '';
  if (!cachedPath) {
    try {
      const out = execFileSync('/bin/zsh', ['-lc', 'command -v claude'], { encoding: 'utf-8', timeout: 5000 });
      const found = out.trim().split('\n').pop() ?? '';
      if (found.startsWith('/') && existsSync(found)) cachedPath = found;
    } catch {
      // not found
    }
  }
  log.info(`[claude] cli path: ${cachedPath || '(not found)'}`);
  return cachedPath;
}

// Strip API-key credentials so the CLI falls back to the subscription login.
function childEnv(): Record<string, string | undefined> {
  const { ANTHROPIC_API_KEY: _k, ANTHROPIC_AUTH_TOKEN: _t, ...rest } = process.env;
  return rest;
}

function requireClaudePath(): string {
  const path = resolveClaudePath();
  if (!path) throw new ClaudeCliMissingError();
  return path;
}

// ── Auth (delegated to the CLI's own login flow) ──────────────────────────

export interface ClaudeAuthStatus {
  installed: boolean;
  loggedIn: boolean;
  authMethod?: string;
  email?: string;
  orgName?: string;
  subscriptionType?: string;
  error?: string;
}

export function getClaudeAuthStatus(): Promise<ClaudeAuthStatus> {
  const path = resolveClaudePath();
  if (!path) return Promise.resolve({ installed: false, loggedIn: false });

  return new Promise(resolve => {
    execFile(path, ['auth', 'status', '--json'], { env: childEnv(), timeout: CLAUDE_TIMEOUT_MS }, (err, stdout) => {
      // `auth status` exits non-zero when logged out but still prints JSON.
      try {
        const s = JSON.parse(stdout) as ClaudeAuthStatus;
        resolve({
          installed: true,
          loggedIn: !!s.loggedIn,
          authMethod: s.authMethod,
          email: s.email,
          orgName: s.orgName,
          subscriptionType: s.subscriptionType,
        });
      } catch {
        log.warn('[claude] auth status failed:', err);
        resolve({ installed: true, loggedIn: false, error: err?.message ?? 'Unparseable auth status' });
      }
    });
  });
}

// Opens the browser for Anthropic's own sign-in flow; resolves when the CLI exits.
export function claudeLogin(): Promise<void> {
  const path = requireClaudePath();
  return new Promise((resolve, reject) => {
    const child = spawn(path, ['auth', 'login', '--claudeai'], { env: childEnv(), stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', d => { output += d; });
    child.stderr.on('data', d => { output += d; });

    const timer = setTimeout(() => {
      child.kill();
      reject(new TimeoutError('Login timed out'));
    }, LOGIN_TIMEOUT_MS);

    child.on('error', err => { clearTimeout(timer); reject(err); });
    child.on('close', code => {
      clearTimeout(timer);
      log.info(`[claude] login exited ${code}: ${output.trim()}`);
      if (code === 0) resolve();
      else reject(new AuthError(output.trim() || `claude auth login exited with ${code}`));
    });
  });
}

export function claudeLogout(): Promise<void> {
  const path = requireClaudePath();
  return new Promise((resolve, reject) => {
    execFile(path, ['auth', 'logout'], { env: childEnv(), timeout: CLAUDE_TIMEOUT_MS }, err => {
      if (err) reject(err);
      else resolve();
    });
  });
}

// ── Agent SDK ─────────────────────────────────────────────────────────────

// The SDK is ESM-only; a dynamic import lets the CJS main process load it.
const loadSdk = () => import('@anthropic-ai/claude-agent-sdk');

function baseOptions(abortController: AbortController): Options {
  return {
    pathToClaudeCodeExecutable: requireClaudePath(),
    cwd: CONFIG_DIR,
    env: childEnv(),
    // Plain text-in/text-out: no tools, no user/project settings, CLAUDE.md, or MCP.
    tools: [],
    settingSources: [],
    mcpServers: {},
    strictMcpConfig: true,
    persistSession: false,
    abortController,
    stderr: d => log.debug(`[claude] ${d.trim()}`),
  };
}

function classifyAssistantError(error: string): Error {
  switch (error) {
    case 'authentication_failed':
    case 'oauth_org_not_allowed':
      return new AuthError(`Claude auth failed: ${error}`);
    case 'rate_limit':
    case 'billing_error':
      return new QuotaError(`Claude quota: ${error}`);
    case 'overloaded':
    case 'server_error':
      return new NetworkError(`Claude server error: ${error}`);
    default:
      return new Error(`Claude error: ${error}`);
  }
}

function queryOptions(model: string, systemPrompt: string, abortController: AbortController): Options {
  return {
    ...baseOptions(abortController),
    model,
    systemPrompt,
    maxTurns: 1,
    thinking: { type: 'disabled' },
  };
}

// ── Pre-warmed process ────────────────────────────────────────────────────
// Spawning the CLI costs ~1s. The input window asks for a warm process as soon
// as it opens (and again when the mode changes), so the spawn overlaps typing.

interface Warm {
  key: string;
  controller: AbortController;
  ready: Promise<WarmQuery>;
}

let warm: Warm | null = null;

const warmKey = (model: string, systemPrompt: string) => JSON.stringify([model, systemPrompt]);

export function prewarmClaude(model: string, systemPrompt: string): void {
  const key = warmKey(model, systemPrompt);
  if (warm?.key === key) return;
  discardClaudeWarm();
  if (!resolveClaudePath()) return;

  const controller = new AbortController();
  const ready = loadSdk().then(({ startup }) =>
    startup({ options: queryOptions(model, systemPrompt, controller) }));
  ready.catch(err => log.warn('[claude] prewarm failed:', err));
  warm = { key, controller, ready };
  log.debug(`[claude] prewarming ${model}`);
}

export function discardClaudeWarm(): void {
  if (!warm) return;
  const { ready } = warm;
  warm = null;
  ready.then(w => w.close(), () => {});
}

// Hands out the warm process if it was started with the same model and prompt.
async function takeWarm(model: string, systemPrompt: string): Promise<{ wq: WarmQuery; controller: AbortController } | null> {
  if (warm?.key !== warmKey(model, systemPrompt)) {
    discardClaudeWarm();
    return null;
  }
  const { ready, controller } = warm;
  warm = null;
  try {
    return { wq: await ready, controller };
  } catch {
    return null; // fall back to a cold start
  }
}

// ── Enhancement ───────────────────────────────────────────────────────────

async function firstResult(q: Query, start: number, warmed: boolean): Promise<string> {
  const it = q[Symbol.asyncIterator]();
  let assistantError: string | undefined;
  while (true) {
    const { value: msg, done } = await it.next();
    if (done) throw new Error('Claude returned no result');
    if (msg.type === 'assistant' && msg.error) assistantError = msg.error;
    if (msg.type !== 'result') continue;

    // Don't wait for the CLI to shut down (~1s) — the result is all we need.
    void it.return?.().catch(() => {});

    log.debug(`[claude] result in ${Date.now() - start}ms (${warmed ? 'warm' : 'cold'}, api ${msg.duration_api_ms}ms)`);
    if (assistantError) throw classifyAssistantError(assistantError);
    if (msg.subtype !== 'success' || msg.is_error) {
      const detail = msg.subtype === 'success' ? msg.result : msg.errors.join('; ');
      throw new Error(`Claude ${msg.subtype}: ${detail}`);
    }
    return msg.result.trim();
  }
}

export async function enhanceViaClaude(text: string, model: string, systemPrompt: string): Promise<string> {
  log.debug(`[claude] calling ${model}, text length: ${text.length}`);
  const start = Date.now();

  let controller = new AbortController();
  let timeout: NodeJS.Timeout | undefined;

  const cold = async () => {
    const { query } = await loadSdk();
    return firstResult(query({ prompt: text, options: queryOptions(model, systemPrompt, controller) }), start, false);
  };

  const run = async () => {
    const warmed = await takeWarm(model, systemPrompt);
    if (!warmed) return cold();
    controller = warmed.controller;
    try {
      return await firstResult(warmed.wq.query(text), start, true);
    } catch (err) {
      if (err instanceof AuthError || err instanceof QuotaError || controller.signal.aborted) throw err;
      // A parked process can die (e.g. after sleep); retry once from scratch.
      log.warn('[claude] warm query failed, retrying cold:', err);
      controller = new AbortController();
      return cold();
    }
  };

  try {
    return await Promise.race([
      run(),
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => {
          controller.abort();
          reject(new TimeoutError(`Claude request timed out after ${CLAUDE_TIMEOUT_MS}ms`));
        }, CLAUDE_TIMEOUT_MS);
      }),
    ]);
  } finally {
    clearTimeout(timeout);
  }
}

// Asks the CLI which models this account can use. Spawns a process, so it is slow.
export async function listClaudeModels(): Promise<ModelInfo[]> {
  const { query } = await loadSdk();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), CLAUDE_TIMEOUT_MS);

  // Streaming-input mode that never sends a message: initialize only, no tokens used.
  async function* idle(): AsyncGenerator<SDKUserMessage> {
    await new Promise<never>(() => {});
  }

  const q = query({ prompt: idle(), options: baseOptions(controller) });
  try {
    return await q.supportedModels();
  } catch (err) {
    if (controller.signal.aborted) throw new TimeoutError('Loading Claude models timed out');
    throw err;
  } finally {
    clearTimeout(timeout);
    q.close();
  }
}
