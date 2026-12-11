import { NextResponse } from "next/server";

export function GET() {
  return NextResponse.json({
    app: "VendaFlow",
    status: "ok",
    timestamp: new Date().toISOString()
  });
}
