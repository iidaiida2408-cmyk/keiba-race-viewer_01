import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Platform,
} from "react-native";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "@react-navigation/native";

import { ScreenContainer } from "@/components/screen-container";
import { useColors } from "@/hooks/use-colors";

interface HistoryItem {
  raceId: string;
  raceName: string;
  date: string;
  venue: string;
}

function formatDateLabel(dateStr: string): string {
  if (!dateStr || dateStr.length < 8) return dateStr;
  const d = new Date(
    parseInt(dateStr.substring(0, 4)),
    parseInt(dateStr.substring(4, 6)) - 1,
    parseInt(dateStr.substring(6, 8))
  );
  const days = ["日", "月", "火", "水", "木", "金", "土"];
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日(${days[d.getDay()]})`;
}

export default function HistoryScreen() {
  const colors = useColors();
  const router = useRouter();
  const [history, setHistory] = useState<HistoryItem[]>([]);

  useFocusEffect(
    useCallback(() => {
      AsyncStorage.getItem("race_history").then((val) => {
        if (val) {
          try {
            setHistory(JSON.parse(val));
          } catch {
            setHistory([]);
          }
        } else {
          setHistory([]);
        }
      });
    }, [])
  );

  function handlePress(item: HistoryItem) {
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

  function handleClear() {
    AsyncStorage.removeItem("race_history");
    setHistory([]);
  }

  return (
    <ScreenContainer>
      {/* ヘッダー */}
      <View style={[styles.header, { backgroundColor: colors.primary }]}>
        <Text style={styles.headerTitle}>閲覧履歴</Text>
        {history.length > 0 && (
          <TouchableOpacity onPress={handleClear} activeOpacity={0.7}>
            <Text style={styles.clearBtn}>クリア</Text>
          </TouchableOpacity>
        )}
      </View>

      {history.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={[styles.emptyIcon, { color: colors.muted }]}>🏇</Text>
          <Text style={[styles.emptyText, { color: colors.muted }]}>
            まだ閲覧履歴がありません
          </Text>
          <Text style={[styles.emptySubText, { color: colors.muted }]}>
            レース検索タブからレースを選択すると{"\n"}ここに履歴が表示されます
          </Text>
        </View>
      ) : (
        <FlatList
          data={history}
          keyExtractor={(item) => item.raceId}
          contentContainerStyle={[styles.listContent, { backgroundColor: colors.background }]}
          style={{ backgroundColor: colors.background }}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.historyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
              onPress={() => handlePress(item)}
              activeOpacity={0.75}
            >
              <View style={styles.historyCardLeft}>
                <Text style={[styles.historyRaceName, { color: colors.foreground }]} numberOfLines={1}>
                  {item.raceName}
                </Text>
                <Text style={[styles.historyMeta, { color: colors.muted }]}>
                  {item.venue} / {formatDateLabel(item.date)}
                </Text>
                <Text style={[styles.historyRaceId, { color: colors.muted }]}>
                  race_id: {item.raceId}
                </Text>
              </View>
              <Text style={[styles.chevron, { color: colors.muted }]}>›</Text>
            </TouchableOpacity>
          )}
        />
      )}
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
  },
  clearBtn: {
    color: "rgba(255,255,255,0.8)",
    fontSize: 14,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 32,
  },
  emptyIcon: {
    fontSize: 48,
  },
  emptyText: {
    fontSize: 16,
    fontWeight: "600",
  },
  emptySubText: {
    fontSize: 13,
    textAlign: "center",
    lineHeight: 20,
  },
  listContent: {
    padding: 16,
    paddingBottom: 32,
    gap: 8,
  },
  historyCard: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  historyCardLeft: {
    flex: 1,
    marginRight: 8,
  },
  historyRaceName: {
    fontSize: 15,
    fontWeight: "600",
    marginBottom: 4,
  },
  historyMeta: {
    fontSize: 13,
    marginBottom: 2,
  },
  historyRaceId: {
    fontSize: 11,
  },
  chevron: {
    fontSize: 22,
    fontWeight: "300",
  },
});
