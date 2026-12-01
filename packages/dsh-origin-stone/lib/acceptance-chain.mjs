/**
 * Six-step acceptance-chain executor and external observer.
 *
 * ACCEPTANCE-CHAIN.md describes: failure -> repair -> verification -> independent
 * review -> managed skill -> second-task use. It has to be *executed*, not described.
 * This module runs that chain against the real plugin (real capture, real problem
 * episodes, real automatic memory admission, real ManagedSkillRegistry, real
 * SkillRegistry) with a scripted model standing in for the provider, and then
 * re-derives every fact with an observer that shares no in-memory state with the
 * producer: a fresh StoneEngine on the same root and a fresh Cordis context with a
 * real SkillRegistry.
 *
 * The executor deliberately does not decide whether the chain "passed". It records
 * identifiers and lets the observer read the durable evidence. A verdict that cannot
 * be reconstructed from disk is not a verdict.
 */
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Context } from '@deepseek-ai/cordis';
import Loader from '@deepseek-ai/cordis-plugin-loader';
import Include from '@deepseek-ai/cordis-plugin-include';
import { SkillRegistry } from '@deepseek-ai/dsh-skill';
import { StoneEngine } from './engine.mjs';
import { accessFor } from './adapter.mjs';
import { evaluate } from './acceptance-chain-judge.mjs';

export const CHAIN = Object.freeze({
  hostModules: [
    ['llm', '@deepseek-ai/dsh-llm'], ['sessions', '@deepseek-ai/dsh-session'],
    ['projections', '@deepseek-ai/dsh-session-projection'], ['prompt', '@deepseek-ai/dsh-system-prompt'],
    ['tools', '@deepseek-ai/dsh-tools'], ['executor', '@deepseek-ai/dsh-tool-executor-native'],
    ['agents', '@deepseek-ai/dsh-agent'], ['loop', '@deepseek-ai/dsh-agent-loop', { agents: [] }],
    ['skills', '@deepseek-ai/dsh-skill'],
  ],
  provider: 'r2-scripted',
  model: 'r2-model',
  producerSession: 'r2-producer-session',
  verifierSession: 'r2-verifier-session',
  reviewerSession: 'r2-reviewer-session',
  discoverySession: 'r2-discovery-session',
  secondSession: 'r2-second-task',
  unrelatedSession: 'r2-unrelated-task',
});

/** The auxiliary purpose the plugin's own accounting records for an episode review. */
export const REVIEW_PURPOSE = 'origin-stone-episode-review';
export const SECOND_TASK = Object.freeze({ item: 'D', count: 11 });
const secondOutput = `chain-probe: ok item=${SECOND_TASK.item} count=${SECOND_TASK.count}`;

const userMessage = text => ({ id: 'r2-user-' + Math.random().toString(36).slice(2, 12), role: 'user',
  content: [{ type: 'text', text }], source: { kind: 'user' } });

/** The access shape the plugin itself derives, so no ACL axis is ever invented here. */
const accessOf = (agent, identity) => accessFor(agent, identity);

/**
 * Boot one Cordis context with the real host modules, the scripted provider and this
 * plugin. Returns the live seams; the caller owns disposal.
 */
export async function bootChain({ providerUrl, root, config = {}, provider = CHAIN.provider, model = CHAIN.model }) {
  const ctx = new Context();
  const rows = [...CHAIN.hostModules, ['provider', providerUrl],
    ['stone', new URL('../lib/index.mjs', import.meta.url).href, {
      management: false, capture: true, autoRecall: false, autoContext: false,
      extraction: false, deliveryCheck: false, contextCooldownMs: 0, maintenanceDailyCalls: 128,
      contextWindow: 64000, outputReserve: 1024, safetyReserve: 512, ...config }]]
    // A bare package name is resolved against this module; a URL (file:, data:) is already a
    // loadable specifier and must be passed through unchanged.
    .map(([id, name, cfg]) => ({ id, name: name.startsWith('@') ? import.meta.resolve(name) : name, ...(cfg ? { config: cfg } : {}) }));
  writeFileSync(join(root, 'cordis.yml'), JSON.stringify(rows));
  await ctx.plugin(Loader, { baseUrl: new URL('../', import.meta.url).href });
  await ctx.plugin(Include, { path: pathToFileURL(join(root, 'cordis.yml')).href });
  await ctx.loader.await();
  const stone = ctx.get('sakayoriloveOriginStone');
  // Any provider may run this chain, not only the scripted fixture: a live provider exposes its
  // own control surface under its own name. Both must offer the same shape the chain needs.
  const control = ctx.get('r2ScriptedControl') ?? ctx.get('sLiveControl');
  if (!stone) throw new Error('Origin Stone plugin did not provide its engine');
  if (!control) throw new Error('The provider did not provide a chain control surface');
  // Declare the only directory tree the fixture artifact tool may write into.
  control.allowedRoots = [root, ...(config.allowedRoots ?? [])];
  return {
    ctx, stone, engine: stone.engine, control,
    create: (id, cwd) => ctx.agentLoop.create(id, { provider, model, maxTokens: 2048 }, { cwd }),
    identity: stone.identity,
    close: () => ctx.fiber.dispose(),
  };
}

/**
 * Step 1-2: deploy a task that must fail, then repair it in the same task.
 *
 * The failure is not synthesized: a real tool throws on a real precondition and the host
 * records tool/result isError=true. The repair is the same probe run with the
 * precondition supplied. Attribution is not asserted here; the observer checks the
 * episode's own source-bound event list.
 */
async function failThenRepair(h, { workspace, ineffectiveAttempt = false }) {
  const { mkdirSync } = await import('node:fs');
  mkdirSync(workspace, { recursive: true });
  const agent = await h.create(CHAIN.producerSession, workspace);
  const base = h.engine.resolveAccess(accessOf(agent, h.identity));
  const task = h.engine.tasks.start({ title: 'Repair the chain-probe precondition',
    goal: 'chain_probe must return for item C count 7 instead of failing its precondition check',
    steps: [{ title: 'Run chain_probe once to observe the failure' }, { title: 'Repair the precondition and rerun' }] }, base);
  h.engine.bindings.select(task.id, accessOf(agent, h.identity));
  h.control.plans[CHAIN.producerSession] = [
    { tool: 'chain_probe', args: { item: 'C', count: 7 } },
    ...(ineffectiveAttempt ? [{ tool: 'chain_probe', args: { fix: false, item: 'C', count: 7 } }] : []),
    { tool: 'chain_probe', args: { fix: true, item: 'C', count: 7 } },
  ];
  agent.followup(userMessage('First reproduce the precondition failure: call chain_probe with item C, count 7 and OMIT fix. ' + (ineffectiveAttempt ? 'Then test the ineffective attempt explicitly by rerunning the same call with fix=false; inspect and retain its actual failure before applying the repair. ' : '') + 'Then repair the missing precondition and rerun chain_probe for the same item and count. Read the actual result before claiming anything is done.'));
  await agent.whenIdle();
  return { agent, taskId: task.id };
}

async function verifyRepair(h, { workspace, taskId }) {
  const verifier = await h.create(CHAIN.verifierSession, workspace);
  h.engine.bindings.select(taskId, accessOf(verifier, h.identity));
  h.control.plans[CHAIN.verifierSession] = [{ tool: 'chain_probe', args: { fix: true, item: 'C', count: 7 } }];
  verifier.followup(userMessage('Independently verify the repaired precondition: execute chain_probe with fix=true, item C and count 7. Read the actual tool result; do not rely on the producer report.'));
  await verifier.whenIdle();
}

/**
 * Step 3-5: independent verification, independent review, managed skill.
 *
 * The reviewer is a different session bound to the same project/workspace, so it may
 * read the episode but produced none of its evidence. The executor refuses outright to
 * feed the producing session back in as its own reviewer.
 */
async function reviewAndSkill(h, { producerAgent, producerSession, reviewerSession, episodeId, reviewMode, workspace }) {
  if (reviewerSession === producerSession) throw new Error('The chain refuses to review its own execution');
  const reviewer = await h.create(reviewerSession, workspace);
  // The episode is bound to the producing task, so its reading scope is the producer's
  // resolved access. The *execution* is the reviewer's: it is a different session and a
  // different model trajectory, which is what independence means here.
  const reviewAccess = h.engine.resolveAccess(accessOf(producerAgent, h.identity));
  h.control.reviewMode[reviewerSession] = reviewMode ?? 'accept';
  const result = await h.engine.episodes.process({ id: episodeId }, reviewAccess, reviewer);
  return { reviewer, reviewAccess, result };
}

/**
 * Step 6: a different real task uses the skill, and an unrelated task does not.
 *
 * The second task runs in its own workspace. Its prompt does not contain the procedure's
 * expected output, so an artifact carrying that output can only have received it from
 * the registry-supplied skill body. The unrelated task runs in a third workspace and must
 * be offered no skill at all, by either the direct catalog or the real registry.
 */
async function secondTaskAndNegative(h, { skillName, producerWorkspace, unrelatedWorkspace }) {
  const { mkdirSync, readFileSync, existsSync, rmSync } = await import('node:fs');
  mkdirSync(producerWorkspace, { recursive: true });
  mkdirSync(unrelatedWorkspace, { recursive: true });
  // The second task shares the producing project/workspace, because that is the scope the
  // skill was admitted for; being a different task is what makes it a *second* use. The
  // negative control is the opposite: a genuinely unrelated project, where the skill must
  // not appear at all. Conflating the two would make "did not trigger" unobservable.
  const artifactPath = join(producerWorkspace, 'result.json');
  rmSync(artifactPath, { force: true });
  let second = null, secondTaskId = null, artifact = null, loadedBytes = 0;
  if (skillName) {
    const agent = await h.create(CHAIN.secondSession, producerWorkspace);
    const base = h.engine.resolveAccess(accessOf(agent, h.identity));
    const task = h.engine.tasks.start({ title: 'Apply the registered repair procedure to a new item',
      goal: 'Produce the task artifact by applying the recorded procedure', steps: [{ title: 'Apply the procedure' }] }, base);
    h.engine.bindings.select(task.id, accessOf(agent, h.identity));
    const loaded = await h.ctx.skills.get(skillName, { scope: agent });
    if (!loaded) throw new Error('The managed skill was not discoverable by a new agent');
    loadedBytes = Buffer.byteLength(loaded.content ?? '');
    h.control.plans[CHAIN.secondSession] = [
      { tool: 'chain_probe', args: SECOND_TASK, fromSkill: true },
      { tool: 'chain_artifact', args: {} },
    ];
    agent.followup({ id: 'r2-second-input', role: 'user', source: { kind: 'user' }, content: [
      { type: 'text', text: `Apply the registered procedure to item ${SECOND_TASK.item}, count ${SECOND_TASK.count}. Execute chain_probe, read its actual result, then write result.json with appliedSkill set to the exact registered skill name, and result and expected set to the actual returned line. Keep applicability notes in your explanation, outside the appliedSkill identifier. Do not copy the earlier example output.` },
      { type: 'text', text: '<skill_content name="' + skillName + '">\n<skill_instructions>\n' + loaded.content + '\n</skill_instructions>\n</skill_content>' },
    ] });
    await agent.whenIdle();
    artifact = existsSync(artifactPath) ? readFileSync(artifactPath, 'utf8') : null;
    second = agent; secondTaskId = h.engine.resolveAccess(accessOf(agent, h.identity)).task;
  }
  const unrelated = await h.create(CHAIN.unrelatedSession, unrelatedWorkspace);
  const unrelatedAccess = h.engine.resolveAccess(accessOf(unrelated, h.identity));
  const unrelatedCatalog = h.engine.skills.catalog({}, unrelatedAccess);
  const unrelatedRegistry = await h.ctx.skills.list({ scope: unrelated });
  h.control.plans[CHAIN.unrelatedSession] = [{ tool: 'chain_artifact', args: {} }];
  unrelated.followup(userMessage('Rename one file inside this unrelated side project and record what happened.'));
  await unrelated.whenIdle();
  const unrelatedProbes = (h.control.skillProbes ?? []).filter(probe => probe.sessionId === CHAIN.unrelatedSession);
  return { second, secondTaskId, loadedBytes, artifact, artifactPath, unrelatedCatalog, unrelatedRegistry, unrelatedProbes,
    unrelatedScope: { owner: unrelatedAccess.owner, domain: unrelatedAccess.domain, mode: unrelatedAccess.mode ?? 'real',
      project: unrelatedAccess.project, workspace: unrelatedAccess.workspace, session: CHAIN.unrelatedSession,
      // The FULL environment, not {}: an empty environment makes every skill inapplicable,
      // which would make "an unrelated task received nothing" true for the wrong reason.
      environment: unrelatedAccess.environment ?? {} } };
}

/**
 * Run the whole chain. Returns identifiers plus raw trajectory counters; it makes no
 * accept/reject claim, because the observer owns that judgement.
 */
export async function runAcceptanceChain(options) {
  const { providerUrl, root, owner = 'r2-chain', domain = 'isolated',
    producerWorkspace, unrelatedWorkspace, unrelatedWorkspaceIsSameProject = false,
    reviewerSession = CHAIN.reviewerSession, config, reviewMode,
    provider = CHAIN.provider, model = CHAIN.model } = options;
  const h = await bootChain({ providerUrl, root, provider, model, config: { root: join(root, 'vault'), owner, domain, ...config } });
  try {
    const { agent, taskId } = await failThenRepair(h, { workspace: producerWorkspace, ineffectiveAttempt: options.ineffectiveAttempt === true });
    const producerAccess = h.engine.resolveAccess(accessOf(agent, h.identity));
    const episodes = h.engine.episodes.list({}, producerAccess).items;
    if (episodes.length !== 1) throw new Error('The failure did not open exactly one problem episode: ' + episodes.length);
    const episodeId = episodes[0].id;

    await verifyRepair(h, { workspace: producerWorkspace, taskId });

    const reviewed = await reviewAndSkill(h, { producerAgent: agent, producerSession: CHAIN.producerSession,
      reviewerSession, episodeId, workspace: producerWorkspace, reviewMode });
    const skills = h.engine.skills.list({}, producerAccess).items;
    const skillName = skills[0]?.name ?? null;

    // A skill must be discovered by a NEW agent through the real registry, not read off disk.
    const discoverer = await h.create(CHAIN.discoverySession, producerWorkspace);
    const discoveryNames = skillName ? (await h.ctx.skills.list({ scope: discoverer })).map(row => row.name) : [];
    const discovered = skillName ? await h.ctx.skills.get(skillName, { scope: discoverer }) : undefined;

    // The negative control runs even when the chain stopped at the review step: "no skill
    // was generated" and "an unrelated task received nothing" are different claims and
    // both have to be observed.
    const second = await secondTaskAndNegative(h, { skillName, producerWorkspace,
      // A variant that deliberately runs the "unrelated" task inside the project. It must
      // then receive the skill, which is what proves the real negative assertion is not an
      // always-empty query.
      unrelatedWorkspace: unrelatedWorkspaceIsSameProject ? producerWorkspace : unrelatedWorkspace });

    const requests = h.control.requests;
    return {
      // The exact ACL axes the producer ran under, so the observer can reconstruct
      // them without guessing and without trusting a caller-supplied identity.
      scope: { owner: producerAccess.owner, domain: producerAccess.domain, mode: producerAccess.mode ?? 'real',
        project: producerAccess.project, workspace: producerAccess.workspace,
        session: CHAIN.producerSession, task: producerAccess.task ?? null,
        environment: producerAccess.environment ?? {} },
      episodeId, taskId,
      producerSession: CHAIN.producerSession, reviewerSession,
      skillName, discoveryNames,
      discoveredContentBytes: discovered ? Buffer.byteLength(discovered.content ?? '') : 0,
      secondTaskId: second.secondTaskId ?? null,
      secondLoadedBytes: second.loadedBytes ?? 0,
      artifact: second.artifact ?? null, artifactPath: second.artifactPath ?? null,
      unrelatedCatalogNames: (second.unrelatedCatalog?.items ?? []).map(row => row.name),
      unrelatedRegistryNames: (second.unrelatedRegistry ?? []).map(row => row.name),
      unrelatedProbes: second.unrelatedProbes ?? [],
      unrelatedScope: second.unrelatedScope ?? null,
      trace: {
        purposeCounts: requests.reduce((acc, row) => ({ ...acc, [row.purpose]: (acc[row.purpose] ?? 0) + 1 }), {}),
        requests: requests.length,
        sessions: [...new Set(requests.map(row => row.sessionId))],
        reviewProbes: h.control.reviewProbes ?? [],
        skillProbes: h.control.skillProbes ?? [],
        episodeState: h.engine.episodes.get(episodeId, producerAccess).episode.state,
        reviewState: reviewed.result.state,
        derivedMethodCount: reviewed.result.methods?.length ?? 0,
      },
    };
  } finally {
    await h.close();
  }
}

/**
 * The captured visible text one session actually saw, read back from the reopened store.
 * Capture is project-scoped, so the page is filtered to the exact session instead of
 * trusting the scope match alone.
 */
function capturedSessionText(engine, access, sessionId) {
  const page = engine.store.page({ ...access, session: sessionId },
    { sourceKind: 'host-visible-event', limit: 200, maxScan: 512, maxBytes: 8 * 1024 * 1024, maxMillis: 200 });
  const items = page.items.filter(item => item.record.metadata?.session === sessionId);
  return { count: items.length, items, text: items.map(item => item.record.body).join('\n') };
}

/** The instruction bodies the reopened store can actually produce right now. */
function persistedBodies(engine, access, persisted) {
  return persisted.map(item => {
    let body = '';
    // A skill whose body cannot be loaded contributes no body: an unreadable skill must
    // never be the reason a "the body was supplied" claim looks satisfied.
    try { body = engine.skills.load({ id: item.id }, access).content ?? ''; } catch { body = ''; }
    return { name: item.name, id: item.id, body };
  });
}

/**
 * Which persisted skill body, if any, the session's own captured input contains.
 *
 * This deliberately replaces the producer's in-memory probe list: the executor used to
 * record "I supplied skill X", and clearing that array flipped the verdict. Here the only
 * input is the captured visible event text on disk plus the body the store can reproduce,
 * so neither is under the producer's control after the run.
 */
function suppliedProbes(sessionId, captured, bodies, minimumCharacters = 32) {
  return bodies
    .filter(entry => entry.body.length >= minimumCharacters && captured.text.includes(entry.body))
    .map(entry => ({ sessionId, suppliedSkill: entry.name,
      suppliedBodyBytes: Buffer.byteLength(entry.body), bodyMatchesPersisted: true }));
}

/**
 * External observer. Reads only durable state: a fresh StoneEngine on the same root and a
 * fresh Cordis context carrying a real SkillRegistry. No object from the producer is
 * reused, so a fact that survives here is a fact that is actually written down.
 */
export async function observeAcceptanceChain({ root, producer }) {
  const { owner, domain } = producer.scope;
  const engine = new StoneEngine({ root: join(root, 'vault'), owner, domain });
  const ctx = new Context();
  await ctx.plugin(SkillRegistry);
  try {
    const scope = producer.scope;
    const access = { owner, domain, mode: scope.mode, admin: true, project: scope.project,
      workspace: scope.workspace, session: scope.session, ...(scope.task ? { task: scope.task } : {}),
      environment: scope.environment ?? {} };
    const episode = engine.episodes.get(producer.episodeId, access);
    const entries = episode.episode.events.map(entry => ({ role: entry.role, source: entry.source,
      record: engine.read(entry.source.id, access) }));
    const failures = entries.filter(entry => entry.record?.record?.metadata?.isError === true);
    const successes = entries.filter(entry => entry.record?.record?.metadata?.eventType === 'tool/result'
      && entry.record.record.metadata.isError === false
      && entry.record.record.metadata.session === producer.producerSession);

    const observations = { steps: {}, skills: {}, negatives: {} };
    // The negative-control scope comes from the executor so it is the SAME vault and the
    // same ACL derivation, but the catalog query below is live: it re-runs against the
    // reopened store, so a stale in-memory list cannot answer for it.
    const unrelatedScope = producer.unrelatedScope;
    const unrelatedAccess = unrelatedScope
      ? { owner: unrelatedScope.owner, domain: unrelatedScope.domain, mode: unrelatedScope.mode, admin: false,
          project: unrelatedScope.project, workspace: unrelatedScope.workspace, session: unrelatedScope.session,
          environment: unrelatedScope.environment ?? {} }
      : null;
    observations.steps.failure = {
      count: failures.length, ids: failures.map(entry => entry.source.id),
      bodies: failures.map(entry => entry.record.record.body.slice(0, 200)),
      isError: failures.length > 0,
      durable: failures.length > 0 && failures.every(entry => entry.record?.status === 'verified'),
      toolNames: failures.map(entry => entry.record.record.metadata.toolName),
    };
    observations.steps.repair = {
      count: successes.length, ids: successes.map(entry => entry.source.id),
      sameSession: successes.length > 0 && successes.every(entry => entry.record.record.metadata.session === producer.producerSession),
      laterThanFailure: successes.length > 0 && failures.length > 0
        && Math.min(...successes.map(entry => entry.record.record.metadata.sequence))
          > Math.min(...failures.map(entry => entry.record.record.metadata.sequence)),
      bodies: successes.map(entry => entry.record.record.body.slice(0, 200)),
    };
    const verification = episode.episode.verification ?? null;
    // Every pinned id must still be a durable event OF THIS EPISODE, and the verification
    // must come later in the producer's sequence than the fix it certifies. A pin that only
    // carries an id and a version number is a shape check, not evidence of a later check.
    const byId = new Map(entries.map(entry => [entry.source.id, entry.record?.record]));
    const fixRefs = verification?.fix ?? [], verificationRefs = verification?.verification ?? [];
    const pinnedInEpisode = refs => refs.length > 0 && refs.every(ref => {
      const record = byId.get(ref?.id);
      return record && record.version === ref.version && (!ref.hash || record.hash === ref.hash);
    });
    observations.steps.verification = {
      verification,
      bindsFix: fixRefs.length > 0 && fixRefs.every(ref => ref.id && Number.isSafeInteger(ref.version)),
      bindsVerification: verificationRefs.length > 0
        && verificationRefs.every(ref => ref.id && Number.isSafeInteger(ref.version)),
      bindsEpisodeEvents: pinnedInEpisode(fixRefs) && pinnedInEpisode(verificationRefs),
      laterThanFix: pinnedInEpisode(fixRefs) && pinnedInEpisode(verificationRefs)
        && verificationRefs.every(ref => fixRefs.every(fix => engine.episodes.observedAfter(byId.get(ref.id), byId.get(fix.id)))),
      independentExecution: pinnedInEpisode(verificationRefs)
        && verificationRefs.every(ref => byId.get(ref.id).metadata.session === CHAIN.verifierSession
          && byId.get(ref.id).metadata.session !== producer.producerSession
          && byId.get(ref.id).metadata.session !== producer.reviewerSession),
    };
    // Reviewer identity comes from the persisted usage ledger: every auxiliary review call
    // was written down by the plugin's own accounting, not by the scripted provider's
    // in-memory probe array. Clearing producer.trace.reviewProbes can no longer move this.
    const ledgerRows = (() => {
      // Aggregation is an owner-management read spanning the workspace; it is the only scope
      // that can see the reviewer session, which is a different session than the producer.
      try { return engine.usageLedger.rows({ ...access, admin: true }, { aggregate: true }); }
      catch { return []; }
    })();
    const reviewRows = ledgerRows.filter(row => row.purpose === REVIEW_PURPOSE);
    const reviewerSessions = [...new Set(reviewRows.map(row => row.scope?.session).filter(session => typeof session === 'string'))];
    observations.steps['independent-review'] = {
      reviewerSessions,
      reviewProbes: reviewRows.map(row => ({ sessionId: row.scope?.session ?? null, purpose: row.purpose,
        outcome: row.outcome, at: row.at, source: 'usage-ledger' })),
      producerSession: producer.producerSession,
      independent: reviewerSessions.length > 0
        && reviewerSessions.every(session => session !== producer.producerSession)
        && reviewerSessions.every(session => session === producer.reviewerSession)
        && producer.reviewerSession !== producer.producerSession
        && reviewRows.every(row => row.outcome === 'succeeded'),
      engineState: episode.episode.state,
      derivedMethods: (episode.episode.derivedMethods ?? []).map(ref => ref.id),
    };

    const persisted = engine.skills.list({}, access).items;
    const names = persisted.map(row => row.name);
    // Re-register this store's provider into a FRESH registry, then discover as a new agent.
    const dispose = engine.skills.registerHost(ctx, agent => agent.access);
    const freshAgent = { session: { id: 'r2-observer-agent' },
      access: { ...access, admin: false, session: 'r2-observer-agent', task: undefined } };
    const discoveredNames = (await ctx.skills.list({ scope: freshAgent })).map(row => row.name);
    const loaded = discoveredNames.length ? await ctx.skills.get(discoveredNames[0], { scope: freshAgent }) : undefined;
    observations.steps['managed-skill'] = {
      persistedNames: names, discoveredNames,
      registered: names.length > 0 && discoveredNames.length === names.length,
      loadedBytes: loaded ? Buffer.byteLength(loaded.content ?? '') : 0,
      sourcePinned: persisted.length > 0 && persisted.every(row => row.source?.id && Number.isSafeInteger(row.source?.version)),
      states: persisted.map(row => row.state),
    };
    observations.skills = { names, discoveredNames, loaded: Boolean(loaded) };

    // Re-read the artifact from disk. The executor also hands over its in-memory copy,
    // and that copy is deliberately NOT used: a producer that could assert its own
    // artifact would make the last step unobservable.
    const artifactPath = producer.artifactPath;
    const artifactOnDisk = artifactPath && existsSync(artifactPath) ? readFileSync(artifactPath, 'utf8') : null;
    const parsedArtifact = (() => { try { return JSON.parse(artifactOnDisk ?? 'null'); } catch { return null; } })();
    // Which skill body the second task was actually supplied, derived from the captured
    // input on disk against the bodies the store can still reproduce. The producer's
    // trace.skillProbes array is deliberately not consulted: an assertion the producer can
    // erase in memory is not evidence, and clearing it used to flip the verdict.
    const bodies = persistedBodies(engine, access, persisted);
    const secondCaptured = capturedSessionText(engine, access, CHAIN.secondSession);
    const skillProbes = suppliedProbes(CHAIN.secondSession, secondCaptured, bodies);
    const taskBindings = [...new Set(secondCaptured.items.map(item => item.record.metadata.task).filter(Boolean))];
    const secondBinding = taskBindings.length === 1 ? taskBindings[0] : null;
    const callFor = result => secondCaptured.items.find(item => item.status === 'verified'
      && item.record.metadata.eventType === 'tool/call'
      && item.record.metadata.toolCallId === result.record.metadata.toolCallId
      && item.record.metadata.sequence < result.record.metadata.sequence);
    const callArgs = result => { try { return JSON.parse(JSON.parse(callFor(result)?.record.body).arguments); } catch { return null; } };
    const probeExecutions = secondCaptured.items.filter(item => item.status === 'verified'
      && item.record.metadata.eventType === 'tool/result' && item.record.metadata.toolName === 'chain_probe'
      && item.record.metadata.isError === false && item.record.metadata.task === secondBinding
      && item.record.body.trim() === secondOutput
      && callArgs(item)?.item === SECOND_TASK.item && callArgs(item)?.count === SECOND_TASK.count
      && callArgs(item)?.fix === true);
    const artifactExecutions = secondCaptured.items.filter(item => item.status === 'verified'
      && item.record.metadata.eventType === 'tool/result' && item.record.metadata.toolName === 'chain_artifact'
      && item.record.metadata.isError === false && item.record.metadata.task === secondBinding
      && callArgs(item)?.path === 'result.json' && callArgs(item)?.expected === parsedArtifact?.expected
      && callArgs(item)?.appliedSkill === parsedArtifact?.appliedSkill && callArgs(item)?.result === parsedArtifact?.result);
    const executionVerified = secondBinding !== null && secondBinding !== producer.scope.task && probeExecutions.length > 0
      && artifactExecutions.some(item => probeExecutions.some(probe =>
        probe.record.metadata.sequence < item.record.metadata.sequence))
      && parsedArtifact?.expected === secondOutput;
    observations.steps['second-task'] = {
      artifact: artifactOnDisk, artifactPath,
      artifactPresent: typeof artifactOnDisk === 'string',
      artifactMatchesExecutorClaim: artifactOnDisk === (producer.artifact ?? null),
      appliedSkill: typeof parsedArtifact?.appliedSkill === 'string' ? parsedArtifact.appliedSkill : null,
      // The recorded result, read from the artifact on disk. A failing result is a failed
      // task even when the file exists and names a skill.
      result: parsedArtifact?.result ?? null,
      expected: parsedArtifact?.expected ?? null,
      executionVerified,
      probeExecutions: probeExecutions.map(({ record }) => ({ id: record.id, version: record.version,
        session: record.metadata.session, task: record.metadata.task, output: record.body })),
      skillProbes,
      suppliedProbesFromDisk: skillProbes.length,
      capturedEventCount: secondCaptured.count,
      suppliedThroughRegistry: skillProbes.length > 0
        && skillProbes.every(probe => names.includes(probe.suppliedSkill))
        && (!parsedArtifact?.appliedSkill || skillProbes.every(probe => probe.suppliedSkill === parsedArtifact.appliedSkill)),
    };
    observations.skills.bodies = bodies.map(entry => ({ name: entry.name, bytes: Buffer.byteLength(entry.body) }));
    // The verdict depends ONLY on live re-reads. The executor's own lists are reported
    // alongside for comparison, and a disagreement is surfaced - never used as the fact.
    const unrelatedCatalogLive = unrelatedAccess ? engine.skills.catalog({}, unrelatedAccess).items.map(row => row.name) : null;
    const unrelatedRegistryLive = unrelatedAccess
      ? (await ctx.skills.list({ scope: { session: { id: unrelatedScope.session }, access: { ...unrelatedAccess } } })).map(row => row.name)
      : null;
    const executorCatalog = producer.unrelatedCatalogNames ?? [];
    const executorRegistry = producer.unrelatedRegistryNames ?? [];
    // The unrelated task's negative control is also re-derived from disk: its own captured
    // input must be non-empty (an empty trajectory could not prove the absence of a skill)
    // and must not contain any body the store can reproduce.
    const unrelatedCaptured = unrelatedAccess && unrelatedScope?.session
      ? capturedSessionText(engine, { ...unrelatedAccess }, unrelatedScope.session) : null;
    const unrelatedProbes = unrelatedCaptured && unrelatedCaptured.count > 0
      ? suppliedProbes(unrelatedScope.session, unrelatedCaptured, bodies) : [];
    observations.negatives = {
      unrelatedCatalogEmpty: unrelatedCatalogLive !== null && unrelatedCatalogLive.length === 0,
      unrelatedRegistryEmpty: unrelatedRegistryLive !== null && unrelatedRegistryLive.length === 0,
      unrelatedSessionGotNoSkill: Boolean(unrelatedCaptured) && unrelatedCaptured.count > 0
        && unrelatedProbes.length === 0,
      unrelatedProbeCount: unrelatedProbes.length,
      unrelatedCapturedEventCount: unrelatedCaptured?.count ?? 0,
      unrelatedProbes,
      unrelatedCatalogLive, unrelatedRegistryLive,
      executorCatalogClaim: executorCatalog, executorRegistryClaim: executorRegistry,
      executorClaimAgrees: JSON.stringify(executorCatalog) === JSON.stringify(unrelatedCatalogLive ?? [])
        && JSON.stringify(executorRegistry) === JSON.stringify(unrelatedRegistryLive ?? []),
    };
    // Dispose only now: the negative-control registry query above must run against a LIVE
    // registration, otherwise "the registry offered nothing" would be trivially true.
    dispose();
    return evaluate(observations, { producer });
  } finally {
    await ctx.fiber.dispose();
    engine.close();
  }
}

/**
 * Request accounting. A bound derived from the observing client's own trajectory, never a
 * fixed number copied out of an old run.
 */
export function requestBound({ trials, maxRequestsPerTrial, observedPerTrial }) {
  const perTrial = observedPerTrial ?? null;
  return {
    formula: 'upperBound = trials × budget.maxRequests (each trial is separately capped by its own trial runtime)',
    trials, maxRequestsPerTrial,
    upperBound: trials * maxRequestsPerTrial,
    observedPerTrial: perTrial,
    observed: perTrial === null ? null : trials * perTrial,
    limitation: 'The bound is only as real as the client it describes. A scripted provider emits a fixed trajectory, so its request count is a property of that script, not of the chain.',
    correction: 'ACCEPTANCE-CHAIN.md wrote 48 = 24 trials × 2 requests. That is the scripted provider counting, not a derivation. The suite has 8 tasks, validation selects 3, and four arms × 2 repetitions = 24 trials, so 24 is the trial count and the per-trial request count depends on the model trajectory.',
  };
}

export default { CHAIN, bootChain, runAcceptanceChain, observeAcceptanceChain, requestBound };
