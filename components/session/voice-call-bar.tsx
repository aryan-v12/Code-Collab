"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";
import Peer, { type MediaConnection } from "peerjs";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  LoaderCircleIcon,
  MicIcon,
  MicOffIcon,
  PhoneIcon,
  PhoneOffIcon,
} from "@/components/ui/icons";
import { createClient } from "@/lib/supabase/client";

interface VoicePresenceMember {
  user_id: string;
  name: string;
  avatar_url: string | null;
  peer_id: string;
  muted: boolean;
}

interface RemoteAudioFeed {
  peerId: string;
  stream: MediaStream;
}

interface VoiceCallBarProps {
  sessionId: string;
  currentUserId: string;
  currentUserName: string;
  currentUserAvatarUrl: string | null;
  disabled?: boolean;
}

function buildIceServers(): RTCIceServer[] {
  const iceServers: RTCIceServer[] = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ];

  const turnUrl = process.env.NEXT_PUBLIC_TURN_URL?.trim();
  if (turnUrl) {
    const turnConfig: RTCIceServer = { urls: turnUrl };
    const turnUsername = process.env.NEXT_PUBLIC_TURN_USERNAME?.trim();
    const turnCredential = process.env.NEXT_PUBLIC_TURN_CREDENTIAL?.trim();
    if (turnUsername) {
      turnConfig.username = turnUsername;
    }
    if (turnCredential) {
      turnConfig.credential = turnCredential;
    }
    iceServers.push(turnConfig);
  }

  return iceServers;
}

function RemoteAudioElement({ stream }: { stream: MediaStream }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;

    el.srcObject = stream;
    el.muted = false;
    el.volume = 1;

    const tryPlay = () => {
      void el.play().catch(() => {
        // Browser autoplay policy may defer until next interaction
      });
    };

    tryPlay();
    el.addEventListener("loadedmetadata", tryPlay);

    return () => {
      el.removeEventListener("loadedmetadata", tryPlay);
      el.srcObject = null;
    };
  }, [stream]);

  return <audio ref={audioRef} autoPlay playsInline className="hidden" />;
}

/**
 * Discord-style audio-only WebRTC voice bar using a dedicated `voice:${sessionId}`
 * Supabase Realtime Presence channel and PeerJS (`ssr: false`).
 */
export function VoiceCallBar({
  sessionId,
  currentUserId,
  currentUserName,
  currentUserAvatarUrl,
  disabled = false,
}: VoiceCallBarProps) {
  const [isConnecting, setIsConnecting] = useState(false);
  const [isJoined, setIsJoined] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeakingLocal, setIsSpeakingLocal] = useState(false);
  const [localPeerId, setLocalPeerId] = useState<string | null>(null);
  const [voiceParticipants, setVoiceParticipants] = useState<VoicePresenceMember[]>(
    []
  );
  const [remoteFeeds, setRemoteFeeds] = useState<RemoteAudioFeed[]>([]);
  const [peerStatuses, setPeerStatuses] = useState<
    Record<string, "connecting" | "connected">
  >({});
  const [remoteSpeakingMap, setRemoteSpeakingMap] = useState<
    Record<string, boolean>
  >({});
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const peerRef = useRef<Peer | null>(null);
  const voiceChannelRef = useRef<RealtimeChannel | null>(null);
  const pendingChannelCleanupRef = useRef<Promise<unknown> | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const connectionsRef = useRef<Map<string, MediaConnection>>(new Map());
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserIntervalRef = useRef<number | null>(null);
  const remoteAnalysersRef = useRef<
    Map<
      string,
      {
        analyser: AnalyserNode;
        source: MediaStreamAudioSourceNode;
        data: Uint8Array<ArrayBuffer>;
      }
    >
  >(new Map());
  const isMutedRef = useRef(false);
  const localPeerIdRef = useRef<string | null>(null);
  const joinAttemptRef = useRef(0);

  const removeRemotePeerResources = useCallback((remotePeerId: string) => {
    const conn = connectionsRef.current.get(remotePeerId);
    if (conn) {
      connectionsRef.current.delete(remotePeerId);
      try {
        conn.close();
      } catch {
        // Ignore close errors
      }
    }

    const analyserEntry = remoteAnalysersRef.current.get(remotePeerId);
    if (analyserEntry) {
      try {
        analyserEntry.source.disconnect();
      } catch {
        // Ignore disconnect error
      }
      remoteAnalysersRef.current.delete(remotePeerId);
    }

    setRemoteFeeds((prev) => prev.filter((item) => item.peerId !== remotePeerId));
    setPeerStatuses((prev) => {
      if (!(remotePeerId in prev)) return prev;
      const next = { ...prev };
      delete next[remotePeerId];
      return next;
    });
    setRemoteSpeakingMap((prev) => {
      if (!(remotePeerId in prev)) return prev;
      const next = { ...prev };
      delete next[remotePeerId];
      return next;
    });
  }, []);

  const teardownVoiceResources = useCallback(() => {
    joinAttemptRef.current += 1;

    if (analyserIntervalRef.current !== null) {
      window.clearInterval(analyserIntervalRef.current);
      analyserIntervalRef.current = null;
    }

    remoteAnalysersRef.current.forEach(({ source }) => {
      try {
        source.disconnect();
      } catch {
        // Ignore audio disconnect errors
      }
    });
    remoteAnalysersRef.current.clear();

    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }

    connectionsRef.current.forEach((conn) => {
      try {
        conn.close();
      } catch {
        // Ignore close errors
      }
    });
    connectionsRef.current.clear();

    if (peerRef.current) {
      try {
        peerRef.current.destroy();
      } catch {
        // Ignore PeerJS destroy errors
      }
      peerRef.current = null;
    }

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }

    const activeChannel = voiceChannelRef.current;
    voiceChannelRef.current = null;
    if (activeChannel) {
      const supabase = createClient();
      pendingChannelCleanupRef.current = activeChannel
        .untrack()
        .catch(() => {})
        .finally(() => supabase.removeChannel(activeChannel));
    }

    localPeerIdRef.current = null;
    isMutedRef.current = false;
  }, []);

  const handleLeaveVoice = useCallback(() => {
    teardownVoiceResources();
    setVoiceParticipants([]);
    setRemoteFeeds([]);
    setPeerStatuses({});
    setRemoteSpeakingMap({});
    setLocalPeerId(null);
    setIsJoined(false);
    setIsConnecting(false);
    setIsMuted(false);
    setIsSpeakingLocal(false);
  }, [teardownVoiceResources]);

  useEffect(() => {
    return () => {
      teardownVoiceResources();
    };
  }, [teardownVoiceResources]);

  useEffect(() => {
    if (disabled) {
      teardownVoiceResources();
    }
  }, [disabled, teardownVoiceResources]);

  const attachRemoteStream = useCallback(
    (remotePeerId: string, stream: MediaStream) => {
      setRemoteFeeds((prev) => {
        const filtered = prev.filter((item) => item.peerId !== remotePeerId);
        return [...filtered, { peerId: remotePeerId, stream }];
      });
      setPeerStatuses((prev) => ({
        ...prev,
        [remotePeerId]: "connected",
      }));

      const ctx = audioContextRef.current;
      if (
        ctx &&
        stream.getAudioTracks().length > 0 &&
        !remoteAnalysersRef.current.has(remotePeerId)
      ) {
        try {
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          source.connect(analyser);
          const data = new Uint8Array(
            new ArrayBuffer(analyser.frequencyBinCount)
          );
          remoteAnalysersRef.current.set(remotePeerId, {
            analyser,
            source,
            data,
          });
        } catch {
          // Ignore analyser setup failures for remote audio
        }
      }
    },
    []
  );

  const wireMediaConnection = useCallback(
    (call: MediaConnection) => {
      const remotePeerId = call.peer;
      const existing = connectionsRef.current.get(remotePeerId);
      if (existing && existing !== call) {
        try {
          existing.close();
        } catch {
          // Ignore stale close errors
        }
      }
      connectionsRef.current.set(remotePeerId, call);
      setPeerStatuses((prev) => ({
        ...prev,
        [remotePeerId]: prev[remotePeerId] === "connected" ? "connected" : "connecting",
      }));

      if (call.remoteStream) {
        attachRemoteStream(remotePeerId, call.remoteStream);
      }

      call.on("stream", (remoteStream) => {
        attachRemoteStream(remotePeerId, remoteStream);
      });
      call.on("close", () => {
        removeRemotePeerResources(remotePeerId);
      });
      call.on("error", () => {
        removeRemotePeerResources(remotePeerId);
      });
    },
    [attachRemoteStream, removeRemotePeerResources]
  );

  const reconcilePeerConnections = useCallback(
    (members: VoicePresenceMember[]) => {
      const myPeerId = localPeerIdRef.current;
      const peer = peerRef.current;
      const localStream = localStreamRef.current;
      if (!myPeerId || !peer || !localStream) {
        return;
      }

      const activeRemotePeerIds = new Set<string>();
      for (const member of members) {
        if (!member.peer_id || member.peer_id === myPeerId) {
          continue;
        }
        activeRemotePeerIds.add(member.peer_id);

        // Glare prevention: only lexicographically greater peerId initiates call
        if (myPeerId > member.peer_id && !connectionsRef.current.has(member.peer_id)) {
          const outboundCall = peer.call(member.peer_id, localStream);
          if (outboundCall) {
            wireMediaConnection(outboundCall);
          }
        }
      }

      for (const remotePeerId of Array.from(connectionsRef.current.keys())) {
        if (!activeRemotePeerIds.has(remotePeerId)) {
          removeRemotePeerResources(remotePeerId);
        }
      }
    },
    [removeRemotePeerResources, wireMediaConnection]
  );

  const parsePresenceMembers = useCallback(
    (channel: RealtimeChannel): VoicePresenceMember[] => {
      const state = channel.presenceState() as Record<
        string,
        Array<{
          user_id?: string;
          name?: string;
          avatar_url?: string | null;
          peer_id?: string;
          muted?: boolean;
        }>
      >;

      const members: VoicePresenceMember[] = [];
      for (const [presenceKey, entries] of Object.entries(state)) {
        const latest = entries[entries.length - 1];
        if (!latest || !latest.peer_id) continue;
        members.push({
          user_id: latest.user_id ?? presenceKey,
          name: latest.name ?? "Participant",
          avatar_url: latest.avatar_url ?? null,
          peer_id: latest.peer_id,
          muted: Boolean(latest.muted),
        });
      }
      return members;
    },
    []
  );

  async function handleJoinVoice() {
    if (disabled || isConnecting || isJoined) {
      return;
    }

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setVoiceError("Your browser does not support WebRTC microphone audio.");
      return;
    }

    const attemptId = ++joinAttemptRef.current;
    setVoiceError(null);
    setIsConnecting(true);

    try {
      // Strictly audio-only: never request camera permissions
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: false,
      });

      if (attemptId !== joinAttemptRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      localStreamRef.current = stream;

      const generatedPeerId = `cc-${sessionId.slice(0, 8)}-${currentUserId.slice(0, 8)}-${crypto.randomUUID().slice(0, 8)}`;
      const peer = new Peer(generatedPeerId, {
        config: {
          iceServers: buildIceServers(),
        },
      });
      peerRef.current = peer;

      peer.on("call", (incomingCall) => {
        incomingCall.answer(stream);
        wireMediaConnection(incomingCall);
      });

      const peerOpenPromise = new Promise<string>((resolve, reject) => {
        peer.on("open", (openId) => {
          resolve(openId);
        });
        peer.on("error", (err) => {
          setVoiceError(err?.message || "Voice signaling error.");
          if (!localPeerIdRef.current) {
            reject(err instanceof Error ? err : new Error("PeerJS open failed."));
          }
        });
      });

      const AudioCtx = window.AudioContext;
      if (AudioCtx) {
        try {
          const ctx = new AudioCtx();
          audioContextRef.current = ctx;
          const localSource = ctx.createMediaStreamSource(stream);
          const localAnalyser = ctx.createAnalyser();
          localAnalyser.fftSize = 256;
          localSource.connect(localAnalyser);
          const localData = new Uint8Array(
            new ArrayBuffer(localAnalyser.frequencyBinCount)
          );

          analyserIntervalRef.current = window.setInterval(() => {
            let speakingNow = false;
            if (!isMutedRef.current) {
              localAnalyser.getByteFrequencyData(localData);
              let sum = 0;
              for (let i = 0; i < localData.length; i += 1) {
                sum += localData[i];
              }
              speakingNow = sum / Math.max(localData.length, 1) > 16;
            }
            setIsSpeakingLocal(speakingNow);

            if (remoteAnalysersRef.current.size > 0) {
              const nextRemoteSpeaking: Record<string, boolean> = {};
              remoteAnalysersRef.current.forEach((entry, rPeerId) => {
                entry.analyser.getByteFrequencyData(entry.data);
                let sum = 0;
                for (let i = 0; i < entry.data.length; i += 1) {
                  sum += entry.data[i];
                }
                nextRemoteSpeaking[rPeerId] =
                  sum / Math.max(entry.data.length, 1) > 16;
              });
              setRemoteSpeakingMap(nextRemoteSpeaking);
            }
          }, 180);
        } catch {
          // Speaking indicator is optional enhancement if AudioContext blocks
        }
      }

      const supabase = createClient();
      if (pendingChannelCleanupRef.current) {
        await pendingChannelCleanupRef.current;
      }

      const staleVoiceChannel = supabase
        .getChannels()
        .find((ch) => ch.topic === `realtime:voice:${sessionId}`);
      if (staleVoiceChannel) {
        await supabase.removeChannel(staleVoiceChannel);
      }

      const { data: authData } = await supabase.auth.getSession();
      if (authData.session?.access_token) {
        await supabase.realtime.setAuth(authData.session.access_token);
      }

      if (attemptId !== joinAttemptRef.current) {
        teardownVoiceResources();
        return;
      }

      const voiceChannel = supabase.channel(`voice:${sessionId}`, {
        config: {
          presence: { key: currentUserId },
        },
      });
      voiceChannelRef.current = voiceChannel;

      const handlePresenceUpdate = () => {
        if (attemptId !== joinAttemptRef.current) return;
        const members = parsePresenceMembers(voiceChannel);
        setVoiceParticipants(members);
        reconcilePeerConnections(members);
      };

      voiceChannel.on("presence", { event: "sync" }, handlePresenceUpdate);
      voiceChannel.on("presence", { event: "join" }, handlePresenceUpdate);
      voiceChannel.on("presence", { event: "leave" }, handlePresenceUpdate);

      const channelSubscribedPromise = new Promise<void>((resolve, reject) => {
        voiceChannel.subscribe((status, err) => {
          if (attemptId !== joinAttemptRef.current) {
            resolve();
            return;
          }
          if (status === "SUBSCRIBED") {
            resolve();
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            reject(
              err ?? new Error(`Voice channel failed (${status}).`)
            );
          }
        });
      });

      const [myPeerId] = await Promise.all([
        peerOpenPromise,
        channelSubscribedPromise,
      ]);

      if (attemptId !== joinAttemptRef.current) {
        teardownVoiceResources();
        return;
      }

      localPeerIdRef.current = myPeerId;
      setLocalPeerId(myPeerId);
      setIsConnecting(false);
      setIsJoined(true);

      // Broadcast Presence only AFTER PeerJS peer.on("open") resolves a valid myPeerId
      await voiceChannel.track({
        user_id: currentUserId,
        name: currentUserName,
        avatar_url: currentUserAvatarUrl,
        peer_id: myPeerId,
        muted: isMutedRef.current,
      });

      const currentMembers = parsePresenceMembers(voiceChannel);
      if (currentMembers.length > 0) {
        setVoiceParticipants(currentMembers);
        reconcilePeerConnections(currentMembers);
      }
    } catch (err) {
      handleLeaveVoice();
      if (err instanceof DOMException && err.name === "NotAllowedError") {
        setVoiceError(
          "Microphone permission denied. Allow mic access in your browser to join voice."
        );
      } else {
        setVoiceError(
          err instanceof Error ? err.message : "Could not connect to voice."
        );
      }
    }
  }

  function handleToggleMute() {
    const stream = localStreamRef.current;
    if (!stream || !isJoined || !localPeerIdRef.current) return;

    const nextMuted = !isMuted;
    isMutedRef.current = nextMuted;
    stream.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });

    if (nextMuted) {
      setIsSpeakingLocal(false);
    }
    setIsMuted(nextMuted);

    const voiceChannel = voiceChannelRef.current;
    if (voiceChannel) {
      void voiceChannel.track({
        user_id: currentUserId,
        name: currentUserName,
        avatar_url: currentUserAvatarUrl,
        peer_id: localPeerIdRef.current,
        muted: nextMuted,
      });
    }
  }

  const effectiveJoined = isJoined && !disabled;
  const effectiveConnecting = isConnecting && !disabled;

  const displayParticipants: VoicePresenceMember[] =
    effectiveJoined &&
    localPeerId &&
    !voiceParticipants.some((member) => member.user_id === currentUserId)
      ? [
          {
            user_id: currentUserId,
            name: currentUserName,
            avatar_url: currentUserAvatarUrl,
            peer_id: localPeerId,
            muted: isMuted,
          },
          ...voiceParticipants,
        ]
      : voiceParticipants;

  return (
    <footer
      data-testid="voice-call-bar"
      className="flex min-h-10 shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-1.5 text-xs sm:px-5"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2.5">
        <div className="flex items-center gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              effectiveJoined
                ? "bg-[var(--signal-emerald)]"
                : displayParticipants.length > 0
                  ? "bg-[var(--signal-amber)]"
                  : "bg-[var(--ink-muted)]"
            }`}
          />
          <span className="font-medium text-[var(--ink-primary)]">Voice Channel</span>
          <span className="text-[11px] text-[var(--ink-muted)]">Audio-only</span>
        </div>

        {displayParticipants.length > 0 ? (
          <ul className="flex flex-wrap items-center gap-2">
            {displayParticipants.map((member) => {
              const isSelf = member.user_id === currentUserId;
              const muted = isSelf ? isMuted : member.muted;
              const speaking = isSelf
                ? isSpeakingLocal && !muted
                : Boolean(remoteSpeakingMap[member.peer_id]);
              const connStatus = isSelf
                ? null
                : peerStatuses[member.peer_id] ?? "connecting";

              return (
                <li
                  key={member.peer_id}
                  className="flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] py-0.5 pl-1 pr-2.5"
                >
                  {member.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={member.avatar_url}
                      alt={member.name}
                      className={`h-5 w-5 rounded-full object-cover transition duration-150 ${
                        speaking
                          ? "ring-2 ring-[var(--signal-emerald)] ring-offset-1 ring-offset-[var(--bg-canvas)]"
                          : ""
                      }`}
                    />
                  ) : (
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[10px] font-semibold uppercase text-[var(--ink-primary)] ring-1 ring-[var(--border-hairline)] transition duration-150 ${
                        speaking
                          ? "ring-2 ring-[var(--signal-emerald)] ring-offset-1 ring-offset-[var(--bg-canvas)]"
                          : ""
                      }`}
                    >
                      {(member.name || "U").charAt(0)}
                    </span>
                  )}

                  <span className="max-w-[110px] truncate text-[11px] text-[var(--ink-primary)]">
                    {member.name}
                    {isSelf ? " (you)" : ""}
                  </span>

                  {connStatus === "connected" ? (
                    <span className="rounded border border-[#10B981]/30 bg-[#10B981]/10 px-1.5 py-0.2 font-mono text-[10px] font-medium text-[var(--signal-emerald)]">
                      Connected
                    </span>
                  ) : connStatus === "connecting" ? (
                    <span className="rounded border border-[#F59E0B]/30 bg-[#F59E0B]/10 px-1.5 py-0.2 font-mono text-[10px] font-medium text-[var(--signal-amber)]">
                      Connecting
                    </span>
                  ) : null}

                  {muted ? (
                    <span className="rounded border border-[#F43F5E]/30 bg-[#F43F5E]/10 px-1.5 font-mono text-[10px] font-medium text-[var(--signal-crimson)]">
                      Muted
                    </span>
                  ) : speaking ? (
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--signal-emerald)]" />
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <span className="text-[11px] text-[var(--ink-muted)]">
            No one in voice yet. Join for audio-only pairing.
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {voiceError ? (
          <span
            role="alert"
            className="max-w-xs truncate rounded-md border border-[#F43F5E]/30 bg-[#F43F5E]/10 px-2.5 py-1 text-[11px] text-[var(--signal-crimson)]"
            title={voiceError}
          >
            {voiceError}
          </span>
        ) : null}

        {effectiveJoined ? (
          <>
            <button
              type="button"
              onClick={handleToggleMute}
              className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40 active:scale-[0.99] ${
                isMuted
                  ? "border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[var(--signal-amber)] hover:bg-[#F59E0B]/20"
                  : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--border-hairline)]"
              }`}
            >
              {isMuted ? <MicOffIcon size={14} /> : <MicIcon size={14} />}
              <span>{isMuted ? "Unmute Mic" : "Mute Mic"}</span>
            </button>
            <button
              type="button"
              onClick={handleLeaveVoice}
              className="wb-btn-danger h-7 px-2.5 text-xs"
            >
              <PhoneOffIcon size={14} />
              <span>Leave Voice</span>
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => void handleJoinVoice()}
            disabled={disabled || effectiveConnecting}
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-[#10B981]/40 bg-[#10B981]/15 px-2.5 text-xs font-medium text-[var(--signal-emerald)] transition duration-150 hover:bg-[#10B981]/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {effectiveConnecting ? (
              <LoaderCircleIcon size={14} className="animate-spin" />
            ) : (
              <PhoneIcon size={14} />
            )}
            <span>{effectiveConnecting ? "Connecting..." : "Join Voice"}</span>
          </button>
        )}
      </div>

      {remoteFeeds.map((feed) => (
        <RemoteAudioElement key={feed.peerId} stream={feed.stream} />
      ))}
    </footer>
  );
}
