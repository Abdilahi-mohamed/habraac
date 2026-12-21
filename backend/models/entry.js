import { z } from "zod";
import { trading } from "./trading";
export const key = z.uuid();
export const entry = z
  .object({
    id: key,
    kind: z.enum([
      "Tasks",
      "Habits",
      "Journal",
      "Notes",
      "Goals",
      "Reviews",
      "Focus",
      "Projects",
      "Finance",
      "Learning",
      "Health",
      "Profile",
      "Trading",
    ]),
    trading: trading.optional(),
    category: z.string().max(40).optional(),
    value: z.number().min(0).max(999999999).optional(),
    title: z.string().trim().min(1).max(150),
    date: z.iso.date(),
    body: z.string().max(50000),
    days: z.array(z.iso.date()).max(10000),
    minutes: z.number().int().min(0).max(1440).optional(),
    photo: z
      .string()
      .max(180000)
      .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/)
      .optional(),
  })
  .refine((r) => {
    if ((r.kind === "Trading") !== Boolean(r.trading)) return false;
    if (r.kind === "Finance")
      return ["Income", "Expense"].includes(r.category) && r.value > 0;
    if (r.kind === "Learning") return r.value <= 100;
    if (r.kind === "Health") return r.value > 0;
    if (r.kind === "Projects")
      return ["Planned", "In progress", "Completed"].includes(r.category);
    return r.kind !== "Focus" || r.minutes > 0;
  });
