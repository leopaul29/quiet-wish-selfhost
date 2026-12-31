import { Wish, GroupMember } from './store';

// Bridges the ID-based Wish type with name-based UI display

export interface ResolvedWish {
    id: string;
    from: string;
    to: string;
    content: string;
    isSelfWish: boolean;
    print?: number;
}

export function createNameMap(members: GroupMember[]): Map<string, string> {
    return new Map(members.map(m => [m.userId, m.displayName]));
}

export const resolveWishNames = (wish: Wish, nameMap: Map<string, string>, currentUserId: string) => ({
    from: wish.fromId === currentUserId ? 'Me' : (nameMap.get(wish.fromId) || wish.fromId),
    to: wish.toId === currentUserId ? 'Me' : (nameMap.get(wish.toId) || wish.toId || 'Unknown'),
});

export const findWishTo = (wishes: Wish[], currentUserId: string, recipientId: string) =>
    wishes.find(w => w.fromId === currentUserId && w.toId === recipientId);

export const getReceivedWishes = (wishes: Wish[], currentUserId: string) =>
    wishes.filter(w => w.toId === currentUserId);

export const resolveWish = (wish: Wish, nameMap: Map<string, string>, currentUserId: string): ResolvedWish => ({
    id: wish.id,
    ...resolveWishNames(wish, nameMap, currentUserId),
    content: wish.content,
    isSelfWish: wish.isSelfWish,
    print: wish.print
});
