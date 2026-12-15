export type StepAchievement = {
  name: string;
  steps: number;
  points: number;
  protectedStreak?: boolean;
  businessDate: string;
  location: string | null;
};

export async function createStepStory(data: StepAchievement, photo?: File): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = 1080; canvas.height = 1920;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Image creation is unavailable.");
  const gradient = ctx.createLinearGradient(0, 0, 1080, 1920);
  gradient.addColorStop(0, "#183c2e"); gradient.addColorStop(1, "#06130e");
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, 1080, 1920);
  if (photo) {
    const url = URL.createObjectURL(photo);
    try {
      const image = new Image(); image.src = url; await image.decode();
      const scale = Math.max(1080 / image.naturalWidth, 1920 / image.naturalHeight);
      ctx.drawImage(image, (1080 - image.naturalWidth * scale) / 2, (1920 - image.naturalHeight * scale) / 2, image.naturalWidth * scale, image.naturalHeight * scale);
      ctx.fillStyle = "#03150dc9"; ctx.fillRect(0, 0, 1080, 1920);
    } finally { URL.revokeObjectURL(url); }
  }
  const text = (value: string, y: number, size: number, color = "#faf5df", weight = 800) => {
    ctx.textAlign = "center"; ctx.font = `${weight} ${size}px Arial, sans-serif`;
    while (ctx.measureText(value).width > 860 && size > 16) { size--; ctx.font = `${weight} ${size}px Arial, sans-serif`; }
    ctx.fillStyle = color; ctx.fillText(value, 540, y);
  };
  ctx.strokeStyle = "#eed18a80"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(54, 100, 972, 1720, 44); ctx.stroke();
  text("Z E N I T H", 260, 58, "#efd898");
  text("FITNESS BEYOND THE GYM", 318, 24, "#b6cbbc", 500);
  text(data.location ? "VACATION ACHIEVEMENT" : new Date(data.businessDate).getUTCDay() === 0 ? "SUNDAY ACHIEVEMENT" : "DAILY STEPS", 450, 32, "#efd898");
  if (data.location) text(data.location, 515, 46);
  // A vector seal stays sharp in both the preview and exported story.
  ctx.save(); ctx.translate(540, 880); ctx.beginPath();
  for (let i = 0; i < 64; i++) {
    const angle = -Math.PI / 2 + i * Math.PI / 32;
    const r = i % 2 ? 272 : 292;
    const x = Math.cos(angle) * r, y = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath(); ctx.fillStyle = "#dfc17c"; ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, 246, 0, 2 * Math.PI); ctx.fillStyle = "#102e21"; ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, 226, 0, 2 * Math.PI); ctx.strokeStyle = "#dfc17c"; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
  text("STEPS COMPLETED", 800, 25, "#eed18a");
  text(data.steps.toLocaleString("en-IN"), 925, 108, "#fff8df");
  text("ZENITH ACHIEVER", 1000, 27, "#eed18a");
  text(data.name.trim() || "Zenith member", 1280, 64);
  text(data.protectedStreak ? "STREAK PROTECTED" : "EVERY STEP COUNTS", 1380, 40, "#efd898");
  text(`${data.points} / 5 DAILY ACTIVITY POINTS`, 1450, 28, "#c3d5c7");
  text("Every step is showing up for myself.", 1580, 32, "#f5ebd2", 500);
  text(new Date(`${data.businessDate}T12:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }), 1710, 25, "#b6cbbc", 500);
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Could not prepare your achievement.")), "image/png"));
}

export function storyBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(new Error("Could not read the image."));
    reader.readAsDataURL(blob);
  });
}
