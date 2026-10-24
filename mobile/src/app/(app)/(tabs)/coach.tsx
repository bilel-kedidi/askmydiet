import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, TextInput, View } from "react-native";

import { sendCoachMessage } from "@/api/coach";
import { ApiError } from "@/api/client";
import { useCoachConversation, useDecideProposal } from "@/api/hooks";
import type { CoachMessage, ToolEvent } from "@/api/types";
import { errorMessage } from "@/lib/forms";
import { Button, QueryState, Text, spacing, useTheme } from "@/ui";
import { ProposalCard } from "@/ui/ProposalCard";

type Pending = { user: string; assistant: string; tools: ToolEvent[] };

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

  const rows = useMemo(() => {
    const saved: CoachMessage[] = convo.data?.data ?? [];
    return [...saved].reverse(); // inverted list: newest first
  }, [convo.data]);

  const send = async () => {
    const text = input.trim();
    if (!text || pending) return;
    setInput("");
    setError(null);
    setUpgrade(false);
    setPending({ user: text, assistant: "", tools: [] });
    abort.current = new AbortController();
    try {
      await sendCoachMessage(text, {
        signal: abort.current.signal,
        onDelta: (d) => setPending((p) => p && { ...p, assistant: p.assistant + d }),
        onTool: (e) => setPending((p) => p && { ...p, tools: [...p.tools, e] }),
      });
    } catch (e) {
      const limited = e instanceof ApiError && e.code === "rate_limited";
      setUpgrade(e instanceof ApiError && e.upgradeRequired);
      setError(limited ? "You've reached today's coach limit." : errorMessage(e));
    } finally {
      // The server saved everything it could; reload it, plus data the coach may have logged.
      await qc.invalidateQueries();
      setPending(null);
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
                <Bubble role="user"><Text style={{ color: t.onPrimary }}>{pending.user}</Text></Bubble>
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
            <Bubble role={item.role}>
              <Text style={item.role === "user" ? { color: t.onPrimary } : undefined}>{item.content}</Text>
            </Bubble>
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
