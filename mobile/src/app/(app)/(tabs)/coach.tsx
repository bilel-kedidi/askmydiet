import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, TextInput, View } from "react-native";

import { pollCoachReply, sendCoachMessage } from "@/api/coach";
import { ApiError } from "@/api/client";
import { useCoachConversation, useDecideProposal } from "@/api/hooks";
import type { CoachMessage, ToolEvent } from "@/api/types";
import { errorMessage } from "@/lib/forms";
import { Button, QueryState, Text, spacing, useTheme } from "@/ui";
import { ProposalCard } from "@/ui/ProposalCard";

// `user` is null when we are resuming a reply that was already in flight (its user message is in the saved list).
type Pending = { user: string | null; assistant: string; tools: ToolEvent[] };

function Bubble({ role, children }: { role: "user" | "assistant"; children: React.ReactNode }) {
  const t = useTheme();
  const mine = role === "user";
  return (
    <View style={{ alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "85%", backgroundColor: mine ? t.primary : t.card, borderColor: t.border, borderWidth: mine ? 0 : 1, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14 }}>
      {children}
    </View>
  );
}

export default function Coach() {
  const t = useTheme();
  const qc = useQueryClient();
  const convo = useCoachConversation();
  const decide = useDecideProposal();
  const [input, setInput] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [upgrade, setUpgrade] = useState(false);
  const abort = useRef<AbortController | null>(null);

  // The in-flight reply is shown by `pending`, so its placeholder row is left out of the saved list.
  const rows = useMemo(() => {
    const saved: CoachMessage[] = (convo.data?.data ?? []).filter((m) => m.status !== "streaming");
    return [...saved].reverse(); // inverted list: newest first
  }, [convo.data]);

  // Follows a reply being written by the server until it is complete or failed.
  const follow = useCallback(
    async (replyId: string) => {
      abort.current?.abort();
      abort.current = new AbortController();
      try {
        const final = await pollCoachReply(replyId, {
          signal: abort.current.signal,
          onUpdate: (m) => setPending((p) => p && { ...p, assistant: m.content, tools: m.tool_events }),
        });
        if (final.status === "failed") setError("The coach couldn't answer. Please try sending it again.");
      } catch (e) {
        if (!(e instanceof ApiError && e.code === "aborted")) setError(errorMessage(e));
      } finally {
        // Reload everything: the saved reply, plus data the coach may have logged.
        await qc.invalidateQueries();
        setPending(null);
      }
    },
    [qc],
  );

  // Coming back to the tab (or reopening the app) while the coach is still answering: pick the reply up again.
  useEffect(() => {
    const inFlight = convo.data?.data.find((m) => m.role === "assistant" && m.status === "streaming");
    if (inFlight && !pending) {
      setPending({ user: null, assistant: inFlight.content, tools: inFlight.tool_events });
      void follow(inFlight.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [convo.data]);

  useEffect(() => () => abort.current?.abort(), []);

  const send = async () => {
    const text = input.trim();
    if (!text || pending) return;
    setInput("");
    setError(null);
    setUpgrade(false);
    setPending({ user: text, assistant: "", tools: [] });
    try {
      const { reply } = await sendCoachMessage(text);
      await follow(reply.id);
    } catch (e) {
      // Not accepted by the server: nothing was saved, so give the text back to the user.
      setInput(text);
      setPending(null);
      setUpgrade(e instanceof ApiError && e.upgradeRequired);
      if (e instanceof ApiError && e.code === "rate_limited") setError("You've reached today's coach limit.");
      else if (e instanceof ApiError && e.code === "reply_in_progress") setError("The coach is still answering your last message.");
      else setError(errorMessage(e));
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={90}>
      {convo.data?.safety_mode ? (
        <View style={{ padding: spacing.md, backgroundColor: t.card, borderBottomWidth: 1, borderBottomColor: t.border }}>
          <Text variant="caption">I'm keeping things gentle for now: no numbers or plans. If you're struggling, talking to a doctor or an eating-disorder support service can really help.</Text>
        </View>
      ) : null}

      <FlatList
        inverted
        data={rows}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
        ListHeaderComponent={
          <View style={{ gap: spacing.md }}>
            {error ? <Text variant="caption" style={{ color: t.danger }}>{error}</Text> : null}
            {upgrade ? <Button title="See Premium for more messages" variant="secondary" onPress={() => router.push("/paywall")} /> : null}
            {pending ? (
              <>
                {pending.tools.map((e, i) => <Text key={i} variant="caption" style={{ alignSelf: "flex-start" }}>✓ {e.summary}</Text>)}
                <Bubble role="assistant"><Text>{pending.assistant || "…"}</Text></Bubble>
                {pending.user ? <Bubble role="user"><Text style={{ color: t.onPrimary }}>{pending.user}</Text></Bubble> : null}
              </>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <>
            {convo.isPending ? <QueryState loading /> : null}
            {convo.data && !pending ? (
              <Text muted style={{ textAlign: "center", marginVertical: 40, transform: [{ scaleY: -1 }] }}>
                Say hi! Tell me what you ate, how training went, or ask for help adjusting your plan.
              </Text>
            ) : null}
          </>
        }
        renderItem={({ item }) => (
          <View style={{ gap: spacing.sm }}>
            {item.proposals.map((p) => (
              <ProposalCard key={p.id} proposal={p} busy={decide.isPending && decide.variables?.id === p.id} onDecide={(decision) => decide.mutate({ id: p.id, decision })} />
            ))}
            {item.tool_events.map((e, i) => <Text key={i} variant="caption" style={{ alignSelf: "flex-start" }}>✓ {e.summary}</Text>)}
            {item.status === "failed" && !item.content ? (
              <Text variant="caption" style={{ color: t.danger, alignSelf: "flex-start" }}>The coach couldn't answer that one. Try sending it again.</Text>
            ) : (
              <Bubble role={item.role}>
                <Text style={item.role === "user" ? { color: t.onPrimary } : undefined}>{item.content}</Text>
              </Bubble>
            )}
          </View>
        )}
      />

      <View style={{ flexDirection: "row", gap: spacing.sm, padding: spacing.md, borderTopWidth: 1, borderTopColor: t.border, backgroundColor: t.card, alignItems: "flex-end" }}>
        <TextInput
          accessibilityLabel="Message"
          value={input}
          onChangeText={setInput}
          placeholder="Message your coach"
          placeholderTextColor={t.muted}
          multiline
          maxLength={2000}
          style={{ flex: 1, maxHeight: 120, color: t.text, backgroundColor: t.bg, borderColor: t.border, borderWidth: 1, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, fontSize: 16 }}
        />
        <View style={{ width: 80 }}>
          <Button title="Send" onPress={send} disabled={!input.trim() || !!pending} />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
