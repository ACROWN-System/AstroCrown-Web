import {
  deleteTokenStudioProjectIfUnchanged,
  getTokenStudioProject,
  importTokenStudioAccountProject,
  listTokenStudioProjects,
  replaceTokenStudioAccountProject,
} from "./project-workspace.mjs";

export const TOKEN_STUDIO_ACCOUNT_SYNC_STATE_PREFIX = "astrocrown.token-studio.account-sync.v1.";
const MAX_SYNC_STATE_CHARS = 32768;

function projectPayload(project) {
  return {
    name: project.name,
    createdAt: project.createdAt,
    archivedAt: project.archivedAt ?? null,
    deployments: project.deployments,
    snapshot: project.snapshot
  };
}

export function accountProjectFingerprint(project) {
  const payload = projectPayload(project);
  return JSON.stringify(payload);
}

async function fingerprintHash(project, cryptoApi = globalThis.crypto) {
  if (!cryptoApi?.subtle || typeof cryptoApi.subtle.digest !== "function") {
    throw new Error("This browser cannot securely compare Account project revisions. No project data was synchronized.");
  }
  const digest = new Uint8Array(await cryptoApi.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(accountProjectFingerprint(project))
  ));
  return Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("");
}

async function accountStorageKey(accountIdentifier, cryptoApi = globalThis.crypto) {
  if (typeof accountIdentifier !== "string" || !/^AC-[A-F0-9]{10}$/i.test(accountIdentifier)) {
    throw new Error("The authenticated Account identifier is unavailable. Sign in again before syncing.");
  }
  if (!cryptoApi?.subtle || typeof cryptoApi.subtle.digest !== "function") {
    throw new Error("This browser cannot securely scope Account sync history. No project data was transferred.");
  }
  const digest = new Uint8Array(await cryptoApi.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(accountIdentifier.toUpperCase())
  ));
  const suffix = Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("");
  return TOKEN_STUDIO_ACCOUNT_SYNC_STATE_PREFIX + suffix;
}

function readSyncState(storage, key) {
  let raw;
  try { raw = storage.getItem(key); } catch {
    throw new Error("Browser storage is unavailable. Your local projects have not been changed.");
  }
  if (raw === null) return { version: 1, projects: {} };
  if (typeof raw !== "string" || raw.length > MAX_SYNC_STATE_CHARS) {
    throw new Error("The Account sync history is too large or invalid. It has not been overwritten.");
  }
  let state;
  try { state = JSON.parse(raw); } catch {
    throw new Error("The Account sync history could not be read. It has not been overwritten.");
  }
  if (!state || typeof state !== "object" || Array.isArray(state)
    || state.version !== 1 || !state.projects || typeof state.projects !== "object" || Array.isArray(state.projects)) {
    throw new Error("The Account sync history has an unsupported format. It has not been overwritten.");
  }
  for (const [id, entry] of Object.entries(state.projects)) {
    if (!/^[a-zA-Z0-9-]{16,80}$/.test(id) || !entry || typeof entry !== "object"
      || !Number.isSafeInteger(entry.revision) || entry.revision < 1
      || (entry.fingerprint !== null && (typeof entry.fingerprint !== "string" || !/^[a-f0-9]{64}$/.test(entry.fingerprint)))
      || (entry.deletedAt !== null && typeof entry.deletedAt !== "string")) {
      throw new Error("The Account sync history contains an invalid project revision. It has not been overwritten.");
    }
  }
  return state;
}

function writeSyncState(storage, key, state) {
  const raw = JSON.stringify(state);
  if (raw.length > MAX_SYNC_STATE_CHARS) throw new Error("The Account sync history reached its browser storage limit.");
  try { storage.setItem(key, raw); } catch {
    throw new Error("The Account sync history could not be saved. Your project data was preserved; sync again to reconcile.");
  }
}

function syncSummary(plan) {
  const counts = {};
  for (const item of plan) counts[item.action] = (counts[item.action] || 0) + 1;
  return counts;
}

export function planAccountProjectSync(localProjects, remoteRows, previousState) {
  const localById = new Map(localProjects.map(project => [project.id, project]));
  const remoteById = new Map(remoteRows.map(project => [project.projectId, project]));
  const ids = new Set([...localById.keys(), ...remoteById.keys()]);
  const plan = [];
  for (const projectId of ids) {
    const local = localById.get(projectId) ?? null;
    const remote = remoteById.get(projectId) ?? null;
    const previous = previousState.projects[projectId] ?? null;
    let action;
    if (!remote && local) action = previous ? "conflict" : "upload";
    else if (remote?.deletedAt) {
      if (!local) action = "tombstone";
      else if (previous && previous.fingerprint === null) action = "delete-local";
      else action = "conflict";
    } else if (remote && !local) {
      action = previous ? "remote-deleted-locally" : "import";
    } else if (local && remote) {
      // The detail response is fetched before the final classification.
      action = "fetch-and-classify";
    } else action = "unchanged";
    plan.push({ projectId, local, remote, previous, action });
  }
  return plan;
}

export function initializeTokenStudioAccountSync(options = {}) {
  const documentRef = options.document || globalThis.document;
  const storage = options.storage || globalThis.localStorage;
  const fetchImpl = options.fetchImpl || globalThis.fetch?.bind(globalThis);
  const apiPath = options.apiPath || (path => globalThis.window?.AstroCrownAccountWorkspaceAPI?.apiPath(path));
  const cryptoApi = options.crypto || globalThis.crypto;
  const button = documentRef?.querySelector("#sync-account-projects-button");
  const status = documentRef?.querySelector("#account-project-sync-status");
  const conflictContainer = documentRef?.querySelector("#account-project-sync-conflicts");
  if (!button || !status || !conflictContainer) return { available: false, sync: async () => false };
  const runtimeMarker = documentRef.querySelector('meta[name="astro-account-runtime"]');
  const workerRuntime = runtimeMarker?.content === "worker-staging"
    && globalThis.location?.protocol === "https:";
  if (!workerRuntime) {
    button.disabled = true;
    status.textContent = "Account synchronization is available only in the authenticated AstroCrown staging workspace. Local saving and export remain available independently.";
    return { available: false, sync: async () => false };
  }
  if (typeof fetchImpl !== "function" || !apiPath("/api/account/status")) {
    button.disabled = true;
    status.textContent = "Account synchronization is available in the authenticated staging workspace only. Local project saving and export remain available here.";
    return { available: false, sync: async () => false };
  }
  status.textContent = "Press Sync with Account to check the current Account session and project-storage availability. Nothing is uploaded or downloaded automatically.";

  let busy = false;
  const pendingConflicts = new Map();

  function setStatus(message, tone = "neutral") {
    status.dataset.tone = tone;
    status.textContent = message;
  }

  function renderConflicts() {
    conflictContainer.replaceChildren();
    if (!pendingConflicts.size) {
      conflictContainer.hidden = true;
      return;
    }
    conflictContainer.hidden = false;
    const heading = documentRef.createElement("strong");
    heading.textContent = "Project conflicts need your decision";
    conflictContainer.append(heading);
    for (const [projectId, conflict] of pendingConflicts) {
      const item = documentRef.createElement("div");
      item.className = "account-project-sync-conflict";
      const description = documentRef.createElement("p");
      description.textContent = conflict.name + ": " + conflict.reason;
      item.append(description);
      const keepLocal = documentRef.createElement("button");
      keepLocal.type = "button";
      keepLocal.className = "button secondary";
      keepLocal.textContent = "Keep browser copy";
      keepLocal.addEventListener("click", () => void resolveConflict(projectId, "local"));
      const useAccount = documentRef.createElement("button");
      useAccount.type = "button";
      useAccount.className = "button secondary";
      useAccount.textContent = "Use Account copy";
      useAccount.addEventListener("click", () => void resolveConflict(projectId, "account"));
      item.append(keepLocal, useAccount);
      conflictContainer.append(item);
    }
  }

  async function request(path, init = {}) {
    const response = await fetchImpl(apiPath(path), {
      credentials: "same-origin",
      cache: "no-store",
      ...init,
      headers: {
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(init.headers || {})
      }
    });
    let body = null;
    try { body = await response.json(); } catch { body = null; }
    if (!response.ok) {
      const message = body?.error || ("Account project request failed (HTTP " + response.status + ").");
      const error = new Error(message);
      error.status = response.status;
      throw error;
    }
    return body;
  }

  async function getAuthenticatedAccount() {
    const result = await request("/api/account/status");
    if (result?.authenticated !== true || typeof result.accountIdentifier !== "string") {
      throw new Error("Sign in to your AstroCrown Account before synchronizing projects. No wallet permission or token signature is requested by this check.");
    }
    return result.accountIdentifier;
  }

  function projectBody(local) {
    return projectPayload(local);
  }

  async function getRemoteDetail(projectId) {
    return request("/api/token-studio/projects/" + encodeURIComponent(projectId));
  }

  async function putRemote(projectId, expectedRevision, localProject) {
    return request("/api/token-studio/projects/" + encodeURIComponent(projectId), {
      method: "PUT",
      body: JSON.stringify({
        expectedRevision,
        project: projectBody(localProject)
      })
    });
  }

  async function deleteRemote(projectId, expectedRevision) {
    return request("/api/token-studio/projects/" + encodeURIComponent(projectId), {
      method: "DELETE",
      body: JSON.stringify({ expectedRevision })
    });
  }

  async function resolveConflict(projectId, choice) {
    if (busy) return;
    const conflict = pendingConflicts.get(projectId);
    if (!conflict) return;
    busy = true;
    button.disabled = true;
    try {
      const currentAccount = await getAuthenticatedAccount();
      if (currentAccount !== conflict.accountIdentifier) {
        throw new Error("The active AstroCrown Account changed. Sign in to the original Account before resolving this project conflict.");
      }
      const summary = await request("/api/token-studio/projects");
      const row = (summary.projects || []).find(item => item.projectId === projectId);
      const local = getTokenStudioProject(storage, projectId);
      const stateKey = await accountStorageKey(conflict.accountIdentifier, cryptoApi);
      const state = readSyncState(storage, stateKey);
      const previous = state.projects[projectId] || null;

      if (choice === "local") {
        if (!local) throw new Error("The browser project no longer exists. Run sync again to refresh the conflict.");
        if (row?.deletedAt) {
          throw new Error("The Account copy was deleted on another device. Keep this draft locally; create a separate new project before syncing it again. No local project was removed.");
        }
        if (!row) throw new Error("The Account project is no longer available. Refresh the sync list before retrying.");
        if (!globalThis.confirm("Replace the Account copy of “" + local.name + "” with this browser copy? The update is revision-checked and will not change the deployed token.")) return;
        const remote = await getRemoteDetail(projectId);
        const latestLocal = getTokenStudioProject(storage, projectId);
        if (!latestLocal || latestLocal.updatedAt !== local.updatedAt) {
          throw new Error("This browser project changed while you were resolving the conflict. No Account update was sent.");
        }
        const saved = await putRemote(projectId, remote.revision, local);
        const remoteFingerprint = await fingerprintHash(saved.project, cryptoApi);
        state.projects[projectId] = { revision: saved.revision, fingerprint: remoteFingerprint, deletedAt: null };
        writeSyncState(storage, stateKey, state);
        setStatus("Kept the browser copy of “" + local.name + "” in your Account. The saved revision was read back successfully.", "success");
      } else {
        if (!row) throw new Error("The Account project is no longer available. Refresh the sync list before retrying.");
        if (row.deletedAt) {
          if (local && !globalThis.confirm("The Account project was deleted on another device. Delete this conflicting local copy as well? This changes no deployed token.")) return;
          if (local) {
            const latestLocal = getTokenStudioProject(storage, projectId);
            if (!latestLocal || latestLocal.updatedAt !== local.updatedAt) {
              throw new Error("This browser project changed while you were resolving the conflict. No local copy was deleted.");
            }
            deleteTokenStudioProjectIfUnchanged(storage, projectId, local.updatedAt);
          }
          state.projects[projectId] = { revision: row.revision, fingerprint: null, deletedAt: row.deletedAt };
          writeSyncState(storage, stateKey, state);
          setStatus("Applied the Account deletion to this browser. No deployed token was changed.", "success");
        } else {
          const remote = await getRemoteDetail(projectId);
          const expectedLocalUpdatedAt = local?.updatedAt || null;
          if (local && !globalThis.confirm("Replace the browser copy of “" + local.name + "” with the Account copy from revision " + remote.revision + "? This does not change any deployed token.")) return;
          if (!local) importTokenStudioAccountProject(storage, remote.project);
          else replaceTokenStudioAccountProject(storage, remote.project, expectedLocalUpdatedAt);
          const remoteFingerprint = await fingerprintHash(remote.project, cryptoApi);
          state.projects[projectId] = { revision: remote.revision, fingerprint: remoteFingerprint, deletedAt: null };
          writeSyncState(storage, stateKey, state);
          setStatus("Restored the Account version of “" + remote.project.name + "” into this browser.", "success");
        }
      }
      pendingConflicts.delete(projectId);
      renderConflicts();
      return true;
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "The project conflict could not be resolved.", "error");
      return false;
    } finally {
      busy = false;
      button.disabled = false;
    }
  }

  async function sync() {
    if (busy) return false;
    busy = true;
    button.disabled = true;
    renderConflicts();
    try {
      const accountIdentifier = await getAuthenticatedAccount();
      const stateKey = await accountStorageKey(accountIdentifier, cryptoApi);
      const state = readSyncState(storage, stateKey);
      const [localSummaries, remoteList] = await Promise.all([
        Promise.resolve(listTokenStudioProjects(storage)),
        request("/api/token-studio/projects")
      ]);
      const localProjects = localSummaries.map(summary => getTokenStudioProject(storage, summary.id)).filter(Boolean);
      const remoteRows = Array.isArray(remoteList.projects) ? remoteList.projects : [];
      const localById = new Map(localProjects.map(project => [project.id, project]));
      const remoteById = new Map(remoteRows.map(row => [row.projectId, row]));
      const details = new Map();
      for (const row of remoteRows) {
        if (!row.deletedAt) details.set(row.projectId, await getRemoteDetail(row.projectId));
      }

      const plans = planAccountProjectSync(localProjects, remoteRows, state);
      for (const item of plans) {
        const local = localById.get(item.projectId) || null;
        const row = remoteById.get(item.projectId) || null;
        const previous = state.projects[item.projectId] || null;
        if (row && !row.deletedAt && local) {
          const remote = details.get(item.projectId);
          item.remoteDetail = remote;
          const localHash = await fingerprintHash(local, cryptoApi);
          const remoteHash = await fingerprintHash(remote.project, cryptoApi);
          if (!previous) item.action = localHash === remoteHash ? "baseline" : "conflict";
          else if (previous.deletedAt) item.action = "conflict";
          else if (localHash === remoteHash) item.action = "baseline";
          else if (localHash === previous.fingerprint) item.action = "restore";
          else if (remoteHash === previous.fingerprint) item.action = "update";
          else item.action = "conflict";
          item.localHash = localHash;
          item.remoteHash = remoteHash;
        } else if (row?.deletedAt && local) {
          item.action = previous && previous.fingerprint !== null
            && await fingerprintHash(local, cryptoApi) === previous.fingerprint
            ? "delete-local" : "conflict";
        } else if (row?.deletedAt && !local) {
          item.action = "tombstone";
        } else if (row && !local && !previous) {
          item.action = localProjects.some(project =>
            project.name.toLocaleLowerCase() === String(row.name || "").toLocaleLowerCase()
          ) ? "conflict" : "import";
        } else if (row && !local && previous) {
          const remote = details.get(item.projectId);
          const remoteHash = await fingerprintHash(remote.project, cryptoApi);
          item.action = previous.fingerprint === remoteHash ? "remote-deleted-locally" : "conflict";
          item.remoteHash = remoteHash;
        } else if (!row && local && !previous) {
          item.action = "upload";
        } else if (!row && local && previous) {
          item.action = "conflict";
        }
      }

      const writeActions = plans.filter(item => ["upload", "update", "restore", "import", "delete-local", "remote-deleted-locally"].includes(item.action));
      const conflicts = plans.filter(item => item.action === "conflict");
      const activeConflictIds = new Set(conflicts.map(item => item.projectId));
      for (const projectId of pendingConflicts.keys()) {
        if (!activeConflictIds.has(projectId)) pendingConflicts.delete(projectId);
      }
      const counts = syncSummary(plans);
      if (localProjects.length + (counts.import || 0) > 25) {
        throw new Error("This browser workspace cannot hold all Account projects. Export or delete a local project before importing more; no project data was changed.");
      }
      const description = [
        (counts.upload || 0) + " upload",
        (counts.update || 0) + " update",
        (counts.restore || 0) + " restore",
        (counts.import || 0) + " download",
        (counts["delete-local"] || 0) + (counts["remote-deleted-locally"] || 0) + " deletion",
        conflicts.length + " conflict"
      ].join(", ");
      const actionNames = writeActions.slice(0, 25).map(item => {
        const name = item.local?.name || item.remoteDetail?.project?.name || item.remote?.name || item.projectId;
        return "• " + item.action + ": " + name;
      });
      const conflictNames = conflicts.slice(0, 25).map(item => {
        const name = item.local?.name || item.remote?.name || item.projectId;
        return "• conflict: " + name;
      });
      const preview = [
        "Destination: AstroCrown Account " + accountIdentifier,
        "",
        ...actionNames,
        ...conflictNames,
        "",
        "Summary: " + description
      ].join("\n");
      if (!writeActions.length && !conflicts.length) {
        // Record a safe baseline only when both copies are byte-equivalent.
        for (const item of plans.filter(item => item.action === "baseline" || item.action === "tombstone")) {
          if (item.action === "tombstone") state.projects[item.projectId] = { revision: item.remote.revision, fingerprint: null, deletedAt: item.remote.deletedAt };
          else {
            const remote = details.get(item.projectId);
            if (remote) state.projects[item.projectId] = { revision: remote.revision, fingerprint: await fingerprintHash(remote.project, cryptoApi), deletedAt: null };
          }
        }
        writeSyncState(storage, stateKey, state);
        setStatus("Your browser and Account copies are already synchronized. " + description + ".", "success");
        return true;
      }
      if (writeActions.length && !globalThis.confirm("Synchronize Token Studio projects?\n\n" + preview + "\n\nLocal drafts remain available. No wallet connection, signature, token transaction or payment is requested.")) {
        setStatus("Synchronization cancelled. No project data was changed.");
        return false;
      }

      let completed = 0;
      for (const item of plans) {
        const local = localById.get(item.projectId) || null;
        const row = remoteById.get(item.projectId) || null;
        if (item.action === "upload") {
          const saved = await putRemote(item.projectId, 0, local);
          state.projects[item.projectId] = { revision: saved.revision, fingerprint: await fingerprintHash(saved.project, cryptoApi), deletedAt: null };
          writeSyncState(storage, stateKey, state);
          completed += 1;
        } else if (item.action === "update") {
          const saved = await putRemote(item.projectId, item.remoteDetail.revision, local);
          state.projects[item.projectId] = { revision: saved.revision, fingerprint: await fingerprintHash(saved.project, cryptoApi), deletedAt: null };
          writeSyncState(storage, stateKey, state);
          completed += 1;
        } else if (item.action === "restore") {
          replaceTokenStudioAccountProject(storage, item.remoteDetail.project, local.updatedAt);
          state.projects[item.projectId] = { revision: item.remoteDetail.revision, fingerprint: await fingerprintHash(item.remoteDetail.project, cryptoApi), deletedAt: null };
          writeSyncState(storage, stateKey, state);
          completed += 1;
        } else if (item.action === "import") {
          const remote = details.get(item.projectId);
          importTokenStudioAccountProject(storage, remote.project);
          state.projects[item.projectId] = { revision: remote.revision, fingerprint: await fingerprintHash(remote.project, cryptoApi), deletedAt: null };
          writeSyncState(storage, stateKey, state);
          completed += 1;
        } else if (item.action === "delete-local") {
          deleteTokenStudioProjectIfUnchanged(storage, item.projectId, local.updatedAt);
          state.projects[item.projectId] = { revision: row.revision, fingerprint: null, deletedAt: row.deletedAt };
          writeSyncState(storage, stateKey, state);
          completed += 1;
        } else if (item.action === "remote-deleted-locally") {
          if (getTokenStudioProject(storage, item.projectId)) {
            throw new Error("A browser project was recreated while synchronization was running. No Account deletion was sent.");
          }
          await deleteRemote(item.projectId, item.remoteDetail.revision);
          const updatedList = await request("/api/token-studio/projects");
          const tombstone = (updatedList.projects || []).find(value => value.projectId === item.projectId);
          state.projects[item.projectId] = { revision: tombstone?.revision || item.remoteDetail.revision + 1, fingerprint: null, deletedAt: tombstone?.deletedAt || new Date().toISOString() };
          writeSyncState(storage, stateKey, state);
          completed += 1;
        } else if (item.action === "baseline") {
          const remote = item.remoteDetail || details.get(item.projectId);
          if (remote) state.projects[item.projectId] = { revision: remote.revision, fingerprint: await fingerprintHash(remote.project, cryptoApi), deletedAt: null };
        } else if (item.action === "tombstone") {
          state.projects[item.projectId] = { revision: row.revision, fingerprint: null, deletedAt: row.deletedAt };
        }
      }
      writeSyncState(storage, stateKey, state);
      for (const item of conflicts) {
        const local = item.local;
        pendingConflicts.set(item.projectId, {
          accountIdentifier,
          name: local?.name || item.remote?.name || "Unknown project",
          reason: "Both copies changed since the last confirmed synchronization, or the Account copy was deleted while the browser copy changed."
        });
      }
      renderConflicts();
      setStatus("Completed " + completed + " safe project synchronization action(s). " + conflicts.length
        + " conflict(s) need your choice. " + description + ".", conflicts.length ? "warning" : "success");
      return conflicts.length === 0;
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Token Studio projects could not be synchronized. Local projects remain available.", "error");
      return false;
    } finally {
      busy = false;
      button.disabled = false;
    }
  }

  button.addEventListener("click", () => void sync());
  return { available: true, sync, resolve: resolveConflict, get pendingConflicts() { return new Map(pendingConflicts); } };
}
