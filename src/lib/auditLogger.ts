import { supabase } from './supabase';

// The database records every data change by itself (see 06_audit_log.sql).
// The app only reports events the database can't see, such as sign-ins.

export type AuditCategory = 'authentication' | 'access_control' | 'data_mutation' | 'compliance' | 'security_policy';
export type AuditSeverity = 'info' | 'warn' | 'critical';

export interface AuditLogEntry {
  seq: number;
  id: string;
  createdAt: string;
  teamId: string | null;
  actorId: string | null;
  actorEmail: string | null;
  actorRole: string | null;
  action: string;
  category: AuditCategory;
  severity: AuditSeverity;
  resourceType: string | null;
  resourceId: string | null;
  details: Record<string, any>;
  userAgent: string | null;
  source: 'database' | 'app';
  prevHash: string;
  hash: string;
}

export interface SecurityStatus {
  log: { valid: boolean; checked: number; firstProblem: number | null; latestHash: string | null };
  logLocked: boolean;
  tablesNotRecorded: string[];
  tablesWithoutRules: string[];
  /** null when 09_two_step_sign_in.sql has not been run */
  tablesWithoutTwoStep: string[] | null;
}

/** Records a sign-in, lock or privacy event. Never throws, so it can't block the action itself. */
export async function logAppEvent(
  action: string,
  category: Exclude<AuditCategory, 'data_mutation'>,
  severity: AuditSeverity = 'info',
  details: Record<string, any> = {},
): Promise<void> {
  try {
    const { error } = await supabase.rpc('log_app_event', {
      p_action: action,
      p_category: category,
      p_severity: severity,
      p_details: details,
      p_user_agent: navigator.userAgent,
    });
    if (error) console.warn('Could not record the audit event:', error.message);
  } catch (err) {
    console.warn('Could not record the audit event:', err);
  }
}

function explain(error: { code?: string; message: string }): Error {
  const missing = ['PGRST202', 'PGRST205', '42P01', '42883'].includes(error.code || '');
  return new Error(missing
    ? 'The audit log is not set up yet. Run 06_audit_log.sql in the Supabase SQL Editor.'
    : error.message);
}

export const RECENT_LIMIT = 500;

/** The newest entries this person may see. */
export async function fetchRecentAuditLogs(): Promise<AuditLogEntry[]> {
  const { data, error } = await supabase.from('audit_logs').select('*').order('seq', { ascending: false }).limit(RECENT_LIMIT);
  if (error) throw explain(error);
  return data as AuditLogEntry[];
}

/** Every entry this person may see, oldest first, for exports. */
export async function fetchAllAuditLogs(): Promise<AuditLogEntry[]> {
  const page = 1000;
  const all: AuditLogEntry[] = [];
  for (let after = 0; ;) {
    const { data, error } = await supabase.from('audit_logs').select('*').gt('seq', after).order('seq', { ascending: true }).limit(page);
    if (error) throw explain(error);
    if (!data.length) return all;
    all.push(...(data as AuditLogEntry[]));
    after = all[all.length - 1].seq;
  }
}

export async function fetchSecurityStatus(): Promise<SecurityStatus> {
  const { data, error } = await supabase.rpc('security_status');
  if (error) throw explain(error);
  const { data: unprotected, error: twoStepError } = await supabase.rpc('tables_without_two_step');
  if (twoStepError && twoStepError.code !== 'PGRST202') throw explain(twoStepError);
  return { ...data, tablesWithoutTwoStep: twoStepError ? null : unprotected } as SecurityStatus;
}

function download(content: string, type: string, name: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const today = () => new Date().toISOString().split('T')[0];

export function exportAuditLogsToCSV(logs: AuditLogEntry[]): void {
  const columns: (keyof AuditLogEntry)[] = [
    'seq', 'createdAt', 'actorEmail', 'actorRole', 'action', 'category', 'severity',
    'resourceType', 'resourceId', 'teamId', 'details', 'source', 'prevHash', 'hash',
  ];
  const cell = (value: unknown) => {
    let text = value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`; // stops spreadsheets running it as a formula
    return `"${text.replace(/"/g, '""')}"`;
  };
  const rows = logs.map(log => columns.map(c => cell(log[c])).join(','));
  download([columns.join(','), ...rows].join('\n'), 'text/csv;charset=utf-8;', `QA_Buddy_Audit_Log_${today()}.csv`);
}

export function exportAuditEvidence(logs: AuditLogEntry[], status: SecurityStatus): void {
  download(JSON.stringify({
    generatedAt: new Date().toISOString(),
    totalRecords: logs.length,
    integrityCheck: { algorithm: 'SHA-256 hash chain', ...status.log },
    securityStatus: {
      logLocked: status.logLocked,
      tablesNotRecorded: status.tablesNotRecorded,
      tablesWithoutRules: status.tablesWithoutRules,
    },
    auditEvents: logs,
  }, null, 2), 'application/json', `QA_Buddy_Audit_Evidence_${today()}.json`);
}
