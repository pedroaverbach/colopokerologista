/** Backup versionado de progresso. Importação valida estrutura e coerência do ledger antes de aceitar. */
import { z } from 'zod';
import { ledgerBalance } from '../engine/game';
import type { ContentMode, Db } from '../engine/types';

export const BACKUP_FORMAT = 'colopokerologista-backup';
export const BACKUP_VERSION = 1;

const item = z.object({ id: z.string() }).passthrough();
const backupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(BACKUP_VERSION),
  mode: z.enum(['normal', 'demo']),
  exportedAt: z.string(),
  db: z.object({
    state: z
      .object({
        schemaVersion: z.literal(1),
        rev: z.number().int(),
        profile: z
          .object({
            balanceCents: z.number().int().min(0),
            maxBalanceCents: z.number().int(),
            bankruptcies: z.number().int().min(0),
            cycleId: z.string(),
            roundsPlayed: z.number().int().min(0),
          })
          .passthrough(),
        cycles: z.array(item),
        activeRound: z.object({ id: z.string(), phase: z.string(), cards: z.array(z.any()).length(5) }).passthrough().nullable(),
        mastery: z.record(z.string(), z.array(z.any())),
        reviews: z.record(z.string(), z.any()),
        lastMultipliers: z.record(z.string(), z.number()),
        questionSeen: z.record(z.string(), z.string()),
        suspendedQuestionIds: z.array(z.string()),
        annulledAttemptIds: z.array(z.string()),
      })
      .passthrough(),
    rounds: z.array(item),
    ledger: z.array(z.object({ id: z.string(), deltaCents: z.number().int() }).passthrough()),
    attempts: z.array(item),
    flags: z.array(item),
  }),
});

export interface Backup { format: string; version: number; mode: ContentMode; exportedAt: string; db: Db }

export function serializeBackup(db: Db, mode: ContentMode, now: string): string {
  const backup: Backup = { format: BACKUP_FORMAT, version: BACKUP_VERSION, mode, exportedAt: now, db };
  return JSON.stringify(backup);
}

/** Lança Error com mensagem em português se o arquivo não for um backup íntegro desta versão. */
export function parseBackup(text: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('O arquivo não é um JSON válido.');
  }
  const head = data as { format?: unknown; version?: unknown };
  if (head?.format !== BACKUP_FORMAT) throw new Error('Este arquivo não é um backup do coloPOKERologista.');
  if (head.version !== BACKUP_VERSION) throw new Error(`Versão de backup não suportada: ${String(head.version)}.`);
  const parsed = backupSchema.safeParse(data);
  if (!parsed.success) throw new Error('Backup com estrutura inválida ou incompleta.');
  const backup = data as Backup;
  for (const key of ['rounds', 'ledger', 'attempts', 'flags'] as const) {
    const ids = backup.db[key].map((x) => x.id);
    if (new Set(ids).size !== ids.length) throw new Error(`Backup com registros duplicados em "${key}".`);
  }
  if (ledgerBalance(backup.db) !== backup.db.state.profile.balanceCents) {
    throw new Error('Backup inconsistente: o saldo não confere com o histórico de transações.');
  }
  return backup;
}
