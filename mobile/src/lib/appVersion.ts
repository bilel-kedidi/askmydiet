export type AppVersionInfo = { platform: string; min_supported: string; latest: string; store_url: string };
export type UpdateStatus = "ok" | "optional" | "required";

const parse = (v: string) => {
  const parts = v.split(".").slice(0, 3).map((p) => parseInt(p, 10) || 0);
  while (parts.length < 3) parts.push(0);
  return parts;
};

/** Negative when a < b, 0 when equal, positive when a > b ("1.10.0" > "1.9.0"). */
export function compareVersions(a: string, b: string): number {
  const [x, y] = [parse(a), parse(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

export function updateStatus(current: string, info: Pick<AppVersionInfo, "min_supported" | "latest">): UpdateStatus {
  if (compareVersions(current, info.min_supported) < 0) return "required";
  if (compareVersions(current, info.latest) < 0) return "optional";
  return "ok";
}
