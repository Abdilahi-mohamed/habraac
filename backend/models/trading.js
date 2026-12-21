import { z } from "zod";

const text = z.string().trim().max(150);
const number = z.number().finite().min(-1e12).max(1e12);
const nonnegative = number.min(0);
const photo = z
  .string()
  .max(180000)
  .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/);
const time = z
  .string()
  .regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
  .or(z.literal(""));
const emotion = z.enum([
  "",
  "Deggan",
  "Kalsooni",
  "Cabsi",
  "FOMO",
  "Damac",
  "Xanaaq",
  "Walbahaar",
]);

export const trading = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("trade"),
    account: z.uuid().or(z.literal("default")),
    direction: z.enum(["Buy", "Sell"]),
    status: z.enum(["Open", "Closed"]),
    session: text,
    timeframe: text,
    strategy: text,
    setup: text,
    entryTime: time,
    exitTime: time,
    before: emotion,
    after: emotion,
    confidence: z.number().int().min(1).max(10).optional(),
    entry: nonnegative.optional(),
    stop: nonnegative.optional(),
    target: nonnegative.optional(),
    exit: nonnegative.optional(),
    lots: nonnegative.optional(),
    balance: nonnegative.optional(),
    risk: nonnegative.optional(),
    commission: nonnegative.optional(),
    swap: number.optional(),
    gross: number.optional(),
    net: number.optional(),
    realized: number.optional(),
    checklist: z.array(z.boolean()).length(6),
    mistakes: text,
    notes: z.array(z.string().max(4000)).length(5),
    beforePhoto: photo.optional(),
    beforePhotoDescription: z.string().trim().max(300).optional(),
    beforeFourHourPhoto: photo.optional(),
    beforeFourHourPhotoDescription: z.string().trim().max(300).optional(),
    beforeFiveMinutePhoto: photo.optional(),
    beforeFiveMinutePhotoDescription: z.string().trim().max(300).optional(),
    afterPhoto: photo.optional(),
    afterPhotoDescription: z.string().trim().max(300).optional(),
  }),
  z.object({
    type: z.literal("account"),
    currency: z.enum([
      "USD",
      "EUR",
      "GBP",
      "JPY",
      "CAD",
      "AUD",
      "CHF",
      "KES",
      "SOS",
    ]),
  }),
  z.object({
    type: z.literal("plan"),
    risk: nonnegative.optional(),
    dailyTrades: nonnegative.int().optional(),
    dailyLoss: nonnegative.optional(),
    weeklyLoss: nonnegative.optional(),
    reward: nonnegative.optional(),
    sessions: text,
    symbols: text,
    strategies: text,
    rules: z.string().max(4000),
    checklist: z.string().max(4000),
  }),
  z.object({
    type: z.literal("review"),
    period: z.enum(["week", "month"]),
    account: z.uuid().or(z.literal("default")),
    lessons: z.string().max(4000),
    goals: z.string().max(4000),
    reflection: z.string().max(4000),
  }),
  z.object({
    type: z.literal("mood"),
    mood: emotion.exclude([""]),
    notes: z.string().max(4000),
  }),
]);
