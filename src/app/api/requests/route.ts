import { NextResponse } from "next/server";
import { z } from "zod";
import { RequestType } from "@prisma/client";
import { getDb, withDbRetry } from "@/lib/db";
import { site } from "@/lib/site";
import { notifyNewEnquiry } from "@/lib/telegram";

const schema = z.object({
  type: z.enum(["MOTORCYCLE", "CAR", "TOUR", "GROUP", "CONTACT"]),
  locale: z.string().optional(),
  name: z.string().min(2),
  email: z.string().email(),
  whatsapp: z.string().min(5),
  ack: z.literal(true),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  bikes: z.union([z.string(), z.number()]).optional(),
  riders: z.union([z.string(), z.number()]).optional(),
});

function reference() {
  const year = new Date().getFullYear();
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `PM-${year}-${rand}`;
}

async function availabilityWarning(parsed: z.infer<typeof schema>) {
  if (parsed.type !== "MOTORCYCLE" && parsed.type !== "GROUP") return null;
  const start = parsed.startDate ? new Date(String(parsed.startDate)) : null;
  const end = parsed.endDate ? new Date(String(parsed.endDate)) : null;
  if (!start || !end) return null;
  const db = getDb();
  const units = await db.motorcycleUnit.count({ where: { active: true } });
  const blocked = await db.calendarBlock.count({
    where: {
      type: { in: ["CONFIRMED", "HOLD", "MAINTENANCE", "UNAVAILABLE"] },
      startDate: { lte: end },
      endDate: { gte: start },
      motorcycleUnitId: { not: null },
    },
  });
  const free = Math.max(0, units - blocked);
  const bikes = Number(parsed.bikes || parsed.riders || 1);
  return bikes > free && units > 0 ? `Request exceeds indicative availability (${free} motorcycles free).` : null;
}

async function saveEnquiry(firstRef: string, parsed: z.infer<typeof schema>, payload: Record<string, unknown>, warning: string | null) {
  const db = getDb();
  let ref = firstRef;
  for (let i = 0; i < 5; i += 1) {
    const exists = await db.enquiry.findUnique({ where: { reference: ref } });
    if (!exists) break;
    ref = reference();
  }
  const enquiry = await db.enquiry.create({
    data: {
      reference: ref,
      type: parsed.type as RequestType,
      locale: parsed.locale || "en",
      payload: { ...payload, availabilityWarning: warning },
    },
  });
  return enquiry.reference;
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const result = schema.safeParse(body);
  if (!result.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const parsed = result.data;
  const payload = body as Record<string, unknown>;

  // From here on the input is valid: a database or mail failure must never lose the lead.
  let warning: string | null = null;
  try {
    warning = await withDbRetry(() => availabilityWarning(parsed));
  } catch (error) {
    console.error("Availability check failed", error);
  }

  let ref = reference();
  let saved = true;
  try {
    ref = await withDbRetry(() => saveEnquiry(ref, parsed, payload, warning));
  } catch (error) {
    saved = false;
    // The full request goes to the logs so it can be recovered by hand.
    console.error("LEAD_NOT_SAVED", ref, JSON.stringify(payload), error);
  }

  const notice = saved
    ? warning
    : [warning, "⚠️ Заявка НЕ сохранилась в базе (сбой БД). Ответьте клиенту по контактам из этого сообщения."]
        .filter(Boolean)
        .join("\n");

  await notifyNewEnquiry({
    reference: ref,
    warning: notice,
    payload: { ...payload, availabilityWarning: notice },
  });

  if (process.env.RESEND_API_KEY) {
    try {
      const staff = process.env.STAFF_EMAIL || site.email;
      const { Resend } = await import("resend");
      const resend = new Resend(process.env.RESEND_API_KEY);
      await resend.emails.send({
        from: "Pamir Moto Adventure <bookings@pamirmoto.com>",
        to: parsed.email,
        subject: `Pamir Moto Adventure request ${ref}`,
        text: `We received your request ${ref}. This is not a confirmed booking. Our team will write next.`,
      });
      await resend.emails.send({
        from: "Pamir Moto Adventure <bookings@pamirmoto.com>",
        to: staff,
        subject: `New request ${ref}${saved ? "" : " (NOT SAVED IN DATABASE)"}`,
        text: JSON.stringify(parsed, null, 2),
      });
    } catch (error) {
      console.error("Request email failed", error);
    }
  }

  return NextResponse.json({ reference: ref, warning });
}
