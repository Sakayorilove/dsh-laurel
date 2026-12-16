const fields = new Set(['draft','kind','state','coverage','refs']);
const split = (text, width) => {
  const spans=[];
  for(const segment of new Intl.Segmenter('zh',{granularity:'sentence'}).segment(text)) {
    let offset=segment.index;
    while(offset<segment.index+segment.segment.length) {
      let end=Math.min(segment.index+segment.segment.length,offset+width);
      if(end<text.length && /[\uDC00-\uDFFF]/u.test(text[end])) end--;
      if(text.slice(offset,end).trim()) spans.push({start:offset,end,text:text.slice(offset,end)});
      offset=end;
    }
  }
  return spans;
};

/** The model selects exact program-labelled spans; it never has to retype originals.
 * Selection is still only claim/evidence alignment, never semantic certification.
 */
const checkLimit = maxTokens => Math.max(1, Math.min(12, Math.floor(maxTokens / 120)));

export function deliveryBatches(draft, maxTokens, requestUnitCount, { splitRequired = false } = {}) {
  const spans = split(draft, 240);
  // Leave output space for request-unit links and keep one shared deadline in the caller.
  const budget = Math.max(1, Math.floor((maxTokens - 192 - requestUnitCount * 40) / 200));
  if (spans.length <= 1 || !splitRequired && spans.length <= Math.min(checkLimit(maxTokens), budget)) return null;
  const size = Math.min(8, budget, splitRequired ? Math.ceil(spans.length / 2) : Infinity);
  const batches = [];
  for (let i = 0; i < spans.length && batches.length < 12; i += size) {
    batches.push(spans.slice(i, i + size));
  }
  return { batches, total: spans.length };
}

export function deliverySelection(input,maxTokens,batch) {
  const all=batch ?? split(input.draft,240), maxChecks=Math.min(all.length,checkLimit(maxTokens));
  const draftUnits=all.slice(0,96).map((span,index)=>({index,...span}));
  const evidenceSpans = (input.evidence ?? []).flatMap((record, sourceIndex) => {
    const spans = split(record.body, 320).map((span, index) => ({
      id: `e${sourceIndex}s${index}`, sourceId: record.id, version: record.version, ...span,
    }));
    return spans.length <= 16 ? spans : [...spans.slice(0, 8), ...spans.slice(-8)];
  }).slice(0, 192);
  const data={...input,draftUnits,draftUnitsComplete:!batch && all.length===draftUnits.length,evidenceSpans};
  const tool={name:'origin_stone_result',description:'Select exact draft and evidence spans for a bounded alignment check. No action is executed.',parameters:{
    type:'object',properties:{checks:{type:'array',maxItems:maxChecks,items:{type:'object',properties:{
      draft:{type:'integer',minimum:0,maximum:Math.max(0,draftUnits.length-1)},kind:{type:'string',enum:['assertion','inference','unresolved']},
      state:{type:'string',enum:['supported','contradicted','insufficient','unresolved']},coverage:{type:'string',enum:['complete','partial','none']},
      refs:{type:'array',maxItems:2,uniqueItems:true,items:{type:'string',...(evidenceSpans.length?{enum:evidenceSpans.map(s=>s.id)}:{})}}},
      required:['draft','kind','state','coverage','refs'],additionalProperties:false}},
      units:{type:'array',maxItems:64,items:{type:'object',properties:{unit:{type:'integer',minimum:0},
        state:{type:'string',enum:['covered','missing','unresolved','context']},checks:{type:'array',maxItems:Math.min(8,maxChecks),uniqueItems:true,items:{type:'integer',minimum:0}}},
        required:['unit','state','checks'],additionalProperties:false}},needsCorrection:{type:'boolean'}},
      required:['checks','units','needsCorrection'],additionalProperties:false}};
  const scopeInstruction = batch
    ? 'This is one batch of a larger answer. Return one check per supplied draft span. Omit request units this batch does not address. Mark covered only if linked spans cover that entire request unit. Do not infer that the larger answer omitted anything merely because it is outside this batch.'
    : 'Cover each supplied request unit exactly once. Omitted draft assertions or requested fields mean partial coverage and needsCorrection:true.';
  return {data,tool,maxChecks,batch:!!batch,instruction:`Use ONLY the compact selection object {checks:[{draft:0,kind:"assertion",state:"supported",coverage:"complete",refs:["e0s0"]}],units:[{unit:0,state:"covered",checks:[0]}],needsCorrection:false}. At most ${maxChecks} checks. draft is a supplied draftUnits index; refs select exact evidenceSpans IDs; unit is the index in requestUnits. Do NOT output claim text, source quotes, versions, offsets or explanations. Split draft units are exact spans, not independent claims: a supported check must cover every assertion in that entire span. Do not infer whole-record support from a small selected span. If the audit cannot fit, leave it incomplete rather than output a truncated object. Unresolved statements need no refs. context requires a background/execution-only constraint and is checked again by the host. ${scopeInstruction}`};
}
export function expandDeliverySelection(value, contract) {
  const {data,maxChecks,batch}=contract;
  if(!batch && !Object.hasOwn(value,'checks')) return value; // Legacy output still faces downstream validators.
  if(Object.keys(value).some(k=>!['checks','units','needsCorrection'].includes(k))||!Array.isArray(value.checks)
    ||value.checks.length>maxChecks||!Array.isArray(value.units)||value.units.length>64||typeof value.needsCorrection!=='boolean') throw new Error('Invalid bounded delivery selection');
  if (new Set(value.checks.map(check => check?.draft)).size !== value.checks.length
    || new Set(value.units.map(unit => unit?.unit)).size !== value.units.length) throw new Error('Duplicate delivery selection');
  const claims=value.checks.map(check=>{
    if(!check||Object.keys(check).some(k=>!fields.has(k))||!Number.isSafeInteger(check.draft)||!data.draftUnits[check.draft]
      ||!['assertion','inference','unresolved'].includes(check.kind)||!['supported','contradicted','insufficient','unresolved'].includes(check.state)
      ||!['complete','partial','none'].includes(check.coverage)||!Array.isArray(check.refs)||check.refs.length>2||new Set(check.refs).size!==check.refs.length) throw new Error('Invalid delivery span selection');
    const draft=data.draftUnits[check.draft];
    return {text:draft.text,draftStart:draft.start,draftEnd:draft.end,kind:check.kind,state:check.state,evidenceCoverage:check.coverage,
      sources:check.refs.map(id=>{const span=data.evidenceSpans.find(s=>s.id===id);if(!span)throw new Error('Unknown delivery source span');
        return {id:span.sourceId,version:span.version,quote:span.text,start:span.start,end:span.end};})};
  });
  const requestCoverage=value.units.map(unit=>{
    if(!unit||Object.keys(unit).some(k=>!['unit','state','checks'].includes(k))||!Number.isSafeInteger(unit.unit)||!data.requestUnits[unit.unit]
      ||!['covered','missing','unresolved','context'].includes(unit.state)||!Array.isArray(unit.checks)||unit.checks.length>8||new Set(unit.checks).size!==unit.checks.length
      ||unit.checks.some(i=>!Number.isSafeInteger(i)||!claims[i])) throw new Error('Invalid delivery request selection');
    return {id:data.requestUnits[unit.unit].id,state:unit.state,claimIndexes:unit.checks,
      ...(unit.state==='context'?{reason:'Model selected background/execution-only constraint; subject to host coverage validation'}:{})};
  });
  const covered=new Set(value.checks.map(c=>c.draft));
  const draftCoverageComplete=(batch || data.draftUnitsComplete) && covered.size===data.draftUnits.length;
  return {claims,requestCoverage,needsCorrection:value.needsCorrection||!draftCoverageComplete,draftCoverageComplete,
    ...(!batch && !draftCoverageComplete ? {batchCoverage:{completedSpans:covered.size,totalSpans:data.draftUnits.length}} : {})};
}
