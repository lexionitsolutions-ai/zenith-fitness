import { z } from "zod";
import crypto from "node:crypto";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/database/prisma";
import { AppError } from "@/lib/errors";
import { membershipExpiryReminder } from "@/lib/notifications/membership-expiry";

export const pushDeviceSchema = z.object({
  token: z.string().trim().min(20).max(4096),
  platform: z.enum(["IOS", "ANDROID", "WEB"]),
  provider: z.enum(["FCM", "APNS", "EXPO", "WEB_PUSH"]).default("FCM"),
  deviceId: z.string().trim().max(200).optional(),
  appVersion: z.string().trim().max(40).optional(),
}).refine(device => !(device.platform === "IOS" && device.provider === "FCM" && /^[a-f\d]{64}$/i.test(device.token)), {
  message: "An iPhone Firebase token is required; an Apple APNs token cannot be saved as FCM.", path: ["token"],
});

export const unregisterPushDeviceSchema = z.object({
  token: z.string().trim().min(20).max(4096),
});

type NotificationPayload = {
  title: string;
  body?: string | null;
  data?: Record<string, string | number | boolean | null>;
};

type FcmAccessToken = {
  token: string;
  expiresAt: number;
};

let fcmAccessToken: FcmAccessToken | null = null;

function base64Url(input: string | Buffer) {
  return Buffer.from(input).toString("base64url");
}

async function getFcmAccessToken() {
  const now = Math.floor(Date.now() / 1000);
  if (fcmAccessToken && fcmAccessToken.expiresAt - 60 > now) return fcmAccessToken.token;

  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!clientEmail || !privateKey) {
    throw new AppError("FCM_NOT_CONFIGURED", "Firebase service account credentials are not configured.", 500);
  }

  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = base64Url(
    JSON.stringify({
      iss: clientEmail,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      exp: now + 3600,
      iat: now,
    })
  );
  const signature = crypto.createSign("RSA-SHA256").update(`${header}.${claim}`).sign(privateKey, "base64url");

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    signal: AbortSignal.timeout(10_000),
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${header}.${claim}.${signature}`,
    }),
  });
  const json = await response.json();
  if (!response.ok) throw new AppError("FCM_AUTH_FAILED", json.error_description ?? "Firebase authentication failed.", 500);

  fcmAccessToken = { token: json.access_token, expiresAt: now + Number(json.expires_in ?? 3600) };
  return fcmAccessToken.token;
}

export async function verifyPushConfiguration() {
  if (!process.env.FIREBASE_PROJECT_ID) throw new AppError("FCM_NOT_CONFIGURED", "FIREBASE_PROJECT_ID is not configured.", 500);
  await getFcmAccessToken();
}

function stringifyData(data: unknown) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return undefined;
  return Object.fromEntries(Object.entries(data).map(([key, value]) => [key, value == null ? "" : String(value)]));
}

async function sendFcmMessage(token: string, payload: NotificationPayload) {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  if (!projectId) throw new AppError("FCM_NOT_CONFIGURED", "FIREBASE_PROJECT_ID is not configured.", 500);

  const accessToken = await getFcmAccessToken();
  const response = await fetch(`https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`, {
    method: "POST",
    signal: AbortSignal.timeout(10_000),
    headers: {
      authorization: `Bearer ${accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      message: {
        token,
        notification: {
          title: payload.title,
          body: payload.body ?? undefined,
        },
        android: {
          priority: "HIGH",
          notification: {
            channel_id: "zenith_updates",
          },
        },
        apns: {
          headers: { "apns-push-type": "alert", "apns-priority": "10" },
          payload: { aps: { sound: "default" } },
        },
        data: stringifyData(payload.data),
      },
    }),
  });
  const json = await response.json();
  if (!response.ok) throw new AppError("FCM_SEND_FAILED", json.error?.message ?? "Firebase notification send failed.", 502);
  return json.name as string | undefined;
}

export async function registerPushDevice(userId: string, input: unknown) {
  const device = pushDeviceSchema.parse(input);
  return prisma.pushDevice.upsert({
    where: { token: device.token },
    create: { ...device, userId },
    update: { ...device, userId, isActive: true, lastSeenAt: new Date() },
  });
}

export async function unregisterPushDevice(userId: string, input: unknown) {
  const { token } = unregisterPushDeviceSchema.parse(input);
  const result = await prisma.pushDevice.updateMany({
    where: { userId, token },
    data: { isActive: false },
  });
  if (result.count === 0) throw new AppError("DEVICE_NOT_FOUND", "Notification device was not found.", 404);
  return { disabled: result.count };
}

export async function queueNotificationForUsers(userIds: string[], payload: NotificationPayload) {
  const uniqueUserIds = [...new Set(userIds)];
  if (uniqueUserIds.length === 0) return { queued: 0, deliveryIds: [] as string[] };

  const devices = await prisma.pushDevice.findMany({
    where: { userId: { in: uniqueUserIds }, isActive: true },
    select: { id: true, userId: true, provider: true },
  });

  if (devices.length === 0) return { queued: 0, deliveryIds: [] as string[] };

  const deliveryIds = devices.map(() => crypto.randomUUID());
  await prisma.notificationDelivery.createMany({
    data: devices.map((device, index) => ({
      id: deliveryIds[index],
      userId: device.userId,
      pushDeviceId: device.id,
      provider: device.provider,
      title: payload.title,
      body: payload.body ?? null,
      data: payload.data,
      status: "PENDING",
    })),
  });

  return { queued: devices.length, deliveryIds };
}

export async function queueAnnouncementNotification(announcement: { id: string; title: string; message: string | null; startsAt: Date }) {
  const now = new Date();
  if (announcement.startsAt > now) return { queued: 0, deliveryIds: [] as string[] };

  const members = await prisma.user.findMany({
    where: { role: Role.MEMBER, isActive: true },
    select: { id: true },
  });

  return queueNotificationForUsers(
    members.map((member) => member.id),
    {
      title: announcement.title,
      body: announcement.message ?? "New announcement from Zenith Fitness.",
      data: { type: "ANNOUNCEMENT", announcementId: announcement.id },
    }
  );
}

export async function sendPendingNotifications(limit = 100, deliveryIds?: string[]) {
  return prisma.$transaction(async tx => {
    // Serialize all senders, including manual sends, so concurrent invocations
    // cannot deliver the same pending row twice. The lock releases on failure.
    const [lock] = await tx.$queryRaw<{ locked: boolean }[]>`SELECT pg_try_advisory_xact_lock(20714, 5183) AS locked`;
    if (!lock.locked) return { scanned: 0, sent: 0, failed: 0, skipped: 0 };
    const pending = await tx.notificationDelivery.findMany({
    where: { status: "PENDING", provider: "FCM", pushDeviceId: { not: null }, ...(deliveryIds ? { id: { in: deliveryIds } } : {}) },
    orderBy: { createdAt: "asc" },
    take: Math.min(Math.max(limit, 1), 100),
    select: { id: true, userId: true, pushDeviceId: true, title: true, body: true, data: true },
  });
  if (!pending.length) return { scanned: 0, sent: 0, failed: 0, skipped: 0 };
  await verifyPushConfiguration();

  const devices = await tx.pushDevice.findMany({
    where: { id: { in: pending.map((item) => item.pushDeviceId).filter(Boolean) as string[] }, isActive: true },
    select: { id: true, token: true, userId: true, user: { select: { isActive: true, member: { select: { managementMemberId: true, memberships: { select: { startDate: true, endDate: true, category: true, managementMembershipId: true } } } } } } },
  });
  const devicesById = new Map(devices.map(device => [device.id, device]));

  let sent = 0;
  let failed = 0;
  let skipped = 0;

  for (let offset = 0; offset < pending.length; offset += 10) {
    await Promise.all(pending.slice(offset, offset + 10).map(async item => {
    const device = item.pushDeviceId ? devicesById.get(item.pushDeviceId) : undefined;
    if (!device || !device.user.isActive || device.userId !== item.userId) {
      skipped += 1;
      await tx.notificationDelivery.update({ where: { id: item.id }, data: { status: "SKIPPED", errorCode: "DEVICE_INACTIVE" } });
      return;
    }
    const data = item.data as NotificationPayload["data"];
    if (data?.type === "ANNOUNCEMENT") {
      const announcement = await tx.announcement.findUnique({ where: { id: String(data.announcementId) }, select: { isActive: true, startsAt: true, endsAt: true } });
      const now = new Date();
      if (!announcement?.isActive || announcement.startsAt > now || (announcement.endsAt && announcement.endsAt <= now)) {
        skipped += 1;
        await tx.notificationDelivery.update({ where: { id: item.id }, data: { status: "SKIPPED", errorCode: "ANNOUNCEMENT_INACTIVE" } });
        return;
      }
    }
    if (data?.type === "MEMBERSHIP_EXPIRY") {
      const due = device.user.member ? membershipExpiryReminder(device.user.member) : null;
      if (!due || due.endDate !== data.endDate || due.days !== data.daysBeforeExpiry) {
        skipped += 1;
        await tx.notificationDelivery.update({ where: { id: item.id }, data: { status: "SKIPPED", errorCode: "REMINDER_NO_LONGER_DUE" } });
        return;
      }
    }

    try {
      const providerMessageId = await sendFcmMessage(device.token, { title: item.title, body: item.body, data });
      sent += 1;
      await tx.notificationDelivery.update({ where: { id: item.id }, data: { status: "SENT", providerMessageId, sentAt: new Date() } });
    } catch (error) {
      failed += 1;
      await tx.notificationDelivery.update({
        where: { id: item.id },
        data: {
          status: "FAILED",
          errorCode: error instanceof AppError ? error.code : "UNKNOWN_ERROR",
          errorMessage: error instanceof Error ? error.message : "Unknown notification error.",
        },
      });
    }
    }));
  }

  return { scanned: pending.length, sent, failed, skipped };
  }, { timeout: 180_000, maxWait: 5_000 });
}
