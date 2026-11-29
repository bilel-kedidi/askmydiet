import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import { Alert, Animated, FlatList, Image, Pressable, StyleSheet, TextInput, View } from "react-native";

import { pollCoachReply, sendCoachMessage } from "@/api/coach";
import { refreshAfterCoachReply } from "@/api/coachRefresh";
import { ApiError } from "@/api/client";
import { keys, useCoachConversation, useDecideProposal, useNewCoachChat, useSubscription } from "@/api/hooks";
import type { CoachMessage, ToolEvent } from "@/api/types";
import { errorMessage } from "@/lib/forms";
import { pickMealPhoto } from "@/lib/photo";
import { coachMeter } from "@/lib/plan";
import { useSmoothText } from "@/lib/useSmoothText";
import { AuthImage } from "@/ui/AuthImage";
import { Button, QueryState, Text, spacing, useKeyboardPadding, useTheme } from "@/ui";
import { CoachHistory } from "@/ui/CoachHistory";
import { LimitCard } from "@/ui/LimitCard";
import { Markdown } from "@/ui/Markdown";
import { ProposalCard } from "@/ui/ProposalCard";
import { RecipeCard } from "@/ui/RecipeCard";

// `user` is null when we are resuming a reply that was already in flight (its user message is in the saved list).
type Pending = { user: string | null; photo?: string | null; assistant: string; tools: ToolEvent[] };

function Bubble({ role, children }: { role: "user" | "assistant"; children: React.ReactNode }) {
  const t = useTheme();
  const mine = role === "user";
  return (
    <View style={{ alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "85%", backgroundColor: mine ? t.primary : t.card, borderColor: t.border, borderWidth: mine ? 0 : 1, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14 }}>
      {children}
    </View>
  );
}

// Three dots that pulse in turn while the coach has not written anything yet.
function TypingDots() {
  const t = useTheme();
  const dots = useRef([0, 1, 2].map(() => new Animated.Value(0.3))).current;
  useEffect(() => {
    const loops = dots.map((v, i) =>
      Animated.loop(Animated.sequence([
        Animated.delay(i * 160),
        Animated.timing(v, { toValue: 1, duration: 300, useNativeDriver: true }),
        Animated.timing(v, { toValue: 0.3, duration: 300, useNativeDriver: true }),
        Animated.delay((2 - i) * 160),
      ])),
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [dots]);
  return (
    <View accessibilityRole="progressbar" style={{ flexDirection: "row", gap: 5, paddingVertical: 6 }}>
      {dots.map((v, i) => <Animated.View key={i} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: t.muted, opacity: v }} />)}
    </View>
  );
}

// The reply being written: text flows in smoothly between polls.
function StreamingText({ text }: { text: string }) {
  const shown = useSmoothText(text);
  return shown ? <Markdown>{shown}</Markdown> : <TypingDots />;
}

export default function Coach() {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const qc = useQueryClient();
  // null = the current (newest) chat; an id = a past chat opened from the history list.
  const [chatId, setChatId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const convo = useCoachConversation(chatId);
  const newChat = useNewCoachChat();
  const decide = useDecideProposal();
  const [input, setInput] = useState("");
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [limit, setLimit] = useState<{ reason: string; retryAfter?: number; upgrade: boolean } | null>(null);
  const sub = useSubscription().data;
  const meter = sub ? coachMeter(sub) : null;
  // The card also shows when the app is reopened after the limit was already used up, before the user tries again.
  const limitCard = limit && limit.reason !== "burst" ? limit : meter?.reached ? { reason: "daily_messages", retryAfter: undefined, upgrade: !sub!.premium } : null;
  const abort = useRef<AbortController | null>(null);
  const keyboard = useKeyboardPadding();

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
      let final: CoachMessage | null = null;
      try {
        final = await pollCoachReply(replyId, {
          signal: abort.current.signal,
          onUpdate: (m) => setPending((p) => p && { ...p, assistant: m.content, tools: m.tool_events }),
        });
        if (final.status === "failed") setError(tr("forms.coach.couldntAnswer"));
      } catch (e) {
        if (!(e instanceof ApiError && e.code === "aborted")) setError(errorMessage(e));
      } finally {
        // Reload the saved reply, plus whatever the coach may have changed.
        await refreshAfterCoachReply(qc, final);
        setPending(null);
      }
    },
    [qc, tr],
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

  const attach = async (source: "camera" | "library") => {
    setError(null);
    try {
      const r = await pickMealPhoto(source);
      if (!r) return;
      if ("error" in r) return setError(r.error);
      setPhotoUri(r.uri);
    } catch {
      setError(tr("forms.addMeal.photoFail"));
    }
  };

  const chooseAttachment = () =>
    Alert.alert(tr("forms.coach.attach"), undefined, [
      { text: tr("forms.addMeal.takePhoto"), onPress: () => void attach("camera") },
      { text: tr("forms.addMeal.choosePhoto"), onPress: () => void attach("library") },
      { text: tr("screens.cancel"), style: "cancel" },
    ]);

  const send = async (retryText?: string) => {
    const text = (retryText ?? input).trim();
    const photo = retryText === undefined ? photoUri : null;
    if ((!text && !photo) || pending) return;
    if (retryText === undefined) {
      setInput("");
      setPhotoUri(null);
    }
    setError(null);
    setLimit(null);
    setPending({ user: text, photo, assistant: "", tools: [] });
    try {
      const { reply } = await sendCoachMessage(text, chatId, photo);
      await follow(reply.id);
    } catch (e) {
      // Not accepted by the server: nothing was saved, so give the text back to the user.
      setInput(text);
      setPhotoUri(photo);
      setPending(null);
      const hit = e instanceof ApiError ? e.limit : null;
      setLimit(hit);
      void qc.invalidateQueries({ queryKey: keys.subscription });
      if (hit) setError(hit.reason === "burst" ? tr("forms.limit.burst") : null);
      else if (e instanceof ApiError && e.code === "reply_in_progress") setError(tr("apiErrors.reply_in_progress"));
      else setError(errorMessage(e));
    }
  };

  const startNewChat = () => {
    if (pending || newChat.isPending) return;
    setError(null);
    setLimit(null);
    newChat.mutate(undefined, { onSuccess: () => setChatId(null), onError: (e) => setError(errorMessage(e)) });
  };

  // The newest message the user sent, so a failed reply can be asked again without retyping it.
  const lastUserText = rows.find((m) => m.role === "user")?.content ?? null;
  const retry = () => {
    if (lastUserText) void send(lastUserText);
  };
  const retryButton = lastUserText && !pending ? (
    <Pressable accessibilityRole="button" onPress={retry} hitSlop={8} style={{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: t.danger }}>
      <Ionicons name="refresh" size={16} color={t.danger as string} />
      <Text style={{ color: t.danger, fontWeight: "600" }}>{tr("common.retry")}</Text>
    </Pressable>
  ) : null;

  const busy = !!pending || newChat.isPending;
  // A new chat is the newest one, so it is shown as the current chat (chatId null).
  const barButton = (icon: "time-outline" | "create-outline", label: string, onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={busy} onPress={onPress} hitSlop={10}
      style={{ alignItems: "center", justifyContent: "center", opacity: busy ? 0.4 : 1 }}>
      <Ionicons name={icon} size={24} color={t.primary} />
    </Pressable>
  );

  return (
    <View ref={keyboard.ref} collapsable={false} style={{ flex: 1, backgroundColor: t.bg, paddingBottom: keyboard.padding }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: t.border, backgroundColor: t.card }}>
        {barButton("time-outline", tr("coachChats.history"), () => setHistoryOpen(true))}
        {barButton("create-outline", tr("coachChats.newChat"), startNewChat)}
      </View>
      <CoachHistory
        visible={historyOpen}
        activeId={chatId}
        onClose={() => setHistoryOpen(false)}
        onOpen={(chat) => { setError(null); setLimit(null); setChatId(chat.current ? null : chat.id); setHistoryOpen(false); }}
        onDeleted={(id) => { if (id === chatId) setChatId(null); }}
      />
      {convo.data?.safety_mode ? (
        <View style={{ padding: spacing.md, backgroundColor: t.card, borderBottomWidth: 1, borderBottomColor: t.border }}>
          <Text variant="caption">{tr("forms.coach.gentle")}</Text>
        </View>
      ) : null}

      <View style={{ flex: 1 }}>
        <FlatList
          inverted
          data={rows}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
          ListHeaderComponent={
            <View style={{ gap: spacing.md }}>
              {error ? <View style={{ gap: spacing.sm }}><Text variant="caption" style={{ color: t.danger }}>{error}</Text>{retryButton}</View> : null}
              {limitCard ? <LimitCard kind="coach" upgrade={limitCard.upgrade} retryAfter={limitCard.retryAfter} premiumLimit={sub?.premium_limits.coach_messages_per_day} /> : null}
              {pending ? (
                <>
                  {pending.user !== null ? (
                    <Bubble role="user">
                      {pending.photo ? <Image source={{ uri: pending.photo }} accessibilityLabel={tr("forms.coach.yourPhoto")} accessibilityIgnoresInvertColors style={{ width: 200, height: 200, borderRadius: 12, marginBottom: pending.user ? 8 : 0 }} /> : null}
                      {pending.user ? <Text style={{ color: t.onPrimary }}>{pending.user}</Text> : null}
                    </Bubble>
                  ) : null}
                  {pending.tools.map((e, i) => <Text key={i} variant="caption" style={{ alignSelf: "flex-start" }}>✓ {e.summary}</Text>)}
                  <Bubble role="assistant"><StreamingText text={pending.assistant} /></Bubble>
                </>
              ) : null}
            </View>
          }
          renderItem={({ item, index }) => (
            <View style={{ gap: spacing.sm }}>
              {item.proposals.map((p) => (
                <ProposalCard key={p.id} proposal={p} busy={decide.isPending && decide.variables?.id === p.id} onDecide={(decision) => decide.mutate({ id: p.id, decision })} />
              ))}
              {item.recipes.map((r) => <RecipeCard key={r.id} recipe={r} />)}
              {item.tool_events.filter((e) => e.name !== "save_recipe").map((e, i) => <Text key={i} variant="caption" style={{ alignSelf: "flex-start" }}>✓ {e.summary}</Text>)}
              {item.status === "failed" && !item.content ? (
                <>
                  <Text variant="caption" style={{ color: t.danger, alignSelf: "flex-start" }}>{tr("forms.coach.failedItem")}</Text>
                  {index === 0 && !error ? retryButton : null}
                </>
              ) : (
                <>
                  <Bubble role={item.role}>
                    {item.photo_path ? <AuthImage path={item.photo_path} style={{ width: 200, height: 200, borderRadius: 12, marginBottom: item.content === "📷" ? 0 : 8 }} /> : null}
                    {item.photo_path && item.content === "📷" ? null : <Markdown color={item.role === "user" ? t.onPrimary : undefined}>{item.content}</Markdown>}
                  </Bubble>
                  {item.status === "failed" ? <Text variant="caption" style={{ color: t.danger, alignSelf: "flex-start" }}>{tr("forms.coach.interrupted")}</Text> : null}
                  {item.status === "failed" && index === 0 && !error ? retryButton : null}
                </>
              )}
            </View>
          )}
        />
        {/* Drawn over the list, not as its empty component: an inverted list flips its empty slot differently across React Native versions. */}
        {rows.length === 0 && !pending ? (
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center", padding: spacing.xl }]}>
            {convo.isPending ? <QueryState loading /> : null}
            {convo.data ? <Text muted style={{ textAlign: "center" }}>{tr("forms.coach.empty")}</Text> : null}
          </View>
        ) : null}
      </View>

      {meter && sub && !sub.premium && !meter.reached ? (
        <Text variant="caption" style={{ textAlign: "center", paddingVertical: spacing.xs, backgroundColor: t.card }}>{tr("forms.limit.messagesLeft", { left: meter.left })}</Text>
      ) : null}
      {photoUri ? (
        <View style={{ flexDirection: "row", paddingHorizontal: spacing.md, paddingTop: spacing.sm, backgroundColor: t.card }}>
          <View>
            <Image source={{ uri: photoUri }} accessibilityLabel={tr("forms.coach.yourPhoto")} accessibilityIgnoresInvertColors style={{ width: 72, height: 72, borderRadius: 10 }} />
            <Pressable accessibilityRole="button" accessibilityLabel={tr("forms.coach.removePhoto")} onPress={() => setPhotoUri(null)} hitSlop={8}
              style={{ position: "absolute", top: -8, right: -8, backgroundColor: t.card, borderRadius: 12 }}>
              <Ionicons name="close-circle" size={24} color={t.muted as string} />
            </Pressable>
          </View>
        </View>
      ) : null}
      <View style={{ flexDirection: "row", gap: spacing.sm, padding: spacing.md, borderTopWidth: 1, borderTopColor: t.border, backgroundColor: t.card, alignItems: "flex-end" }}>
        <Pressable accessibilityRole="button" accessibilityLabel={tr("forms.coach.attach")} disabled={!!pending} onPress={chooseAttachment} hitSlop={8}
          style={{ height: 44, justifyContent: "center", opacity: pending ? 0.4 : 1 }}>
          <Ionicons name="camera-outline" size={26} color={t.primary as string} />
        </Pressable>
        <TextInput
          accessibilityLabel={tr("forms.coach.message")}
          value={input}
          onChangeText={setInput}
          placeholder={tr("forms.coach.placeholder")}
          placeholderTextColor={t.muted}
          multiline
          maxLength={2000}
          style={{ flex: 1, maxHeight: 120, color: t.text, backgroundColor: t.bg, borderColor: t.border, borderWidth: 1, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, fontSize: 16 }}
        />
        <View style={{ width: 80 }}>
          <Button title={tr("forms.coach.send")} onPress={() => void send()} disabled={(!input.trim() && !photoUri) || !!pending} />
        </View>
      </View>
    </View>
  );
}
