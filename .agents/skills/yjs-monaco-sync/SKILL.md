---
name: yjs-monaco-sync
description: >-
  Enforces SSR-safe dynamic imports for Monaco, Yjs, y-monaco, and PeerJS,
  Yjs CRDT synchronization over Supabase Realtime Broadcast (session:<id>),
  Awareness live named cursors, Postgres snapshot recovery with join state
  handshake, and 30-second auto-save snapshots. Use whenever building or editing
  the collaborative editor, realtime channel, cursors, or WebRTC media call.
---

# Yjs + Monaco + Realtime Sync

This skill enforces CodeCollab's SSR safety, CRDT synchronization, recovery, and WebRTC isolation rules from `CodeCollab_PRD_v1.2.md`.

## SSR Safety Rule (Mandatory)

`monaco-editor`, `@monaco-editor/react`, `yjs`, `y-monaco`, `y-protocols`, and `peerjs` depend on browser globals (`window`, `document`, `navigator`, `RTCPeerConnection`) and **MUST NEVER** execute during Next.js SSR.

1. Any component importing `@monaco-editor/react`, `yjs`, `y-monaco`, or `peerjs` MUST have `'use client'` at line 1.
2. Parent Server Components or page routes (such as `app/session/[sessionId]/page.tsx`) MUST load the collaborative editor and video/audio call components exclusively through `next/dynamic(..., { ssr: false })`.
3. Provide lightweight loading skeletons inside `dynamic(..., { ssr: false, loading: () => ... })` so `/session/[sessionId]` renders fast without layout shift or heavy animation libraries.

## Realtime Transport & CRDT Protocol

1. **Channel Naming**:
   - Use Supabase Realtime channel `session:<session_id>` (e.g., `` `session:${sessionId}` ``) with Broadcast + Presence enabled.
2. **Yjs + `y-monaco` Binding**:
   - Create a `Y.Doc` and shared `Y.Text('monaco')` (plus optional `Y.Map('meta')` for synced editor language if needed alongside DB updates).
   - Bind to the mounted Monaco editor instance using `MonacoBinding` from `y-monaco`, passing the `Y.Text`, `editor.getModel()`, `new Set([editor])`, and `awareness`.
   - Preserve collaborative undo/redo via Yjs / `MonacoBinding`.
3. **Broadcast Encoding & Echo Prevention**:
   - Encode binary `Uint8Array` updates from `Y.encodeStateAsUpdate` / `doc.on('update', ...)` (e.g., Base64) before sending via Supabase Realtime `channel.send({ type: 'broadcast', event: 'yjs-update', payload: ... })`.
   - Pass an explicit transaction origin (e.g., `'remote'`) when calling `Y.applyUpdate(doc, update, 'remote')`, and ignore updates whose origin is `'remote'` inside the `doc.on('update', (update, origin) => ...)` listener so updates do not ping-pong.
4. **Live Named Cursors (`Awareness`)**:
   - Initialize `Awareness` (`y-protocols/awareness`) for the `Y.Doc`.
   - Set local awareness state: `awareness.setLocalStateField('user', { id, name, color })`.
   - Broadcast awareness updates over `session:<session_id>` and inject per-client CSS rules for `.yRemoteSelection-<clientId>` and `.yRemoteCursorHead-<clientId>` so each participant has a distinct colored cursor and name badge.
   - Use Supabase Realtime Presence to track online participants and clear stale awareness states when peers disconnect.

## Join Recovery & State Handshake

When a participant enters `/session/[sessionId]`:

1. **Load Postgres Snapshot First**:
   - Query the latest row from `code_snapshots` for `session_id` (`order by created_at desc limit 1`).
   - If `yjs_state` exists, apply it to the `Y.Doc` (`Y.applyUpdate(doc, bytes, 'snapshot')`). Otherwise, if `content` exists and `yText.length === 0`, initialize `yText.insert(0, content)`.
2. **Join Handshake Over Realtime**:
   - Subscribe to `session:<session_id>`.
   - Once subscribed, broadcast a sync request carrying `Y.encodeStateVector(doc)` (or request full state) so active peers respond with `Y.encodeStateAsUpdate(doc, remoteStateVector)`.
   - This guarantees late joiners receive any edits made since the last Postgres snapshot without losing CRDT history.

## Periodic Auto-Save & Cleanup

1. **30-Second Auto-Save**:
   - Persist a snapshot (`content: yText.toString()`, `yjs_state: Y.encodeStateAsUpdate(doc)`, `saved_by: userId`) to `code_snapshots` every **30 seconds** when the document has unsaved local changes (and optionally on idle/explicit save), while updating `sessions.last_activity_at`.
   - Avoid duplicate simultaneous snapshot writes from multiple clients if possible (e.g., dirty-flag tracking per client or debounced check).
2. **Strict Cleanup on Unmount**:
   - Destroy `MonacoBinding`, `awareness.destroy()`, `ydoc.destroy()`, intervals/timeouts, PeerJS streams/connections, and call `supabase.removeChannel(channel)`.

## Verification Checklist

- Check `app/session/[sessionId]` imports Monaco, Yjs, y-monaco, and PeerJS only behind `next/dynamic(..., { ssr: false })`.
- Run `npm run build` to confirm Next.js SSR pre-rendering does not throw `window is not defined` or `self is not defined`.
- Verify channel name matches `session:<session_id>`, join runs snapshot load + Yjs handshake, Awareness shows named cursors, and the 30s auto-save timer clears on unmount.
