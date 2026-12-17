import { invoke } from '@tauri-apps/api/core';
import { ElapsedRangeFilter } from '@bindings/ElapsedRangeFilter';
import type { EffectiveRateResult as BindingsEffectiveRateResult } from '@bindings/EffectiveRateResult';
import type { RangeBillingResult as BindingsRangeBillingResult } from '@bindings/RangeBillingResult';
import {
  IBillingEngine,
  type EffectiveRateResult,
  type RangeBillingResult,
  type CurrencyBillingSummary,
} from '../billing/types';
import { ErrorHandler, TauriInteropException } from '@common/exceptions';

function toDomainEffectiveRate(result: BindingsEffectiveRateResult): EffectiveRateResult {
  return {
    rate: result.rate,
    currency: result.currency,
    status: result.status,
    source: result.source as EffectiveRateResult['source'],
  };
}

function toDomainRangeBilling(result: BindingsRangeBillingResult): RangeBillingResult {
  // Built with Object.fromEntries so currency keys from the IPC payload never assign through
  // bracket notation onto a plain object (no prototype-key writes).
  const byCurrency: Record<string, CurrencyBillingSummary> = Object.fromEntries(
    Object.entries(result.byCurrency)
      .filter((entry): entry is [string, NonNullable<(typeof entry)[1]>] => Boolean(entry[1]))
      .map(([currency, summary]) => [
        currency,
        {
          currency: summary.currency,
          totalAmount: summary.totalAmount,
          billableDurationSeconds: Number(summary.billableDurationSeconds),
          nonBillableDurationSeconds: Number(summary.nonBillableDurationSeconds),
          unconfiguredDurationSeconds: Number(summary.unconfiguredDurationSeconds),
        },
      ])
  );
  const byTask = result.byTask.map((task) => ({
    taskId: task.taskId,
    taskName: task.taskName,
    projectId: task.projectId,
    durationSeconds: Number(task.durationSeconds),
    effectiveRate: task.effectiveRate,
    currency: task.currency,
    rateStatus: task.rateStatus,
    amount: task.amount,
  }));
  return {
    byCurrency,
    byTask,
    totalBillableSeconds: Number(result.totalBillableSeconds),
    totalNonBillableSeconds: Number(result.totalNonBillableSeconds),
    totalUnconfiguredSeconds: Number(result.totalUnconfiguredSeconds),
  };
}

export class TauriBillingEngine implements IBillingEngine {
  async resolveEffectiveTaskRate(taskId: string): Promise<EffectiveRateResult> {
    try {
      const result = await invoke<BindingsEffectiveRateResult>('billing_resolve_effective_rate', { taskId });
      return toDomainEffectiveRate(result);
    } catch (err) {
      ErrorHandler.handle(
        new TauriInteropException(
          'Failed to resolve effective task rate via Tauri',
          err,
          'ERR_TAURI_BILLING_RESOLVE_RATE'
        )
      );
      throw err;
    }
  }

  async calculateRangeBilling(
    range: ElapsedRangeFilter,
    nowIso?: string
  ): Promise<RangeBillingResult> {
    try {
      const result = await invoke<BindingsRangeBillingResult>('billing_calculate_range', { range, nowIso });
      return toDomainRangeBilling(result);
    } catch (err) {
      ErrorHandler.handle(
        new TauriInteropException(
          'Failed to calculate range billing via Tauri',
          err,
          'ERR_TAURI_BILLING_CALCULATE_RANGE'
        )
      );
      throw err;
    }
  }
}
