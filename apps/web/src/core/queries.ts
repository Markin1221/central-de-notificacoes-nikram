import { useInfiniteQuery, useQuery, type InfiniteData, type QueryClient } from '@tanstack/react-query';
import type { Message } from '@central/shared';
import { useApi } from './context.tsx';

export const keys = {
  me: ['me'] as const,
  bots: ['bots'] as const,
  conversations: ['conversations'] as const,
  messages: (botId: number) => ['messages', botId] as const,
};

export const PAGE = 50;

export const useConversations = () => { const api = useApi(); return useQuery({ queryKey: keys.conversations, queryFn: api.conversations }); };
export const useBots = () => { const api = useApi(); return useQuery({ queryKey: keys.bots, queryFn: api.bots.list }); };

/** Pages are newest-first; pages[0][0] is the latest message. */
export function useMessages(botId: number) {
  const api = useApi();
  return useInfiniteQuery({
    queryKey: keys.messages(botId),
    queryFn: ({ pageParam }) => api.messages(botId, { before: pageParam, limit: PAGE }),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (last) => (last.length < PAGE ? undefined : last[last.length - 1].message_id),
  });
}

type Pages = InfiniteData<Message[], number | undefined>;

export function upsertMessage(qc: QueryClient, botId: number, m: Message) {
  qc.setQueryData<Pages>(keys.messages(botId), (old) => {
    if (!old) return old;
    let found = false;
    const pages = old.pages.map((p) => p.map((x) => (x.message_id === m.message_id ? ((found = true), m) : x)));
    if (!found) pages[0] = [m, ...(pages[0] ?? [])];
    return { ...old, pages };
  });
}

export function removeMessage(qc: QueryClient, botId: number, id: number) {
  qc.setQueryData<Pages>(keys.messages(botId), (old) => old && { ...old, pages: old.pages.map((p) => p.filter((x) => x.message_id !== id)) });
}

/** Flattens pages into chronological order (oldest first) for rendering. */
export const chronological = (data: InfiniteData<Message[], unknown> | undefined): Message[] => (data ? data.pages.flat().slice().reverse() : []);
