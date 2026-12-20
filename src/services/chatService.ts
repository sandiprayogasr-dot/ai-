import {
  collection,
  addDoc,
  getDocs,
  query,
  where,
  orderBy,
  serverTimestamp,
  doc,
  onSnapshot,
  updateDoc,
  deleteDoc,
  Timestamp,
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
  };
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export interface Conversation {
  id: string;
  userId: string;
  title: string;
  createdAt: Timestamp | { seconds: number; nanoseconds?: number } | null;
  updatedAt: Timestamp | { seconds: number; nanoseconds?: number } | null;
}

export interface MessageMedia {
  type: 'audio' | 'video' | 'image' | 'file';
  mediaId?: string;
  url?: string;
  name?: string;
  duration?: number;
  size?: number;
}

export interface Message {
  id?: string;
  conversationId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  createdAt: Timestamp | { seconds: number; nanoseconds?: number } | null;
  media?: MessageMedia;
}

const LOCAL_CONVS_KEY = 'nexus_local_conversations';
const LOCAL_MSGS_KEY = 'nexus_local_messages';

// In-memory pub/sub for immediate same-tab reactivity (plus cross-tab storage listener)
const localSubscribers = new Map<string, Set<() => void>>();

function subscribeLocalKey(key: string, fn: () => void) {
  let set = localSubscribers.get(key);
  if (!set) {
    set = new Set();
    localSubscribers.set(key, set);
  }
  set.add(fn);

  const onStorage = (e: StorageEvent) => {
    if (e.key === key) fn();
  };
  window.addEventListener('storage', onStorage);

  return () => {
    set?.delete(fn);
    if (set && set.size === 0) {
      localSubscribers.delete(key);
    }
    window.removeEventListener('storage', onStorage);
  };
}

function notifyLocalKey(key: string) {
  const subs = localSubscribers.get(key);
  if (subs) {
    subs.forEach((fn) => {
      try {
        fn();
      } catch (err) {
        console.error('Local subscriber error:', err);
      }
    });
  }
}

function getTsMillis(ts: any, fallback = 0): number {
  if (!ts) return fallback;
  if (typeof ts?.toMillis === 'function') return ts.toMillis();
  if (typeof ts?.seconds === 'number') return ts.seconds * 1000;
  if (ts instanceof Date) return ts.getTime();
  if (typeof ts === 'number') return ts;
  return fallback;
}

function getLocalConvs(userId: string): Conversation[] {
  try {
    const raw = localStorage.getItem(`${LOCAL_CONVS_KEY}_${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalConvs(userId: string, convs: Conversation[]) {
  try {
    localStorage.setItem(`${LOCAL_CONVS_KEY}_${userId}`, JSON.stringify(convs));
  } catch (e) {
    console.error('Failed to save local conversations:', e);
  }
}

function getLocalMsgs(convId: string): Message[] {
  try {
    const raw = localStorage.getItem(`${LOCAL_MSGS_KEY}_${convId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalMsgs(convId: string, msgs: Message[]) {
  try {
    localStorage.setItem(`${LOCAL_MSGS_KEY}_${convId}`, JSON.stringify(msgs));
  } catch (e) {
    console.error('Failed to save local messages:', e);
  }
}

const isLocalMode = (userId: string) => {
  return !userId || userId.startsWith('guest_local_') || !auth.currentUser || auth.currentUser.isAnonymous;
};

export const chatService = {
  async createConversation(userId: string, title: string): Promise<string> {
    const safeTitle = (title || 'Percakapan Baru').slice(0, 120);

    if (isLocalMode(userId)) {
      const key = `${LOCAL_CONVS_KEY}_${userId}`;
      const newId = `local_conv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const convs = getLocalConvs(userId);
      const nowSec = Math.floor(Date.now() / 1000);
      const timestamp = { seconds: nowSec, nanoseconds: 0 };
      const newConv: Conversation = {
        id: newId,
        userId,
        title: safeTitle,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      convs.unshift(newConv);
      saveLocalConvs(userId, convs);
      notifyLocalKey(key);
      return newId;
    }

    const path = 'conversations';
    try {
      const docRef = await addDoc(collection(db, path), {
        userId,
        title: safeTitle,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return docRef.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  async getConversations(userId: string): Promise<Conversation[]> {
    if (isLocalMode(userId)) {
      return getLocalConvs(userId);
    }

    const path = 'conversations';
    try {
      // Avoid composite index requirement (userId + updatedAt) by sorting in JS
      const q = query(collection(db, path), where('userId', '==', userId));
      const snapshot = await getDocs(q);
      const items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Conversation));
      items.sort((a, b) => getTsMillis(b.updatedAt, Date.now()) - getTsMillis(a.updatedAt, Date.now()));
      return items;
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  subscribeToConversations(userId: string, callback: (convs: Conversation[]) => void) {
    if (isLocalMode(userId)) {
      const key = `${LOCAL_CONVS_KEY}_${userId}`;
      callback(getLocalConvs(userId));
      return subscribeLocalKey(key, () => callback(getLocalConvs(userId)));
    }

    const path = 'conversations';
    // Avoid composite index requirement so conversations always load on any Firestore instance
    const q = query(collection(db, path), where('userId', '==', userId));
    return onSnapshot(
      q,
      (snapshot) => {
        const items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Conversation));
        items.sort((a, b) => getTsMillis(b.updatedAt, Date.now()) - getTsMillis(a.updatedAt, Date.now()));
        callback(items);
      },
      (error) => {
        console.warn('Firestore conversations subscription error:', error);
      }
    );
  },

  async addMessage(
    conversationId: string,
    role: 'user' | 'assistant' | 'system',
    content: string,
    media?: MessageMedia
  ): Promise<{ id?: string; message: Message }> {
    const safeContent = (content || '').slice(0, 195000);

    if (!auth.currentUser || auth.currentUser.isAnonymous || conversationId.startsWith('local_conv_')) {
      const msgsKey = `${LOCAL_MSGS_KEY}_${conversationId}`;
      const msgs = getLocalMsgs(conversationId);
      const nowSec = Math.floor(Date.now() / 1000);
      const timestamp = { seconds: nowSec, nanoseconds: 0 };

      const safeMedia: MessageMedia | undefined = media
        ? {
            type: media.type,
            name: (media.name || '').slice(0, 250),
            mediaId: (media.mediaId || '').slice(0, 120),
            duration: Number(media.duration || 0),
            size: Number(media.size || 0),
          }
        : undefined;

      const newMsg: Message = {
        id: `local_msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        conversationId,
        role,
        content: safeContent,
        createdAt: timestamp,
        ...(safeMedia ? { media: safeMedia } : {}),
      };
      msgs.push(newMsg);
      saveLocalMsgs(conversationId, msgs);
      notifyLocalKey(msgsKey);

      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith(`${LOCAL_CONVS_KEY}_`)) {
          const uId = key.slice(`${LOCAL_CONVS_KEY}_`.length);
          const convs = getLocalConvs(uId);
          const convIndex = convs.findIndex((c) => c.id === conversationId);
          if (convIndex !== -1) {
            convs[convIndex].updatedAt = timestamp;
            const [updatedConv] = convs.splice(convIndex, 1);
            convs.unshift(updatedConv);
            saveLocalConvs(uId, convs);
            notifyLocalKey(key);
            break;
          }
        }
      }
      return { id: newMsg.id, message: newMsg };
    }

    const messagesPath = `conversations/${conversationId}/messages`;
    const conversationPath = `conversations/${conversationId}`;

    let docRef;
    try {
      const msgRef = collection(db, 'conversations', conversationId, 'messages');
      const payload: any = {
        conversationId,
        userId: auth.currentUser?.uid || '',
        role,
        content: safeContent,
        createdAt: serverTimestamp(),
      };
      if (media) {
        const safeUrl =
          media.url && !media.url.startsWith('data:') && !media.url.startsWith('blob:')
            ? media.url.slice(0, 2000)
            : '';
        payload.media = {
          type: media.type,
          name: (media.name || '').slice(0, 250),
          mediaId: (media.mediaId || '').slice(0, 120),
          duration: Number(media.duration || 0),
          size: Number(media.size || 0),
          url: safeUrl,
        };
      }
      docRef = await addDoc(msgRef, payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, messagesPath);
    }

    try {
      const convRef = doc(db, 'conversations', conversationId);
      await updateDoc(convRef, {
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, conversationPath);
    }

    return {
      id: docRef.id,
      message: {
        id: docRef.id,
        conversationId,
        role,
        content: safeContent,
        createdAt: { seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 },
        ...(media ? { media } : {}),
      },
    };
  },

  async deleteMessage(conversationId: string, messageId: string) {
    if (!messageId) return;
    if (!auth.currentUser || auth.currentUser.isAnonymous || conversationId.startsWith('local_conv_')) {
      const key = `${LOCAL_MSGS_KEY}_${conversationId}`;
      const msgs = getLocalMsgs(conversationId);
      const filtered = msgs.filter((m) => m.id !== messageId);
      saveLocalMsgs(conversationId, filtered);
      notifyLocalKey(key);
      return;
    }

    const path = `conversations/${conversationId}/messages/${messageId}`;
    try {
      await deleteDoc(doc(db, 'conversations', conversationId, 'messages', messageId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  subscribeToMessages(conversationId: string, callback: (msgs: Message[]) => void) {
    if (conversationId.startsWith('local_conv_')) {
      const key = `${LOCAL_MSGS_KEY}_${conversationId}`;
      callback(getLocalMsgs(conversationId));
      return subscribeLocalKey(key, () => callback(getLocalMsgs(conversationId)));
    }

    const q = query(
      collection(db, 'conversations', conversationId, 'messages'),
      orderBy('createdAt', 'asc')
    );
    return onSnapshot(
      q,
      (snapshot) => {
        const items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Message));
        items.sort((a, b) => getTsMillis(a.createdAt, Number.MAX_SAFE_INTEGER) - getTsMillis(b.createdAt, Number.MAX_SAFE_INTEGER));
        callback(items);
      },
      (error) => {
        console.warn('Firestore messages subscription error:', error);
      }
    );
  },

  async renameConversation(conversationId: string, newTitle: string): Promise<void> {
    const cleanTitle = (newTitle || '').trim().slice(0, 120);
    if (!conversationId || !cleanTitle) return;

    if (conversationId.startsWith('local_conv_')) {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith(`${LOCAL_CONVS_KEY}_`)) {
          const uId = key.slice(`${LOCAL_CONVS_KEY}_`.length);
          const convs = getLocalConvs(uId);
          const target = convs.find((c) => c.id === conversationId);
          if (target) {
            target.title = cleanTitle;
            target.updatedAt = { seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 };
            saveLocalConvs(uId, convs);
            notifyLocalKey(key);
            break;
          }
        }
      }
      return;
    }

    const path = `conversations/${conversationId}`;
    try {
      await updateDoc(doc(db, 'conversations', conversationId), {
        title: cleanTitle,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async deleteConversation(conversationId: string) {
    if (conversationId.startsWith('local_conv_')) {
      localStorage.removeItem(`${LOCAL_MSGS_KEY}_${conversationId}`);
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith(`${LOCAL_CONVS_KEY}_`)) {
          const uId = key.slice(`${LOCAL_CONVS_KEY}_`.length);
          const convs = getLocalConvs(uId);
          const filtered = convs.filter((c) => c.id !== conversationId);
          if (filtered.length !== convs.length) {
            saveLocalConvs(uId, filtered);
            notifyLocalKey(key);
            break;
          }
        }
      }
      return;
    }

    const path = `conversations/${conversationId}`;
    try {
      await deleteDoc(doc(db, 'conversations', conversationId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  async clearConversation(conversationId: string) {
    if (conversationId.startsWith('local_conv_')) {
      const key = `${LOCAL_MSGS_KEY}_${conversationId}`;
      saveLocalMsgs(conversationId, []);
      notifyLocalKey(key);
      return;
    }

    const messagesPath = `conversations/${conversationId}/messages`;
    try {
      const q = query(collection(db, 'conversations', conversationId, 'messages'));
      const snapshot = await getDocs(q);
      const deletePromises = snapshot.docs.map((d) => deleteDoc(d.ref));
      await Promise.all(deletePromises);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, messagesPath);
    }
  },

  async migrateLocalGuestChats(guestUserId: string, targetFirebaseUid: string): Promise<number> {
    if (!guestUserId || !targetFirebaseUid || !auth.currentUser || auth.currentUser.isAnonymous) {
      return 0;
    }
    const localConvs = getLocalConvs(guestUserId);
    if (localConvs.length === 0) return 0;

    let migratedCount = 0;
    for (const conv of [...localConvs].reverse()) {
      const localMsgs = getLocalMsgs(conv.id);
      if (localMsgs.length === 0) {
        localStorage.removeItem(`${LOCAL_MSGS_KEY}_${conv.id}`);
        continue;
      }
      try {
        const docRef = await addDoc(collection(db, 'conversations'), {
          userId: targetFirebaseUid,
          title: (conv.title || 'Obrolan Tamu').slice(0, 120),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        for (const msg of localMsgs) {
          await addDoc(collection(db, 'conversations', docRef.id, 'messages'), {
            conversationId: docRef.id,
            userId: targetFirebaseUid,
            role: msg.role,
            content: (msg.content || '').slice(0, 195000),
            createdAt: serverTimestamp(),
          });
        }
        localStorage.removeItem(`${LOCAL_MSGS_KEY}_${conv.id}`);
        migratedCount += 1;
      } catch (err) {
        console.warn('Partial guest migration error for conv:', conv.id, err);
      }
    }

    if (migratedCount > 0) {
      saveLocalConvs(guestUserId, []);
      notifyLocalKey(`${LOCAL_CONVS_KEY}_${guestUserId}`);
    }
    return migratedCount;
  },
};
