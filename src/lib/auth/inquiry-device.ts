import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";

const cookie = "zenith_diet_device";
type Account = {
  id: string;
  memberId: string | null;
  mobileNumber: string;
  pinHash: string;
};

// Bind the credential to the account and its current phone and password hash.
// Changing any of them invalidates a previously remembered browser.
function key(account: Account) {
  return new TextEncoder().encode(
    JSON.stringify([
      "diet-device-v1",
      process.env.SESSION_SECRET,
      account.id,
      account.memberId,
      account.mobileNumber,
      account.pinHash,
    ]),
  );
}

export async function rememberInquiryDevice(account: Account) {
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setAudience("free-diet")
    .setIssuedAt()
    .setExpirationTime("365d")
    .sign(key(account));
  (await cookies()).set(cookie, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 365 * 86400,
  });
}

export async function recognizesInquiryDevice(account: Account) {
  const token = (await cookies()).get(cookie)?.value;
  if (!token) return false;
  try {
    await jwtVerify(token, key(account), {
      algorithms: ["HS256"],
      audience: "free-diet",
    });
    return true;
  } catch {
    return false;
  }
}
