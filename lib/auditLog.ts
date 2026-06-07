import { prisma } from "@/lib/prisma";

export type AuditAction = "CREATE" | "UPDATE" | "DELETE" | "VIEW" | "LOGIN";

export interface AuditLogOptions {
  user: {
    id?: string | null;
    email?: string | null;
    role?: string | null;
  } | null;
  action: AuditAction;
  module: string;
  entity_id?: string;
  description: string;
  old_data?: any;
  new_data?: any;
}

/**
 * Reusable utility to log audit events asynchronously without blocking or failing the main process.
 */
export async function logAudit({
  user,
  action,
  module,
  entity_id,
  description,
  old_data,
  new_data,
}: AuditLogOptions) {
  try {
    // Fire and forget, don't await blocking the main thread if not necessary,
    // though in Next.js Serverless functions it is sometimes safer to await.
    // For reliability in Vercel/NextJS API handlers, we generally await, but
    // catch any errors so it doesn't break the main transaction.
    await prisma.auditLog.create({
      data: {
        user_id: user?.id || null,
        user_email: user?.email || null,
        role: user?.role || null,
        action,
        module,
        entity_id: entity_id || null,
        description,
        old_data: old_data ? JSON.parse(JSON.stringify(old_data)) : null,
        new_data: new_data ? JSON.parse(JSON.stringify(new_data)) : null,
      },
    });
  } catch (error) {
    console.error("Failed to write audit log:", error);
    // Deliberately swallowing the error so main functionality isn't broken
  }
}
