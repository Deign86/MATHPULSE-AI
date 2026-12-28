import type { ChatSession, Message } from '../contexts/ChatContext';

/** The backend rejects a longer digest. */
export const PAST_CHATS_MAX_CHARS = 12_000;

const RECENT_CHATS_LISTED = 12;
const LATEST_CHAT_EXCHANGES = 3;
const RELEVANT_EXCHANGES = 5;
const SELF_STATEMENTS = 10;
/** Turns the backend forwards verbatim, so older ones in the open chat are recalled from here instead. */
const FORWARDED_TURNS = 40;

type RememberedChat = Pick<ChatSession, 'id' | 'title' | 'updatedAt' | 'messages'>;

interface PastChatsRequest {
  sessions: RememberedChat[];
  currentSessionId: string;
  message: string;
  now?: Date;
}

interface Exchange {
  chat: RememberedChat;
  /** Where the exchange sits in its chat. */
  position: number;
  question: string;
  answer: string;
}

const STOP_WORDS = new Set((
  'a about again an and any are as at be been but by can could did do does for from get give had has have he hello help hey hi '
  + 'how i if in into is it its just know last like me my need no not now of off ok okay on one or our please remember she should '
  + 'so some tell that the their them then there these they this time to today told up us was we were what when where which who '
  + 'why will with would yes yesterday you your earlier before previous chat chats conversation talk talked discuss discussed '
  + 'ako ang ano ba ka ko lang mo na natin nga ng po sa si yung'
).split(' '));

/** What a person says about themselves or asks to be remembered, wherever in a chat they said it. */
const SELF_STATEMENT = new RegExp([
  String.raw`\b(?:my (?:name|nickname|teacher|section|strand|favou?rite|goal|exam|quiz|test|birthday|weakness|strength)\b.{0,30}\b(?:is|are))\b`,
  String.raw`\bcall me\b`,
  String.raw`\b(?:please )?(?:remember|don'?t forget)(?: that|:| my| i\b| to\b)`,
  String.raw`\bi(?:'m| am) (?:in|from|taking|a|an|preparing|reviewing|studying|bad at|good at|weak (?:at|in)|struggling)\b`,
  String.raw`\bi (?:prefer|like it when|love|hate|always|never|struggle|want to (?:be|become)|learn best)\b`,
  String.raw`\bi have (?:an? |my )?(?:\w+ ){0,2}(?:exam|quiz|test|periodical|deadline)\b`,
  String.raw`\b(?:from now on|ako si|pangalan ko|tawagin mo)\b`,
].join('|'), 'i');

const clip = (text: string, limit: number): string => {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > limit ? `${line.slice(0, limit).trimEnd()}…` : line;
};

/** Words worth matching on, with plurals folded so "limits" finds "limit". */
const keywords = (text: string): Set<string> => new Set(
  (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
    .filter((word) => !STOP_WORDS.has(word) && (word.length > 1 || /\p{N}/u.test(word)))
    .map((word) => (word.length > 3 ? word.replace(/ies$/, 'y').replace(/e?s?$/, '') : word)),
);

const localDay = (date: Date): string => {
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

/** "2026-12-28, yesterday": the tutor has no clock, and people ask about chats by day. */
const describeDay = (date: Date, now: Date): string => {
  const midnight = (moment: Date) => Date.UTC(moment.getFullYear(), moment.getMonth(), moment.getDate());
  const daysAgo = Math.round((midnight(now) - midnight(date)) / 86_400_000);
  if (daysAgo <= 0) return `${localDay(date)}, today`;
  if (daysAgo === 1) return `${localDay(date)}, yesterday`;
  return `${localDay(date)}, ${daysAgo} days ago`;
};

/** The message as text, with its files named: their contents are not carried into other chats. */
const spoken = ({ text, files = [] }: Message): string => [text, ...files.map(({ name }) => `[attached ${name}]`)].filter(Boolean).join(' ');

const toExchanges = (chat: RememberedChat, messages: Message[]): Exchange[] =>
  messages.flatMap((message, position) => {
    if (message.sender !== 'user') return [];
    const reply = messages[position + 1];
    return [{ chat, position, question: spoken(message), answer: reply?.sender === 'ai' ? reply.text : '' }];
  });

/** The exchanges sharing the most distinctive words with the message, best first. */
const findRelevant = (exchanges: Exchange[], message: string): Exchange[] => {
  const wanted = keywords(message);
  if (wanted.size === 0) return [];

  const indexed = exchanges.map((exchange) => ({
    exchange,
    words: keywords(`${exchange.chat.title} ${exchange.question} ${exchange.answer}`),
  }));
  const weights = new Map([...wanted].map((word) => {
    const uses = indexed.filter(({ words }) => words.has(word)).length;
    return [word, Math.log(1 + exchanges.length / (1 + uses))];
  }));

  return indexed
    .map(({ exchange, words }) => ({
      exchange,
      score: [...weights].reduce((sum, [word, weight]) => (words.has(word) ? sum + weight : sum), 0),
    }))
    .filter(({ score }) => score > 0)
    // Exchanges arrive newest chat first and the sort is stable, so a tie goes to the recent one.
    .sort((a, b) => b.score - a.score)
    .slice(0, RELEVANT_EXCHANGES)
    .map(({ exchange }) => exchange);
};

/**
 * What the tutor should know from this user's other conversations before answering `message`:
 * things they said about themselves, their latest chats, and older exchanges on the same subject.
 * Built only from chats that still exist, so deleting a chat also makes the tutor forget it.
 */
export function buildPastChats({ sessions, currentSessionId, message, now = new Date() }: PastChatsRequest): string {
  const past = sessions
    .filter((chat) => chat.id !== currentSessionId && chat.messages.some(({ sender }) => sender === 'user'))
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  const current = sessions.find((chat) => chat.id === currentSessionId);
  const pastExchanges = past.flatMap((chat) => toExchanges(chat, chat.messages));
  const droppedTurns = current ? toExchanges(current, current.messages.slice(0, -FORWARDED_TURNS)) : [];
  if (pastExchanges.length === 0 && droppedTurns.length === 0) return '';

  const heading = ({ chat }: Exchange): string => (chat.id === currentSessionId
    ? 'Earlier in this same chat'
    : `"${clip(chat.title, 80)}" (${describeDay(chat.updatedAt, now)})`);
  const excerpt = (exchange: Exchange): string => [
    `[${heading(exchange)}]`,
    `User: ${clip(exchange.question, 500)}`,
    exchange.answer ? `You: ${clip(exchange.answer, 700)}` : '',
  ].filter(Boolean).join('\n');

  const relevant = findRelevant([...droppedTurns, ...pastExchanges], message);
  const latest = past.length > 0
    ? toExchanges(past[0], past[0].messages).slice(-LATEST_CHAT_EXCHANGES)
      .filter((exchange) => !relevant.some((other) => other.chat === exchange.chat && other.position === exchange.position))
    : [];
  const aboutUser = [...droppedTurns.slice().reverse(), ...past.flatMap((chat) => toExchanges(chat, chat.messages).reverse())]
    .filter(({ question }) => SELF_STATEMENT.test(question))
    .slice(0, SELF_STATEMENTS);

  const sections: [string, string[]][] = [
    ['Things the user said about themselves, newest first:', aboutUser.map((exchange) => `- ${clip(exchange.question, 240)} [${heading(exchange)}]`)],
    ['Recent chats, newest first:', past.slice(0, RECENT_CHATS_LISTED).map((chat) => {
      const first = chat.messages.find(({ sender }) => sender === 'user');
      const firstQuestion = first ? spoken(first) : '';
      return `- "${clip(chat.title, 80)}" (${describeDay(chat.updatedAt, now)}), started with: ${clip(firstQuestion, 140)}`;
    })],
    ['Earlier exchanges related to the current message:', relevant.map(excerpt)],
    ['How the most recent chat ended:', latest.map(excerpt)],
  ];

  const lines = [`Today is ${localDay(now)}.`];
  let length = lines[0].length;
  for (const [title, entries] of sections) {
    let titled = false;
    for (const entry of entries) {
      const block = titled ? entry : `\n${title}\n${entry}`;
      if (length + block.length + 1 > PAST_CHATS_MAX_CHARS) break;
      lines.push(block);
      length += block.length + 1;
      titled = true;
    }
  }
  return lines.join('\n');
}
