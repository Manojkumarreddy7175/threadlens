import { handle } from "../../server.mjs";

export const runtime = "nodejs";
export const maxDuration = 300;
export function POST(request) {
  return handle(request);
}
