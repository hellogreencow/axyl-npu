import OpenAI from "openai";
import { db } from "./db";
import { memories } from "@shared/schema";
import { eq, desc, and, sql } from "drizzle-orm";

type DB = typeof db;

interface ConversationMessage {
  role: string;
  content: string;
}

interface ExtractedMemory {
  content: string;
  category: string;
  tags: string[];
}

export async function extractMemories(
  messages: ConversationMessage[],
  userId: string,
  openrouter: OpenAI
): Promise<ExtractedMemory[]> {
  try {
    if (!messages || messages.length < 2) return [];

    const conversationText = messages
      .slice(-20)
      .map((m) => `${m.role}: ${m.content}`)
      .join("\n");

    const response = await openrouter.chat.completions.create({
      model: "meta-llama/llama-3.3-70b-instruct",
      messages: [
        {
          role: "system",
          content: `You are a memory extraction engine. Analyze the conversation and extract noteworthy information about the user. Focus on:

- Facts the user reveals about themselves (name, job, location, family, pets, age)
- Preferences and opinions (likes, dislikes, styles, tastes, favorite things)
- Goals, aspirations, and ongoing projects
- Skills and areas of expertise
- Relationships mentioned (friends, family, colleagues)
- Personality traits and communication style
- Interests and hobbies
- Context about their current situation

Categorize each memory with one of: "personality", "preference", "fact", "relationship", "skill", "goal", "interest", "context", "opinion"

Generate relevant tags for each memory as an array of lowercase strings.

Return ONLY facts that are genuinely new and important - not obvious conversational filler, greetings, or generic statements.

Respond with a JSON array of objects: [{"content": "string", "category": "string", "tags": ["string"]}]

If there is nothing noteworthy to extract, respond with an empty array: []

IMPORTANT: Respond ONLY with valid JSON, no other text.`,
        },
        {
          role: "user",
          content: `Extract memories from this conversation:\n\n${conversationText}`,
        },
      ],
      max_tokens: 1500,
      temperature: 0.3,
    });

    const raw = response.choices[0]?.message?.content?.trim();
    if (!raw) return [];

    const jsonMatch = raw.match(/\[[\s\S]*\]/);
    if (!jsonMatch) return [];

    const parsed = JSON.parse(jsonMatch[0]) as ExtractedMemory[];

    const validCategories = [
      "personality",
      "preference",
      "fact",
      "relationship",
      "skill",
      "goal",
      "interest",
      "context",
      "opinion",
    ];

    return parsed.filter(
      (m) =>
        m.content &&
        typeof m.content === "string" &&
        m.content.length > 3 &&
        validCategories.includes(m.category) &&
        Array.isArray(m.tags)
    );
  } catch (error) {
    console.error("Memory extraction error:", error);
    return [];
  }
}

function getKeyTerms(text: string): string[] {
  const stopWords = new Set([
    "the", "a", "an", "is", "are", "was", "were", "be", "been", "being",
    "have", "has", "had", "do", "does", "did", "will", "would", "could",
    "should", "may", "might", "shall", "can", "need", "dare", "ought",
    "used", "to", "of", "in", "for", "on", "with", "at", "by", "from",
    "as", "into", "through", "during", "before", "after", "above", "below",
    "between", "out", "off", "over", "under", "again", "further", "then",
    "once", "here", "there", "when", "where", "why", "how", "all", "both",
    "each", "few", "more", "most", "other", "some", "such", "no", "nor",
    "not", "only", "own", "same", "so", "than", "too", "very", "just",
    "because", "but", "and", "or", "if", "while", "about", "that", "this",
    "these", "those", "it", "its", "they", "them", "their", "i", "me",
    "my", "we", "our", "you", "your", "he", "him", "his", "she", "her",
    "user", "likes", "prefers", "enjoys", "wants",
  ]);

  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .split(/\s+/)
    .filter((word) => word.length > 2 && !stopWords.has(word));
}

function calculateSimilarity(terms1: string[], terms2: string[]): number {
  if (terms1.length === 0 || terms2.length === 0) return 0;
  const set2 = new Set(terms2);
  const overlap = terms1.filter((t) => set2.has(t)).length;
  return overlap / Math.max(terms1.length, terms2.length);
}

export async function evolveMemories(
  newMemories: ExtractedMemory[],
  userId: string,
  database: DB
): Promise<void> {
  try {
    if (!newMemories || newMemories.length === 0) return;

    const existingMemories = await database
      .select()
      .from(memories)
      .where(eq(memories.userId, userId));

    for (const newMem of newMemories) {
      const newTerms = getKeyTerms(newMem.content);
      let bestMatch: (typeof existingMemories)[0] | null = null;
      let bestScore = 0;

      for (const existing of existingMemories) {
        const existingTerms = getKeyTerms(existing.content);
        const score = calculateSimilarity(newTerms, existingTerms);

        if (score > bestScore && score >= 0.4) {
          bestScore = score;
          bestMatch = existing;
        }
      }

      if (bestMatch) {
        const existingTags: string[] = bestMatch.tags
          ? JSON.parse(bestMatch.tags)
          : [];
        const mergedTags = [
          ...new Set([...existingTags, ...newMem.tags]),
        ];

        const updatedContent =
          bestScore >= 0.7 ? bestMatch.content : `${bestMatch.content}. ${newMem.content}`;

        await database
          .update(memories)
          .set({
            strength: bestMatch.strength + 1,
            updatedAt: new Date(),
            content: updatedContent,
            tags: JSON.stringify(mergedTags),
            category: newMem.category,
          })
          .where(eq(memories.id, bestMatch.id));
      } else {
        const [inserted] = await database
          .insert(memories)
          .values({
            userId,
            content: newMem.content,
            category: newMem.category,
            strength: 1,
            source: "extracted",
            tags: JSON.stringify(newMem.tags),
          })
          .returning();

        const relatedIds: number[] = [];
        for (const existing of existingMemories) {
          const existingTerms = getKeyTerms(existing.content);
          const score = calculateSimilarity(newTerms, existingTerms);
          if (score >= 0.2) {
            relatedIds.push(existing.id);

            const existingRelated: number[] = existing.relatedIds
              ? JSON.parse(existing.relatedIds)
              : [];
            if (!existingRelated.includes(inserted.id)) {
              existingRelated.push(inserted.id);
              await database
                .update(memories)
                .set({ relatedIds: JSON.stringify(existingRelated) })
                .where(eq(memories.id, existing.id));
            }
          }
        }

        if (relatedIds.length > 0) {
          await database
            .update(memories)
            .set({ relatedIds: JSON.stringify(relatedIds) })
            .where(eq(memories.id, inserted.id));
        }

        existingMemories.push(inserted);
      }
    }
  } catch (error) {
    console.error("Memory evolution error:", error);
  }
}

export async function getRelevantMemories(
  userId: string,
  context: string,
  database: DB,
  limit: number = 25
): Promise<typeof memories.$inferSelect[]> {
  try {
    const allMemories = await database
      .select()
      .from(memories)
      .where(eq(memories.userId, userId))
      .orderBy(desc(memories.updatedAt));

    if (allMemories.length === 0) return [];

    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;

    const scored = allMemories.map((mem) => {
      const ageInDays =
        (now - new Date(mem.updatedAt).getTime()) / dayMs;
      const recencyFactor = Math.max(0.1, 1 / (1 + ageInDays / 7));
      const relevanceScore = mem.strength * recencyFactor;

      return { memory: mem, score: relevanceScore };
    });

    scored.sort((a, b) => b.score - a.score);

    return scored.slice(0, limit).map((s) => s.memory);
  } catch (error) {
    console.error("Memory retrieval error:", error);
    return [];
  }
}

export async function consolidateMemories(
  userId: string,
  database: DB,
  openrouter: OpenAI
): Promise<void> {
  try {
    const strongMemories = await database
      .select()
      .from(memories)
      .where(
        and(
          eq(memories.userId, userId),
          sql`${memories.strength} > 2`,
          sql`${memories.source} != 'consolidated'`
        )
      )
      .orderBy(desc(memories.strength));

    if (strongMemories.length < 3) return;

    const groups = new Map<string, (typeof strongMemories)[0][]>();

    for (const mem of strongMemories) {
      const key = mem.category || "general";
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(mem);
    }

    for (const [category, groupMemories] of groups) {
      if (groupMemories.length < 2) continue;

      const memoryTexts = groupMemories
        .map((m) => `- ${m.content}`)
        .join("\n");

      const response = await openrouter.chat.completions.create({
        model: "meta-llama/llama-3.3-70b-instruct",
        messages: [
          {
            role: "system",
            content: `You consolidate related memories into concise, higher-level insights. Combine the given memories into 1-2 consolidated statements that capture the key information. Keep it natural and concise. Respond with a JSON array of objects: [{"content": "string", "tags": ["string"]}]. Respond ONLY with valid JSON.`,
          },
          {
            role: "user",
            content: `Consolidate these ${category} memories about a user:\n\n${memoryTexts}`,
          },
        ],
        max_tokens: 500,
        temperature: 0.3,
      });

      const raw = response.choices[0]?.message?.content?.trim();
      if (!raw) continue;

      const jsonMatch = raw.match(/\[[\s\S]*\]/);
      if (!jsonMatch) continue;

      let consolidated: { content: string; tags: string[] }[];
      try {
        consolidated = JSON.parse(jsonMatch[0]);
      } catch {
        continue;
      }

      const maxStrength = Math.max(...groupMemories.map((m) => m.strength));
      const allTags = new Set<string>();
      for (const mem of groupMemories) {
        if (mem.tags) {
          const tags: string[] = JSON.parse(mem.tags);
          tags.forEach((t) => allTags.add(t));
        }
      }

      for (const c of consolidated) {
        if (!c.content) continue;
        const mergedTags = [...new Set([...allTags, ...(c.tags || [])])];

        await database.insert(memories).values({
          userId,
          content: c.content,
          category,
          strength: maxStrength + 1,
          source: "consolidated",
          tags: JSON.stringify(mergedTags),
          relatedIds: JSON.stringify(groupMemories.map((m) => m.id)),
        });
      }

      for (const mem of groupMemories) {
        await database
          .update(memories)
          .set({
            strength: Math.max(1, Math.floor(mem.strength / 2)),
            updatedAt: new Date(),
          })
          .where(eq(memories.id, mem.id));
      }
    }
  } catch (error) {
    console.error("Memory consolidation error:", error);
  }
}
