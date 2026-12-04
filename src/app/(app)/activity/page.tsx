import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import type { AuditAction, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/session";
import { AUDIT_ENTITIES, type AuditEntity, type AuditValue, type FieldChange } from "@/lib/audit";
import { PageHeader } from "@/components/page-header";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/form-controls";
import { EmptyRow, TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { getT } from "@/i18n/server";
import type { Dictionary } from "@/i18n/dictionaries";
import { cn } from "@/lib/utils";

export async function generateMetadata() {
  return { title: (await getT()).activity.title };
}

const PAGE_SIZE = 50;
const actionVariant: Record<AuditAction, BadgeVariant> = { CREATE: "success", UPDATE: "info", DELETE: "danger" };
const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/;

/** A logged value in words, in the reader's language (dates, yes/no, statuses, ...). */
function showValue(t: Dictionary, entity: string, field: string, v: AuditValue): string {
  const a = t.activity;
  if (v === null || v === "") return a.empty_value;
  if (typeof v === "boolean") return v ? a.yes : a.no;
  if (typeof v === "number") {
    if (["amount", "unitPrice", "totalAmount", "totalCost"].includes(field)) return t.fmt.currency(v);
    return t.fmt.number(v, Number.isInteger(v) ? 0 : 3);
  }
  if (ISO_DATE.test(v)) return t.fmt.date(v);
  const lookup: Record<string, Record<string, string> | undefined> = {
    status: entity === "accountRequest" ? t.requests.statuses : t.common.cropStatus,
    customerType: t.common.customerType,
    role: t.common.roles,
    method: t.customers.methods,
    category:
      entity === "expense"
        ? Object.fromEntries(Object.entries(t.common.expenseCategory).map(([k, x]) => [k, x.label]))
        : t.common.inventoryCategory,
    type:
      entity === "fertilizer"
        ? t.common.fertilizerType
        : entity === "inventoryMovement"
          ? t.common.movementType
          : entity === "customer"
            ? t.common.customerType
            : entity === "accountRequest"
              ? t.requests.types
              : undefined,
  };
  return lookup[field]?.[v] ?? v;
}

function Details({ t, entity, action, changes }: { t: Dictionary; entity: string; action: AuditAction; changes: Prisma.JsonValue }) {
  const a = t.activity;
  if (!changes || typeof changes !== "object" || Array.isArray(changes)) return null;
  const label = (k: string) => a.fields[k] ?? k;
  const entries = Object.entries(changes);
  if (entries.length === 0) return null;

  if (action === "UPDATE") {
    return (
      <ul className="space-y-0.5">
        {(entries as [string, FieldChange][]).map(([k, c]) => (
          <li key={k}>
            {k === "password" ? (
              <span className="text-gray-700">{a.passwordChanged}</span>
            ) : k === "codeIssued" ? (
              <span className="text-gray-700">{a.codeIssued}</span>
            ) : (
              <>
                <span className="font-medium text-gray-700">{label(k)}:</span>{" "}
                <span className="text-red-600 line-through decoration-red-300">{showValue(t, entity, k, c?.from ?? null)}</span>
                {" → "}
                <span className="text-green-700">{showValue(t, entity, k, c?.to ?? null)}</span>
              </>
            )}
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-0.5">
      {(entries as [string, AuditValue][])
        .filter(([, v]) => v !== null && v !== "")
        .map(([k, v]) => (
          <li key={k}>
            <span className="text-gray-500">{label(k)}:</span> <span className="text-gray-800">{showValue(t, entity, k, v)}</span>
          </li>
        ))}
    </ul>
  );
}

export default async function ActivityPage({
  searchParams,
}: {
  searchParams: Promise<{ entity?: string; user?: string; page?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const t = await getT();
  const a = t.activity;
  const entity = AUDIT_ENTITIES.includes(sp.entity as AuditEntity) ? (sp.entity as AuditEntity) : undefined;
  const userName = sp.user || undefined;
  const page = Math.max(1, Number(sp.page) || 1);
  const where: Prisma.AuditLogWhereInput = { entity, userName };

  const [rows, users] = await Promise.all([
    prisma.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE + 1 }),
    prisma.auditLog.findMany({ distinct: ["userName"], select: { userName: true }, orderBy: { userName: "asc" } }),
  ]);
  const hasMore = rows.length > PAGE_SIZE;
  const shown = rows.slice(0, PAGE_SIZE);
  const pageLink = (p: number) => {
    const q = new URLSearchParams();
    if (entity) q.set("entity", entity);
    if (userName) q.set("user", userName);
    if (p > 1) q.set("page", String(p));
    const s = q.toString();
    return s ? `/activity?${s}` : "/activity";
  };

  return (
    <>
      <PageHeader title={a.title} description={a.description} />

      <Card className="mb-4 p-4">
        <form className="flex flex-wrap items-end gap-3" action="/activity">
          <label className="grid gap-1 text-sm font-semibold text-gray-700">
            {a.record}
            <Select name="entity" defaultValue={entity ?? ""} className="min-w-48">
              <option value="">{a.all}</option>
              {AUDIT_ENTITIES.map((e) => (
                <option key={e} value={e}>
                  {a.entities[e]}
                </option>
              ))}
            </Select>
          </label>
          <label className="grid gap-1 text-sm font-semibold text-gray-700">
            {a.user}
            <Select name="user" defaultValue={userName ?? ""} className="min-w-48">
              <option value="">{a.all}</option>
              {users.map((u) => (
                <option key={u.userName} value={u.userName}>
                  {u.userName === "System" ? a.system : u.userName}
                </option>
              ))}
            </Select>
          </label>
          <Button type="submit">{a.filter}</Button>
          {(entity || userName) && (
            <Link href="/activity" className={buttonVariants({ variant: "outline" })}>
              {a.clear}
            </Link>
          )}
        </form>
      </Card>

      <Card>
        <Table>
          <THead>
            <tr>
              <TH>{a.cols.when}</TH>
              <TH>{a.cols.who}</TH>
              <TH>{a.cols.what}</TH>
              <TH>{a.cols.details}</TH>
            </tr>
          </THead>
          <TBody>
            {shown.length === 0 && <EmptyRow colSpan={4} message={a.empty} />}
            {shown.map((r) => (
              <TR key={r.id} className="align-top">
                <TD className="whitespace-nowrap text-gray-600">{t.fmt.dateTime(r.createdAt)}</TD>
                <TD className="whitespace-nowrap font-medium text-gray-900">{r.userName === "System" ? a.system : r.userName}</TD>
                <TD className="min-w-56 whitespace-normal">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={actionVariant[r.action]}>{a.actions[r.action]}</Badge>
                    <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                      {a.entities[r.entity as AuditEntity] ?? r.entity}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-gray-900">{r.label}</p>
                </TD>
                <TD className="min-w-72 whitespace-normal text-xs">
                  <Details t={t} entity={r.entity} action={r.action} changes={r.changes} />
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
        {(page > 1 || hasMore) && (
          <div className="flex items-center justify-between border-t border-gray-100 px-4 py-3 text-sm">
            {page > 1 ? (
              <Link href={pageLink(page - 1)} className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
                <ArrowLeft /> {a.newer}
              </Link>
            ) : (
              <span />
            )}
            <span className="text-gray-500">{a.pageOf(page)}</span>
            {hasMore ? (
              <Link href={pageLink(page + 1)} className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
                {a.older} <ArrowRight />
              </Link>
            ) : (
              <span />
            )}
          </div>
        )}
      </Card>
    </>
  );
}
