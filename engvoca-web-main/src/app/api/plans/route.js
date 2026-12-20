import { adminDb } from "@/lib/firebaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const snap = await adminDb().collection("plans").where("isActive", "==", true).get();
    const plans = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    plans.sort((a, b) => Number(a.order || 0) - Number(b.order || 0));
    return Response.json({ plans });
  } catch (error) {
    console.error("public plans read failed:", error?.message);
    return Response.json({ plans: [] }, { status: 500 });
  }
}
