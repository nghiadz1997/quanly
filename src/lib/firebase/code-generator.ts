import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from './client';
import { ASSET_PREFIX_DEFAULTS } from '@/lib/constants';
import { AssetType } from '@/types';

/**
 * Generates a unique sequential code using a Firestore transaction on `settings/counters`.
 * Prevents duplicate codes when multiple users create records concurrently.
 */
export async function generateNextCode(prefix: string, padLength = 5): Promise<string> {
  const counterRef = doc(db, 'settings', `counter_${prefix}`);
  const nextNumber = await runTransaction(db, async (transaction) => {
    const snap = await transaction.get(counterRef);
    const current = snap.exists() ? Number(snap.data().seq || 0) : 0;
    const next = current + 1;
    transaction.set(
      counterRef,
      {
        prefix,
        seq: next,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return next;
  });

  return `${prefix}-${String(nextNumber).padStart(padLength, '0')}`;
}

export async function generateAssetCode(
  assetType: AssetType,
  customPrefixes?: Partial<Record<AssetType, string>>
): Promise<string> {
  const prefix = customPrefixes?.[assetType] || ASSET_PREFIX_DEFAULTS[assetType] || 'NSG-AST';
  return generateNextCode(prefix, 5);
}

export async function generateTicketCode(): Promise<string> {
  const year = new Date().getFullYear();
  return generateNextCode(`MT-${year}`, 4);
}

export async function generateInventoryCode(): Promise<string> {
  const year = new Date().getFullYear();
  return generateNextCode(`KK-${year}`, 3);
}
