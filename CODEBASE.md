# NiloCode fork · Agent guide

Read [AGENTS.md](AGENTS.md) for the project rules. Use this guide to choose where to work, then
open the linked source and the relevant [internal design notes](AGENTS.md#internal-docs-by-area).
This map was checked against `b9c4e77a`. After an upstream merge, trust the current contracts,
callers and tests over a stale path here.

## Start with the machine that owns the work

A **client** displays projects and controls one or more **environments**. An environment is the
server responsible for a workspace, its files, credentials, tools and agent processes. It can be on
the same Mac as the UI or on another machine. A **project** points at a workspace. A **thread**
holds a conversation and its work context. Sending a message can start a **run**, queue work behind
an existing run or steer a running provider. A **provider instance** selects a configured account
and driver. See the [glossary](docs/internals/00_glossary.md) for the precise distinctions.

```text
Web browser or Electron renderer       React Native or Nitro UI
              ↘                              ↙
            client-runtime (connections, commands, state)
                      ↕  contracts (RPC, streams, HTTP)
             selected environment / apps/server
                ├─ auth, workspace, terminal, Git, MCP
                └─ orchestration ── transaction ── SQLite
                         ↑                           │
                provider events              committed effects
                         └── provider adapter ← worker
```

For example, a “create branch” button in a browser on a laptop may need to change a checkout on a
remote host. Resolve the selected environment and project, invoke its server service and render
the result for that same environment. A local shell command in Electron would operate on the wrong
machine. Preserve environment identity in routes, cache keys, subscriptions and async callbacks.

## Boot and process boundaries

- **Development.** Root [scripts](package.json) invoke [dev-runner](scripts/dev-runner.ts).
  It reads repo environment files, resolves ports and the data home, and starts the selected apps.
  Vite serves the web client and proxies server paths on the same origin. A working HTML page
  proves only that the frontend is up. Check the socket, session and first snapshot too.
- **Server.** [bin.ts](apps/server/src/bin.ts) handles CLI loading, including packaged builds.
  Follow [binMain](apps/server/src/binMain.ts), [server](apps/server/src/server.ts) and
  [runtime startup](apps/server/src/serverRuntimeStartup.ts) for startup and ownership.
  [ws.ts](apps/server/src/ws.ts) connects RPC to services. The orchestration
  [runtime layer](apps/server/src/orchestration-v2/runtimeLayer.ts) assembles dependencies.
  Effect programs declare work and required services. Layers supply implementations and scopes
  own resources. Trace service tags to their layer before adding a process, listener or worker.
  See [Effect conventions](docs/internals/02_effect-services.md).
- **Web.** [main.tsx](apps/web/src/main.tsx) starts localization, keyboard tracking and
  [app services](apps/web/src/appInit.tsx), then mounts [AppRoot](apps/web/src/AppRoot.tsx).
  Follow [routes](apps/web/src/routes) into [ThreadRouteView](apps/web/src/components/ThreadRouteView.tsx)
  and [ChatView](apps/web/src/components/ChatView.tsx). Edit route sources rather than the generated
  route tree. Draft routes and persisted thread routes have different identities.
- **Desktop.** [Electron main](apps/desktop/src/main.ts) owns windows and native integration.
  [backend](apps/desktop/src/backend) manages the server side of the shell.
  [preload](apps/desktop/src/preload.ts) and [IPC](apps/desktop/src/ipc) bridge privileged features.
  The renderer reuses the web UI. Keep native helpers with crash or stall risk off main startup.
- **Mobile.** [React Native](apps/mobile/src/App.tsx) and the [Nitro UI trial](apps/mobile-nitro/README.md)
  have separate renderers, navigation and platform bindings. Put shared connection and domain
  behavior in the client runtime. Exercise resume after suspension and narrow screens separately.

## Trace one message from typing to completion

Use the symbols below as breakpoints. The exact path depends on whether this is a draft, an existing
thread, a worktree launch or a command handled directly by the composer.

1. **Compose.** [Draft storage](apps/web/src/composerDraftStore.ts) keeps in-progress input.
   ChatView wires [useComposerSend](apps/web/src/components/chat/useComposerSend.ts) to the editor.
   Check shortcut handling, attachment preparation and [dispatch mode](packages/client-runtime/src/state/composerDispatch.ts)
   before assuming a click should create a new turn. A busy session can steer or queue.
2. **Build the request.** Find `startThreadTurn` in [commands.ts](packages/client-runtime/src/operations/commands.ts).
   It allocates a command ID, persists attachments and translates context references. Inspect the
   bootstrap branch for new threads and worktree preparation. For an existing thread follow
   `message.dispatch`. Preserve the command ID across retries so a dropped response cannot turn
   the same intent into two independent commands.
3. **Cross the wire.** Compare [orchestration schemas](packages/contracts/src/orchestrationV2.ts)
   with [RPC definitions](packages/contracts/src/rpc.ts). Search for
   `ORCHESTRATION_V2_WS_METHODS.dispatchCommand` on both sides. In the server handler check
   session scopes, startup queuing, special cases and
   [ThreadMessageIntake](apps/server/src/orchestration-v2/ThreadMessageIntake.ts).
4. **Commit intent.** In [orchestration-v2](apps/server/src/orchestration-v2),
   `Orchestrator.ts` serializes decisions. `EventSink.ts` commits events, projections (the stored
   current view), command receipts and outbox entries (work to perform later) together.
   Subscribers are notified after commit. An acknowledgement means the request was recorded.
   The provider can still fail to start.
5. **Execute.** Follow `EffectWorker.ts` and `RunExecutionService.ts` to `ProviderTurnStartService.ts`,
   `ProviderSessionManager.ts` and the selected adapter. Put filesystem, network and provider I/O
   outside the decision and transaction. Track cancellation and recovery as well as success.
6. **Return updates.** `ProviderEventIngestor.ts` handles provider output. Inspect
   `ProviderCommitBatch.ts` and `ThreadLiveEventCoalescer.ts` for batching. Compare `ShellStream.ts`
   (overview) with `ThreadStream.ts` (detail) and `WireProjection.ts` (client representation).
   On the client, follow [environment streams](packages/client-runtime/src/state/environmentStreams.ts),
   [shell reducer](packages/client-runtime/src/state/shellReducer.ts) and
   [thread detail](packages/client-runtime/src/state/threadDetail.ts). A sidebar-only bug and a
   transcript-only bug can originate in different projections of the same event.
7. **Finish.** `RunFinalizationService.ts`, `CheckpointCaptureService.ts` and
   `ThreadSettlementService.ts` cover distinct milestones. Provider output can be complete while
   checkpoint capture is pending. The UI should stop showing provider activity then, even though
   later work may wait for capture. Render server settlement state. See
   [turn completion](docs/internals/01_architecture.md#turn-completion-and-checkpoints).

When tracing a failure, collect environment, thread, command and run IDs. Compare the last
successful boundary with the next one. A receipt without output points toward execution or
delivery. Correct state after a reload suggests a live subscription or client merge problem.
Avoid logging prompt bodies, attachment contents, access tokens or pairing URLs.

## Decide where state belongs

| State or behavior                         | Owner and consequence                                                                                                                                                                   |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A panel, editor selection or unsent draft | Client UI stores. Key by the correct draft or environment/thread. Avoid writing ephemeral typing state to the server.                                                                   |
| A preference on this device               | Client preferences. Check desktop and mobile persistence separately.                                                                                                                    |
| A project override or environment default | [Server settings](apps/server/src/serverSettings.ts) and project services. A disconnected target must not silently redirect to a different host.                                        |
| Shared live domain state                  | [Client runtime state](packages/client-runtime/src/state). Reconcile snapshots, incremental updates and paged history. Reconnect and switching threads must converge.                   |
| Durable thread changes                    | Orchestration decisions and persisted projections. Update both shell and detail representations when both display the change.                                                           |
| New wire data                             | [Contracts](packages/contracts/src). Keep schemas light, check permissions and support version skew. Put reusable runtime helpers in [shared](packages/shared/src) via subpath exports. |
| Database structure                        | [Persistence](apps/server/src/persistence), including migration registration, initialization and migration tests. Exercise fresh and existing databases.                                |

**Storage trap.** The event log has bounded retention. Replaying it cannot reconstruct all
projections. Preserve stored projections, keep retained events decodable and plan a migration for
old rows. Inspect command receipts before retrying mutations. On restart, work tied to a dead
provider process may need retirement rather than blind replay. Never repair this by deleting a
user database. Read [architecture](docs/internals/01_architecture.md) before changing persistence.

## Other systems and how they meet

| If the task involves…                    | Follow this boundary                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Connection loss, pairing or remote hosts | [Connection supervisor](packages/client-runtime/src/connection/supervisor.ts), registry, resolver and driver. Probe a suspect session before replacing it. Preserve subscriptions on a healthy one. See [runtime](docs/internals/09_connection-runtime.md) and [remote](docs/internals/05_remote.md).                                                                                                                                                                  |
| Authentication or access                 | [Server auth](apps/server/src/auth), [RPC permissions](packages/contracts/src/clientRpcPermissions.ts) and method-specific enforcement. A connected socket alone grants no blanket access. Delegation can only narrow scopes. [Relay](infra/relay) and cloud identity are separate from environment sessions. Read [security](SECURITY.md), [auth](docs/internals/04_environment-auth.md) and [Connect](docs/internals/06_t3-connect.md).                              |
| Models, approvals or a new agent         | Start with [ProviderAdapter](packages/provider-core/src/server/ProviderAdapter.ts) and the orchestration registry. Codex, Claude and Antigravity have [server adapters](apps/server/src/orchestration-v2/Adapters). Other drivers use provider packages. Route by configured instance and check capabilities. Scope provider IDs to their sessions. See [provider rules](docs/internals/03_providers.md) and [integration guide](docs/internals/adding-a-provider.md). |
| Files, Git, terminals or undo            | Under [server source](apps/server/src), separate workspace paths, terminal processes, Git operations and checkpointing. Checkpoints use hidden Git refs. Verify conversation rollback support before touching files. Check the actual worktree and uncommitted changes.                                                                                                                                                                                                |
| PRs, issues and secrets                  | Server sourceControl, pullRequest, issue and secrets services use integrations under [packages](packages). Distinguish local Git state from remote forge state. Keep vendor API quirks and credential retrieval behind their respective interfaces.                                                                                                                                                                                                                    |
| Tools, automation or delegation          | Trace [MCP gateway](apps/server/src/mcp/McpGateway.ts), [scheduled tasks](apps/server/src/scheduledTasks/ScheduledTaskService.ts) and [workflows](apps/server/src/workflows) to shared server services. Reuse authorization, retry and cancellation rules. Child completion must not finish the parent by accident.                                                                                                                                                    |
| Styling, commands and localization       | Start at [web CSS](apps/web/src/index.css), components, settings routes, palette and [keybindings](apps/web/src/keybindings.ts). Follow [web conventions](docs/internals/10_web-ui.md) and [translation rules](docs/internals/14_i18n.md). Include disabled, offline and reverse actions.                                                                                                                                                                              |
| Native tools and distribution            | [Native helpers](native), [desktop packaging](scripts/build-desktop-artifact.ts), [CLI packaging](scripts/build-cli-archive.ts) and [release operations](docs/operations/03_release.md). A working Vite page does not test signed apps, updates or bundled native binaries.                                                                                                                                                                                            |
| Public product changes                   | [Marketing](apps/marketing), [documentation site](apps/docs) and [user docs](docs/user) have separate audiences. Review [license](LICENSE) and [branding terms](TRADEMARK.md) before distributing a fork.                                                                                                                                                                                                                                                              |

## Worked example · adding a thread action

For an action similar to snooze, follow the existing pair `thread.snooze` and `thread.unsnooze`
from the contract to the command, server decision, persisted view and client controls.
Use these searches from the repo root to discover the current files, including tests.

```sh
git grep -n -E 'thread\.(snooze|unsnooze)' -- packages/contracts/src packages/client-runtime/src apps/server/src
git grep -n -i 'unsnooze' -- apps/web/src apps/mobile/src apps/mobile-nitro/src
git grep -n 'ORCHESTRATION_V2_WS_METHODS.dispatchCommand' -- apps packages
```

Decide whether a second device should see the action. If yes, test that the result survives
reload and reconnect, that a restricted session cannot perform it, and that a second environment
with a similar thread stays unchanged. Check how an older client handles the new state. If the
change is only a local visual preference, keep it out of orchestration.

## Working in this fork

- Start with `git status -sb` and `git remote -v`. In the initial clone `origin` was the personal
  fork and `upstream` the original project. Verify before publishing. For missing history check
  `git rev-parse --is-shallow-repository`. Avoid editing generated output or the read-only
  reference sources in `.repos/`.
- Check Node and pnpm against [package.json](package.json). On the original Mac the pinned tools
  are in a private prefix. The following starts the web stack if it is not already running.
  For a fresh checkout use the [development runbook](docs/operations/00_development.md).

```sh
export PATH="$HOME/.local/share/t3code-tools/node_modules/.bin:$PATH"
pnpm dev --home-dir "$HOME/.t3code-fork-dev"
```

- In the original checkout the ignored `.env.local` selects offset 1 and disables seeding.
  The expected web and backend ports are 5734 and 13774. Confirm the startup log. Explicit
  `--home-dir` protects against an inherited `T3CODE_HOME`. Do not point concurrent worktrees
  at the same database. Use a distinct home per instance. Never use the live desktop userdata.
  This separates app state only. Agents still have access to real files and configured providers.
- Run focused checks from the workspace root. For example, after an intake change use
  `pnpm exec vp test run apps/server/src/orchestration-v2/ThreadMessageIntake.test.ts`.
  Use `pnpm exec vp run check <changed-paths>` with actual paths and follow
  [verification rules](AGENTS.md#verifying) before pushing. For visible changes exercise a real
  client, including error and recovery paths. For streaming changes inspect
  [performance budgets](docs/internals/16_performance-regressions.md).
- When handing off, state which surfaces changed, which checks ran, and which behavior remains
  unverified. Update this map when ownership or startup conventions change.
