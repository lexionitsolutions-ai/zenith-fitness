import type { CapacitorConfig } from "@capacitor/cli";

const productionUrl = "https://zenith-fitness-theta.vercel.app";
const url = process.env.CAPACITOR_SERVER_URL ?? productionUrl;

const config: CapacitorConfig = {
  appId: "com.zenithfitness.app",
  appName: "Zenith Fitness",
  webDir: "public",
  server: {
    url,
    errorPath: url === productionUrl ? "startup-error.html" : undefined,
    cleartext: false,
    androidScheme: "https",
  },
  android: {
    backgroundColor: "#07110e",
  },
  plugins: {
    PushNotifications: { presentationOptions: ["badge", "sound", "alert"] },
  },
};

export default config;
