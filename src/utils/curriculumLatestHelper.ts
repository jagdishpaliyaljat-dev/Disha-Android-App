import type { SubTopic, Topic } from "../types";

function parseTimeMs(item: { updatedAt?: string | number; createdAt?: string | number }): number {
  const raw = item.updatedAt ?? item.createdAt;
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string" && raw.trim()) {
    const ms = Date.parse(raw);
    if (Number.isFinite(ms)) return ms;
  }
  return 0;
}

function pickLatestByOrderAndRecency<
  T extends { number?: number; updatedAt?: string | number; createdAt?: string | number }
>(items?: T[]): T | undefined {
  if (!items || items.length === 0) return undefined;

  let best = items[0];
  let bestNum = typeof best.number === "number" && Number.isFinite(best.number) ? best.number : -1;
  let bestTime = parseTimeMs(best);

  for (let i = 1; i < items.length; i++) {
    const candidate = items[i];
    if (!candidate) continue;
    const candNum =
      typeof candidate.number === "number" && Number.isFinite(candidate.number) ? candidate.number : -1;
    const candTime = parseTimeMs(candidate);

    if (
      candNum > bestNum ||
      (candNum === bestNum && (candTime > bestTime || (candTime === bestTime && i > 0)))
    ) {
      best = candidate;
      bestNum = candNum;
      bestTime = candTime;
    }
  }

  return best;
}

/**
 * Returns the latest topic in a chapter (highest serial number, breaking ties by recency/last item).
 */
export function getLatestTopicForChapter(topics?: Topic[]): Topic | undefined {
  return pickLatestByOrderAndRecency(topics);
}

/**
 * Returns the latest sub-topic from a list of sub-topics (highest serial number, breaking ties by recency/last item).
 */
export function getLatestSubTopicForList(subTopics?: SubTopic[]): SubTopic | undefined {
  return pickLatestByOrderAndRecency(subTopics);
}

/**
 * Resolves and returns the latest sub-topic for a topic, merging inline topic.subTopics with any external sub-topics.
 */
export function getLatestSubTopicForTopic(
  topic?: Topic,
  extraSubTopics?: SubTopic[]
): SubTopic | undefined {
  if (!topic) return undefined;
  const stMap = new Map<string, SubTopic>();
  (topic.subTopics || []).forEach((st) => {
    if (st?.id) stMap.set(String(st.id), st);
  });
  (extraSubTopics || []).forEach((st) => {
    if (st?.id && String(st.topicId) === String(topic.id) && !stMap.has(String(st.id))) {
      stMap.set(String(st.id), st);
    }
  });
  return pickLatestByOrderAndRecency(Array.from(stMap.values()));
}
