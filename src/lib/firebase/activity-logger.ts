import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from './client';

export interface LogActivityParams {
  userId: string;
  userName: string;
  action: string;
  module: string;
  targetId?: string;
  targetName?: string;
  description: string;
  metadata?: Record<string, unknown>;
}

export async function logActivity(params: LogActivityParams): Promise<void> {
  try {
    await addDoc(collection(db, 'activity_logs'), {
      userId: params.userId,
      userName: params.userName,
      action: params.action,
      module: params.module,
      targetId: params.targetId || '',
      targetName: params.targetName || '',
      description: params.description,
      metadata: params.metadata || {},
      timestamp: serverTimestamp(),
    });
  } catch (error) {
    console.error('Failed to write activity log:', error);
  }
}
