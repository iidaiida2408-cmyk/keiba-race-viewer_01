import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  StyleSheet,
  TextInput,
  Platform,
} from "react-native";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "@react-navigation/native";

import { ScreenContainer } from "@/components/screen-container";
import { trpc } from "@/lib/trpc";
import { useColors } from "@/hooks/use-colors";
import type { KaisaiInfo, RaceListItem } from "@/shared/types";

// =============================================
// 日付ユーティリティ
// =============================================

function formatDateLabel(dateStr: string): string {
  const d = new Date(
    parseInt(dateStr.substring(0, 4)),
    parseInt(dateStr.substring(4, 6)) - 1,
    parseInt(dateStr.substring(6, 8))
  );
  const days = ["日", "月", "火", "水", "木", "金", "土"];
  return `${d.getMonth() + 1}月${d.getDate()}日(${days[d.getDay()]})`;
}

function getRecentDates(): string[] {
  const dates: string[] = [];
  const today = new Date();
  for (let i = 0; i < 7; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    dates.push(`${y}${m}${day}`);
  }
  return dates;
}

function todayStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}${m}${day}`;
}

// =============================================
// 馬場アイコン
// =============================================

function SurfaceBadge({ surface }: { surface: string }) {
  const colors = useColors();
  const isTurf = surface === "芝";
  const isDirt = surface === "ダート";
  const bg = isTurf ? colors.primary : isDirt ? colors.accent : colors.muted;
  const label = isTurf ? "芝" : isDirt ? "ダ" : surface.substring(0, 1);
  return (
    <View style={[styles.surfaceBadge, { backgroundColor: bg }]}>
      <Text style={[styles.surfaceBadgeText, { color: "#fff" }]}>{label}</Text>
    </View>
  );
}

// =============================================
// レースカード
// =============================================

function RaceCard({
  race,
  onPress,
}: {
  race: RaceListItem;
  onPress: () => void;
}) {
  const colors = useColors();
  return (
    <TouchableOpacity
      style={[styles.raceCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
      onPress={onPress}
      activeOpacity={0.75}
    >
      <View style={styles.raceCardLeft}>
        <View style={[styles.raceNumberBadge, { backgroundColor: colors.primary }]}>
          <Text style={styles.raceNumberText}>{race.raceNumber}R</Text>
        </View>
        <View style={styles.raceCardInfo}>
          <Text style={[styles.raceName, { color: colors.foreground }]} numberOfLines={1}>
            {race.raceName || `${race.raceNumber}R`}
          </Text>
          <View style={styles.raceMetaRow}>
            {race.surface ? <SurfaceBadge surface={race.surface} /> : null}
            <Text style={[styles.raceMeta, { color: colors.muted }]}>
              {race.distance}
              {race.numHorses ? ` / ${race.numHorses}頭` : ""}
            </Text>
          </View>
        </View>
      </View>
      <View style={styles.raceCardRight}>
        {race.startTime ? (
          <Text style={[styles.startTime, { color: colors.muted }]}>{race.startTime}</Text>
        ) : null}
        <Text style={[styles.chevron, { color: colors.muted }]}>›</Text>
      </View>
    </TouchableOpacity>
  );
}

// =============================================
// メイン画面
// =============================================

export default function HomeScreen() {
  const colors = useColors();
  const router = useRouter();

  const [selectedDate, setSelectedDate] = useState(todayStr());
  const [customDate, setCustomDate] = useState("");
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [recentHistory, setRecentHistory] = useState<
    { raceId: string; raceName: string; date: string; venue: string }[]
  >([]);

  const recentDates = getRecentDates();

  // 履歴を読み込む
  useFocusEffect(
    useCallback(() => {
      AsyncStorage.getItem("race_history").then((val) => {
        if (val) {
          try {
            setRecentHistory(JSON.parse(val).slice(0, 5));
          } catch {}
        }
      });
    }, [])
  );

  const { data: kaisaiList, isLoading, error, refetch } = trpc.keiba.getRaceList.useQuery(
    { kaisaiDate: selectedDate },
    { retry: 1 }
  );

  function handleDateSelect(date: string) {
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedDate(date);
    setShowCustomInput(false);
  }

  function handleCustomDateSubmit() {
    const d = customDate.replace(/\D/g, "");
    if (d.length === 8) {
      handleDateSelect(d);
    }
  }

  function handleRacePress(race: RaceListItem, kaisai: KaisaiInfo) {
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({
      pathname: "/shutuba/[raceId]",
      params: {
        raceId: race.raceId,
        raceName: race.raceName,
        venue: kaisai.venueName,
        date: selectedDate,
      },
    });
  }

  function handleHistoryPress(item: { raceId: string; raceName: string; date: string; venue: string }) {
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({
      pathname: "/shutuba/[raceId]",
      params: {
        raceId: item.raceId,
        raceName: item.raceName,
        venue: item.venue,
        date: item.date,
      },
    });
  }

  // FlatList用データ
  type ListItem =
    | { type: "dateSelector" }
    | { type: "kaisaiHeader"; kaisai: KaisaiInfo }
    | { type: "race"; race: RaceListItem; kaisai: KaisaiInfo }
    | { type: "loading" }
    | { type: "error"; message: string }
    | { type: "empty" }
    | { type: "historyHeader" }
    | { type: "historyItem"; item: { raceId: string; raceName: string; date: string; venue: string } };

  const listData: ListItem[] = [{ type: "dateSelector" }];

  if (recentHistory.length > 0 && !isLoading && !kaisaiList?.length) {
    listData.push({ type: "historyHeader" });
    recentHistory.forEach((item) => listData.push({ type: "historyItem", item }));
  }

  if (isLoading) {
    listData.push({ type: "loading" });
  } else if (error) {
    listData.push({ type: "error", message: "レース情報の取得に失敗しました" });
  } else if (!kaisaiList || kaisaiList.length === 0) {
    listData.push({ type: "empty" });
  } else {
    kaisaiList.forEach((kaisai) => {
      listData.push({ type: "kaisaiHeader", kaisai });
      kaisai.races.forEach((race) => {
        listData.push({ type: "race", race, kaisai });
      });
    });
  }

  const renderItem = ({ item }: { item: ListItem }) => {
    if (item.type === "dateSelector") {
      return (
        <View style={styles.dateSelectorContainer}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>開催日を選択</Text>
          <FlatList
            horizontal
            showsHorizontalScrollIndicator={false}
            data={recentDates}
            keyExtractor={(d) => d}
            contentContainerStyle={styles.dateList}
            renderItem={({ item: date }) => (
              <TouchableOpacity
                style={[
                  styles.dateChip,
                  {
                    backgroundColor: date === selectedDate ? colors.primary : colors.surface,
                    borderColor: date === selectedDate ? colors.primary : colors.border,
                  },
                ]}
                onPress={() => handleDateSelect(date)}
                activeOpacity={0.75}
              >
                <Text
                  style={[
                    styles.dateChipText,
                    { color: date === selectedDate ? "#fff" : colors.foreground },
                  ]}
                >
                  {formatDateLabel(date)}
                </Text>
              </TouchableOpacity>
            )}
          />
          <TouchableOpacity
            style={styles.customDateToggle}
            onPress={() => setShowCustomInput((v) => !v)}
            activeOpacity={0.75}
          >
            <Text style={[styles.customDateToggleText, { color: colors.primary }]}>
              {showCustomInput ? "▲ 日付入力を閉じる" : "▼ 日付を直接入力 (YYYYMMDD)"}
            </Text>
          </TouchableOpacity>
          {showCustomInput && (
            <View style={styles.customDateRow}>
              <TextInput
                style={[
                  styles.customDateInput,
                  {
                    color: colors.foreground,
                    borderColor: colors.border,
                    backgroundColor: colors.surface,
                  },
                ]}
                placeholder="例: 20260628"
                placeholderTextColor={colors.muted}
                value={customDate}
                onChangeText={setCustomDate}
                keyboardType="numeric"
                maxLength={8}
                returnKeyType="done"
                onSubmitEditing={handleCustomDateSubmit}
              />
              <TouchableOpacity
                style={[styles.customDateBtn, { backgroundColor: colors.primary }]}
                onPress={handleCustomDateSubmit}
                activeOpacity={0.8}
              >
                <Text style={styles.customDateBtnText}>検索</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      );
    }

    if (item.type === "kaisaiHeader") {
      return (
        <View style={[styles.kaisaiHeader, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.kaisaiTitle, { color: colors.primary }]}>{item.kaisai.kaisaiName}</Text>
        </View>
      );
    }

    if (item.type === "race") {
      return (
        <RaceCard
          race={item.race}
          onPress={() => handleRacePress(item.race, item.kaisai)}
        />
      );
    }

    if (item.type === "loading") {
      return (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.loadingText, { color: colors.muted }]}>レース情報を取得中...</Text>
        </View>
      );
    }

    if (item.type === "error") {
      return (
        <View style={styles.centerContainer}>
          <Text style={[styles.errorText, { color: colors.error }]}>{item.message}</Text>
          <TouchableOpacity
            style={[styles.retryBtn, { backgroundColor: colors.primary }]}
            onPress={() => refetch()}
            activeOpacity={0.8}
          >
            <Text style={styles.retryBtnText}>再試行</Text>
          </TouchableOpacity>
        </View>
      );
    }

    if (item.type === "empty") {
      return (
        <View style={styles.centerContainer}>
          <Text style={[styles.emptyText, { color: colors.muted }]}>
            この日の開催情報がありません
          </Text>
        </View>
      );
    }

    if (item.type === "historyHeader") {
      return (
        <Text style={[styles.sectionTitle, { color: colors.foreground, marginHorizontal: 16, marginTop: 8 }]}>
          最近見たレース
        </Text>
      );
    }

    if (item.type === "historyItem") {
      return (
        <TouchableOpacity
          style={[styles.historyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
          onPress={() => handleHistoryPress(item.item)}
          activeOpacity={0.75}
        >
          <Text style={[styles.historyName, { color: colors.foreground }]} numberOfLines={1}>
            {item.item.raceName}
          </Text>
          <Text style={[styles.historyMeta, { color: colors.muted }]}>
            {item.item.venue} / {formatDateLabel(item.item.date)}
          </Text>
        </TouchableOpacity>
      );
    }

    return null;
  };

  return (
    <ScreenContainer>
      {/* ヘッダー */}
      <View style={[styles.header, { backgroundColor: colors.primary }]}>
        <Text style={styles.headerTitle}>🏇 競馬出走表</Text>
        <Text style={styles.headerSub}>netkeiba</Text>
      </View>

      <FlatList
        data={listData}
        keyExtractor={(item, idx) => {
          if (item.type === "race") return `race-${item.race.raceId}`;
          if (item.type === "kaisaiHeader") return `kaisai-${item.kaisai.venueCode}`;
          if (item.type === "historyItem") return `hist-${item.item.raceId}`;
          return `${item.type}-${idx}`;
        }}
        renderItem={renderItem}
        contentContainerStyle={[styles.listContent, { backgroundColor: colors.background }]}
        style={{ backgroundColor: colors.background }}
        showsVerticalScrollIndicator={false}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#fff",
    letterSpacing: 0.5,
  },
  headerSub: {
    fontSize: 12,
    color: "rgba(255,255,255,0.7)",
  },
  listContent: {
    paddingBottom: 32,
  },
  dateSelectorContainer: {
    paddingTop: 16,
    paddingBottom: 8,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: "600",
    letterSpacing: 0.5,
    marginBottom: 10,
    paddingHorizontal: 16,
  },
  dateList: {
    paddingHorizontal: 16,
    gap: 8,
  },
  dateChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    marginRight: 8,
  },
  dateChipText: {
    fontSize: 13,
    fontWeight: "600",
  },
  customDateToggle: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 4,
  },
  customDateToggleText: {
    fontSize: 12,
  },
  customDateRow: {
    flexDirection: "row",
    paddingHorizontal: 16,
    paddingTop: 8,
    gap: 8,
  },
  customDateInput: {
    flex: 1,
    height: 40,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 15,
  },
  customDateBtn: {
    paddingHorizontal: 16,
    height: 40,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  customDateBtnText: {
    color: "#fff",
    fontWeight: "600",
    fontSize: 14,
  },
  kaisaiHeader: {
    marginHorizontal: 16,
    marginTop: 16,
    marginBottom: 4,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  kaisaiTitle: {
    fontSize: 14,
    fontWeight: "700",
    letterSpacing: 0.3,
  },
  raceCard: {
    marginHorizontal: 16,
    marginVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  raceCardLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  raceNumberBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  raceNumberText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "700",
  },
  raceCardInfo: {
    flex: 1,
  },
  raceName: {
    fontSize: 15,
    fontWeight: "600",
    marginBottom: 4,
  },
  raceMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  surfaceBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  surfaceBadgeText: {
    fontSize: 11,
    fontWeight: "700",
  },
  raceMeta: {
    fontSize: 12,
  },
  raceCardRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  startTime: {
    fontSize: 12,
  },
  chevron: {
    fontSize: 20,
    fontWeight: "300",
  },
  centerContainer: {
    alignItems: "center",
    paddingVertical: 40,
    paddingHorizontal: 24,
    gap: 12,
  },
  loadingText: {
    fontSize: 14,
    marginTop: 8,
  },
  errorText: {
    fontSize: 14,
    textAlign: "center",
  },
  retryBtn: {
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 20,
  },
  retryBtnText: {
    color: "#fff",
    fontWeight: "600",
    fontSize: 14,
  },
  emptyText: {
    fontSize: 14,
    textAlign: "center",
  },
  historyCard: {
    marginHorizontal: 16,
    marginVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  historyName: {
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 2,
  },
  historyMeta: {
    fontSize: 12,
  },
});
