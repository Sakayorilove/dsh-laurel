import {inspectUsage} from './usage-ledger.mjs';

/** Display observations only. Never feeds the host meter or grants admission. */
export class ContextReadings {
  constructor(limit=500) {this.rows=new Map();this.limit=limit;}
  row(key) {
    if(!this.rows.has(key)) {if(this.rows.size>=this.limit)this.rows.delete(this.rows.keys().next().value);this.rows.set(key,{});}
    return this.rows.get(key);
  }
  before(key,tokens,generation) {
    if(this.closed||!Number.isFinite(tokens)||tokens<0)return;
    Object.assign(this.row(key),{estimate:{tokens,generation,at:new Date().toISOString(),basis:'complete-request-estimate'}});
  }
  settle(key,usage,outcome,generation) {
    if(this.closed)return;
    const row=this.row(key);row.lastOutcome=outcome;
    const checked=inspectUsage(usage,{outcome});
    const tokens=(usage?.inputTokens??0)+(usage?.cacheReadTokens??0)+(usage?.cacheWriteTokens??0);
    if(outcome==='succeeded'&&checked.status==='complete'&&tokens>0)
      row.lastSuccessful={tokens,generation,at:new Date().toISOString(),basis:'last-successful-provider-input'};
  }
  get(key) {return this.rows.has(key)?structuredClone(this.rows.get(key)):null;}
  close() {this.closed=true;this.rows.clear();}
}
