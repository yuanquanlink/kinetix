import { currentSessionUser } from "../../../lib/auth-server";

export async function GET() {
  const user = await currentSessionUser();
  return Response.json({ user });
}
