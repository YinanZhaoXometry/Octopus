import { NextResponse } from "next/server";
import { health } from "@/modules/command/health";

export const dynamic = "force-dynamic";

/** 心跳端点：只读三方健康，供人看与后续顶栏轮询（AD-15）。 */
export function GET() {
  return NextResponse.json(health());
}
