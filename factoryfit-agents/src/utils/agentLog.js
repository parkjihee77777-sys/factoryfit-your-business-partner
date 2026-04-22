import { admin, db } from '../config/firebase.js';

export async function writeAgentLog({ trigger, applicationId, agentsRun, results, errors }) {
  const now = admin.firestore.FieldValue.serverTimestamp();
  const id = `${Date.now()}_${trigger}_${applicationId || 'na'}`;
  await db().collection('agentLogs').doc(id).set({
    timestamp: now,
    trigger,
    applicationId: applicationId || '',
    agentsRun: agentsRun || [],
    results: results || {},
    errors: errors || []
  });
  return id;
}
