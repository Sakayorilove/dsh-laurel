import { parentPort, workerData } from 'node:worker_threads';
import { ContextService } from './context.mjs';
import { KnowledgeOrganization } from './knowledge-organization.mjs';
import { StoneStore } from './store.mjs';

const store = new StoneStore({ ...workerData, readOnly: true });
const context = new ContextService(store);
context.organization = new KnowledgeOrganization({ store });

parentPort.on('message', ({ request, access, budget }) => {
  try {
    const pack = context.pack(request, access, budget);
    // The host needs only the fitted text and the source pins.
    pack.records = pack.records.map(({ id, version, hash, status }) => ({ id, version, hash, status }));
    pack.omitted = pack.omitted.map(({ id, reason }) => ({ id, reason }));
    parentPort.postMessage({ pack });
  } catch (error) {
    parentPort.postMessage({ error: String(error?.message ?? error).slice(0, 500) });
  }
});
