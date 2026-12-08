import { parentPort, workerData } from 'node:worker_threads';
import { deserialize } from 'node:v8';
import { serializeRecallTransfer } from './async-recall.mjs';
import { ContextService } from './context.mjs';
import { KnowledgeOrganization } from './knowledge-organization.mjs';
import { StoneStore } from './store.mjs';

const store = new StoneStore({ ...workerData, readOnly: true });
const context = new ContextService(store);
context.organization = new KnowledgeOrganization({ store });

function send(value) {
  const payload = serializeRecallTransfer(value) ?? serializeRecallTransfer({ held: true });
  parentPort.postMessage(payload, [payload.buffer]);
}

parentPort.on('message', payload => {
  try {
    const { request, access, budget } = deserialize(payload);
    const pack = context.pack(request, access, budget);
    // The host needs only the fitted text and the source pins.
    pack.records = pack.records.map(({ id, version, hash, status }) => ({ id, version, hash, status }));
    pack.omitted = pack.omitted.map(({ id, reason }) => ({ id, reason }));
    send({ pack });
  } catch (error) {
    send({ error: String(error?.message ?? error).slice(0, 500) });
  }
});
