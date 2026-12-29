import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAppTheme } from "../../utils/theme/useAppTheme";
import { calendarDayLabel } from "../../src/services/practice/calendar";
import { eventTimeLabel, reminderIsDue, prioritizeEventReminders, type MusicEvent } from "../../src/services/events/model";

import { useEventClock } from '../../src/services/events/useEventClock';

interface Props {
  events: MusicEvent[];
  onOpenDay: (day: string) => void;
  onCreateEvent: () => void;
}

export default function DashboardEventsSection({ events, onOpenDay, onCreateEvent }: Props) {
  const { colors } = useAppTheme();
  const now=useEventClock();
  const visible=prioritizeEventReminders(events,now);
  if (!events.length) return null;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={[styles.heading, { color: colors.text }]}>Upcoming Events</Text>
        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.addAction, { backgroundColor: colors.selectedBackground }]}
            onPress={onCreateEvent}
            accessibilityRole="button"
            accessibilityLabel="Create event"
            activeOpacity={0.7}
          >
            <Ionicons name="add-outline" size={20} color={colors.accent} />
            <Text style={[styles.actionText, { color: colors.accent }]}>Add Event</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.calendarAction}
            onPress={() => onOpenDay(events[0].day)}
            accessibilityRole="button"
            accessibilityLabel="View event calendar"
            activeOpacity={0.7}
          >
            <Text style={[styles.actionText, { color: colors.accent }]}>View Calendar</Text>
            <Ionicons name="chevron-forward" size={15} color={colors.accent} />
          </TouchableOpacity>
        </View>
      </View>
      {visible.slice(0, 3).map(event => {
        const date = new Date(event.day + "T12:00:00");
        return (
          <TouchableOpacity
            key={event.id}
            style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.separator }]}
            onPress={() => onOpenDay(event.day)}
            accessibilityRole="button"
            accessibilityLabel={[event.title, calendarDayLabel(event.day), event.kind, event.location, reminderIsDue(event,now)?"Reminder":null].filter(Boolean).join(", ")}
            activeOpacity={0.75}
          >
            <View style={[styles.dateTile, { backgroundColor: colors.surfaceSecondary }]}>
              <Text style={[styles.month, { color: colors.accent }]}>
                {date.toLocaleDateString(undefined, { month: "short" })}
              </Text>
              <Text style={[styles.day, { color: colors.text }]}>{date.getDate()}</Text>
            </View>
            <View style={styles.details}>
              <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>{event.title}</Text>
              {reminderIsDue(event,now)&&<View style={{flexDirection:"row",gap:5,alignItems:"center"}}><Ionicons name="notifications-outline" color={colors.accent} size={15}/><Text style={{color:colors.accent,fontSize:12,fontWeight:"600"}}>Reminder</Text></View>}
              <Text style={[styles.subtitle, { color: colors.secondaryText }]} numberOfLines={2}>
                {event.kind}{event.location ? " · " + event.location : ""}
              </Text>
              <Text style={[styles.subtitle, { color: colors.secondaryText }]}>{calendarDayLabel(event.day)}{eventTimeLabel(event) ? " · " + eventTimeLabel(event) : ""}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.secondaryText} />
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 8 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", columnGap: 16, rowGap: 4 },
  heading: { flexGrow: 1, flexShrink: 1, minWidth: 165, fontSize: 20, fontWeight: "600" },
  actions: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", flexWrap: "wrap", gap: 12, maxWidth: "100%", marginLeft: "auto" },
  addAction: { flexDirection: "row", alignItems: "center", justifyContent: "center", minHeight: 44, paddingHorizontal: 12, gap: 6, borderRadius: 9 },
  calendarAction: { flexDirection: "row", alignItems: "center", justifyContent: "center", minHeight: 44, paddingHorizontal: 8, gap: 6 },
  actionText: { fontSize: 14, fontWeight: "600" },
  row: { flexDirection: "row", alignItems: "center", borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, padding: 12, gap: 12 },
  dateTile: { minWidth: 54, minHeight: 58, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  month: { fontSize: 12, fontWeight: "600" },
  day: { fontSize: 23, fontWeight: "700" },
  details: { flex: 1, minWidth: 0, gap: 4 },
  title: { fontSize: 16, fontWeight: "600" },
  subtitle: { fontSize: 13 },
});
